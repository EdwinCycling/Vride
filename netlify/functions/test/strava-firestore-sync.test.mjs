// End-to-end Strava sync against the real Firestore adapter (createStore) over an
// in-memory Firestore: OAuth, server-side tokens, owner isolation, dedupe,
// tombstones, checkpoints, 429, revoked access, calendar and analysis.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../strava.mjs';
import { createStravaHandler } from '../strava/core.mjs';
import { planApiRide, SYNC_CONSENT } from '../strava/sync.mjs';
import { createFakeFirestore } from './helpers/fake-firestore.mjs';
import { buildSummaryIndex, calendarSeries, aggregateSummaries, summaryTotals } from '../../../assets/analytics-summary.mjs';

const T0 = Date.UTC(2026, 11, 24, 11);
const config = { clientId: '777', clientSecret: 'server-secret', callbackUrl: 'https://ride.example/api/strava/callback',
  appOrigin: 'https://ride.example' };
const identities = { 'tok-A': 'ownerA', 'tok-B': 'ownerB' };
const verifyIdToken = async token => { if (!identities[token]) throw Error('bad'); return { uid: identities[token], firebase: { sign_in_provider: 'password' } }; };
const activity = (id, start, extra = {}) => ({ id, athlete: { id: extra.athlete ?? 42 }, sport_type: 'Ride', start_date: start,
  distance: 30000, moving_time: 3600, elapsed_time: 4000, total_elevation_gain: 150, name: 'Rit ' + id, has_heartrate: false,
  start_latlng: [52, 4], map: { summary_polyline: 'secret-route' }, ...extra });

function stravaServer() {
  const server = { activities: [], calls: [], tokenCalls: 0, deauthorized: [], next429: false, revoked: false, athlete: 42, refreshStatus: 200 };
  server.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    server.calls.push(url);
    if (url.pathname === '/oauth/token') {
      server.tokenCalls++;
      const body = JSON.parse(init.body);
      if (body.grant_type === 'refresh_token' && server.refreshStatus !== 200) return Response.json({ message: 'Bad Request' }, { status: server.refreshStatus });
      return Response.json({ access_token: 'access-' + server.tokenCalls, refresh_token: 'refresh-' + server.tokenCalls,
        expires_at: Math.floor(T0 / 1000) + 21600, athlete: { id: server.athlete, firstname: 'Edwin', lastname: 'D' } });
    }
    if (url.pathname === '/oauth/deauthorize') { server.deauthorized.push(new URLSearchParams(init.body).get('access_token')); return Response.json({}); }
    if (url.pathname === '/api/v3/athlete/activities') {
      if (server.revoked) return Response.json({ message: 'Authorization Error' }, { status: 401 });
      if (server.next429) { server.next429 = false; return new Response('{}', { status: 429, headers: { 'X-ReadRateLimit-Limit': '100,1000', 'X-ReadRateLimit-Usage': '101,300' } }); }
      const before = Number(url.searchParams.get('before')), after = url.searchParams.has('after') ? Number(url.searchParams.get('after')) : -Infinity;
      const page = Number(url.searchParams.get('page')), per = Number(url.searchParams.get('per_page'));
      const rows = server.activities.filter(a => { const s = Date.parse(a.start_date) / 1000; return s < before && s > after; })
        .sort((a, b) => Date.parse(b.start_date) - Date.parse(a.start_date)).slice((page - 1) * per, page * per);
      const text = '[' + rows.map(r => JSON.stringify(r).replace(/"id":"(\d+)"/, '"id":$1')).join(',') + ']';
      return new Response(text, { status: 200, headers: { 'X-ReadRateLimit-Limit': '100,1000', 'X-ReadRateLimit-Usage': '5,50' } });
    }
    return new Response('not found', { status: 404 });
  };
  return server;
}

