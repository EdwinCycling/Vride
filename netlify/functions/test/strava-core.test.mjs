import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createVirtualTraceRecorder,mappedTcxFromRide,SAHARA_VIRTUAL_ROUTE } from '../../../assets/strava-sahara.js';
import { createStravaHandler, STATE_TTL_MS, validTcx } from '../strava/core.mjs';

const config = { clientId: '12345', clientSecret: 'test-secret',
  callbackUrl: 'https://ride.example/api/strava/callback', appOrigin: 'https://ride.example' };
const tcx = '<?xml version="1.0" encoding="UTF-8"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>2027-01-01T10:00:00Z</Id><Lap StartTime="2027-01-01T10:00:00Z"><TotalTimeSeconds>60</TotalTimeSeconds><DistanceMeters>250</DistanceMeters><Track><Trackpoint><Time>2027-01-01T10:00:00Z</Time><DistanceMeters>0</DistanceMeters></Trackpoint><Trackpoint><Time>2027-01-01T10:01:00Z</Time><DistanceMeters>250</DistanceMeters><Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Watts>210</Watts></TPX></Extensions></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>';
const digest = value => createHash('sha256').update(value).digest('hex');
const createStore = () => {
  const states = new Map(), connections = new Map(), uploads = new Map();
  const key = (uid, id) => `${uid}\0${id}`;
  return {
    states, connections, uploads,
    async getState(id) { return states.get(id) || null; },
    async createState(id, value) { states.set(id, { ...value }); },
    async setCallback(id, value) {
      const prior = states.get(id);
      if (!prior || prior.callbackReceived || prior.consumed || prior.expiresAt <= value.receivedAt) return false;
      states.set(id, { ...prior, callbackReceived: true, ...value });
      return true;
    },
    async consumeState(id, uid, now) {
      const value = states.get(id);
      if (!value || value.uid !== uid || !value.callbackReceived || value.expiresAt <= now || value.consumed) return null;
      states.set(id, { ...value, consumed: true });
      return { code: value.code, denied: value.denied };
    },
    async getConnection(uid) { return connections.get(uid) || null; },
    async saveConnection(uid, value) { connections.set(uid, value); },
    async deleteConnection(uid) { connections.delete(uid); },
    async getUpload(uid, id) { return uploads.get(key(uid, id)) || null; },
    async reserveUpload(uid, id, value) {
      const k = key(uid, id), prior = uploads.get(k);
      if (prior) return { created: false, upload: prior };
      uploads.set(k, value);
      return { created: true, upload: value };
    },
    async saveUpload(uid, id, value) { uploads.set(key(uid, id), value); },
    async deleteUpload(uid, id) { uploads.delete(key(uid, id)); },
  };
};
const request = (path, { method = 'GET', token, body } = {}) => new Request(`https://ride.example/api/strava/${path}`, {
  method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});
const auth = async token => {
  if (!['valid', 'other-user'].includes(token)) throw new Error('invalid');
  return { uid: token === 'valid' ? 'firebase-user-1' : 'firebase-user-2' };
};

test('only accepts valid Firebase bearer tokens on protected endpoints', async () => {
  const handler = createStravaHandler({ verifyIdToken: auth, store: createStore(), config });
  assert.equal((await handler(request('status'))).status, 401);
  assert.equal((await handler(request('status', { token: 'invalid' }))).status, 401);
  assert.equal((await handler(request('status', { token: 'valid' }))).status, 200);
});

test('status can defer archive aggregations while legacy callers still receive counts',async()=>{
  const store=createStore();let reads=0;
  store.getArchiveCounts=async uid=>{assert.equal(uid,'firebase-user-1');reads++;return {total:19,strava:7};};
  const handler=createStravaHandler({verifyIdToken:auth,store,config});
  const deferred=await (await handler(request('status?counts=0',{token:'valid'}))).json();
  assert.equal(reads,0);assert.equal(deferred.countsDeferred,true);assert.equal(deferred.archiveRideCount,null);assert.equal(deferred.stravaRideCount,null);
  const normal=await (await handler(request('status',{token:'valid'}))).json();
  assert.equal(reads,1);assert.equal(normal.archiveRideCount,19);assert.equal(normal.stravaRideCount,7);assert.equal(normal.countsDeferred,undefined);
  await handler(request('status?counts=0',{token:'other-user'}));assert.equal(reads,1);
});

