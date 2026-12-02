// Read-only inventory for an explicit import. The caller chooses the source;
// nothing in this module writes to browser storage or to Firebase.
export const MIGRATABLE_KEYS = Object.freeze([
  'vride-settings-v1',
  'vride-world-map-setup',
  'vride-gpx-library-v1',
  'vride-custom-route',
  'icsa-activities-v1',
  'golden-hour-ride-log',
  'icsa-export-preferences',
  'golden-hour-ride-hills',
  'vride-live-sharing-consent-v1',
]);

const MAX_VALUE_BYTES = 8 * 1024 * 1024;
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);

// Only known Vride keys are inspected. In particular, sessions, active rides,
// OAuth tokens, directory handles and unrelated browser data are never exported.
export function listSources(storage) {
  const ids = new Set();
  let legacy = false;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (MIGRATABLE_KEYS.includes(key)) legacy = true;
    const match = /^account:([^:]+):(.+)$/.exec(key || '');
    if (match && validId(match[1]) && MIGRATABLE_KEYS.includes(match[2])) ids.add(match[1]);
  }
  return [...(legacy ? [{ type: 'legacy', id: null }] : []),
    ...[...ids].sort().map(id => ({ type: 'account', id }))];
}

export function inspectSource(storage, source) {
  if (!source || !['legacy', 'account'].includes(source.type) ||
      (source.type === 'account' && !validId(source.id))) {
    throw new TypeError('Choose a valid local account or legacy source.');
  }
  const prefix = source.type === 'account' ? `account:${source.id}:` : '';
  const values = Object.create(null), errors = [];
  for (const key of MIGRATABLE_KEYS) {
    const value = storage.getItem(prefix + key);
    if (value === null) continue;
    if (new TextEncoder().encode(value).byteLength > MAX_VALUE_BYTES) {
      errors.push({ key, reason: 'too-large' });
      continue;
    }
    values[key] = value;
  }
  return { version: 1, source: { type: source.type, id: source.type === 'account' ? source.id : null }, values, errors };
}
