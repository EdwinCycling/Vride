import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  validateSourceDerivedRoute,
  createSourceDerivedRuntime,
  createSourceDerivedSession
} from './source-derived-route-runtime.mjs';
const falseGates = {
  roadPhysics: false,
  trainer: false,
  saveRide: false,
  worldConnection: false,
  fullRoute: false
};
const mk = (m, h) => [m, 1000 + m, 2000, h, 100 + h, 99 + h, 'derived-at-grade'];
function fixture({ hold = false, badSeam = false } = {}) {
  const rows = [
    [mk(0, 0), mk(5, 1), mk(10, 2)],
    [mk(10, badSeam ? 3 : 2), mk(15, 3), mk(20, 4)],
    [mk(20, 4), mk(25, 3), mk(30, 2)]
  ];
  const assets = new Map();
  const coverage = rows.map((samples, i) => {
    const fromM = samples[0][0],
      toM = samples.at(-1)[0];
    if (hold && i === 1) return { status: 'hold', fromM, toM, reason: 'Synthetic unsupported bridge' };
    const id = 'chunk-' + i,
      url = id + '.json',
      body = JSON.stringify({
        schema: 'vride.source-derived-route-chunk.v1',
        routeId: 'fixture',
        id,
        fromM,
        toM,
        samples
      });
    assets.set(url, body);
    return {
      status: 'ready',
      fromM,
      toM,
      chunk: {
        id,
        url,
        byteLength: Buffer.byteLength(body),
        sha256: createHash('sha256').update(body).digest('hex'),
        sampleCount: samples.length,
        first: samples[0],
        last: samples.at(-1),
        sourceRefs: ['axis', 'terrain']
      }
    };
  });
  const manifest = {
    schema: 'vride.source-derived-route-runtime.v1',
    routeId: 'fixture',
    name: 'Synthetic fixture only',
    sourceKind: 'source-derived-virtual-road',
    topology: 'open',
    directions: ['forward', 'reverse'],
    distanceMeters: 30,
    crs: { id: 'EPSG:2154', originEastM: 1000, originNorthM: 2000 },
    maxSampleStepM: 5,
    sources: [
      {
        id: 'axis',
        kind: 'road-axis',
        product: 'Synthetic test axis',
        license: 'Test fixture',
        attribution: 'No source geography',
        sourceOffer: 'https://example.invalid/fixture'
      },
      {
        id: 'terrain',
        kind: 'terrain',
        product: 'Synthetic test ground',
        license: 'Test fixture',
        attribution: 'No source geography',
        sourceOffer: 'https://example.invalid/fixture'
      }
    ],
    coverage,
    climbs: [
      { id: 'a', name: 'Synthetic climb', fromM: 0, toM: 20, direction: 'forward', category: null },
      { id: 'b', name: 'Synthetic reverse climb', fromM: 20, toM: 30, direction: 'reverse', category: null }
    ],
    gates: { ...falseGates }
  };
  const calls = [];
  const fetcher = async (url) => {
    const key = new URL(url).pathname.split('/').at(-1);
    calls.push(key);
    return assets.has(key) ? new Response(assets.get(key)) : new Response('', { status: 404 });
  };
  return { manifest, assets, calls, fetcher, baseUrl: 'https://example.invalid/review/' };
}
test('strict manifest fails closed on preview schema, gate elevation, false seams and missing source coverage', () => {
  const f = fixture();
  assert.equal(validateSourceDerivedRoute(f.manifest).distanceMeters, 30);
  for (const patch of [
    { schema: 'vride.route-beta-preview.v1' },
    { gates: { ...falseGates, trainer: true } },
    { coverage: f.manifest.coverage.slice(1) },
    { sources: [] },
    { directions: ['reverse', 'forward', 'forward'] }
  ])
    assert.throws(() => validateSourceDerivedRoute({ ...f.manifest, ...patch }));
  assert.throws(() => validateSourceDerivedRoute(fixture({ badSeam: true }).manifest));
});
test('bounded lazy runtime samples exactly the same geometry in F/R, retains raw/source evidence, exact grade sign', async () => {
  const f = fixture(),
    runtime = createSourceDerivedRuntime(f);
  assert.equal(f.calls.length, 0);
  const a = await runtime.sampleAt(7.5, 'forward'),
    b = await runtime.sampleAt(22.5, 'reverse');
  assert.equal(f.calls.length, 1);
  assert.deepEqual([a.x, a.y, a.z, a.sourceStationM], [b.x, b.y, b.z, b.sourceStationM]);
  assert.equal(a.ty, -b.ty);
  assert.equal(a.derivedVirtualRoadZM, 1.5);
  assert.equal(a.sourceRoadZM, null);
  assert.equal(a.rawTerrainZM, null);
  assert.equal(a.provenance.sourceRefs[0], 'axis');
  assert.equal((await runtime.sampleAt(5)).sourceRoadZM, 101);
  assert.equal(await runtime.gradeAt(7.5, 'forward', 5), 20);
  assert.equal(await runtime.gradeAt(22.5, 'reverse', 5), -20);
  await runtime.sampleAt(15);
  await runtime.sampleAt(25);
  assert.ok(runtime.cacheStats().residentChunks <= 3);
  assert.equal(runtime.gates.trainer, false);
});
test('hold spans never synthesize grade, ride movement or ETA, and endpoint samples remain available', async () => {
  const f = fixture({ hold: true }),
    runtime = createSourceDerivedRuntime(f);
  assert.equal(await runtime.sampleAt(15), null);
  assert.ok(await runtime.sampleAt(10));
  assert.equal(await runtime.gradeAt(9, 'forward', 10), null);
  const audit = await runtime.verifyCoverage();
  assert.equal(audit.complete, false);
  assert.equal(audit.profile, null);
  assert.equal(audit.eta, null);
  assert.equal(audit.gates.trainer, false);
  assert.equal(audit.coveredMeters, 20);
  const session = createSourceDerivedSession(runtime, { direction: 'forward' });
  assert.equal((await session.advance(25, { elapsedSeconds: 25 })).progressMeters, 10);
  assert.equal(session.getState().blocked.reason, 'Synthetic unsupported bridge');
  assert.equal((await session.advance(3, { elapsedSeconds: 3 })).progressMeters, 10);
  const reverse = createSourceDerivedSession(runtime, { direction: 'reverse' });
  assert.equal((await reverse.advance(25, { elapsedSeconds: 25 })).progressMeters, 10);
  assert.equal(reverse.getState().sourceStationM, 20);
});
test('complete verified route builds exact F/R stats and source-derived ETA without trainer/save activation', async () => {
  const f = fixture(),
    runtime = createSourceDerivedRuntime(f);
  const audit = await runtime.verifyCoverage();
  assert.equal(audit.complete, true);
  assert.equal(audit.distanceMeters, 30);
  assert.equal(audit.forward.ascentMeters, 4);
  assert.equal(audit.reverse.ascentMeters, 2);
  assert.equal(audit.forward.descentMeters, 2);
  assert.equal(audit.profile.length, 7);
  assert.equal(audit.eta.forward.distanceMeters, 30);
  assert.equal(audit.gates.fullRoute, false);
  assert.equal(audit.gates.trainer, false);
  const session = createSourceDerivedSession(runtime, { direction: 'forward' });
  await session.advance(10, { elapsedSeconds: 10 });
  assert.equal(session.getState().climb.progressPct, 50);
  assert.equal(session.getState().climb.elapsedSeconds, 10);
  await session.advance(15, { elapsedSeconds: 15 });
  assert.equal(session.getState().completedClimbs[0].elapsedSeconds, 20);
  await session.advance(20, { elapsedSeconds: 10 });
  assert.equal(session.getState().finished, true);
  assert.equal(session.getState().progressMeters, 30);
});
test('chunk hash/size/structure errors fail closed, no progress through unchecked chunks; dispose prevents stale cache', async () => {
  const f = fixture(),
    runtime = createSourceDerivedRuntime(f);
  f.assets.set('chunk-1.json', f.assets.get('chunk-1.json').replace('derived-at-grade', 'derived-at-gradeX'));
  const session = createSourceDerivedSession(runtime, { direction: 'forward' });
  await assert.rejects(session.advance(25, { elapsedSeconds: 25 }));
  assert.equal(session.getState().progressMeters, 0);
  const g = fixture(),
    t = createSourceDerivedRuntime(g);
  t.dispose();
  await assert.rejects(t.sampleAt(3));
  assert.equal(t.cacheStats().residentChunks, 0);
});

