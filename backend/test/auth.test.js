const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const dbPath = require.resolve('../db');
let account, sessions = [], delivered, deliveryFails = false;
const matches = (where) => account && (!where.email || account.email === where.email) && (!where.id || account.id === where.id) &&
  (!where.resetToken || where.resetToken.in?.includes(account.resetToken) || where.resetToken === account.resetToken) &&
  (!where.resetTokenExpiry || account.resetTokenExpiry > where.resetTokenExpiry.gt);
const db = {
  user: {
    findUnique: async ({ where }) => matches(where) ? { ...account } : null,
    create: async ({ data }) => { account = { id: 1, strikes: 0, emailVerifiedAt: null, ...data }; return { ...account }; },
    update: async ({ data }) => { Object.assign(account, data); return { id: account.id }; },
    updateMany: async ({ where, data }) => { if (!matches(where)) return { count: 0 }; Object.assign(account, data); return { count: 1 }; },
    findFirst: async ({ where }) => matches(where) ? { id: account.id } : null,
  },
  session: { create: async ({ data }) => sessions.push(data), deleteMany: async () => { sessions = []; } },
  lawyerProfile: { create: async () => ({}) },
  $transaction: async fn => fn(db),
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
test('authentication HTTP contract and Brevo recovery lifecycle', async t => {
  Object.assign(process.env, { AUTH_EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'fixture-only', BREVO_FROM_EMAIL: 'sender@example.test', FRONTEND_URL: 'https://app.example.test' });
  const originalFetch = global.fetch;
  t.mock.method(global, 'fetch', async (url, options) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return originalFetch(url, options);
    delivered = JSON.parse(options.body);
    return deliveryFails ? new Response('{"message":"invalid api key"}', { status: 401 }) : new Response('{}');
  });
  const app = express(); app.use(express.json()); app.use('/auth', require('../routes/auth'));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const post = (route, body) => originalFetch(`http://127.0.0.1:${server.address().port}/auth/${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await t.test('malformed login and recovery input returns 400', async () => {
    for (const route of ['login', 'forgot-password', 'register', 'reset-password']) assert.equal((await post(route, {})).status, 400);
    assert.equal((await post('forgot-password', { email: 'invalid' })).status, 400);
  });
  await t.test('registration normalizes email, hashes passwords and prevents admin self-registration', async () => {
    const data = { name: 'Professional User', email: ' USER@COMPANY.COM ', password: 'secure-passphrase' };
    assert.equal((await post('register', { ...data, role: 'ADMIN' })).status, 400);
    const response = await post('register', data); assert.equal(response.status, 201);
    assert.equal(account.email, 'user@company.com'); assert.ok(await bcrypt.compare(data.password, account.password));
    assert.ok((await response.json()).token); assert.equal(sessions.length, 1);
  });
  await t.test('login normalizes email and gives the same failure for unknown email and wrong password', async () => {
    assert.equal((await post('login', { email: ' USER@COMPANY.COM ', password: 'secure-passphrase' })).status, 200);
    const missing = await post('login', { email: 'missing@company.com', password: 'wrong' });
    const wrong = await post('login', { email: account.email, password: 'wrong' });
    assert.equal(missing.status, 401); assert.equal(wrong.status, 401); assert.deepEqual(await missing.json(), await wrong.json());
  });
  await t.test('forgot password sends Brevo a secure one-hour link and hides account existence', async () => {
    const known = await post('forgot-password', { email: ' USER@COMPANY.COM ' });
    const unknown = await post('forgot-password', { email: 'missing@company.com' });
    assert.deepEqual(await known.json(), await unknown.json());
    assert.equal(delivered.to[0].email, account.email);
    const link = new URL(delivered.textContent.match(/https:\/\/[^\s]+/)[0]);
    assert.equal(link.origin, process.env.FRONTEND_URL); assert.equal(link.pathname, '/reset-password');
    const token = link.searchParams.get('token'); assert.match(token, /^[a-f0-9]{64}$/);
    assert.equal(account.resetToken, crypto.createHash('sha256').update(token).digest('hex'));
    assert.ok(account.resetTokenExpiry > new Date());
    assert.equal((await post('reset-password', { token, newPassword: 'new-secure-password' })).status, 200);
    assert.equal(sessions.length, 0); assert.equal(account.resetToken, null);
    assert.ok(await bcrypt.compare('new-secure-password', account.password));
    assert.equal((await post('reset-password', { token, newPassword: 'second-password' })).status, 400);
  });
  await t.test('expired links fail and provider rejection clears the unusable token', async () => {
    await post('forgot-password', { email: account.email });
    const token = new URL(delivered.textContent.match(/https:\/\/[^\s]+/)[0]).searchParams.get('token');
    account.resetTokenExpiry = new Date(0);
    assert.equal((await post('reset-password', { token, newPassword: 'new-password' })).status, 400);
    deliveryFails = true;
    assert.equal((await post('forgot-password', { email: account.email })).status, 200);
    assert.equal(account.resetToken, null);
  });
});
