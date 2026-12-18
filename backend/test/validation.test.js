const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validEmail, normalizeEmail, validName, validPassword } = require('../services/validation');
test('email validation accepts professional addresses and normalizes case and whitespace', () => {
  for (const email of ['name@company.com', 'first.last+legal@sub.company.pk', '  TEAM@COMPANY.COM  ']) assert.equal(validEmail(email), true, email);
  assert.equal(normalizeEmail(' TEAM@COMPANY.COM '), 'team@company.com');
});
test('email validation rejects malformed domains, local parts, oversized and non-string input', () => {
  for (const email of [null, {}, '', 'a@localhost', '.a@example.com', 'a..b@example.com', 'a.@example.com', 'a@-example.com', 'a@example-.com', 'a@a..com', 'a b@example.com', 'a@example.c', 'a@@example.com', 'a'.repeat(65)+'@example.com']) assert.equal(validEmail(email), false, String(email));
});
test('names support international names and reject blank, control characters and markup', () => {
  for (const name of ['سارہ احمد', 'María García', "O’Connor", 'Li']) assert.equal(validName(name), true);
  for (const name of ['', ' ', 'A', '1234', '<script>', 'Name\nSurname', 'x'.repeat(121), null]) assert.equal(validName(name), false);
});
test('password validation enforces bcrypt byte limits without silently truncating unicode', () => {
  for (const password of ['long pass phrase', 'a'.repeat(72), 'é'.repeat(36)]) assert.equal(validPassword(password), true);
  for (const password of [null, 'short', ' '.repeat(10), 'é'.repeat(37), 'a'.repeat(73), 'abcdefgh\0']) assert.equal(validPassword(password), false);
});
