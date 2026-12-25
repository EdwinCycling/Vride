// Review-only source-derived virtual road adapter. Deliberately not registered
// as an indoor route, training device, activity saver, or world-map edge.
import { estimateRideEta } from '../assets/route-eta.mjs';
export const SOURCE_RUNTIME_SCHEMA = 'vride.source-derived-route-runtime.v1';
export const SOURCE_CHUNK_SCHEMA = 'vride.source-derived-route-chunk.v1';
const GATES = Object.freeze({
  roadPhysics: false,
  trainer: false,
  saveRide: false,
  worldConnection: false,
  fullRoute: false
});
const EPS = 1e-8;
const MAX_BYTES = 2 * 1024 * 1024,
  MAX_ROWS = 4096,
  MAX_TOTAL_ROWS = 100000,
  MAX_COVERAGE = 5000,
  MAX_CONCURRENT = 2;
export const SOURCE_RUNTIME_LIMITS = Object.freeze({
  maxChunkBytes: MAX_BYTES,
  maxChunkRows: MAX_ROWS,
  maxTotalRows: MAX_TOTAL_ROWS,
  maxCoverage: MAX_COVERAGE,
  maxConcurrent: MAX_CONCURRENT
});
const idRe = /^[a-z0-9][a-z0-9-]{0,80}$/;
function metreCrs(id) {
  if (typeof id !== 'string') return false;
  const n = Number(id.slice(5));
  return (
    /^EPSG:[1-9][0-9]{3,5}$/.test(id) &&
    ([2154, 28992, 2056].includes(n) || (n >= 32601 && n <= 32660) || (n >= 25828 && n <= 25838))
  );
}
const kinds = new Set(['road-axis', 'terrain', 'road-surface', 'model-surface', 'optical-axis', 'context']);
const qualityKinds = {
  'derived-at-grade': ['terrain'],
  'observed-surface': ['road-surface'],
  'derived-model-surface': ['model-surface'],
  'derived-optical-source': ['optical-axis', 'terrain']
};
const fail = (message) => {
  throw new Error('Source-derived route: ' + message);
};
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const text = (v, max = 500) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const height = (v) => finite(v) && v >= -2000 && v <= 12000;
const coord = (v) => finite(v) && Math.abs(v) < 1e8;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const seam = (a, b) => same(a.slice(0, 4), b.slice(0, 4));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clone = (v) => JSON.parse(JSON.stringify(v));
const freeze = (v) => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    for (const p of Object.values(v)) freeze(p);
    Object.freeze(v);
  }
  return v;
};
function isOffer(v) {
  try {
    return typeof v === 'string' && v.length <= 1500 && new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
}
function rowOkay(row, validKinds) {
  if (
    !Array.isArray(row) ||
    row.length !== 7 ||
    !finite(row[0]) ||
    row[0] < 0 ||
    !coord(row[1]) ||
    !coord(row[2]) ||
    !height(row[3]) ||
    !(row[4] === null || height(row[4])) ||
    !(row[5] === null || height(row[5]))
  )
    return false;
  const quality = Object.hasOwn(qualityKinds, row[6]) ? qualityKinds[row[6]] : null;
  if (!quality || !quality.every((k) => validKinds.has(k)) || !validKinds.has('road-axis')) return false;
  // A terrain-derived or optically adjusted at-grade value cannot manufacture
  // terrain evidence; an observed pavement value requires an actual source Z.
  return !(
    (['derived-at-grade', 'derived-optical-source'].includes(row[6]) && row[5] === null) ||
    (row[6] === 'observed-surface' && row[4] === null)
  );
}
function readySpan(a, b, coverage) {
  return !coverage.some((c) => c.status === 'hold' && Math.max(a, c.fromM) < Math.min(b, c.toM) - EPS);
}
export function validateSourceDerivedRoute(value) {
  if (
    !value ||
    value.schema !== SOURCE_RUNTIME_SCHEMA ||
    value.sourceKind !== 'source-derived-virtual-road' ||
    !idRe.test(value.routeId) ||
    !text(value.name) ||
    !['open', 'closed'].includes(value.topology)
  )
    fail('invalid source-specific manifest');
  if (!Object.keys(GATES).every((k) => value.gates?.[k] === false))
    fail('manifest must keep all ride/release gates closed');
  const L = value.distanceMeters;
  if (!finite(L) || L <= 0 || L > 300000) fail('invalid exact source distance');
  if (
    !Array.isArray(value.directions) ||
    !value.directions.length ||
    value.directions.length > 2 ||
    new Set(value.directions).size !== value.directions.length ||
    value.directions.some((d) => !['forward', 'reverse'].includes(d))
  )
    fail('invalid legal directions');
  if (!value.crs || !metreCrs(value.crs.id) || !coord(value.crs.originEastM) || !coord(value.crs.originNorthM))
    fail('projected metre CRS and local origin required');
  if (!finite(value.maxSampleStepM) || value.maxSampleStepM <= 0 || value.maxSampleStepM > 20)
    fail('sample step bound must be explicit, at most 20m');
  if (!Array.isArray(value.sources) || !value.sources.length || value.sources.length > 32)
    fail('source attribution required');
  const sources = new Map();
  for (const s of value.sources) {
    if (
      !s ||
      !idRe.test(s.id) ||
      sources.has(s.id) ||
      !kinds.has(s.kind) ||
      !text(s.product) ||
      !text(s.license) ||
      !text(s.attribution) ||
      !isOffer(s.sourceOffer)
    )
      fail('invalid or duplicate source attribution');
    sources.set(s.id, s);
  }
  const sourceEvidence = value.sourceEvidence ?? [];
  if (
    !Array.isArray(sourceEvidence) ||
    sourceEvidence.length > 64 ||
    sourceEvidence.some(
      (e) =>
        !e ||
        !text(e.label, 300) ||
        !['original-source', 'source-manifest', 'independent-check'].includes(e.kind) ||
        !/^([a-f0-9]{64})$/.test(e.sha256) ||
        !Array.isArray(e.sourceRefs) ||
        !e.sourceRefs.length ||
        e.sourceRefs.some((id) => !sources.has(id))
    )
  )
    fail('invalid source evidence fingerprint');
  if (!Array.isArray(value.coverage) || !value.coverage.length || value.coverage.length > MAX_COVERAGE)
    fail('coverage required');
  let end = 0,
    previous = null,
    totalRows = 0;
  const ids = new Set(),
    urls = new Set();
  for (const c of value.coverage) {
    if (
      !c ||
      !finite(c.fromM) ||
      c.fromM !== end ||
      !finite(c.toM) ||
      c.toM <= c.fromM ||
      c.toM > L ||
      !['ready', 'hold'].includes(c.status)
    )
      fail('gap, overlap or invalid coverage extent');
    if (c.status === 'hold') {
      if (!text(c.reason) || c.chunk !== undefined) fail('held span must have a reason and no route chunk');
    } else {
      const d = c.chunk;
      if (
        !d ||
        !idRe.test(d.id) ||
        ids.has(d.id) ||
        typeof d.url !== 'string' ||
        !/^[-_a-zA-Z0-9]{1,120}\.json$/.test(d.url) ||
        urls.has(d.url) ||
        !Number.isInteger(d.byteLength) ||
        d.byteLength <= 0 ||
        d.byteLength > MAX_BYTES ||
        !/^([a-f0-9]{64})$/.test(d.sha256) ||
        !Number.isInteger(d.sampleCount) ||
        d.sampleCount < 2 ||
        d.sampleCount > MAX_ROWS ||
        !Array.isArray(d.sourceRefs) ||
        !d.sourceRefs.length ||
        new Set(d.sourceRefs).size !== d.sourceRefs.length ||
        d.sourceRefs.some((id) => !sources.has(id))
      )
        fail('invalid bounded chunk descriptor');
      const refs = new Set(d.sourceRefs.map((id) => sources.get(id).kind));
      if (!rowOkay(d.first, refs) || !rowOkay(d.last, refs) || d.first[0] !== c.fromM || d.last[0] !== c.toM)
        fail('chunk anchors do not match exact station extent');
      if (previous?.status === 'ready' && !seam(previous.chunk.last, d.first))
        fail('non-identical route geometry at chunk seam');
      if ((totalRows += d.sampleCount) > MAX_TOTAL_ROWS) fail('profile sample budget exceeded');
      ids.add(d.id);
      urls.add(d.url);
    }
    end = c.toM;
    previous = c;
  }
  if (end !== L) fail('coverage does not reach original route end');
  if (
    value.topology === 'closed' &&
    value.coverage.every((c) => c.status === 'ready') &&
    !same(value.coverage[0].chunk.first.slice(1, 4), value.coverage.at(-1).chunk.last.slice(1, 4))
  )
    fail('closed route does not close on the identical source point');
  const climbs = value.climbs ?? [];
  if (!Array.isArray(climbs) || climbs.length > 250) fail('invalid climb intervals');
  const climbIds = new Set();
  for (const c of climbs) {
    if (
      !c ||
      !idRe.test(c.id) ||
      climbIds.has(c.id) ||
      !text(c.name) ||
      !value.directions.includes(c.direction) ||
      !finite(c.fromM) ||
      !finite(c.toM) ||
      c.fromM < 0 ||
      c.toM <= c.fromM ||
      c.toM > L ||
      !(c.category === null || text(c.category, 40))
    )
      fail('invalid exact climb interval');
    climbIds.add(c.id);
  }
  for (const direction of value.directions) {
    const sorted = climbs.filter((c) => c.direction === direction).sort((a, b) => a.fromM - b.fromM);
    for (let i = 1; i < sorted.length; i++)
      if (sorted[i].fromM < sorted[i - 1].toM) fail('overlapping directional climbs');
  }
  return freeze(
    clone({
      schema: SOURCE_RUNTIME_SCHEMA,
      routeId: value.routeId,
      name: value.name,
      sourceKind: value.sourceKind,
      topology: value.topology,
      directions: value.directions,
      distanceMeters: L,
      crs: { id: value.crs.id, originEastM: value.crs.originEastM, originNorthM: value.crs.originNorthM },
      maxSampleStepM: value.maxSampleStepM,
      sources: value.sources.map(({ id, kind, product, license, attribution, sourceOffer }) => ({
        id,
        kind,
        product,
        license,
        attribution,
        sourceOffer
      })),
      sourceEvidence: sourceEvidence.map(({ label, kind, sha256, sourceRefs }) => ({
        label,
        kind,
        sha256,
        sourceRefs
      })),
      coverage: value.coverage.map((c) =>
        c.status === 'hold'
          ? { status: 'hold', fromM: c.fromM, toM: c.toM, reason: c.reason }
          : {
              status: 'ready',
              fromM: c.fromM,
              toM: c.toM,
              chunk: (({ id, url, byteLength, sha256, sampleCount, first, last, sourceRefs }) => ({
                id,
                url,
                byteLength,
                sha256,
                sampleCount,
                first,
                last,
                sourceRefs
              }))(c.chunk)
            }
      ),
      climbs: climbs.map(({ id, name, fromM, toM, direction, category }) => ({
        id,
        name,
        fromM,
        toM,
        direction,
        category
      })),
      gates: GATES
    })
  );
}
async function boundedBody(response, expected) {
  if (!response?.ok || !response.body?.getReader) fail('unavailable source chunk');
  const reader = response.body.getReader(),
    out = new Uint8Array(expected);
  let pos = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array) || pos + value.byteLength > expected) {
        await reader.cancel();
        fail('chunk exceeds declared bytes');
      }
      out.set(value, pos);
      pos += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (pos !== expected) fail('chunk length mismatch');
  return out;
}
function validateRows(data, c, manifest) {
  const d = c.chunk,
    refs = new Set(d.sourceRefs.map((id) => manifest.sources.find((s) => s.id === id).kind));
  if (
    !data ||
    data.schema !== SOURCE_CHUNK_SCHEMA ||
    data.routeId !== manifest.routeId ||
    data.id !== d.id ||
    data.fromM !== c.fromM ||
    data.toM !== c.toM ||
    !Array.isArray(data.samples) ||
    data.samples.length !== d.sampleCount
  )
    fail('chunk identity or sample count mismatch');
  const rows = data.samples;
  if (
    !Array.isArray(rows[0]) ||
    !Array.isArray(rows.at(-1)) ||
    !same(rows[0], d.first) ||
    !same(rows.at(-1), d.last)
  )
    fail('chunk anchor mismatch');
  for (let i = 0; i < rows.length; i++) {
    const b = rows[i];
    if (!rowOkay(b, refs)) fail('unproven/null derived road or source evidence');
    if (!i) continue;
    const a = rows[i - 1],
      dm = b[0] - a[0],
      horizontal = Math.hypot(b[1] - a[1], b[2] - a[2]),
      grade = Math.abs(b[3] - a[3]) / dm;
    // Station stays canonical metres; no rescale or grade clamp. Reject implausible
    // gaps, teleports, extreme grade or crude jumps and require a new source HOLD.
    if (!(
      dm > 0 &&
      dm <= manifest.maxSampleStepM + 0.000001 &&
      horizontal >= dm * 0.65 - 0.015 &&
      horizontal <= dm * 1.15 + 0.015 &&
      grade <= 0.5
    ))
      fail('unsupported station/geometry/grade discontinuity');
  }
  return freeze(rows);
}
function findSpan(coverage, s, direction) {
  let lo = 0,
    hi = coverage.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (coverage[mid].toM < s - EPS) lo = mid + 1;
    else hi = mid;
  }
  const index = lo,
    c = coverage[index],
    next = coverage[index + 1];
  // A verified endpoint can be sampled at a HOLD boundary, but never crossed.
  if (next && Math.abs(c.toM - s) <= EPS) {
    if (c.status === 'hold' && next.status === 'ready') return next;
    if (next.status === 'hold' && c.status === 'ready') return c;
    if (direction === 'forward') return next;
  }
  return c;
}
export function createSourceDerivedRuntime({
  manifest: input,
  baseUrl,
  fetcher = globalThis.fetch,
  cacheChunks = 3
} = {}) {
  const manifest = validateSourceDerivedRoute(input),
    L = manifest.distanceMeters;
  let base;
  try {
    base = new URL(baseUrl);
  } catch {
    fail('explicit same-origin chunk directory required');
  }
  if (
    !['https:', 'http:'].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !base.pathname.endsWith('/') ||
    (base.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) ||
    (globalThis.location?.origin && globalThis.location.origin !== base.origin)
  )
    fail('invalid same-origin chunk directory');
  if (typeof fetcher !== 'function' || !Number.isInteger(cacheChunks) || cacheChunks < 1 || cacheChunks > 4)
    fail('invalid loader/cache bound');
  const cache = new Map(),
    pending = new Map();
  let disposed = false;
  const requireDirection = (d) => {
    if (!manifest.directions.includes(d)) fail('direction unsupported by source topology');
  };
  const station = (p, d) => {
    requireDirection(d);
    if (!finite(p) || p < 0 || p > L) fail('invalid route station');
    return d === 'forward' ? p : L - p;
  };
  const progress = (s, d) => (d === 'forward' ? s : L - s);
  async function load(c) {
    if (disposed) fail('runtime disposed');
    if (c.status !== 'ready') fail('held span cannot load a road');
    const d = c.chunk;
    if (cache.has(d.id)) {
      const v = cache.get(d.id);
      cache.delete(d.id);
      cache.set(d.id, v);
      return v;
    }
    if (pending.has(d.id)) return pending.get(d.id).promise;
    if (pending.size >= MAX_CONCURRENT) fail('source chunk loader busy');
    const controller = new AbortController();
    const promise = (async () => {
      const url = new URL(d.url, base),
        response = await fetcher(url, {
          credentials: 'same-origin',
          cache: 'no-cache',
          redirect: 'error',
          signal: controller.signal
        });
      if (response.url && new URL(response.url).origin !== base.origin) fail('cross-origin response rejected');
      const bytes = await boundedBody(response, d.byteLength);
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
        b.toString(16).padStart(2, '0')
      ).join('');
      if (hash !== d.sha256) fail('chunk SHA-256 mismatch');
      let data;
      try {
        data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        fail('invalid chunk JSON');
      }
      const rows = validateRows(data, c, manifest);
      if (disposed) fail('runtime disposed');
      cache.set(d.id, rows);
      while (cache.size > cacheChunks) cache.delete(cache.keys().next().value);
      return rows;
    })();
    pending.set(d.id, { promise, controller });
    try {
      return await promise;
    } finally {
      pending.delete(d.id);
    }
  }
  function pose(rows, c, p, sourceStation, d) {
    let s = clamp(sourceStation, c.fromM, c.toM),
      lo = 0,
      hi = rows.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rows[mid][0] <= s) lo = mid;
      else hi = mid;
    }
    const a = rows[lo],
      b = rows[hi];
    if (Math.abs(s - a[0]) <= EPS) s = a[0];
    else if (Math.abs(s - b[0]) <= EPS) s = b[0];
    const t = (s - a[0]) / (b[0] - a[0]),
      mix = (i) => a[i] + (b[i] - a[i]) * t;
    const east = mix(1),
      north = mix(2),
      y = mix(3),
      dx = b[1] - a[1],
      dy = b[3] - a[3],
      dz = -(b[2] - a[2]),
      norm = Math.hypot(dx, dy, dz),
      sign = d === 'forward' ? 1 : -1;
    const exact = s === a[0] ? a : s === b[0] ? b : null;
    return {
      progressMeters: p,
      sourceStationM: s,
      x: east - manifest.crs.originEastM,
      y,
      z: manifest.crs.originNorthM - north,
      tx: (sign * dx) / norm,
      ty: (sign * dy) / norm,
      tz: (sign * dz) / norm,
      eastM: east,
      northM: north,
      derivedVirtualRoadZM: y,
      // Raw measurements exist only at exact source sample stations: do not
      // fabricate an interpolated observation at a rendered intermediate point.
      sourceRoadZM: exact?.[4] ?? null,
      rawTerrainZM: exact?.[5] ?? null,
      quality: exact?.[6] ?? 'interpolated-virtual-profile',
      provenance: { chunkId: c.chunk.id, sourceRefs: [...c.chunk.sourceRefs], left: [...a], right: [...b] }
    };
  }
  function locate(p, d) {
    if (disposed) fail('runtime disposed');
    const s = station(p, d);
    return { s, c: findSpan(manifest.coverage, s, d) };
  }
  async function sampleAt(p, d = 'forward') {
    const { s, c } = locate(p, d);
    return c?.status === 'ready' ? pose(await load(c), c, p, s, d) : null;
  }
  // The eventual engine's synchronous hot path must never initiate network I/O,
  // interpolate over a HOLD, or use stale geometry when the next chunk is absent.
  function sampleLoadedAt(p, d = 'forward') {
    const { s, c } = locate(p, d),
      rows = c?.status === 'ready' ? cache.get(c.chunk.id) : null;
    return rows ? pose(rows, c, p, s, d) : null;
  }
  function gradeBounds(p, d, windowM) {
    station(p, d);
    if (!finite(windowM) || windowM <= 0 || windowM > 100) fail('invalid grade window');
    const a = clamp(p - windowM / 2, 0, L),
      b = clamp(p + windowM / 2, 0, L);
    return b > a &&
      readySpan(Math.min(station(a, d), station(b, d)), Math.max(station(a, d), station(b, d)), manifest.coverage)
      ? [a, b]
      : null;
  }
  const grade = (a, b, q, r) => (q && r ? +(((r.y - q.y) * 100) / (b - a)).toFixed(9) : null);
  async function gradeAt(p, d = 'forward', windowM = 10) {
    const bounds = gradeBounds(p, d, windowM);
    if (!bounds) return null;
    const [a, b] = bounds;
    return grade(a, b, await sampleAt(a, d), await sampleAt(b, d));
  }
  function gradeLoadedAt(p, d = 'forward', windowM = 10) {
    const bounds = gradeBounds(p, d, windowM);
    if (!bounds) return null;
    const [a, b] = bounds;
    return grade(a, b, sampleLoadedAt(a, d), sampleLoadedAt(b, d));
  }
  async function prefetch(p, d = 'forward', { lookAheadM = 256 } = {}) {
    if (!finite(lookAheadM) || lookAheadM < 0 || lookAheadM > 1024) fail('invalid prefetch bound');
    const { s, c } = locate(p, d);
    if (c?.status !== 'ready') return { chunks: [], blocked: true };
    const target = station(Math.min(L, p + lookAheadM), d),
      ordered = d === 'forward' ? manifest.coverage : [...manifest.coverage].reverse(),
      index = ordered.indexOf(c),
      take = [c];
    for (let i = index + 1; i < ordered.length && take.length < Math.min(MAX_CONCURRENT, cacheChunks); i++) {
      const next = ordered[i],
        enters = d === 'forward' ? next.fromM < target + EPS : next.toM > target - EPS;
      if (!enters || next.status !== 'ready') break;
      take.push(next);
    }
    for (const item of take) await load(item);
    return { chunks: take.map((item) => item.chunk.id), blocked: false };
  }
  function directionalClimbs(d) {
    requireDirection(d);
    return manifest.climbs
      .filter((c) => c.direction === d && readySpan(c.fromM, c.toM, manifest.coverage))
      .map((c) => ({
        ...c,
        startProgressM: d === 'forward' ? c.fromM : L - c.toM,
        endProgressM: d === 'forward' ? c.toM : L - c.fromM
      }))
      .sort((a, b) => a.startProgressM - b.startProgressM);
  }
  function allowedAdvance(from, to, d) {
    if (to < from) fail('cannot advance backward in directed itinerary');
    const s = station(from, d);
    station(to, d);
    const ordered = d === 'forward' ? manifest.coverage : [...manifest.coverage].reverse();
    let boundary = to,
      blocked = null;
    for (const c of ordered) {
      if (c.status !== 'hold') continue;
      const a = progress(d === 'forward' ? c.fromM : c.toM, d),
        b = progress(d === 'forward' ? c.toM : c.fromM, d);
      if (Math.max(from, a) < Math.min(to, b) - EPS || (from >= a - EPS && from < b - EPS && to > from + EPS)) {
        boundary = Math.max(from, a);
        blocked = { fromM: c.fromM, toM: c.toM, reason: c.reason };
        break;
      }
    }
    return { target: boundary, blocked, sourceFromM: s, sourceToM: station(boundary, d) };
  }
  async function verifyAdvance(from, to, d) {
    if (to < from) fail('cannot advance backward in directed itinerary');
    const a = Math.min(station(from, d), station(to, d)),
      b = Math.max(station(from, d), station(to, d));
    if (a === b) return;
    for (const c of manifest.coverage) {
      if (Math.max(a, c.fromM) >= Math.min(b, c.toM) - EPS) continue;
      if (c.status !== 'ready') fail('cannot cross held source interval');
      await load(c);
    }
  }
  async function verifyCoverage({ targetPowerW, riderMassKg, surface = 'road' } = {}) {
    if (disposed) fail('runtime disposed');
    const holds = manifest.coverage
      .filter((c) => c.status === 'hold')
      .map((c) => ({ fromM: c.fromM, toM: c.toM, reason: c.reason }));
    const complete = !holds.length,
      profile = complete ? [] : null,
      mapParts = [];
    let coveredMeters = 0,
      ascent = 0,
      descent = 0,
      maxGrade = 0,
      maxGradeChangePctPerM = 0,
      maxHeadingChangeDegPerM = 0,
      previous = null,
      priorStep = null,
      part = [];
    for (const c of manifest.coverage) {
      if (c.status === 'hold') {
        if (part.length) mapParts.push(part);
        part = [];
        previous = null;
        priorStep = null;
        continue;
      }
      const rows = await load(c);
      coveredMeters += c.toM - c.fromM;
      for (const row of rows) {
        if (previous && row[0] === previous[0]) {
          if (!seam(previous, row)) fail('loaded seam mismatch');
          continue;
        }
        if (previous) {
          const dh = row[3] - previous[3],
            dm = row[0] - previous[0],
            g = (dh / dm) * 100,
            heading = Math.atan2(row[2] - previous[2], row[1] - previous[1]);
          ascent += Math.max(0, dh);
          descent += Math.max(0, -dh);
          maxGrade = Math.max(maxGrade, Math.abs(g));
          if (priorStep) {
            const spacing = (dm + priorStep.dm) / 2,
              turn = Math.atan2(Math.sin(heading - priorStep.heading), Math.cos(heading - priorStep.heading));
            maxGradeChangePctPerM = Math.max(maxGradeChangePctPerM, Math.abs(g - priorStep.g) / spacing);
            maxHeadingChangeDegPerM = Math.max(
              maxHeadingChangeDegPerM,
              (Math.abs(turn) * 180) / Math.PI / spacing
            );
          }
          priorStep = { dm, g, heading };
        }
        part.push([row[0], row[1] - manifest.crs.originEastM, manifest.crs.originNorthM - row[2]]);
        profile?.push([row[0], row[3]]);
        previous = row;
      }
    }
    if (part.length) mapParts.push(part);
    const forward =
        complete && manifest.directions.includes('forward')
          ? { ascentMeters: ascent, descentMeters: descent, maxGrade }
          : null,
      reverse =
        complete && manifest.directions.includes('reverse')
          ? { ascentMeters: descent, descentMeters: ascent, maxGrade }
          : null;
    const eta = complete
      ? {
          forward: forward
            ? estimateRideEta({
                profile,
                distanceMeters: L,
                direction: 'forward',
                targetPowerW,
                riderMassKg,
                surface
              })
            : null,
          reverse: reverse
            ? estimateRideEta({
                profile,
                distanceMeters: L,
                direction: 'reverse',
                targetPowerW,
                riderMassKg,
                surface
              })
            : null,
          kind: 'source-derived virtual route model, not measured finish time'
        }
      : null;
    return freeze({
      routeId: manifest.routeId,
      distanceMeters: L,
      complete,
      coveredMeters,
      holds,
      profile,
      mapParts,
      forward,
      reverse,
      eta,
      sourceEvidenceStatus: manifest.sourceEvidence.length ? 'fingerprints-provided' : 'fingerprints-pending',
      continuityDiagnostic: {
        maxGradeChangePctPerM,
        maxHeadingChangeDegPerM,
        scope: complete ? 'complete-source-derived-profile' : 'supported-windows-only'
      },
      gates: GATES,
      reviewOnly: true
    });
  }
  return Object.freeze({
    manifest,
    gates: GATES,
    station,
    sampleAt,
    sampleLoadedAt,
    gradeAt,
    gradeLoadedAt,
    prefetch,
    directionalClimbs,
    allowedAdvance,
    verifyAdvance,
    verifyCoverage,
    cacheStats: () => ({
      residentChunks: cache.size,
      inFlightChunks: pending.size,
      maxResidentChunks: cacheChunks,
      maxConcurrent: MAX_CONCURRENT,
      maxChunkBytes: MAX_BYTES
    }),
    dispose() {
      disposed = true;
      for (const p of pending.values()) p.controller.abort();
      cache.clear();
    }
  });
}
export function createSourceDerivedSession(runtime, { direction = 'forward', startProgressM = 0 } = {}) {
  const L = runtime.manifest.distanceMeters;
  runtime.station(startProgressM, direction);
  let progressMeters = startProgressM,
    blocked = null,
    busy = false;
  const climbs = runtime.directionalClimbs(direction),
    timings = new Map(),
    completedClimbs = [];
  function active() {
    const c = climbs.find((c) => progressMeters >= c.startProgressM && progressMeters < c.endProgressM);
    if (!c) return null;
    const t = timings.get(c.id);
    return {
      ...c,
      progressPct: ((progressMeters - c.startProgressM) / (c.endProgressM - c.startProgressM)) * 100,
      elapsedSeconds: t?.known && !t.partial ? t.elapsed : null,
      partial: t?.partial ?? progressMeters > c.startProgressM
    };
  }
  const getState = () => ({
    progressMeters,
    sourceStationM: runtime.station(progressMeters, direction),
    distanceMeters: L,
    direction,
    finished: progressMeters === L,
    blocked: blocked ? { ...blocked } : null,
    climb: active(),
    completedClimbs: completedClimbs.map((c) => ({ ...c })),
    gates: GATES,
    reviewOnly: true
  });
  async function advance(requestedMeters, { elapsedSeconds = null } = {}) {
    if (busy) fail('concurrent ride advance');
    if (
      !finite(requestedMeters) ||
      requestedMeters < 0 ||
      !(elapsedSeconds === null || (finite(elapsedSeconds) && elapsedSeconds >= 0))
    )
      fail('invalid simulated ride step');
    busy = true;
    try {
      const before = progressMeters,
        wanted = Math.min(L, before + requestedMeters),
        move = runtime.allowedAdvance(before, wanted, direction);
      await runtime.verifyAdvance(before, move.target, direction);
      const delta = move.target - before;
      for (const c of climbs) {
        const from = Math.max(before, c.startProgressM),
          to = Math.min(move.target, c.endProgressM);
        if (!(to > from)) continue;
        let t = timings.get(c.id);
        if (!t) {
          t = { elapsed: 0, known: true, partial: before > c.startProgressM };
          timings.set(c.id, t);
        }
        if (elapsedSeconds === null) t.known = false;
        else t.elapsed += requestedMeters > 0 ? (elapsedSeconds * (to - from)) / requestedMeters : 0;
        if (to === c.endProgressM)
          completedClimbs.push({
            id: c.id,
            name: c.name,
            elapsedSeconds: t.known && !t.partial ? t.elapsed : null,
            partial: t.partial,
            category: c.category
          });
      }
      progressMeters = move.target;
      blocked = move.blocked;
      return { ...getState(), advancedMeters: delta };
    } finally {
      busy = false;
    }
  }
  return Object.freeze({ getState, advance });
}
