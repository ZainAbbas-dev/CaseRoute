import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSnapshot, writeSnapshot, clearSnapshots } from '../src/lib/dashboard-snapshots.mjs';

test('dashboard snapshots isolate sessions, expire and invalidate on live changes', () => {
  let token = 'first';
  globalThis.window = { sessionStorage: { getItem: () => token } };
  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  try {
    writeSnapshot('cases', [{ id: 1 }]);
    assert.deepEqual(readSnapshot('cases'), [{ id: 1 }]);
    token = 'second';
    assert.equal(readSnapshot('cases'), null);
    writeSnapshot('cases', [{ id: 2 }]);
    now += 15001;
    assert.equal(readSnapshot('cases'), null);
    writeSnapshot('cases', [{ id: 2 }]);
    clearSnapshots();
    assert.equal(readSnapshot('cases'), null);
    token = null;
    writeSnapshot('cases', [{ id: 3 }]);
    assert.equal(readSnapshot('cases'), null);
  } finally { Date.now = originalNow; delete globalThis.window; clearSnapshots(); }
});
