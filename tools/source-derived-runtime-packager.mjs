// Local developer conversion only. No raw source data is written or published.
import { createHash } from 'node:crypto';
import {
  validateSourceDerivedRoute,
  SOURCE_RUNTIME_SCHEMA,
  SOURCE_CHUNK_SCHEMA
} from './source-derived-route-runtime.mjs';
const fail = (message) => {
  throw Error('Source-derived package: ' + message);
};
const GATES = { roadPhysics: false, trainer: false, saveRide: false, worldConnection: false, fullRoute: false };
// Adapters for each independent source map its exact canonical samples to the
// normalized seven-field tuple, then call this. No interpolation/resampling.
export function packageSourceDerivedWindows({
  routeId,
  name,
  topology = 'open',
  directions,
  crs,
  distanceMeters,
  maxSampleStepM,
  sources,
  sourceEvidence = [],
  windows,
  holds,
  climbs = [],
  chunkSpanM = 256
} = {}) {
  if (
    !Array.isArray(windows) ||
    !Array.isArray(holds) ||
    !Number.isFinite(chunkSpanM) ||
    chunkSpanM <= 0 ||
    chunkSpanM > 1024
  )
    fail('explicit supported windows and held intervals required');
  const coverage = [],
    assets = new Map();
  let sequence = 0;
  function put(samples, sourceRefs) {
    if (samples.length < 2) fail('window cannot provide two exact source knots');
    const fromM = samples[0][0],
      toM = samples.at(-1)[0],
      id = `chunk-${String(sequence++).padStart(6, '0')}`,
      url = `${id}.json`,
      body = JSON.stringify({ schema: SOURCE_CHUNK_SCHEMA, routeId, id, fromM, toM, samples });
    const bytes = new TextEncoder().encode(body);
    assets.set(url, bytes);
    coverage.push({
      status: 'ready',
      fromM,
      toM,
      chunk: {
        id,
        url,
        byteLength: bytes.byteLength,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        sampleCount: samples.length,
        first: samples[0],
        last: samples.at(-1),
        sourceRefs: [...sourceRefs]
      }
    });
  }
  for (const w of windows) {
    const rows = w?.samples;
    if (
      !Array.isArray(rows) ||
      rows[0]?.[0] !== w.fromM ||
      rows.at(-1)?.[0] !== w.toM ||
      !Array.isArray(w.sourceRefs)
    )
      fail('window extent/sample/source mismatch');
    // Duplicate only an actual shared endpoint; all original tuples unchanged.
    for (let i = 0; i < rows.length - 1;) {
      let j = i + 1;
      while (j + 1 < rows.length && j - i < 2048 && rows[j + 1][0] - rows[i][0] <= chunkSpanM) j++;
      put(rows.slice(i, j + 1), w.sourceRefs);
      i = j;
    }
  }
  for (const h of holds) coverage.push({ status: 'hold', fromM: h.fromM, toM: h.toM, reason: h.reason });
  coverage.sort((a, b) => a.fromM - b.fromM);
  const manifest = validateSourceDerivedRoute({
    schema: SOURCE_RUNTIME_SCHEMA,
    sourceKind: 'source-derived-virtual-road',
    routeId,
    name,
    topology,
    directions,
    crs,
    distanceMeters,
    maxSampleStepM,
    sources,
    sourceEvidence,
    coverage,
    climbs,
    gates: GATES
  });
  return { manifest, assets };
}
export function convertGlandonReviewProfile(source) {
  if (
    !source ||
    source.schema !== 'vride-source-derived-road-profile-v1' ||
    source.routeId !== 'glandon-north' ||
    source.direction !== 'forward' ||
    source.sourceRoadUnchanged !== true ||
    source.trainerEligible !== false ||
    source.coordinateReference !== 'EPSG:2154' ||
    source.sourceLicense !== 'IGN Licence Ouverte 2.0' ||
    !/^([a-f0-9]{64})$/.test(source.sourceRoadSha256) ||
    !['trainer', 'saveRide', 'worldConnection', 'fullRoute'].every((k) => source.gates?.[k] === false) ||
    !Array.isArray(source.roadWindows) ||
    !Array.isArray(source.holds)
  )
    fail('unrecognized independent Glandon review evidence');
  const L = source.routeLengthM,
    windows = source.roadWindows.map((w) => ({
      fromM: w.fromM,
      toM: w.toM,
      sourceRefs: ['ign-bd-topo', 'ign-lidar-hd'],
      samples: w.samples.map((s) => [
        s.stationM,
        s.x,
        s.y,
        s.derivedVirtualRoadZM,
        s.sourceRoadZM ?? null,
        s.rawTerrainZM ?? null,
        s.quality
      ])
    }));
  const holds = source.holds.map((h) => ({ fromM: h.fromM, toM: h.toM, reason: (h.reasons ?? []).join('; ') }));
  if (source.fromM > 0)
    holds.push({
      fromM: 0,
      toM: source.fromM,
      reason: 'Outside supplied source-derived at-grade review corridor'
    });
  if (source.toM < L)
    holds.push({ fromM: source.toM, toM: L, reason: 'Outside supplied source-derived at-grade review corridor' });
  const first = windows[0]?.samples[0];
  if (!first) fail('no source-derived Glandon sample');
  return packageSourceDerivedWindows({
    routeId: 'glandon-north-derived-review',
    name: 'Glandon north — source-derived virtual road review',
    directions: ['forward', 'reverse'],
    crs: { id: 'EPSG:2154', originEastM: first[1], originNorthM: first[2] },
    distanceMeters: L,
    maxSampleStepM: 1.01,
    windows,
    holds,
    sourceEvidence: [
      {
        label: 'Original selected IGN BD TOPO geometry',
        kind: 'original-source',
        sha256: source.sourceRoadSha256,
        sourceRefs: ['ign-bd-topo']
      },
      ...(source.sourceTerrainManifest
        ? [
            {
              label: 'Canonical embedded original terrain tile manifest JSON',
              kind: 'source-manifest',
              sha256: createHash('sha256').update(JSON.stringify(source.sourceTerrainManifest)).digest('hex'),
              sourceRefs: ['ign-lidar-hd']
            }
          ]
        : []),
      ...(source.independentMeasurementSha256
        ? [
            {
              label: 'Independent measured class2 checkpoint evidence',
              kind: 'independent-check',
              sha256: source.independentMeasurementSha256,
              sourceRefs: ['ign-lidar-hd']
            }
          ]
        : [])
    ],
    sources: [
      {
        id: 'ign-bd-topo',
        kind: 'road-axis',
        product: 'IGN BD TOPO 3.5 selected original road topology and XYZ',
        license: 'Licence Ouverte v2.0',
        attribution: '© IGN, original selected source geometry',
        sourceOffer: 'https://www.data.gouv.fr/datasets/bd-topo-r'
      },
      {
        id: 'ign-lidar-hd',
        kind: 'terrain',
        product: 'IGN LiDAR HD 1m bare-earth terrain; separate derived virtual grade',
        license: 'Licence Ouverte v2.0',
        attribution: '© IGN, derived visual elevation profile by vRide',
        sourceOffer: 'https://geoservices.ign.fr/lidarhd'
      }
    ]
  });
}
