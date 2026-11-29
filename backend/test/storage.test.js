const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LIMIT, validateFile, scan } = require('../services/storage');

test('requires a supported type, matching extension and byte signature', () => {
  const pdf = { originalname: 'contract.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7') };
  assert.equal(validateFile(pdf), true);
  assert.equal(validateFile({ ...pdf, originalname: 'contract.html' }), false);
  assert.equal(validateFile({ ...pdf, buffer: Buffer.from('not a PDF') }), false);
  assert.equal(validateFile({ ...pdf, buffer: Buffer.alloc(LIMIT + 1) }), false);
});

test('fails closed without an antivirus scanner', async () => {
  const old = process.env.CLAMAV_HOST;
  delete process.env.CLAMAV_HOST;
  try { assert.equal(await scan(Buffer.from('fixture')), 'QUARANTINED'); }
  finally { if (old !== undefined) process.env.CLAMAV_HOST = old; }
});
