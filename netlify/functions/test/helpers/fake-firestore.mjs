// In-memory stand-in for the firebase-admin Firestore surface used by the
// Strava store. Transactions buffer writes until commit and reject reads
// after writes, like Firestore. Test-only; never bundled (no handler export).
import { FieldPath, FieldValue, Timestamp } from 'firebase-admin/firestore';

const sentinel = (v, kind) => v instanceof FieldValue && v.isEqual(kind === 'delete' ? FieldValue.delete() : FieldValue.serverTimestamp());
function normalize(value) {
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (sentinel(value, 'ts')) return Timestamp.now();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (!sentinel(v, 'delete')) out[k] = normalize(v);
    return out;
  }
  return value;
}

export function createFakeFirestore() {
  const docs = new Map();
  const log = [], queryReads=[];
  const read = path => docs.has(path) ? deepCopy(docs.get(path)) : undefined;
  function deepCopy(v) { if (v instanceof Timestamp) return v; if (Array.isArray(v)) return v.map(deepCopy);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepCopy(x)])); return v; }
  function snapshot(ref) { const data = read(ref.path); return { ref, id: ref.id, exists: data !== undefined, data: () => deepCopy(data) }; }
  function apply(op) {
    const { kind, ref, value, merge } = op;
    log.push({ kind, path: ref.path });
    if (kind === 'delete') { docs.delete(ref.path); return; }
    if (kind === 'create') { if (docs.has(ref.path)) throw Object.assign(Error('ALREADY_EXISTS ' + ref.path), { code: 6 }); docs.set(ref.path, normalize(value)); return; }
    if (kind === 'update') {
      if (!docs.has(ref.path)) throw Object.assign(Error('NOT_FOUND ' + ref.path), { code: 5 });
      const next = { ...docs.get(ref.path) };
      for (const [k, v] of Object.entries(value)) { if (sentinel(v, 'delete')) delete next[k]; else next[k] = normalize(v); }
      docs.set(ref.path, next); return;
    }
    if (kind === 'set') {
      if (merge && docs.has(ref.path)) {
        const next = { ...docs.get(ref.path) };
        for (const [k, v] of Object.entries(value)) { if (sentinel(v, 'delete')) delete next[k]; else next[k] = normalize(v); }
        docs.set(ref.path, next);
      } else docs.set(ref.path, normalize(value));
    }
  }
  function docRef(path) {
    const parts = path.split('/'); if (parts.length % 2) throw Error('Invalid document path ' + path);
    const ref = { path, id: parts.at(-1),
      collection: name => collectionRef(path + '/' + name),
      get: async () => snapshot(ref),
      set: async (value, options = {}) => apply({ kind: 'set', ref, value, merge: !!options.merge }),
      create: async value => apply({ kind: 'create', ref, value }),
      update: async value => apply({ kind: 'update', ref, value }),
      delete: async () => apply({ kind: 'delete', ref }) };
    return ref;
  }
  function query(path, filters = [], max = Infinity, after = null, ordered = false) {
    const q = {
      where: (field, op, value) => { if (op !== '==') throw Error('Only == supported'); return query(path, [...filters, [field, value]], max, after, ordered); },
      orderBy: field => { if (!field?.isEqual(FieldPath.documentId())) throw Error('Only document ID ordering supported'); return query(path, filters, max, after, true); },
      startAfter: id => { if (!ordered) throw Error('Cursor requires document ID ordering'); return query(path, filters, max, id, ordered); },
      limit: n => query(path, filters, n, after, ordered),
      count: () => ({ get: async () => { const s = await q.get(); return { data: () => ({ count: s.size }) }; } }),
      get: async () => {
        const out = [];
        for (const [p, data] of [...docs].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
          const parent = p.slice(0, p.lastIndexOf('/'));
          if (parent !== path || !filters.every(([f, v]) => data[f] === v) || (after!==null && p.slice(p.lastIndexOf('/')+1)<=after)) continue;
          out.push(snapshot(docRef(p))); if (out.length >= max) break;
        }
        queryReads.push({path,count:out.length,limit:max,after});
        return { empty: out.length === 0, size: out.length, docs: out };
      } };
    return q;
  }
  function collectionRef(path) {
    if (path.split('/').length % 2 === 0) throw Error('Invalid collection path ' + path);
    return { path, doc: id => docRef(path + '/' + id), ...query(path) };
  }
  let queue = Promise.resolve();
  const db = {
    docs, log, queryReads,
    collection: name => collectionRef(name),
    doc: path => docRef(path),
    getAll: async (...refs) => refs.map(snapshot),
    batch() { const ops = []; return { delete: ref => ops.push({ kind: 'delete', ref }), set: (ref, value) => ops.push({ kind: 'set', ref, value }),
      commit: async () => ops.forEach(apply) }; },
    runTransaction(fn) {
      // Serialized like a single Firestore client under contention.
      const run = queue.then(async () => {
        const writes = []; let wrote = false;
        const guard = () => { if (wrote) throw Error('Firestore transactions require all reads to be executed before all writes.'); };
        const tx = {
          get: async target => { guard(); return target.where ? target.get() : snapshot(target); },
          getAll: async (...refs) => { guard(); return refs.map(snapshot); },
          set: (ref, value, options = {}) => { wrote = true; writes.push({ kind: 'set', ref, value, merge: !!options.merge }); return tx; },
          create: (ref, value) => { wrote = true; writes.push({ kind: 'create', ref, value }); return tx; },
          update: (ref, value) => { wrote = true; writes.push({ kind: 'update', ref, value }); return tx; },
          delete: ref => { wrote = true; writes.push({ kind: 'delete', ref }); return tx; } };
        const result = await fn(tx);
        const before = new Map(docs);
        try { writes.forEach(apply); } catch (error) { docs.clear(); for (const [k, v] of before) docs.set(k, v); throw error; }
        return result;
      });
      queue = run.catch(() => {});
      return run;
    } };
  return db;
}
