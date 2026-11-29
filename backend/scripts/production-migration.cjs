const { appendFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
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
  const accounts = Object.entries({ client: 'USER', lawyer: 'LAWYER', admin: 'ADMIN' })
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

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('The production database secret is missing.');
  const url = new URL(process.env.DATABASE_URL);
  if (!process.env.EXPECTED_DATABASE_HOST || url.hostname !== process.env.EXPECTED_DATABASE_HOST ||
      url.pathname !== '/neondb' || url.searchParams.get('schema') && url.searchParams.get('schema') !== 'public') {
    throw new Error('The secret must point to the direct CaseRoute production endpoint and neondb.');
  }
  const action = { check, accounts: createAccounts }[process.argv[2]];
  if (!action) throw new Error('Choose check or accounts.');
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