test('activity detail preserves the Strava daily rate-limit retry window',async()=>{
  const store=createStore(),at=Date.UTC(2026,11,24,12);
  store.connections.set('firebase-user-1',{accessToken:'test-token',expiresAt:9_999_999_999,
    scope:'activity:read_all',syncConsentVersion:'strava-own-ride-sync-v1',athlete:{id:'42'}});
  const handler=createStravaHandler({verifyIdToken:auth,store,config,now:()=>at,fetchImpl:async()=>
    new Response('',{status:429,headers:{'X-ReadRateLimit-Limit':'100,1000','X-ReadRateLimit-Usage':'40,1000'}})});
  const response=await handler(request('activities/123',{token:'valid'}));
  assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),'43200');
});

test('OAuth state is random, hashed at rest and bound to the authenticated Firebase user', async () => {
  const store = createStore();
  let now = 10_000;
  const handler = createStravaHandler({ verifyIdToken: auth, store, config, now: () => now });
  const response = await handler(request('start', { method: 'POST', token: 'valid' }));
  const result = await response.json();
  const url = new URL(result.url);
  const state = url.searchParams.get('state');
  assert.equal(url.origin, 'https://www.strava.com');
  assert.equal(url.searchParams.get('redirect_uri'), config.callbackUrl);
  assert.equal(url.searchParams.get('scope'), 'read,activity:write');
  assert.equal(store.states.has(state), false);
  assert.equal(store.states.get(digest(state)).uid, 'firebase-user-1');
  assert.equal(store.states.get(digest(state)).expiresAt, now + STATE_TTL_MS);
  now += STATE_TTL_MS + 1;
  const callback = await handler(new Request(`https://ride.example/api/strava/callback?state=${state}&code=authorization-code`));
  assert.equal(callback.status, 400);
});

test('callback keeps authorization code server-side and completion is same-user and one-use', async () => {
  const store = createStore();
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return Response.json({ access_token: 'access-token', refresh_token: 'refresh-token',
      expires_at: 1_900_000_000, scope: 'read,activity:write', athlete: { id: 77, firstname: 'Rider' } });
  };
  const handler = createStravaHandler({ verifyIdToken: auth, store, config, fetchImpl, now: () => 50_000 });
  const start = await handler(request('start', { method: 'POST', token: 'valid' }));
  const state = new URL((await start.json()).url).searchParams.get('state');
  const callback = await handler(new Request(`https://ride.example/api/strava/callback?state=${state}&code=private-code&scope=read%2Cactivity%3Awrite`));
  const location = new URL(callback.headers.get('location'));
  assert.equal(location.origin, config.appOrigin);
  assert.equal(location.searchParams.get('state'), state);
  assert.equal(location.searchParams.has('code'), false);
  assert.equal(store.states.get(digest(state)).code, 'private-code');

  const crossUser = await handler(request('complete', { method: 'POST', token: 'other-user', body: { state } }));
  assert.equal(crossUser.status, 400);
  const complete = await handler(request('complete', { method: 'POST', token: 'valid', body: { state } }));
  assert.equal(complete.status, 200);
  assert.equal(store.connections.get('firebase-user-1').refreshToken, 'refresh-token');
  assert.equal(store.connections.get('firebase-user-1').scope, 'read,activity:write');
  assert.equal(JSON.parse(calls[0].options.body).client_secret, config.clientSecret);
  assert.equal((await handler(request('complete', { method: 'POST', token: 'valid', body: { state } }))).status, 400);
});

test('upload validates TCX, requires write scope and isolates upload records by user', async () => {
  assert.equal(validTcx(tcx), true);
  assert.equal(validTcx('<script>no</script>'), false);
  const store = createStore();
  store.connections.set('firebase-user-1', { accessToken: 'access-token', refreshToken: 'refresh-token',
    expiresAt: 2_000_000_000, scope: 'read,activity:write' });
  let calls = 0;
  const handler = createStravaHandler({ verifyIdToken: auth, store, config, fetchImpl: async () => {
    calls++;
    return Response.json({ id: 42, status: 'Processing' });
  }, now: () => 1_700_000_000_000 });
  const bad = await handler(request('upload', { method: 'POST', token: 'valid', body: { id: 'ride1', tcx: '<script/>' } }));
  assert.equal(bad.status, 400);
  const upload = await handler(request('upload', { method: 'POST', token: 'valid', body: { id: 'ride1', tcx } }));
  assert.equal(upload.status, 200);
  const duplicate = await handler(request('upload', { method: 'POST', token: 'valid', body: { id: 'ride1', tcx } }));
  assert.equal(duplicate.status, 200);
  assert.equal(calls, 1);
});

