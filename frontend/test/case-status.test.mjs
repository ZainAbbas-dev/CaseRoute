import assert from 'node:assert/strict';
import test from 'node:test';
import { clientNextStep, humanize, routePosition, routeStops, statusLabel, statusTone } from '../src/lib/case-status.mjs';

test('labels and tones cover every workflow status', () => {
  for (const status of ['DRAFT', 'SUBMITTED', 'UNDER_ASSESSMENT', 'AWAITING_ASSIGNMENT', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'CANCELLED']) {
    assert.notEqual(statusLabel(status), status);
    assert.ok(['neutral', 'warning', 'info', 'success'].includes(statusTone(status)));
  }
  assert.equal(statusLabel('AWAITING_ASSIGNMENT'), 'Awaiting assignment');
  assert.equal(humanize('COURT_FILING'), 'Court filing');
});

test('route position marks hold, cancellation and completion', () => {
  assert.deepEqual(routePosition('DRAFT'), { index: 0, state: 'current' });
  assert.equal(routePosition('ON_HOLD').index, routeStops.findIndex((stop) => stop.status === 'IN_PROGRESS'));
  assert.equal(routePosition('ON_HOLD').state, 'hold');
  assert.equal(routePosition('CANCELLED').state, 'cancelled');
  assert.deepEqual(routePosition('CLOSED'), { index: routeStops.length - 1, state: 'complete' });
});

test('client next step follows the workflow', () => {
  assert.equal(clientNextStep({ status: 'DRAFT' }).label, 'Submit your draft');
  assert.equal(clientNextStep({ status: 'IN_PROGRESS' }), null);
  assert.equal(clientNextStep({ status: 'IN_PROGRESS' }, 2).label, 'Reply to your lawyer');
});
