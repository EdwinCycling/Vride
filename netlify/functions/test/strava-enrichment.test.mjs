// Durable Strava enrichment endpoints: GET/POST /api/strava/enrichment over the
// real Firestore adapter (createStore) and an in-memory Firestore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../strava.mjs';
import { createStravaHandler } from '../strava/core.mjs';
import { normalizeEnrichmentEntry } from '../strava/enrichment.mjs';
import { createFakeFirestore } from './helpers/fake-firestore.mjs';

const T0 = Date.UTC(2026, 11, 25, 12);
const config = { clientId: '777', clientSecret: 'server-secret', callbackUrl: 'https://ride.example/api/strava/callback', appOrigin: 'https://ride.example' };
const identities = {
  'tok-A': { uid: 'ownerA', firebase: { sign_in_provider: 'password' } },
  'tok-B': { uid: 'ownerB', firebase: { sign_in_provider: 'password' } },
  'tok-anon': { uid: 'anon1', firebase: { sign_in_provider: 'anonymous' } },
};
const verifyIdToken = async token => { if (!identities[token]) throw Error('bad'); return identities[token]; };

function setup() {
  const db = createFakeFirestore();
  const handler = createStravaHandler({ verifyIdToken, store: createStore(db), config, fetchImpl: async () => new Response('{}', { status: 500 }), now: () => T0 });
  return async (path, token, { method = 'GET', body, origin = 'https://ride.example' } = {}) => {
    const res = await handler(new Request('https://ride.example' + path, { method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...(origin ? { Origin: origin } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) }));
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
}
const entry = (n, extra = {}) => ({ id: 'strava-export-' + n, fingerprint: 'strava-export-' + n + '|2026-12-20T08:00:00.000Z|30000|3600|4000', checkedAt: T0,
  unavailable: false, reason: null,
  result: { id: 'strava-export-' + n, type: 'outdoor', sampleCount: 100, coverage: { power: true }, power: [{ durationSeconds: 300, watts: 250 }],
    distance: [{ distanceMeters: 5000, seconds: 600 }], climbs: [{ distance: 1200, gain: 80, grade: 6.5, start: 100, end: 1300 }] },
  checkpoints: [{ kind: 'start', geoPlace: 'Utrecht', geoCity: 'Utrecht', geoCountry: 'NL', temperatureC: 7, weatherStationId: '260' }],
  metadata: { gearName: 'Racefiets', calories: 800 }, ...extra });
const docsFor = (db, uid) => [...db.docs.keys()].filter(p => p.startsWith('users/' + uid + '/stravaEnrichment/'));

test('enrichment is saved under the owner account and loaded back permanently', async () => {
  const db = createFakeFirestore();
  const handler = createStravaHandler({ verifyIdToken, store: createStore(db), config, now: () => T0 });
  const call = async (path, token, opts = {}) => { const r = await handler(new Request('https://ride.example' + path, { method: opts.method || 'GET',
    headers: { Authorization: 'Bearer ' + token, Origin: 'https://ride.example', 'Content-Type': 'application/json' }, ...(opts.body ? { body: JSON.stringify(opts.body) } : {}) }));
    return { status: r.status, json: await r.json(), headers: r.headers }; };
  const saved = await call('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry(1), entry(2, { unavailable: true, result: null, checkpoints: null })] } });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  assert.equal(saved.json.saved, 2);
  assert.deepEqual(docsFor(db, 'ownerA').sort(), ['users/ownerA/stravaEnrichment/strava-export-1', 'users/ownerA/stravaEnrichment/strava-export-2']);
  const loaded = await call('/api/strava/enrichment', 'tok-A');
  assert.equal(loaded.status, 200);
  assert.equal(loaded.headers.get('Cache-Control'), 'no-store');
  assert.equal(loaded.json.entries.length, 2);
  assert.equal(loaded.json.nextCursor, null);
  const one = loaded.json.entries.find(e => e.id === 'strava-export-1');
  assert.equal(one.result.power[0].watts, 250);
  assert.equal(one.checkpoints[0].geoPlace, 'Utrecht');
  assert.equal(one.metadata.gearName, 'Racefiets');
  assert.equal(loaded.json.entries.find(e => e.id === 'strava-export-2').unavailable, true);
  for (const e of loaded.json.entries) assert.equal('expiresAt' in e, false, 'no expiry is stored or returned');
  const stored = db.docs.get('users/ownerA/stravaEnrichment/strava-export-1');
  assert.equal('expiresAt' in stored, false);
});

test('owner isolation: another account, anonymous users and missing tokens see or write nothing', async () => {
  const api = setup();
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry(1)] } })).status, 200);
  const other = await api('/api/strava/enrichment', 'tok-B');
  assert.equal(other.status, 200); assert.deepEqual(other.json.entries, []);
  // A body cannot name another owner: the uid always comes from the verified token.
  await api('/api/strava/enrichment', 'tok-B', { method: 'POST', body: { uid: 'ownerA', owner: 'ownerA', entries: [entry(5)] } });
  assert.equal((await api('/api/strava/enrichment', 'tok-A')).json.entries.length, 1);
  assert.deepEqual((await api('/api/strava/enrichment', 'tok-B')).json.entries.map(e => e.id), ['strava-export-5']);
  // Deleting through another account does not touch ownerA.
  await api('/api/strava/enrichment', 'tok-B', { method: 'POST', body: { deleted: ['strava-export-1'] } });
  assert.equal((await api('/api/strava/enrichment', 'tok-A')).json.entries.length, 1);
  assert.equal((await api('/api/strava/enrichment', null)).status, 401);
  assert.equal((await api('/api/strava/enrichment', 'bad')).status, 401);
  assert.equal((await api('/api/strava/enrichment', 'tok-anon')).status, 401);
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', origin: 'https://evil.example', body: { entries: [entry(3)] } })).status, 403);
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', origin: null, body: { entries: [entry(3)] } })).status, 403);
});