function setup() {
  const db = createFakeFirestore(), strava = stravaServer();
  let clock = T0;
  const handler = createStravaHandler({ verifyIdToken, store: createStore(db), config, fetchImpl: strava.fetch, now: () => clock });
  const api = async (path, token, { method = 'GET', body } = {}) => {
    const res = await handler(new Request('https://ride.example' + path, { method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), Origin: 'https://ride.example' },
      ...(body ? { body: JSON.stringify(body) } : {}) }));
    const text = await res.text();
    return { status: res.status, text, json: text ? JSON.parse(text) : null };
  };
  async function connect(token) {
    const start = await api('/api/strava/start-sync', token, { method: 'POST', body: { consentVersion: SYNC_CONSENT } });
    assert.equal(start.status, 200, start.text);
    const auth = new URL(start.json.url);
    assert.equal(auth.searchParams.get('scope'), 'read,activity:write,activity:read_all');
    const state = auth.searchParams.get('state');
    const cb = await api('/api/strava/callback?state=' + state + '&code=c0de&scope=read,activity:write,activity:read_all');
    assert.equal(cb.status, 303);
    const done = await api('/api/strava/complete', token, { method: 'POST', body: { state } });
    assert.equal(done.status, 200, done.text);
    return done.json;
  }
  const sync = (token, body) => api('/api/strava/sync-page', token, { method: 'POST', body });
  const archive = uid => [...db.docs].filter(([p]) => p.startsWith('users/' + uid + '/rideArchive/') && p.split('/').length === 4);
  return { db, strava, api, connect, sync, archive, setClock: v => { clock = v; } };
}

test('OAuth keeps tokens server-side; status and sync responses never expose them', async () => {
  const s = setup();
  const done = await s.connect('tok-A');
  assert.deepEqual(done, { connected: true, syncEnabled: true });
  const conn = s.db.docs.get('stravaConnections/ownerA');
  assert.equal(conn.accessToken, 'access-1'); assert.equal(conn.syncConsentVersion, SYNC_CONSENT);
  const status = await s.api('/api/strava/status', 'tok-A');
  assert.equal(status.json.syncEnabled, true); assert.equal(status.json.syncAvailable, true);
  s.strava.activities.push(activity('101', '2026-12-01T08:00:00Z'));
  const page = await s.sync('tok-A', { mode: 'full' });
  for (const text of [done && JSON.stringify(done), status.text, page.text])
    for (const secret of ['access-1', 'refresh-1', 'server-secret', 'secret-route']) assert(!text.includes(secret), secret);
  // Code is consumed; the state cannot be replayed.
  assert.equal([...s.db.docs].filter(([p, v]) => p.startsWith('stravaOAuthStates/') && v.callbackCode).length, 0);
  // Firestore rules keep every Strava server collection closed to browsers.
  const rules = readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8');
  for (const c of ['stravaOAuthStates', 'stravaConnections', 'stravaUploads', 'stravaSyncProgress'])
    assert.match(rules, new RegExp('match /' + c + '/\\{document=\\*\\*\\} \\{ allow read, write: if false; \\}'), c);
});

test('sync is available by default when Strava is configured; unconfigured Strava stores nothing', async () => {
  const s = setup();
  assert.equal((await s.api('/api/strava/status', 'tok-A')).json.syncAvailable, true);
  const db = createFakeFirestore();
  const handler = createStravaHandler({ verifyIdToken, store: createStore(db), config: { ...config, clientSecret: '' }, fetchImpl: stravaServer().fetch, now: () => T0 });
  for (const path of ['/api/strava/start-sync', '/api/strava/sync-page'])
    assert.equal((await handler(new Request('https://ride.example' + path, { method: 'POST', headers: { Authorization: 'Bearer tok-A' }, body: '{}' }))).status, 503);
  assert.equal(db.docs.size, 0);
});

