export const RIDE_KEY = 'icsa-activities-v1';
export const ACTIVE_KEY = 'icsa-active-ride-v1';
export const RECOVERY_KEY = 'icsa-ride-recovery-v1';

// Only rides created by vRide belong in this list. Imported Strava rides stay in Analyse.
export function isVrideRide(ride) {
  if (!ride || ride.stravaActivityId || (ride.source && ride.source !== 'vride')) return false;
  return /^ride-\d{13}$/.test(String(ride.id || '')) ||
    (ride.legacy === true && String(ride.id || '').startsWith('legacy-'));
}
export function readRideList(storage, key) {
  const raw = storage.getItem(key);
  if (raw === null) return [];
  let rows;
  try { rows = JSON.parse(raw); } catch { throw Error('Ritgegevens zijn onleesbaar. Er is niets overschreven.'); }
  if (!Array.isArray(rows)) throw Error('Ritgegevens zijn onleesbaar. Er is niets overschreven.');
  return rows;
}
export function mergeRideLists(local, incoming) {
  const result = new Map();
  for (const ride of incoming) if (ride?.id) result.set(ride.id, ride);
  for (const ride of local) if (ride?.id) result.set(ride.id, ride);
  return [...result.values()];
}
export function saveRide(storage, ride, extra = []) {
  if (!isVrideRide(ride)) throw Error('Ongeldige vRide-rit.');
  const current = readRideList(storage, RIDE_KEY);
  const merged = mergeRideLists([ride, ...current.filter(r => r?.id !== ride.id)], extra);
  storage.setItem(RIDE_KEY, JSON.stringify(merged));
  return merged;
}
function readRecovery(storage) {
  return readRideList(storage, RECOVERY_KEY).filter(entry => isVrideRide(entry?.ride));
}
function oldCheckpoint(storage) {
  const raw = storage.getItem(ACTIVE_KEY);
  if (!raw) return null;
  try { const ride = JSON.parse(raw); return isVrideRide(ride) ? ride : null; } catch { return null; }
}
export function writeCheckpoint(storage, ride, now = Date.now()) {
  if (!isVrideRide(ride)) return;
  const entries = new Map(readRecovery(storage).map(entry => [entry.ride.id, entry]));
  const old = oldCheckpoint(storage);
  if (old && old.id !== ride.id && !entries.has(old.id)) entries.set(old.id, {ride:old, updatedAt:null});
  entries.set(ride.id, {ride, updatedAt:now});
  storage.setItem(RECOVERY_KEY, JSON.stringify([...entries.values()]));
}
export function readCheckpoints(storage) {
  const entries = new Map(readRecovery(storage).map(entry => [entry.ride.id, entry]));
  const old = oldCheckpoint(storage);
  if (old && !entries.has(old.id)) entries.set(old.id, {ride:old, updatedAt:null});
  return [...entries.values()];
}
export function removeCheckpoint(storage, id) {
  const entries = readRecovery(storage);
  if (entries.some(entry => entry.ride.id === id)) {
    const remaining = entries.filter(entry => entry.ride.id !== id);
    if (remaining.length) storage.setItem(RECOVERY_KEY, JSON.stringify(remaining));
    else storage.removeItem(RECOVERY_KEY);
  }
  if (oldCheckpoint(storage)?.id === id) storage.removeItem(ACTIVE_KEY);
}
export function sortedVrideRides(rows) {
  return rows.filter(isVrideRide).sort((a,b) =>
    (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0) || b.id.localeCompare(a.id));
}
export function canExportTcx(ride) {
  return Number.isFinite(Date.parse(ride?.startedAt)) && Array.isArray(ride?.samples) &&
    ride.samples.some(s => s && s.elapsed != null && Number.isFinite(Number(s.elapsed)) && Number(s.elapsed) >= 0);
}
export function checkpointIsRecent(entry, now = Date.now()) {
  return Number.isFinite(entry?.updatedAt) && now >= entry.updatedAt && now - entry.updatedAt < 20000;
}