test('invalid entries, forbidden raw data and oversized batches are rejected or stripped', async () => {
  const api = setup();
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry('x')] } })).status, 400);
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [{ ...entry(1), fingerprint: '' }] } })).status, 400);
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { deleted: ['../ownerB'] } })).status, 400);
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: Array.from({ length: 41 }, (_, i) => entry(i + 1)) } })).status, 413);
  assert.equal((await api('/api/strava/enrichment?cursor=bad/cursor', 'tok-A')).status, 400);
  const dirty = entry(7, { checkpoints: [{ kind: 'start', latitude: 52.1, longitude: 5.1, geoPlace: 'Utrecht' }],
    result: { ...entry(7).result, streams: { latlng: [[52, 5]] }, accessToken: 'secret' } });
  assert.equal((await api('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [dirty] } })).status, 200);
  const got = (await api('/api/strava/enrichment', 'tok-A')).json.entries[0];
  const text = JSON.stringify(got);
  for (const bad of ['latitude', 'longitude', 'streams', 'latlng', 'accessToken', 'secret']) assert.equal(text.includes(bad), false, bad);
  assert.equal(got.checkpoints[0].geoPlace, 'Utrecht');
  assert.equal(normalizeEnrichmentEntry(entry(1)).schemaVersion, 1);
});

test('pagination, stale writes, deletes and disconnect cleanup', async () => {
  const db = createFakeFirestore();
  const store = createStore(db);
  const handler = createStravaHandler({ verifyIdToken, store, config, fetchImpl: async () => Response.json({}), now: () => T0 });
  const call = async (path, token, opts = {}) => { const r = await handler(new Request('https://ride.example' + path, { method: opts.method || 'GET',
    headers: { Authorization: 'Bearer ' + token, Origin: 'https://ride.example', 'Content-Type': 'application/json' }, ...(opts.body ? { body: JSON.stringify(opts.body) } : {}) }));
    return { status: r.status, json: await r.json() }; };
  for (let i = 0; i < 3; i++) await call('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry(10 + i * 3), entry(11 + i * 3), entry(12 + i * 3)] } });
  const ids = []; let cursor = null, pages = 0;
  do { const page = await call('/api/strava/enrichment?limit=4' + (cursor ? '&cursor=' + cursor : ''), 'tok-A');
    ids.push(...page.json.entries.map(e => e.id)); cursor = page.json.nextCursor; pages++; } while (cursor && pages < 10);
  assert.equal(ids.length, 9); assert.equal(new Set(ids).size, 9); assert.equal(pages, 3);

  // An older result from a stale device does not overwrite a newer one.
  const newer = await call('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry(10, { checkedAt: T0 + 5000, fingerprint: 'changed' })] } });
  assert.equal(newer.json.saved, 1);
  const stale = await call('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { entries: [entry(10, { checkedAt: T0 + 1000 })] } });
  assert.equal(stale.json.kept, 1); assert.equal(stale.json.saved, 0);
  assert.equal((await call('/api/strava/enrichment', 'tok-A')).json.entries.find(e => e.id === 'strava-export-10').fingerprint, 'changed');

  const del = await call('/api/strava/enrichment', 'tok-A', { method: 'POST', body: { deleted: ['strava-export-11', 'strava-export-12'] } });
  assert.equal(del.json.deleted, 2);
  assert.equal((await call('/api/strava/enrichment', 'tok-A')).json.entries.length, 7);

  await call('/api/strava/enrichment', 'tok-B', { method: 'POST', body: { entries: [entry(99)] } });
  await db.collection('stravaConnections').doc('ownerA').set({ accessToken: 'a', refreshToken: 'r', expiresAt: T0 / 1000 + 3600, athlete: { id: 42 } });
  assert.equal((await call('/api/strava/disconnect', 'tok-A', { method: 'POST' })).status, 200);
  assert.equal(docsFor(db, 'ownerA').length, 0, 'disconnect removes the derived enrichment');
  assert.equal(docsFor(db, 'ownerB').length, 1, 'other owners are untouched');
});

test('Firestore rules keep the enrichment subcollection server-only (Admin SDK bypasses rules)', () => {
  const rules = readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/\{document=\*\*\} \{ allow read, write: if false; \}/);
  assert.doesNotMatch(rules, /stravaEnrichment/);
});


test('1755 records use bounded Firestore cursor pages, including lookahead only once',async()=>{
 const db=createFakeFirestore();const store=createStore(db);const prefix='users/ownerA/stravaEnrichment/';
 for(let i=1;i<=1755;i++)db.docs.set(prefix+'strava-export-'+i,normalizeEnrichmentEntry(entry(i)));
 db.docs.set('users/ownerB/stravaEnrichment/strava-export-9',normalizeEnrichmentEntry(entry(9)));
 const h=createStravaHandler({verifyIdToken,store,config,now:()=>T0});let cursor=null;const ids=[];
 do{const res=await h(new Request('https://ride.example/api/strava/enrichment'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{headers:{Authorization:'Bearer tok-A'}}));assert.equal(res.status,200);const page=await res.json();ids.push(...page.entries.map(e=>e.id));cursor=page.nextCursor;}while(cursor);
 assert.equal(ids.length,1755);assert.equal(new Set(ids).size,1755);
 const reads=db.queryReads.filter(x=>x.path===prefix.slice(0,-1));assert.equal(reads.length,8);assert.equal(reads.reduce((sum,x)=>sum+x.count,0),1762);assert.ok(reads.every(x=>x.limit===251));
});


test('temporary production guard blocks legacy background read/write and auto detail before Firestore reads, not explicit selected detail',async()=>{
 let dbCalls=0;const store={listEnrichment:async()=>{dbCalls++;return {entries:[]};},saveEnrichment:async()=>{dbCalls++;return {saved:0};},getConnection:async()=>{dbCalls++;return null;}};
 const h=createStravaHandler({verifyIdToken,store,config:{...config,backgroundEnrichmentPaused:true},now:()=>T0});
 const call=(path,method='GET')=>h(new Request('https://ride.example'+path,{method,headers:{Authorization:'Bearer tok-A',Origin:'https://ride.example'},...(method==='POST'?{body:'{}'}:{})}));
 for(const [path,method] of [['/api/strava/enrichment','GET'],['/api/strava/enrichment','POST'],['/api/strava/activities/1?streams=1&places=1&enrichment=1','GET'],['/api/strava/activities/1?streams=1','GET'],['/api/strava/activities/1?places=1','GET'],['/api/strava/activities/1?selected=1','GET'],['/api/strava/activities/1','GET'],['/api/strava/enrichment?rideId=strava-export-1&cursor=x','GET']]){const response=await call(path,method);assert.equal(response.status,503);assert.equal((await response.json()).errorCode,'enrichment-paused');}
 assert.equal(dbCalls,0);const selected=await call('/api/strava/activities/1?streams=1&selected=1&manual=1');assert.equal(selected.status,403);assert.equal(dbCalls,1);
});

test('paused mode permits only an explicit owner-scoped single saved entry read',async()=>{
 const db=createFakeFirestore(),store=createStore(db);
 await store.saveEnrichment('ownerA',[normalizeEnrichmentEntry(entry(1))]);
 await store.saveEnrichment('ownerB',[normalizeEnrichmentEntry(entry(2))]);
 const h=createStravaHandler({verifyIdToken,store,config:{...config,backgroundEnrichmentPaused:true},now:()=>T0});
 const call=(id,token)=>h(new Request('https://ride.example/api/strava/enrichment?rideId='+id,{headers:{Authorization:'Bearer '+token}}));
 const a=await call('strava-export-1','tok-A');assert.equal(a.status,200);assert.equal((await a.json()).entry.id,'strava-export-1');
 const other=await call('strava-export-1','tok-B');assert.equal(other.status,200);assert.equal((await other.json()).entry,null);
 assert.equal((await call('strava-export-2','tok-anon')).status,401);
 assert.equal(db.queryReads.length,0);
});
