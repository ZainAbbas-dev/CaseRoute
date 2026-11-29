const { appendFileSync, readFileSync } = require('node:fs');
const { createDecipheriv, randomBytes } = require('node:crypto');
const { join } = require('node:path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const baseline = '202611290000_baseline';
const legacyColumns = {
  Case: 'id title description status category urgency userId lawyerId createdAt',
  Document: 'id fileName fileType fileData caseId uploadedBy createdAt',
  LawyerProfile: 'id specialization experience location rating profileImage userId reviewCount barIdImageUrl',
  Message: 'id text senderId caseId createdAt requestId',
  User: 'id name email password role createdAt strikes isVerified resetToken resetTokenExpiry verificationRejectedAt',
};
const compatibilityColumns = new Set(['Message.requestId', 'User.verificationRejectedAt']);
const roles = { client: 'USER', lawyer: 'LAWYER', admin: 'ADMIN' };

async function check(client) {
  const tables = (await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `)).rows.map(row => row.table_name);
  const history = tables.includes('_prisma_migrations') ? (await client.query(`
    SELECT migration_name, finished_at
    FROM public."_prisma_migrations"
    WHERE rolled_back_at IS NULL
  `)).rows : [];
  if (history.some(row => !row.finished_at)) throw new Error('An unfinished migration requires review.');
  const needsBaseline = history.length === 0;
  if (needsBaseline) {
    const expectedTables = Object.keys(legacyColumns);
    const appTables = tables.filter(name => name !== '_prisma_migrations');
    if (appTables.length !== expectedTables.length || appTables.some(name => !expectedTables.includes(name))) {
      throw new Error('Production tables differ from the reviewed legacy schema.');
    }
    const { rows: columns } = await client.query(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1)
    `, [expectedTables]);
    for (const [table, names] of Object.entries(legacyColumns)) {
      const expected = names.split(' ');
      const actual = columns.filter(row => row.table_name === table).map(row => row.column_name);
      if (actual.some(name => !expected.includes(name)) ||
          expected.some(name => !actual.includes(name) && !compatibilityColumns.has(`${table}.${name}`))) {
        throw new Error(`Legacy columns differ for ${table}.`);
      }
    }
    const { rowCount } = await client.query(`
      SELECT 1 FROM public."Case"
      WHERE status NOT IN ('PENDING', 'DRAFT', 'SUBMITTED', 'UNDER_ASSESSMENT',
        'AWAITING_ASSIGNMENT', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'CANCELLED')
      LIMIT 1
    `);
    if (rowCount) throw new Error('A legacy case status requires review.');
  } else if (!history.some(row => row.migration_name === baseline)) {
    throw new Error('The existing migration history has no CaseRoute baseline.');
  }
  appendFileSync(process.env.GITHUB_OUTPUT, `needs_baseline=${needsBaseline}\n`);
}