test('full sync stores owner rides once; repeat, export duplicates, tombstones and vRide rides are untouched', async () => {
  const s = setup();
  await s.connect('tok-A');
  // Existing vRide data in the owner archive and other collections.
  const exportDoc = { schemaVersion: 1, source: 'user-supplied-strava-bulk-export', externalId: '102', rideType: 'outdoor', calendarYear: 2025,
    startEpochMs: Date.parse('2025-03-01T09:00:00Z'), summaryJson: JSON.stringify({ id: 'strava-export-102', source: 'strava-export', startedAt: '2025-03-01T09:00:00.000Z', distanceMeters: 30000, movingSeconds: 3600 }),
    sampleCount: 0, chunkCount: 0, payloadHash: 'a'.repeat(64), migrationId: '' };
  s.db.docs.set('users/ownerA/rideArchive/strava-export-102', exportDoc);
  s.db.docs.set('users/ownerA/rideArchiveDeleted/strava-export-103', { schemaVersion: 1 });
  s.db.docs.set('users/ownerA/appState/rides', { value: '[{"id":"ride-1766570000000","source":"vride"}]' });
  s.strava.activities.push(
    activity('101', '2026-12-01T08:00:00Z'), activity('102', '2025-03-01T09:00:00Z'), activity('103', '2024-07-01T09:00:00Z'),
    activity('104', '2023-05-05T09:00:00Z', { sport_type: 'Run' }), activity('105', '2022-02-02T09:00:00Z', { athlete: 99 }),
    activity('106', '2021-06-06T09:00:00Z', { external_id: 'vride-ownerA-ride-1' }),
    activity('9007199254740993', '2020-01-15T09:00:00Z'));
  const before = new Map(s.db.docs);
  const first = await s.sync('tok-A', { mode: 'full' });
  assert.equal(first.status, 200, first.text);
  assert.equal(first.json.added, 2); assert.equal(first.json.existing, 1); assert.equal(first.json.deleted, 1); assert.equal(first.json.done, true);
  const ids = s.archive('ownerA').map(([p]) => p.split('/')[3]).sort();
  assert.deepEqual(ids, ['strava-export-101', 'strava-export-102', 'strava-export-9007199254740993']);
  assert.deepEqual(s.db.docs.get('users/ownerA/rideArchive/strava-export-102'), exportDoc, 'own export never overwritten');
  assert(!s.db.docs.has('users/ownerA/rideArchive/strava-export-103'), 'deleted ride stays deleted');
  assert(s.db.docs.has('users/ownerA/rideArchiveDeleted/strava-export-103'));
  for (const [path, value] of before) assert.deepEqual(s.db.docs.get(path), value, 'unchanged ' + path);
  const stored = s.db.docs.get('users/ownerA/rideArchive/strava-export-101');
  assert.deepEqual(Object.keys(stored).sort(), ['calendarYear', 'chunkCount', 'createdAt', 'externalId', 'migrationId', 'payloadHash', 'rideType', 'sampleCount', 'schemaVersion', 'source', 'startEpochMs', 'summaryJson'].sort());
  assert.equal(stored.source, 'strava-api'); assert.equal(typeof stored.createdAt.toMillis, 'function');
  assert.equal(JSON.parse(s.db.docs.get('users/ownerA/rideArchive/strava-export-9007199254740993').summaryJson).stravaActivityId, '9007199254740993');
  // Repeat: nothing new, nothing deleted.
  const deletes = () => s.db.log.filter(l => l.kind === 'delete' && l.path.includes('/rideArchive')).length;
  const repeat = await s.sync('tok-A', { mode: 'full' });
  assert.equal(repeat.json.added, 0); assert.equal(repeat.json.existing, 3);
  assert.equal(s.archive('ownerA').length, 3); assert.equal(deletes(), 0);
  // A changed Strava-sourced activity is reconciled in place (no duplicate, no review flag).
  s.strava.activities[0].distance = 45000;
  const changed = await s.sync('tok-A', { mode: 'full' });
  assert.equal(changed.json.updated, 1); assert.equal(changed.json.review, 0);
  assert.equal(JSON.parse(s.db.docs.get('users/ownerA/rideArchive/strava-export-101').summaryJson).distanceMeters, 45000);
  assert.equal(s.archive('ownerA').length, 3);
  assert.deepEqual((await s.api('/api/strava/sync-reviews', 'tok-A')).json.reviews, []);
  const again = await s.sync('tok-A', { mode: 'full' });
  assert.equal(again.json.updated, 0, 'an unchanged ride is not rewritten again');
});

test('owner isolation: another account never sees or writes the first owner\'s rides or tokens', async () => {
  const s = setup();
  await s.connect('tok-A');
  s.strava.activities.push(activity('201', '2026-11-01T08:00:00Z'));
  await s.sync('tok-A', { mode: 'full' });
  // Owner B has not connected: no access to A's connection or checkpoints.
  assert.equal((await s.sync('tok-B', { mode: 'full' })).status, 403);
  assert.equal((await s.api('/api/strava/status', 'tok-B')).json.connected, false);
  assert.deepEqual((await s.api('/api/strava/sync-reviews', 'tok-B')).json.reviews, []);
  // B connects a different Strava athlete; A's activities are rejected by athlete ID.
  s.strava.athlete = 43;
  await s.connect('tok-B');
  const b = await s.sync('tok-B', { mode: 'full' });
  assert.equal(b.json.added, 0);
  assert.equal(s.archive('ownerB').length, 0); assert.equal(s.archive('ownerA').length, 1);
  assert.notEqual(s.db.docs.get('stravaConnections/ownerB').accessToken, s.db.docs.get('stravaConnections/ownerA').accessToken);
  const writes = s.db.log.filter(l => l.kind !== 'delete' && l.path.startsWith('users/'));
  assert(writes.every(l => l.path.startsWith('users/ownerA/')), 'only owner A paths written');
  // Disconnecting B leaves A untouched.
  await s.api('/api/strava/deauthorize', 'tok-B', { method: 'POST' });
  assert(s.db.docs.has('stravaConnections/ownerA')); assert.equal(s.archive('ownerA').length, 1);
  await assert.rejects(createStore(s.db).saveSyncHeaders('../ownerA', [], 1), /Invalid owner|Invalid/);
});

