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

test('new categories are suggested from their keywords and Other is never suggested', () => {
  const { categories } = require('../services/classification');
  assert.equal(assess({ title: 'Income tax notice from FBR' }).category, 'TAX');
  assert.equal(assess({ description: 'My account was hacked and I face online harassment' }).category, 'CYBER_CRIME');
  assert.equal(assess({ title: 'Bank refused to return my loan documents' }).category, 'BANKING');
  assert.equal(assess({ title: 'Writ petition for fundamental rights' }).category, 'CONSTITUTIONAL');
  assert.ok(categories.includes('OTHER'));
  assert.notEqual(assess({ title: 'Something unusual' }).category, 'OTHER');
});