async function createAccounts(client) {
  const suffix = randomBytes(5).toString('hex');
  const accounts = Object.entries(roles)
    .map(([label, role]) => ({
      label, role,
      email: `caseroute-${label}-${suffix}@example.com`,
      password: randomBytes(24).toString('base64url'),
    }));
  await client.query('BEGIN');
  try {
    for (const { label, role, email, password } of accounts) {
      const { rows: [user] } = await client.query(`
        INSERT INTO public."User" (name, email, password, role, "emailVerifiedAt")
        VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
        RETURNING id
      `, [`CaseRoute Test ${label}`, email, await bcrypt.hash(password, 12), role]);
      if (role === 'LAWYER') {
        await client.query(`
          INSERT INTO public."LawyerProfile" ("userId", specialization, experience)
          VALUES ($1, 'General', 0)
        `, [user.id]);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  process.stdout.write(JSON.stringify(accounts.map(({ label, email, password }) => ({ label, email, password }))));
}

async function handoff(client) {
  const { startedAt, completedAt, accounts } = JSON.parse(process.env.ACCOUNT_HANDOFF);
  const duration = Date.parse(completedAt) - Date.parse(startedAt);
  if (!Number.isFinite(duration) || duration < 0 || duration > 60000 ||
      accounts?.length !== 3 || new Set(accounts.map(account => account.label)).size !== 3) {
    throw new Error('Invalid account handoff.');
  }
  for (const { label, email, hash } of accounts) {
    if (!Object.hasOwn(roles, label) ||
        !new RegExp(`^caseroute-${label}-[a-f0-9]{10}@example[.]com$`).test(email) ||
        !/^\$2[ab]\$12\$[A-Za-z0-9./]{53}$/.test(hash)) {
      throw new Error('Invalid account handoff.');
    }
  }
  await client.query('BEGIN');
  try {
    const { rows } = await client.query(`
      SELECT id, name, email, role, "createdAt"::text AS created
      FROM public."User"
      WHERE "createdAt" BETWEEN ($1::timestamptz AT TIME ZONE 'UTC')
        AND (($2::timestamptz AT TIME ZONE 'UTC') + interval '1 second')
        AND email ~ '^caseroute-(client|lawyer|admin)-[a-f0-9]{10}@example[.]com$'
        AND name IN ('CaseRoute Test client', 'CaseRoute Test lawyer', 'CaseRoute Test admin')
      FOR UPDATE
    `, [startedAt, completedAt]);
    if (rows.length !== 3 || new Set(rows.map(row => row.created)).size !== 1 ||
        new Set(rows.map(row => row.email.match(/-([a-f0-9]{10})@/)[1])).size !== 1) {
      throw new Error('Exactly one matching set of provisioned accounts is required.');
    }
    for (const { label, email, hash } of accounts) {
      const user = rows.find(row => row.role === roles[label] && row.name === `CaseRoute Test ${label}`);
      if (!user) throw new Error('Provisioned role did not match the handoff.');
      await client.query('UPDATE public."User" SET email = $1, password = $2 WHERE id = $3', [email, hash, user.id]);
      await client.query('DELETE FROM public."Session" WHERE "userId" = $1', [user.id]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function prepareReset(client, userId = '') {
  if (!/^\d+$/.test(process.env.RESET_BACKUP_ID || '')) throw new Error('Reset requires a saved backup.');
  await client.query(`SET LOCAL lock_timeout = '5s'`);
  await client.query(`SELECT set_config('caseroute.reset_user_id', $1, true)`, [String(userId)]);
  await client.query(readFileSync(join(__dirname, 'production-reset-scope.sql'), 'utf8'));
}

async function applyReset(client) {
  const { rows: [coverage] } = await client.query(`
    SELECT
      EXISTS (SELECT 1 FROM public."Document" WHERE id IN (SELECT id FROM reset_documents) AND "objectKey" IS NOT NULL)
      OR EXISTS (SELECT 1 FROM public."VerificationRecord" WHERE "lawyerId" IN (SELECT id FROM reset_users)
        AND "documentKey" IS NOT NULL) AS external_documents
  `);
  if (coverage.external_documents) {
    await client.query('ROLLBACK');
    appendFileSync(process.env.GITHUB_OUTPUT, 'external_documents=true\n');
    return false;
  }
  await client.query(readFileSync(join(__dirname, 'production-reset-apply.sql'), 'utf8'));
  return true;
}

async function retireAdmin(client, admin, email) {
  const { rows: admins } = await client.query(`
    SELECT id, email FROM public."User" WHERE role = 'ADMIN' FOR UPDATE
  `);
  const target = admins.find(row => row.id !== admin.id && row.email.toLowerCase() === email);
  if (admins.length !== 2 || !target) throw new Error('Expected exactly the authenticated admin and the admin to retire.');
  await prepareReset(client, target.id);
  if (!await applyReset(client)) return;
  const { rows: remaining } = await client.query(`
    SELECT id, "emailVerifiedAt" FROM public."User" WHERE role = 'ADMIN'
  `);
  if (remaining.length !== 1 || remaining[0].id !== admin.id || !remaining[0].emailVerifiedAt) {
    throw new Error('The verified admin would not be the sole remaining admin.');
  }
  await client.query('COMMIT');
  console.log('Retired admin and linked records removed. Verified admin preserved.');
}

async function updateAdmin(client) {
  const { userId, iv, tag, ciphertext } = JSON.parse(process.env.ADMIN_UPDATE);
  if (!Number.isInteger(userId) || userId <= 0) throw new Error('Invalid admin ID.');
  await client.query('BEGIN');
  try {
    const { rows: [admin] } = await client.query(`
      SELECT id, email, name FROM public."User"
      WHERE id = $1 AND role = 'ADMIN' AND "emailVerifiedAt" IS NOT NULL
      FOR UPDATE
    `, [userId]);
    if (!admin) throw new Error('The authenticated verified admin was not found.');
    const { rows: sessions } = await client.query(`
      SELECT id FROM public."Session" WHERE "userId" = $1 AND "expiresAt" > NOW()
      ORDER BY "expiresAt" DESC LIMIT 8
    `, [admin.id]);
    let plaintext;
    for (const { id } of sessions) {
      if (!/^[a-f0-9]{64}$/.test(id)) continue;
      try {
        const decipher = createDecipheriv('aes-256-gcm', Buffer.from(id, 'hex'), Buffer.from(iv, 'base64url'));
        decipher.setAuthTag(Buffer.from(tag, 'base64url'));
        plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]);
        break;
      } catch {
        // Try the next active session. A mismatched key fails authentication.
      }
    }
    if (!plaintext) throw new Error('No matching active admin session.');
    const { email, password, replaceExisting, resetNonAdmins, retireAdminEmail } = JSON.parse(plaintext.toString('utf8'));
    if (typeof retireAdminEmail === 'string') {
      await retireAdmin(client, admin, retireAdminEmail.toLowerCase());
      return;
    }
    if (admin.name !== 'CaseRoute Test admin' || !/^caseroute-admin-[a-f0-9]{10}@example[.]com$/.test(admin.email)) {
      throw new Error('The provisioned admin account was not found.');
    }
    if (typeof email !== 'string' || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      throw new Error('Invalid email or password.');
    }
    if (resetNonAdmins === true) {
      await prepareReset(client);
    }
    const { rows: duplicates } = await client.query(`
      SELECT id, role FROM public."User" WHERE lower(email) = lower($1) AND id <> $2 FOR UPDATE
    `, [email, admin.id]);
    if (duplicates.length > 1 || (duplicates.length === 1 && replaceExisting !== true)) {
      throw new Error('The requested email is already assigned to another account.');
    }
    if (resetNonAdmins === true) {
      if (duplicates.length !== 1 || !['USER', 'LAWYER'].includes(duplicates[0].role)) {
        throw new Error('The requested email is not assigned to an account in the reset scope.');
      }
      if (!await applyReset(client)) return;
      const { rows: [verification] } = await client.query(`
        SELECT EXISTS (SELECT 1 FROM public."User" WHERE role IN ('USER', 'LAWYER')) AS remaining
      `);
      if (verification.remaining) throw new Error('The reset left a client or lawyer account.');
    } else if (duplicates.length === 1) {
      const { rows: [{ linked }] } = await client.query(`
        SELECT EXISTS (
          SELECT 1 FROM public."Case" WHERE $1 IN ("userId", "lawyerId")
          UNION ALL SELECT 1 FROM public."Document" WHERE "uploadedBy" = $1
          UNION ALL SELECT 1 FROM public."Message" WHERE $1 IN ("senderId", "recipientId")
          UNION ALL SELECT 1 FROM public."LawyerProfile" WHERE "userId" = $1
          UNION ALL SELECT 1 FROM public."VerificationRecord" WHERE $1 IN ("lawyerId", "reviewerId")
          UNION ALL SELECT 1 FROM public."CaseRequest" WHERE "lawyerId" = $1
          UNION ALL SELECT 1 FROM public."CaseHistory" WHERE "actorId" = $1
          UNION ALL SELECT 1 FROM public."CaseUpdate" WHERE "authorId" = $1
          UNION ALL SELECT 1 FROM public."CallRecord" WHERE $1 IN ("callerId", "recipientId")
          UNION ALL SELECT 1 FROM public."AuditLog" WHERE "actorId" = $1
          UNION ALL SELECT 1 FROM public."AssistantThread" WHERE "userId" = $1
        ) AS linked
      `, [duplicates[0].id]);
      if (linked) {
        await client.query('ROLLBACK');
        appendFileSync(process.env.GITHUB_OUTPUT, 'linked_records=true\n');
        return;
      }
      await client.query('DELETE FROM public."User" WHERE id = $1', [duplicates[0].id]);
    }
    await client.query(`
      UPDATE public."User"
      SET email = $1, password = $2, "resetToken" = NULL, "resetTokenExpiry" = NULL
      WHERE id = $3
    `, [email, await bcrypt.hash(password, 12), admin.id]);
    await client.query('DELETE FROM public."Session" WHERE "userId" = $1', [admin.id]);
    await client.query('DELETE FROM public."EmailVerification" WHERE "userId" = $1', [admin.id]);
    await client.query('COMMIT');
    console.log('Provisioned admin updated and old sessions revoked.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('The production database secret is missing.');
  const url = new URL(process.env.DATABASE_URL);
  if (!process.env.EXPECTED_DATABASE_HOST || url.hostname !== process.env.EXPECTED_DATABASE_HOST ||
      url.pathname !== '/neondb' || url.searchParams.get('schema') && url.searchParams.get('schema') !== 'public') {
    throw new Error('The secret must point to the direct CaseRoute production endpoint and neondb.');
  }
  const action = { check, accounts: createAccounts, handoff, admin: updateAdmin }[process.argv[2]];
  if (!action) throw new Error('Choose check, accounts, handoff, or admin.');
  const client = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 15000 });
  try {
    await client.connect();
    await action(client);
  } finally {
    await client.end();
  }
}

main().catch(error => {
  console.error(error.code ? `Database operation failed (${error.code}).` : error.message);
  process.exitCode = 1;
});
