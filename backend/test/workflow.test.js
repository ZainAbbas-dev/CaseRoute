const { test } = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('../db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {} };
const workflow = require('../services/case-workflow');
const communication = require('../services/communication');
const { callView } = require('../services/calls');
const client = { id: 1, role: 'USER' }, lawyer = { id: 2, role: 'LAWYER' }, admin = { id: 3, role: 'ADMIN' };
const base = { id: 1, userId: 1, lawyerId: 2, status: 'ASSIGNED', jurisdiction: 'Lahore', location: 'Lahore', category: 'PROPERTY', opposingParties: [] };
test('case inputs reject invalid IDs, required text, overflow and impossible dates', () => {
  for (const value of [true, [], {}, '', '-1', '1.2', '1e2', 0, 2147483648]) assert.throws(() => workflow.id(value), { status: 400 });
  assert.equal(workflow.id('12'), 12);
  for (const value of ['2026-02-30', 'not-a-date']) assert.throws(() => workflow.date(value), { status: 400 });
  const fields = { title: 'Tenancy dispute', description: 'Rent dispute', jurisdiction: 'Lahore', location: 'Lahore', opposingParties: [' Entity ', 'Entity'] };
  assert.deepEqual(workflow.draftFields(fields).opposingParties, ['Entity']);
  for (const invalid of [{ title: ' ' }, { description: 'x'.repeat(10001) }, { opposingParties: 'invalid' }, { opposingParties: Array(31).fill('Entity') }]) assert.throws(() => workflow.draftFields({ ...fields, ...invalid }), { status: 400 });
});
test('case actions enforce roles and legal lifecycle states', async () => {
  assert.deepEqual(workflow.availableActions(base, client), []);
  assert.deepEqual(workflow.availableActions(base, lawyer), ['start']);
  assert.deepEqual(workflow.availableActions(base, { id: 99, role: 'USER' }), []);
  assert.deepEqual(workflow.availableActions({ ...base, status: 'RESOLVED' }, client), ['close']);
  assert.deepEqual(workflow.availableActions({ ...base, status: 'CLOSED', lawyerId: null }, admin), []);
  await assert.rejects(workflow.transition({}, base, client, 'start'), { status: 409 });
  await assert.rejects(workflow.transition({}, base, lawyer, 'resolve', { reason: 'Done' }), { status: 409 });
  await assert.rejects(workflow.transition({}, { ...base, status: 'IN_PROGRESS' }, lawyer, 'resolve'), { status: 400 });
});
test('resolution records the summary, ends calls and adds an audit event', async () => {
  const writes = [];
  const model = name => ({ create: async args => writes.push([name, args.data]), updateMany: async args => writes.push([name, args.data]) });
  const tx = { caseUpdate: model('update'), callRecord: model('call'), caseHistory: model('history'), case: { update: async args => ({ ...base, ...args.data }) } };
  const record = await workflow.transition(tx, { ...base, status: 'IN_PROGRESS' }, lawyer, 'resolve', { reason: 'Settlement completed' });
  assert.equal(record.status, 'RESOLVED');
  assert.equal(writes.find(([name]) => name === 'update')[1].body, 'Settlement completed');
  assert.equal(writes.find(([name]) => name === 'call')[1].status, 'ENDED');
  assert.equal(writes.find(([name]) => name === 'history')[1].toStatus, 'RESOLVED');
});
test('matchmaking filters jurisdictions and prefers specialization, experience and lower workloads', async () => {
  const make = (id, specialization, experience, workload, jurisdiction = 'Lahore') => ({ id, name: 'Professional', lawyerProfile: { specialization, experience, jurisdiction, location: 'Lahore' }, _count: { lawyerCases: workload } });
  let where;
  const ranked = await workflow.rank(base, { user: { findMany: async args => { where = args.where; return [make(3, 'General', 1, 10), make(2, 'Property', 20, 0), make(4, 'Property', 20, 0, 'Karachi')]; } } });
  assert.deepEqual(ranked.map(item => item.id), [2, 3]); assert.equal(ranked[0].score, 100);
  assert.equal(where.isVerified, true); assert.deepEqual(where.strikes, { lt: 3 });
});
test('conflict checks compare normalized opposing parties against existing engagements', async () => {
  const db = { case: { findMany: async () => [{ user: { name: 'ACME, Ltd.' }, opposingParties: [] }] } };
  assert.equal(await workflow.findPossibleConflict(db, { ...base, opposingParties: ['acme ltd'] }, 2), true);
  assert.equal(await workflow.findPossibleConflict(db, base, 2), false);
});
test('chat scopes protect recipient visibility and closed cases remain read only', () => {
  assert.deepEqual(communication.messageScope(base, 1), {});
  assert.deepEqual(communication.messageScope(base, 2), { OR: [{ senderId: 2 }, { recipientId: 2 }] });
  for (const status of ['RESOLVED', 'CLOSED', 'CANCELLED']) assert.equal(communication.readOnly(status), true);
  assert.equal(communication.readOnly('IN_PROGRESS'), false);
  assert.equal(communication.validId(1.5), false);
  assert.equal(communication.findMemberCase(-1, 1), null);
  assert.equal(communication.room(1, 2), 'case_1_user_2');
});
test('audio call views omit socket identities and internal conversation records', () => {
  const view = callView({ id: 1, callerId: 1, recipientId: 2, status: 'RINGING', callerSocket: 'private', conversationId: 99 });
  assert.equal(view.status, 'RINGING'); assert.equal('callerSocket' in view, false); assert.equal('conversationId' in view, false);
});
test('the Other category records the client\'s area of law and matches lawyers on it', async () => {
  const draft = { ...base, lawyerId: null, status: 'UNDER_ASSESSMENT', details: 'Appeal filed in March.' };
  const tx = { caseHistory: { create: async () => {} }, case: { update: async args => ({ ...draft, ...args.data }) } };
  for (const categoryOther of [undefined, ' ', 'x', 'y'.repeat(61)]) {
    await assert.rejects(workflow.transition(tx, draft, client, 'confirm', { category: 'OTHER', categoryOther }), { status: 400 });
  }
  const confirmed = await workflow.transition(tx, draft, client, 'confirm', { category: 'OTHER', categoryOther: '  Tax \n appeal ' });
  assert.equal(confirmed.category, 'OTHER');
  assert.equal(confirmed.details, 'Area of law: Tax appeal\n\nAppeal filed in March.');
  const named = await workflow.transition(tx, draft, client, 'confirm', { category: 'TAX' });
  assert.equal(named.category, 'TAX'); assert.equal(named.details, 'Appeal filed in March.');
  const make = (id, specialization) => ({ id, name: 'Professional', lawyerProfile: { specialization, experience: 5, jurisdiction: 'Lahore', location: 'Lahore' }, _count: { lawyerCases: 0 } });
  const db = { user: { findMany: async () => [make(5, 'Family law'), make(6, 'Tax and customs law')] } };
  const ranked = await workflow.rank({ ...base, category: 'OTHER', details: confirmed.details }, db);
  assert.equal(ranked[0].id, 6); assert.ok(ranked[0].score > ranked[1].score);
});
