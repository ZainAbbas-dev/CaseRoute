const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');

const database = process.env.ASSISTANT_TEST_DATABASE_URL;
test('assistant provider, privacy, context, failures, deletion, and quota operate through HTTP', { skip: !database }, async (t) => {
  process.env.DATABASE_URL = database;
  const prisma = require('../db');
  const { createSession } = require('../services/session');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'caseroute-assistant-'));
  const evidence = 'Synthetic tenancy fixture used only for this integration test, with no legal proposition.';
  const sourceFile = path.join(directory, 'sources.json');
  await fs.writeFile(sourceFile, JSON.stringify([{ url: 'https://na.gov.pk/', title: 'Synthetic tenancy fixture', excerpt: evidence, reviewedAt: new Date().toISOString() }]));
  const fixture = express();
  fixture.use(express.json());
  const requests = [];
  fixture.post('/v1/chat/completions', (req, res) => {
    const input = JSON.parse(req.body.messages[1].content);
    requests.push(input);
    if (input.question.includes('timeout')) return setTimeout(() => res.json({}), 1000);
    if (input.question.includes('usage')) return res.status(429).json({ error: { code: 'rate_limit_exceeded', message: 'fixture usage limit' } });
    if (input.question.includes('billing')) return res.status(429).json({ error: { code: 'insufficient_quota', message: 'fixture billing limit' } });
    const quote = input.question.includes('invented') ? 'Invented law must never appear in an answer.' : input.sources[0].excerpt;
    res.json({ choices: [{ message: { content: JSON.stringify({ excerpts: [{ index: 0, quote }], specialty: 'property' }) } }] });
  });
  const provider = fixture.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  Object.assign(process.env, { OPENAI_API_KEY: 'fixture-only', LEGAL_AI_MODEL: 'fixture',
    LEGAL_AI_BASE_URL: 'http://127.0.0.1:' + provider.address().port + '/v1', LEGAL_SOURCES_FILE: sourceFile,
    LEGAL_AI_TIMEOUT_MS: '250' });
  const app = express();
  app.use(express.json());
  app.use('/assistant', require('../routes/assistant'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const users = [];
  const base = 'http://127.0.0.1:' + server.address().port + '/assistant';
  const call = (url, token, method = 'GET', data) => fetch(base + url, { method,
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    ...(data && { body: JSON.stringify(data) }),
  });
  try {
    for (let index = 0; index < 2; index++) {
      users.push(await prisma.user.create({ data: { name: 'Assistant fixture', email: randomUUID() + '@example.test',
        password: 'unused-test-only', emailVerifiedAt: new Date() }, select: { id: true } }));
    }
    const [owner, outsider] = await Promise.all(users.map(({ id }) => createSession(id)));
    const created = await call('', owner, 'POST', { title: 'Fixture' });
    const thread = '/' + (await created.json()).id;
    const messages = thread + '/messages';
    const ask = (question, consent = true) => call(messages, owner, 'POST', { question, consent });
    assert.equal((await call(thread, outsider)).status, 404);
    assert.equal((await call(thread, outsider, 'DELETE')).status, 404);
    assert.equal((await call(messages, outsider, 'POST', { question: 'tenancy', consent: true })).status, 404);
    assert.equal((await ask('tenancy', false)).status, 400);
    process.env.LEGAL_SOURCES_FILE = path.join(directory, 'missing.json');
    const unconfigured = await ask('tenancy');
    assert.equal(unconfigured.status, 503);
    assert.match((await unconfigured.json()).error, /sources are unavailable/);
    process.env.LEGAL_SOURCES_FILE = sourceFile;
    assert.equal(requests.length, 0);
    assert.equal((await (await ask('tenancy')).json()).answer.excerpts[0].quote, evidence);
    assert.deepEqual((await (await ask('tenancy invented')).json()).answer.excerpts, []);
    assert.deepEqual(requests[1].previousQuestions, ['tenancy']);
    assert.deepEqual(Object.keys(requests[1]).sort(), ['previousQuestions', 'question', 'sources']);
    assert.equal((await ask('tenancy timeout')).status, 504);
    const throttled = await ask('tenancy usage');
    assert.equal(throttled.status, 503);
    assert.equal(throttled.headers.get('Retry-After'), '60');
    assert.match((await throttled.json()).error, /temporarily rate-limited/);
    const unsupported = await ask('astronomy');
    assert.deepEqual((await unsupported.json()).answer.excerpts, []);
    assert.equal(requests.length, 4);
    assert.equal((await ask('tenancy')).status, 429);
    await prisma.$executeRaw`UPDATE "AssistantQuota" SET "windowStart" = CURRENT_TIMESTAMP - INTERVAL '2 minutes' WHERE "userId" = ${users[0].id}`;
    const flood = await Promise.all(Array.from({ length: 8 }, () => ask('astronomy')));
    assert.equal(flood.filter((response) => response.status === 201).length, 5);
    assert.equal(flood.filter((response) => response.status === 429).length, 3);
    assert.equal((await call(thread, owner, 'DELETE')).status, 204);
    assert.equal((await call(thread, owner)).status, 404);
    delete process.env.LEGAL_SOURCES_FILE;
    const [bundledSource] = require('../legal-sources/pakistan-constitution.json');
    t.mock.method(Date, 'now', () => Date.parse(bundledSource.reviewedAt) + 86400000);
    await prisma.$executeRaw`UPDATE "AssistantQuota" SET "windowStart" = CURRENT_TIMESTAMP - INTERVAL '2 minutes' WHERE "userId" = ${users[0].id}`;
    const defaultThread = await (await call('', owner, 'POST', { title: 'Bundled source' })).json();
    const defaultAnswer = await call('/' + defaultThread.id + '/messages', owner, 'POST', {
      question: 'What does Article 10A say about civil rights and fair trial?', consent: true,
    });
    assert.equal(defaultAnswer.status, 201);
    const [{ quote, url }] = (await defaultAnswer.json()).answer.excerpts;
    assert.equal(quote, bundledSource.excerpt);
    assert.equal(url, bundledSource.url);
    const outOfQuota = await call('/' + defaultThread.id + '/messages', owner, 'POST', {
      question: 'Article 10A fair trial billing fixture', consent: true,
    });
    assert.equal(outOfQuota.status, 503);
    assert.equal(outOfQuota.headers.get('Retry-After'), null);
    assert.match((await outOfQuota.json()).error, /API quota is exhausted/);
  } finally {
    server.closeAllConnections();
    provider.closeAllConnections();
    server.close();
    provider.close();
    await prisma.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } });
    await prisma.$disconnect();
    await fs.rm(directory, { recursive: true, force: true });
  }
});
