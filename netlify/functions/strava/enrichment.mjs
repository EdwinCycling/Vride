// Durable Strava enrichment in Firestore (server-side, Admin SDK only).
//
// Stored per owner under users/{uid}/stravaEnrichment/{rideId}. Only the compact
// derived result is kept: fingerprint, checked time, unavailable flag, derived
// efforts/climbs/coverage, compact place/weather checkpoints and selected detail
// metadata. Raw streams, GPS coordinates, polylines and tokens are never stored.
// Entries do not expire: they stay valid until the ride fingerprint changes, the
// ride is deleted from the archive, or Strava is disconnected.

import { FieldPath } from "firebase-admin/firestore";

export const ENRICHMENT_SCHEMA = 1;
export const ENRICHMENT_RIDE_ID = /^strava-export-[1-9]\d{0,29}$/;
export const ENRICHMENT_PAGE_SIZE = 250;
export const ENRICHMENT_MAX_SAVE = 40;
export const ENRICHMENT_MAX_ENTRY_CHARS = 60_000;
const FINGERPRINT_MAX = 200;
const FORBIDDEN_KEYS = new Set(['latitude', 'longitude', 'lat', 'lng', 'lon', 'latlng', 'start_latlng', 'end_latlng',
  'streams', 'samples', 'polyline', 'summary_polyline', 'coordinates', 'accessToken', 'refreshToken', 'access_token', 'refresh_token']);

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Deep copy of derived JSON that drops forbidden keys, undefined and non-finite numbers. */
export function stripForbidden(value, depth = 0) {
  if (depth > 8) return null;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (Array.isArray(value)) return value.slice(0, 500).map(v => stripForbidden(v, depth + 1) ?? null);
  if (plain(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k) || v === undefined || typeof v === 'function') continue;
      out[k] = stripForbidden(v, depth + 1);
    }
    return out;
  }
  return null;
}

function containsForbidden(value, depth = 0) {
  if (depth > 10 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(v => containsForbidden(v, depth + 1));
  return Object.entries(value).some(([k, v]) => FORBIDDEN_KEYS.has(k) || containsForbidden(v, depth + 1));
}

/** Validate and normalize one client entry. Returns null when invalid. */
export function normalizeEnrichmentEntry(raw) {
  if (!plain(raw) || !ENRICHMENT_RIDE_ID.test(String(raw.id ?? ''))) return null;
  if (typeof raw.fingerprint !== 'string' || !raw.fingerprint || raw.fingerprint.length > FINGERPRINT_MAX) return null;
  const checkedAt = Number.isFinite(raw.checkedAt) ? raw.checkedAt : Number.isFinite(raw.fetchedAt) ? raw.fetchedAt : null;
  if (!Number.isFinite(checkedAt) || checkedAt <= 0) return null;
  const result = raw.result === undefined || raw.result === null ? null : plain(raw.result) ? stripForbidden(raw.result) : undefined;
  if (result === undefined) return null;
  let checkpoints = null;
  if (raw.checkpoints !== undefined && raw.checkpoints !== null) {
    if (!Array.isArray(raw.checkpoints)) return null;
    checkpoints = raw.checkpoints.slice(0, 3).map(c => plain(c) ? stripForbidden(c) : null);
  }
  const metadata = raw.metadata === undefined || raw.metadata === null ? null : plain(raw.metadata) ? stripForbidden(raw.metadata) : undefined;
  if (metadata === undefined) return null;
  const entry = { schemaVersion: ENRICHMENT_SCHEMA, id: String(raw.id), fingerprint: raw.fingerprint, checkedAt,
    unavailable: raw.unavailable === true, reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 40) : null,
    result, checkpoints, metadata };
  if (JSON.stringify(entry).length > ENRICHMENT_MAX_ENTRY_CHARS) return null;
  return entry;
}

/** Stored document -> client shape. Drops documents that are malformed or contain forbidden data. */
export function storedEnrichmentEntry(id, doc) {
  if (!plain(doc) || !ENRICHMENT_RIDE_ID.test(id) || doc.id !== id) return null;
  if (typeof doc.fingerprint !== 'string' || !Number.isFinite(doc.checkedAt)) return null;
  if (containsForbidden(doc.result) || containsForbidden(doc.checkpoints) || containsForbidden(doc.metadata)) return null;
  return { id, fingerprint: doc.fingerprint, checkedAt: doc.checkedAt, unavailable: doc.unavailable === true,
    reason: typeof doc.reason === 'string' ? doc.reason : null, result: plain(doc.result) ? doc.result : null,
    checkpoints: Array.isArray(doc.checkpoints) ? doc.checkpoints : null, metadata: plain(doc.metadata) ? doc.metadata : null };
}

/** Firestore adapter methods, mixed into the Strava store. */
export function createEnrichmentStore(db, userRef) {
  const col = uid => userRef(uid).collection('stravaEnrichment');
  return {
    async readEnrichment(uid, id) {
      if (!ENRICHMENT_RIDE_ID.test(String(id))) throw Error('Invalid ride ID.');
      const snap = await col(uid).doc(id).get();
      return snap.exists ? storedEnrichmentEntry(id, snap.data()) : null;
    },
    async listEnrichment(uid, { cursor = null, limit = ENRICHMENT_PAGE_SIZE } = {}) {
      const size = Math.max(1, Math.min(ENRICHMENT_PAGE_SIZE, Number.isSafeInteger(limit) ? limit : ENRICHMENT_PAGE_SIZE));
      // A server-side document ID cursor reads only this page (+ one lookahead),
      // not the full collection on every page. Malformed old entries are skipped.
      let query = col(uid).orderBy(FieldPath.documentId());
      if (cursor) query = query.startAfter(cursor);
      const snap = await query.limit(size + 1).get();
      const slice = snap.docs.slice(0, size);
      const entries = slice.map(d => storedEnrichmentEntry(d.id, d.data())).filter(Boolean);
      const nextCursor = snap.docs.length > size ? slice.at(-1).id : null;
      return { entries, nextCursor };
    },
    async saveEnrichment(uid, entries) {
      if (!Array.isArray(entries) || entries.length > ENRICHMENT_MAX_SAVE) throw Error('Enrichment batch too large.');
      const refs = entries.map(e => col(uid).doc(e.id));
      if (!refs.length) return { saved: 0, kept: 0 };
      return db.runTransaction(async tx => {
        const existing = await tx.getAll(...refs);
        let saved = 0, kept = 0;
        entries.forEach((entry, i) => {
          const old = existing[i]?.exists ? existing[i].data() : null;
          // A stale device must not overwrite a newer result for the same ride version,
          // and an older ride version must not replace a newer one written later.
          if (old && Number.isFinite(old.checkedAt) && old.checkedAt > entry.checkedAt) { kept++; return; }
          tx.set(refs[i], entry); saved++;
        });
        return { saved, kept };
      });
    },
    async deleteEnrichment(uid, ids) {
      const valid = [...new Set((Array.isArray(ids) ? ids : []).filter(id => ENRICHMENT_RIDE_ID.test(String(id))))].slice(0, 400);
      if (!valid.length) return 0;
      const batch = db.batch();
      for (const id of valid) batch.delete(col(uid).doc(id));
      await batch.commit();
      return valid.length;
    },
    async clearEnrichment(uid) {
      let removed = 0;
      while (true) {
        const page = await col(uid).limit(450).get();
        if (page.empty) break;
        const batch = db.batch();
        page.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
        removed += page.size;
      }
      return removed;
    }
  };
}
