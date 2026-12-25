// Memory-only snapshots of dashboard data, scoped to the current bearer session.
// Pages show a snapshot immediately and refresh it in the background, so moving
// between pages doesn't wait for the network. Nothing is written to disk, and
// signing in as someone else clears every snapshot.
export const SNAPSHOT_MAX_AGE = 10 * 60 * 1000;
const snapshots = new Map();
let session;
function currentSession() {
  if (typeof window === 'undefined') return null;
  let token;
  try { token = window.sessionStorage.getItem('token'); } catch { return null; }
  if (token !== session) { snapshots.clear(); session = token; }
  return token;
}
/** The stored data for `key`, or null when there is none younger than `maxAge`. */
export function readSnapshot(key, maxAge = SNAPSHOT_MAX_AGE) {
  if (!currentSession()) return null;
  const entry = snapshots.get(key);
  if (!entry) return null;
  const age = Date.now() - entry.at;
  if (age > SNAPSHOT_MAX_AGE) { snapshots.delete(key); return null; }
  return age > maxAge ? null : entry.data;
}
export function writeSnapshot(key, data) {
  if (!currentSession()) return;
  snapshots.delete(key);
  if (snapshots.size >= 60) snapshots.delete(snapshots.keys().next().value);
  snapshots.set(key, { data, at: Date.now() });
}
export function clearSnapshots() { snapshots.clear(); }