test('year selection and startup check store only new rides of the selected window', async () => {
  const s = setup();
  await s.connect('tok-A');
  s.strava.activities.push(activity('301', '2019-04-01T08:00:00Z'), activity('302', '2019-12-31T22:30:00Z'), activity('303', '2020-01-01T10:00:00Z'), activity('304', '2026-12-10T08:00:00Z'));
  const y = await s.sync('tok-A', { mode: 'year', year: 2019 });
  assert.equal(y.json.added, 2); assert.deepEqual(y.json.years, [2019]); assert.equal(y.json.done, true);
  assert.deepEqual((await s.api('/api/strava/status', 'tok-A')).json.syncCompletedYears, [2019]);
  // First startup check: current year only (no watermark from a full scan yet... the 2019 scan set it).
  const startup = await s.sync('tok-A', { mode: 'incremental' });
  assert.equal(startup.json.added, 2, startup.text); // 2020 and 2026 rides after the 2019 watermark
  const again = await s.sync('tok-A', { mode: 'incremental' });
  assert.equal(again.json.added, 0);
  s.strava.activities.push(activity('305', '2026-12-23T17:00:00Z'));
  const fresh = await s.sync('tok-A', { mode: 'incremental' });
  assert.equal(fresh.json.added, 1);
  const lastUrl = s.strava.calls.filter(u => u.pathname.endsWith('/activities')).at(-1);
  assert.equal(lastUrl.searchParams.get('after'), String(Math.floor((Date.parse('2026-12-10T08:00:00Z') - 14 * 86400000) / 1000)));
  assert.equal(s.archive('ownerA').length, 5);
});

test('pagination checkpoints resume and 429 pauses all modes without retrying', async () => {
  const s = setup();
  await s.connect('tok-A');
  for (let i = 0; i < 450; i++) s.strava.activities.push(activity(String(5000 + i), new Date(Date.UTC(2025, 0, 1) + i * 3600000 * 12).toISOString()));
  const p1 = await s.sync('tok-A', { mode: 'full' });
  assert.equal(p1.json.added, 200); assert.equal(p1.json.done, false);
  assert.equal(s.db.docs.get('stravaSyncProgress/ownerA/checkpoints/full').page, 2);
  s.strava.next429 = true;
  const limited = await s.sync('tok-A', { mode: 'full' });
  assert.equal(limited.status, 429); assert(limited.json.retryAt > T0);
  assert.equal(s.db.docs.get('stravaSyncProgress/ownerA/checkpoints/full').page, 2, 'checkpoint kept');
  const callsBefore = s.strava.calls.length;
  for (const body of [{ mode: 'full' }, { mode: 'incremental' }, { mode: 'year', year: 2025 }]) assert.equal((await s.sync('tok-A', body)).status, 429);
  assert.equal(s.strava.calls.length, callsBefore, 'no Strava call during the pause');
  s.setClock(limited.json.retryAt + 1000);
  const p2 = await s.sync('tok-A', { mode: 'full' }), p3 = await s.sync('tok-A', { mode: 'full' });
  assert.equal(p2.json.added, 200); assert.equal(p3.json.added, 50); assert.equal(p3.json.done, true);
  assert(!s.db.docs.has('stravaSyncProgress/ownerA/checkpoints/full'), 'finished checkpoint removed');
  assert.equal(s.archive('ownerA').length, 450);
  assert.equal(s.db.docs.get('stravaSyncProgress/ownerA').firstYear, 2025);
});