test('hot-path sample/grade never fetch, prefetch is bounded and HOLD-aware', async () => {
  const f = fixture(),
    runtime = createSourceDerivedRuntime(f);
  assert.equal(runtime.sampleLoadedAt(5), null);
  assert.equal(runtime.gradeLoadedAt(5), null);
  assert.equal(f.calls.length, 0);
  const pre = await runtime.prefetch(8, 'forward', { lookAheadM: 9 });
  assert.deepEqual(pre.chunks, ['chunk-0', 'chunk-1']);
  assert.equal(f.calls.length, 2);
  assert.equal(runtime.sampleLoadedAt(10).y, 2);
  assert.equal(runtime.gradeLoadedAt(10, 'forward', 10), 20);
  assert.equal(f.calls.length, 2);
  const one = createSourceDerivedRuntime({ ...f, cacheChunks: 1 });
  await one.prefetch(8);
  assert.equal(one.cacheStats().residentChunks, 1);
  assert.ok(one.sampleLoadedAt(8));
  const g = fixture({ hold: true }),
    h = createSourceDerivedRuntime(g);
  assert.deepEqual(await h.prefetch(15), { chunks: [], blocked: true });
  assert.equal(g.calls.length, 0);
  assert.deepEqual((await h.prefetch(8)).chunks, ['chunk-0']);
  assert.equal(await h.gradeAt(9), null);
});
test('untrusted metadata cannot select HTTP/foreign asset, unsafe CRS, malformed source quality or forward-only reverse', async () => {
  const f = fixture();
  assert.throws(() => validateSourceDerivedRoute({ ...f.manifest, crs: { ...f.manifest.crs, id: 'EPSG:4269' } }));
  assert.throws(() => createSourceDerivedRuntime({ ...f, baseUrl: 'http://example.invalid/' }));
  assert.throws(() =>
    validateSourceDerivedRoute({
      ...f.manifest,
      sourceEvidence: [{ label: 'made up', kind: 'original-source', sha256: 'bad', sourceRefs: ['axis'] }]
    })
  );
  const only = createSourceDerivedRuntime({
    ...f,
    manifest: {
      ...f.manifest,
      directions: ['forward'],
      climbs: f.manifest.climbs.filter((c) => c.direction === 'forward')
    }
  });
  await assert.rejects(only.sampleAt(5, 'reverse'));
  const broken = fixture();
  const c = broken.manifest.coverage[0].chunk;
  const body = broken.assets.get(c.url).replace('derived-at-grade', 'derived-at-gradX');
  broken.assets.set(c.url, body);
  await assert.rejects(createSourceDerivedRuntime(broken).sampleAt(5), /SHA-256/);
  const malformed = fixture();
  const d = malformed.manifest.coverage[0].chunk,
    obj = JSON.parse(malformed.assets.get(d.url));
  obj.samples[1][1] += 100;
  const bytes = JSON.stringify(obj);
  d.byteLength = Buffer.byteLength(bytes);
  d.sha256 = createHash('sha256').update(bytes).digest('hex');
  malformed.assets.set(d.url, bytes);
  await assert.rejects(createSourceDerivedRuntime(malformed).sampleAt(5), /discontinuity/);
});
test('bounded loader de-duplicates and disposal prevents stale async cache insertion', async () => {
  const f = fixture();
  let calls = 0,
    release;
  const wait = new Promise((r) => (release = r));
  const runtime = createSourceDerivedRuntime({
    ...f,
    fetcher: async (url) => {
      calls++;
      await wait;
      return new Response(f.assets.get(url.pathname.split('/').at(-1)));
    }
  });
  const a = runtime.sampleAt(5),
    b = runtime.sampleAt(7);
  assert.equal(calls, 1);
  runtime.dispose();
  release();
  await assert.rejects(a, /disposed/);
  await assert.rejects(b, /disposed/);
  assert.equal(runtime.cacheStats().residentChunks, 0);
});
import { packageSourceDerivedWindows, convertGlandonReviewProfile } from './source-derived-runtime-packager.mjs';
import { readFile } from 'node:fs/promises';
test('local generic packager keeps original row arrays, shares only actual endpoint and never manufactures a held interval', async () => {
  const f = fixture(),
    rows = [mk(0, 0), mk(5, 1), mk(10, 2), mk(15, 3), mk(20, 4)],
    before = JSON.stringify(rows),
    p = packageSourceDerivedWindows({
      ...f.manifest,
      windows: [{ fromM: 0, toM: 20, samples: rows, sourceRefs: ['axis', 'terrain'] }],
      holds: [{ fromM: 20, toM: 30, reason: 'Synthetic break' }],
      chunkSpanM: 10
    });
  assert.equal(JSON.stringify(rows), before);
  assert.equal(p.assets.size, 2);
  assert.deepEqual(p.manifest.coverage[0].chunk.last, p.manifest.coverage[1].chunk.first);
  assert.equal(p.manifest.coverage[2].status, 'hold');
  assert.throws(
    () =>
      packageSourceDerivedWindows({
        ...f.manifest,
        windows: [{ fromM: 0, toM: 20, samples: rows, sourceRefs: ['axis', 'terrain'] }],
        holds: [],
        chunkSpanM: 10
      }),
    /coverage/
  );
});
test(
  'actual independent Glandon review file, if explicitly supplied locally, preserves source coverage and direction',
  { skip: !process.env.VRIDE_SOURCE_PROFILE_ACTUAL },
  async () => {
    const input = JSON.parse(await readFile(process.env.VRIDE_SOURCE_PROFILE_ACTUAL, 'utf8')),
      p = convertGlandonReviewProfile(input),
      runtime = createSourceDerivedRuntime({
        manifest: p.manifest,
        baseUrl: 'https://example.invalid/local-review/',
        fetcher: async (url) => new Response(p.assets.get(url.pathname.split('/').at(-1)))
      }),
      a = await runtime.verifyCoverage();
    assert.equal(a.distanceMeters, input.routeLengthM);
    assert.equal(a.coveredMeters, input.summary.derivedAtGradeMeters ?? input.summary.acceptedMeters);
    assert.equal(a.complete, false);
    assert.equal(a.eta, null);
    assert.equal(a.sourceEvidenceStatus, 'fingerprints-provided');
    assert.ok(runtime.cacheStats().residentChunks <= 3);
    for (const w of input.roadWindows) {
      const row = w.samples[Math.floor(w.samples.length / 2)],
        q = await runtime.sampleAt(row.stationM, 'forward'),
        r = await runtime.sampleAt(input.routeLengthM - row.stationM, 'reverse');
      assert.equal(q.derivedVirtualRoadZM, row.derivedVirtualRoadZM);
      assert.equal(q.sourceRoadZM, row.sourceRoadZM);
      assert.equal(q.rawTerrainZM, row.rawTerrainZM);
      assert.ok(Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z) < 1e-8);
      const fg = await runtime.gradeAt(row.stationM),
        rg = await runtime.gradeAt(input.routeLengthM - row.stationM, 'reverse');
      if (fg !== null) assert.equal(fg, -rg);
    }
    assert.equal(a.holds.length, input.holds.length);
    for (const h of input.holds) {
      for (const direction of ['forward', 'reverse']) {
        const start = direction === 'forward' ? h.fromM : a.distanceMeters - h.toM;
        const end = direction === 'forward' ? h.toM : a.distanceMeters - h.fromM;
        const step = runtime.allowedAdvance(Math.max(0, start - 0.1), end, direction);
        assert.equal(step.target, start);
        assert.equal(step.blocked.fromM, h.fromM);
        assert.equal(await runtime.sampleAt((start + end) / 2, direction), null);
        assert.equal(await runtime.gradeAt((start + end) / 2, direction), null);
        await assert.rejects(runtime.verifyAdvance(start, end, direction), /held source interval/);
      }
    }
    const firstHold = a.holds[0],
      session = createSourceDerivedSession(runtime, { direction: 'forward' });
    assert.equal((await session.advance(a.distanceMeters, { elapsedSeconds: 1 })).progressMeters, firstHold.fromM);
    assert.ok(session.getState().blocked);
    assert.equal(session.getState().gates.trainer, false);
  }
);
