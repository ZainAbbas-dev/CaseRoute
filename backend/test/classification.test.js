const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assess } = require('../services/classification');

test('classification respects whole keywords and supports configurable rules', () => {
  assert.equal(assess({ title: 'Tenant lease dispute' }).category, 'PROPERTY');
  assert.equal(assess({ title: 'Released today' }).confidence, 'LOW');
  const config = { CONSUMER: ['repair invoice'] };
  assert.equal(assess({ description: 'A repair invoice for the device' }, 0, config).category, 'CONSUMER');
});

test('urgency uses the supplied date and explicit time-sensitive terms', () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  assert.equal(assess({ importantDate: '2026-12-01' }, now).urgency, 'HIGH');
  assert.equal(assess({ importantDate: '2026-12-20' }, now).urgency, 'MEDIUM');
  assert.equal(assess({ title: 'Emergency hearing' }, now).urgency, 'HIGH');
  assert.equal(assess({ title: 'Routine contract review' }, now).urgency, 'STANDARD');
});