test('revoked access: refresh failure or Strava 401 disables sync; deauthorize uses Strava\'s endpoint and keeps rides', async () => {
  const s = setup();
  await s.connect('tok-A');
  s.strava.activities.push(activity('401', '2026-12-01T08:00:00Z'));
  await s.sync('tok-A', { mode: 'full' });
  s.strava.revoked = true;
  const r = await s.sync('tok-A', { mode: 'incremental' });
  assert.equal(r.status, 401); assert.equal(r.json.revoked, true);
  assert.equal(s.db.docs.get('stravaConnections/ownerA').syncConsentVersion, undefined);
  assert.equal((await s.sync('tok-A', { mode: 'incremental' })).status, 403);
  // Expired token whose refresh is rejected counts as revoked too.
  s.strava.revoked = false; await s.connect('tok-A');
  s.db.docs.get('stravaConnections/ownerA').expiresAt = Math.floor(T0 / 1000) - 10; s.strava.refreshStatus = 400;
  const refresh = await s.sync('tok-A', { mode: 'incremental' });
  assert.equal(refresh.status, 401); assert.equal(refresh.json.revoked, true);
  s.strava.refreshStatus = 200; await s.connect('tok-A');
  const out = await s.api('/api/strava/deauthorize', 'tok-A', { method: 'POST' });
  assert.equal(out.status, 200); assert.deepEqual(out.json, { connected: false });
  assert.deepEqual(s.strava.deauthorized, [s.strava.deauthorized[0]]); assert.match(s.strava.deauthorized[0], /^access-/);
  assert(!s.db.docs.has('stravaConnections/ownerA')); assert(!s.db.docs.has('stravaSyncProgress/ownerA'));
  assert.equal(s.archive('ownerA').length, 1, 'synced rides stay in the owner archive');
});

test('stored Strava rides feed calendar and analysis alongside vRide rides; missing sensors stay null', async () => {
  const s = setup();
  await s.connect('tok-A');
  s.strava.activities.push(activity('501', '2026-03-29T00:30:00Z'), activity('502', '2026-03-30T18:00:00Z', { trainer: true, sport_type: 'VirtualRide',
    device_watts: true, average_watts: 205, has_heartrate: true, average_heartrate: 138 }));
  await s.sync('tok-A', { mode: 'year', year: 2026 });
  // Same projection as durable-ride-archive listYear: summaryJson plus empty samples.
  const rows = s.archive('ownerA').map(([, v]) => ({ ...JSON.parse(v.summaryJson), samples: [], archiveDetailCount: v.sampleCount }));
  const native = { id: 'ride-1774900000000', source: 'vride', startedAt: new Date(1774900000000).toISOString(), distanceMeters: 20000, durationSeconds: 1800, elapsedSeconds: 1800, rideType: 'indoor' };
  const index = buildSummaryIndex([...rows, native]);
  assert.equal(index.coverage.accepted, 3); assert.equal(index.coverage.invalid, 0);
  const outdoor = index.rows.find(r => r.id === 'strava-export-501');
  assert.equal(outdoor.day, '2026-03-29'); assert.equal(outdoor.type, 'outdoor'); assert.equal(outdoor.averageHeartRate, null); assert.equal(outdoor.averagePower, null);
  const indoor = index.rows.find(r => r.id === 'strava-export-502');
  assert.equal(indoor.type, 'indoor'); assert.equal(indoor.averagePower, 205); assert.equal(indoor.averageHeartRate, 138);
  const month = calendarSeries(index.rows, { start: '2026-03-01', end: '2026-04-01', period: 'month', splitType: true });
  assert.equal(month.length, 1); assert.equal(month[0].sessions, 3); assert.equal(month[0].byType.outdoor.sessions, 1);
  const days = calendarSeries(index.rows, { start: '2026-03-28', end: '2026-04-01' });
  assert.deepEqual(days.map(d => d.sessions), [0, 1, 2, 0]);
  const totals = summaryTotals(index.rows);
  assert.equal(totals.sensorCoverage.averageHeartRate, 1); assert.equal(totals.sensorMean.averagePower, 205);
  assert.equal(aggregateSummaries(index.rows, { period: 'year' })[0].metrics.distanceMeters, 80000);
});

test('status returns exact server-side archive counts for the home tiles', async () => {
  const s = setup();
  await s.connect('tok-A');
  let status = (await s.api('/api/strava/status', 'tok-A')).json;
  assert.equal(status.stravaRideCount, 0); assert.equal(status.archiveRideCount, 0);
  s.strava.activities.push(activity('201', '2026-11-01T08:00:00Z'), activity('202', '2026-11-02T08:00:00Z'));
  await s.sync('tok-A', { mode: 'year', year: 2026 });
  s.db.docs.set('users/ownerA/rideArchive/strava-export-999', { source: 'user-supplied-strava-bulk-export', calendarYear: 2025 });
  status = (await s.api('/api/strava/status', 'tok-A')).json;
  assert.equal(status.stravaRideCount, 2); assert.equal(status.archiveRideCount, 3);
  assert.equal((await s.api('/api/strava/status', 'tok-B')).json.archiveRideCount, 0);
});