test('a denied OAuth callback redirects without connecting an account', async () => {
  const store = createStore();
  const handler = createStravaHandler({ verifyIdToken: auth, store, config });
  const started = await handler(request('start', { method: 'POST', token: 'valid' }));
  const state = new URL((await started.json()).url).searchParams.get('state');
  const callback = await handler(new Request(`https://ride.example/api/strava/callback?state=${state}&error=access_denied`));
  assert.equal(new URL(callback.headers.get('location')).searchParams.get('strava_oauth'), 'denied');
  assert.equal((await handler(request('complete', { method: 'POST', token: 'valid', body: { state } }))).status, 400);
});


test('mapped Sahara TCX requires exact verified owner trace, no indoor flag, no mixed GPS or legacy marker', async () => {
  const store=createStore(),owner='firebase-user-1',id='ride-1798459200000',startedAt=new Date(Number(id.slice(5))).toISOString();
  store.connections.set(owner,{accessToken:'token',expiresAt:2_000_000_000,scope:'activity:write'});
  const trace=createVirtualTraceRecorder({owner,rideId:id,startedAt});
  trace.add({elapsed:0,distanceMeters:0,power:200},{x:0,z:0});trace.add({elapsed:5,distanceMeters:100,power:200},{x:100,z:0});
  const native={id,startedAt,endedAt:new Date(Date.parse(startedAt)+5000).toISOString(),durationSeconds:5,distanceMeters:100,virtualSaharaTrace:trace.finish(owner)};
  const mappedTcx=mappedTcxFromRide(native,owner);assert(mappedTcx);
  const ownershipChecks=[];store.getNativeVirtualMapTcx=async(uid,rideId)=>{ownershipChecks.push([uid,rideId]);return uid===owner&&rideId===id?mappedTcx:null;};
  const calls=[];
  const handler=createStravaHandler({verifyIdToken:auth,store,config,now:()=>1_700_000_000_000,fetchImpl:async(url,{body})=>{calls.push({url,body});return Response.json({id:calls.length,status:'Processing'});}});
  const upload=(rideId,xml,virtualRoute)=>handler(request('upload',{method:'POST',token:'valid',body:{id:rideId,tcx:xml,...(virtualRoute===undefined?{}:{virtualRoute})}}));
  const raw='<Position> <LatitudeDegrees>52</LatitudeDegrees><LongitudeDegrees>4</LongitudeDegrees></Position>';
  assert.equal((await upload(id,mappedTcx.replace('</Trackpoint>',raw+'</Trackpoint>'),SAHARA_VIRTUAL_ROUTE)).status,400);
  assert.equal((await upload(id,mappedTcx,'sahara-dunes-v1')).status,400);
  assert.equal((await upload(id,mappedTcx)).status,400);
  assert.equal((await upload('ride-1798459200001',mappedTcx,SAHARA_VIRTUAL_ROUTE)).status,403);
  assert.equal((await upload(id,mappedTcx.replace('<Watts>200</Watts>','<Watts>250</Watts>'),SAHARA_VIRTUAL_ROUTE)).status,403);
  assert.equal(calls.length,0);
  assert.equal((await upload(id,mappedTcx,SAHARA_VIRTUAL_ROUTE)).status,200);
  assert.deepEqual(ownershipChecks.at(-1),[owner,id]);
  assert.equal((await upload('ride-other',tcx)).status,200);
  assert.equal(calls[0].url,'https://www.strava.com/api/v3/uploads');
  assert.equal(calls[0].body.get('sport_type'),'VirtualRide');
  assert.equal(calls[0].body.get('trainer'),null);
  assert.match(calls[0].body.get('description'),/coordinates are simulated/);
  assert.equal(await calls[0].body.get('file').text(),mappedTcx);
  assert.equal(calls[1].body.get('trainer'),'1');
});
