const assert = require('node:assert/strict');
const { test } = require('node:test');
const { authMailConfig, sendAuthMail } = require('../services/auth-mail');

const brevoEnv = {
  AUTH_EMAIL_PROVIDER: 'brevo',
  BREVO_API_KEY: 'fixture-key',
  BREVO_FROM_EMAIL: 'sender@example.test',
  FRONTEND_URL: 'https://case-route.example.test',
};

test('selects Brevo settings independently of Resend', () => {
  const config = authMailConfig(brevoEnv);
  assert.deepEqual(config.invalid, []);
  assert.equal(config.provider, 'brevo');
  assert.equal(config.from, brevoEnv.BREVO_FROM_EMAIL);
  assert.deepEqual(authMailConfig({ ...brevoEnv, BREVO_API_KEY: '' }).invalid, ['BREVO_API_KEY']);
  assert.deepEqual(authMailConfig({ ...brevoEnv, AUTH_EMAIL_PROVIDER: 'typo' }).invalid, ['AUTH_EMAIL_PROVIDER']);
});

test('keeps existing Resend settings as the default', () => {
  const config = authMailConfig({
    RESEND_API_KEY: 'fixture-key',
    RESEND_FROM_EMAIL: 'CaseRoute <sender@example.test>',
    FRONTEND_URL: brevoEnv.FRONTEND_URL,
  });
  assert.equal(config.provider, 'resend');
  assert.deepEqual(config.invalid, []);
});

test('uses the known frontend only on the CaseRoute production Render service', () => {
  const env = { ...brevoEnv, FRONTEND_URL: '', RENDER_EXTERNAL_HOSTNAME: 'caseroute-backend.onrender.com' };
  const config = authMailConfig(env);
  assert.equal(config.origin, 'https://case-route.vercel.app');
  assert.deepEqual(config.invalid, []);
  assert.equal(authMailConfig({ ...env, FRONTEND_URL: 'https://app.example.test' }).origin, 'https://app.example.test');
  assert.deepEqual(authMailConfig({ ...env, RENDER_EXTERNAL_HOSTNAME: 'preview.onrender.com' }).invalid, ['FRONTEND_URL']);
  const productionDefault = authMailConfig({ ...env, AUTH_EMAIL_PROVIDER: '' });
  assert.equal(productionDefault.provider, 'brevo');
  assert.deepEqual(productionDefault.invalid, []);
});

test('sends verification and reset messages using the Brevo API contract', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) });
    return new Response('{"messageId":"fixture"}', { status: 201 });
  });
  const config = authMailConfig(brevoEnv);
  await sendAuthMail(config, { to: 'client@example.test', subject: 'Verify', text: 'Verify link' });
  await sendAuthMail(config, { to: 'client@example.test', subject: 'Reset', html: '<a>Reset link</a>' });
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].headers['api-key'], brevoEnv.BREVO_API_KEY);
  assert.deepEqual(calls[0].body, {
    sender: { name: 'CaseRoute', email: brevoEnv.BREVO_FROM_EMAIL },
    to: [{ email: 'client@example.test' }], subject: 'Verify', textContent: 'Verify link',
  });
  assert.equal(calls[1].body.htmlContent, '<a>Reset link</a>');
});

test('reports Brevo rejection without disclosing provider response details', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{"message":"private provider detail"}', { status: 403 }));
  await assert.rejects(
    sendAuthMail(authMailConfig(brevoEnv), { to: 'client@example.test', subject: 'Verify', text: 'Verify link' }),
    { message: 'Brevo rejected the email request.', statusCode: 403, reason: 'provider_rejected' },
  );
});

test('classifies Brevo account and allowlist errors without exposing specific addresses', async (t) => {
  const examples = [
    ['Transactional email is not activated on your account', 'transactional_account_restricted'],
    ['We detected an unrecognised IP address 192.0.2.1', 'ip_restriction'],
    ['Sender client@example.test is not valid', 'sender_restricted'],
  ];
  const implementation = t.mock.method(globalThis, 'fetch');
  for (const [message, reason] of examples) {
    implementation.mock.mockImplementation(async () => new Response(JSON.stringify({ message }), { status: 403 }));
    await assert.rejects(
      sendAuthMail(authMailConfig(brevoEnv), { to: 'client@example.test', subject: 'Verify', text: 'Verify link' }),
      { message: 'Brevo rejected the email request.', statusCode: 403, reason },
    );
  }
});
