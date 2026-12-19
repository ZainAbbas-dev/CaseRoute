// Short-lived, memory-only snapshots scoped to the current bearer session.
// No private dashboard data is persisted to disk or shared between accounts.
const snapshots = new Map();
let session;
function currentSession() {
  if (typeof window === 'undefined') return null;
  let token;
  try { token = window.sessionStorage.getItem('token'); } catch { return null; }
  if (token !== session) { snapshots.clear(); session = token; }
  return token;
}
export function readSnapshot(key) {
  if (!currentSession()) return null;
  const entry = snapshots.get(key);
  if (!entry || Date.now() - entry.at > 15000) { snapshots.delete(key); return null; }
  return entry.data;
}
export function writeSnapshot(key, data) {
  if (!currentSession()) return;
  if (snapshots.size >= 30) snapshots.delete(snapshots.keys().next().value);
  snapshots.set(key, { data, at: Date.now() });
}
export function clearSnapshots() { snapshots.clear(); }
