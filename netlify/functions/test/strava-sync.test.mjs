import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaHandler} from '../strava/core.mjs';
import {createSyncPageHandler,parseStravaJson,parseSyncRequest,planApiRide,syncWindow,yearStartMs,SYNC_CONSENT} from '../strava/sync.mjs';
import {createStravaSync,syncResultMessage} from '../../../assets/strava-sync.mjs';
import {buildSummaryIndex} from '../../../assets/analytics-summary.mjs';

const now=()=>Date.UTC(2026,11,24,12);
const ride=(id='123',type='Ride',extra={})=>({id,athlete:{id:'42'},sport_type:type,start_date:'2020-05-01T10:00:00Z',
  distance:25000,moving_time:3600,elapsed_time:3700,total_elevation_gain:120,name:'Test ride',has_heartrate:false,
  start_latlng:[1,2],map:{summary_polyline:'private'},...extra});
function store(){
  const headers=new Map(),state={retryAt:0,firstYear:null,latestStartMs:null},checkpoints=new Map();
  return {headers,state,checkpoints,disabled:0,
    async getConnection(){return {athlete:{id:'42'},syncConsentVersion:SYNC_CONSENT,syncConsentAt:10,scope:'activity:read_all',expiresAt:9999999999,accessToken:'test'};},
    async getSyncState(){return {...state};},
    async getSyncCheckpoint(uid,key,initial){if(!checkpoints.has(key))checkpoints.set(key,{...initial,key});return {...checkpoints.get(key)};},
    async getAllUploadedActivityIds(){return [];},
    async saveSyncHeaders(uid,entries){let added=0,existing=0;const years=[];for(const [id,h] of entries){if(headers.has(uid+id)){existing++;continue;}headers.set(uid+id,h);added++;years.push(h.calendarYear);}return {added,existing,years,review:0};},
    async advanceSync(uid,c,{done,firstYear,latestStartMs}){if(done)checkpoints.delete(c.key);else checkpoints.set(c.key,{...c,page:c.page+1});if(Number.isInteger(firstYear))state.firstYear=state.firstYear===null?firstYear:Math.min(state.firstYear,firstYear);if(latestStartMs)state.latestStartMs=Math.max(state.latestStartMs||0,latestStartMs);state.retryAt=0;},
    async deferSync(uid,retryAt){state.retryAt=Math.max(state.retryAt,retryAt);},
    async disableSync(){this.disabled++;}
  };
}
const call=(path,method='GET',origin,token)=>new Request('https://ride.example'+path,{method,headers:{...(origin?{Origin:origin}:{}),...(token?{Authorization:'Bearer '+token}:{})}});
const config={clientId:'test',clientSecret:'test',callbackUrl:'https://ride.example/api/strava/callback',appOrigin:'https://ride.example',syncEnabled:true};
test('protected activity endpoint and origin checks',async()=>{
  const handler=createStravaHandler({verifyIdToken:async()=>{throw Error();},store:store(),config,now});
  assert.equal((await handler(call('/api/strava/activities'))).status,401);
  for(const path of ['/api/auth/logout','/api/strava/deauthorize']){
    assert.equal((await handler(call(path,'POST'))).status,403);
    assert.equal((await handler(call(path,'POST','https://other.example'))).status,403);
  }
});
test('only owner cycling summaries are saved, IDs stay exact and GPS is stripped',()=>{
  const parsed=parseStravaJson('{"id":1234567890123456789,"athlete":{"id":42}}');
  assert.equal(parsed.id,'1234567890123456789');
  assert.equal(planApiRide(ride('123','Run'),'42'),null);
  assert.equal(planApiRide(ride(),'43'),null);
  const p=planApiRide({...ride(),id:parsed.id},'42'),summary=JSON.parse(p.header.summaryJson);
  assert.equal(summary.stravaActivityId,parsed.id);assert.equal(summary.summaryMetrics.averageHeartRate,null);
  assert.equal(summary.source,'strava-api');assert(!p.header.summaryJson.includes('private'));assert(!p.header.summaryJson.includes('latlng'));
  assert.equal(buildSummaryIndex([summary]).rows[0].source,'strava-api');
  assert.equal(planApiRide({...ride(),id:9007199254740992},'42'),null);
  assert.equal(planApiRide(ride('124','VirtualRide'),'42').header.rideType,'indoor');
});
test('missing sensor data stays null; estimated power is not stored as sensor data',()=>{
  const bare=JSON.parse(planApiRide(ride('200'),'42').header.summaryJson);
  for(const k of ['averagePower','maximumPower','weightedAveragePower','averageCadence','maximumCadence','averageHeartRate','maximumHeartRate'])assert.equal(bare.summaryMetrics[k],null,k);
  assert.equal(bare.descentMeters,null);assert.equal(bare.workKj,null);assert.equal(bare.calories,null);
  const estimated=JSON.parse(planApiRide(ride('201','Ride',{average_watts:180,device_watts:false}),'42').header.summaryJson);
  assert.equal(estimated.summaryMetrics.averagePower,null);assert.equal(estimated.stravaApi.powerEstimated,true);
  const full=JSON.parse(planApiRide(ride('202','Ride',{average_watts:210,max_watts:600,weighted_average_watts:220,device_watts:true,has_heartrate:true,average_heartrate:140,max_heartrate:171,average_cadence:88}),'42').header.summaryJson);
  assert.deepEqual([full.summaryMetrics.averagePower,full.summaryMetrics.weightedAveragePower,full.summaryMetrics.averageHeartRate,full.summaryMetrics.maximumHeartRate,full.summaryMetrics.averageCadence],[210,220,140,171,88]);
  const idx=buildSummaryIndex([bare,full]);assert.equal(idx.rows.length,2);assert.equal(idx.rows.find(r=>r.id===bare.id).averageHeartRate,null);
});
test('sync request validation and year/incremental windows',()=>{
  const at=now();
  assert.deepEqual(parseSyncRequest({},at),{mode:'full',key:'full',year:null});
  assert.deepEqual(parseSyncRequest({mode:'year',year:2021},at),{mode:'year',key:'year-2021',year:2021});
  for(const bad of [{mode:'year'},{mode:'year',year:2027},{mode:'year',year:'2021'},{mode:'drop'},{mode:'full',year:2020}])assert.equal(parseSyncRequest(bad,at),null);
  assert.equal(new Date(yearStartMs(2021)).toISOString(),'2020-12-31T23:00:00.000Z');
  const y=syncWindow({mode:'year',year:2021},{},at);assert.equal(y.after,Math.floor(Date.parse('2020-12-31T23:00:00Z')/1000)-1);assert.equal(y.before,Math.floor(Date.parse('2021-12-31T23:00:00Z')/1000));
  const current=syncWindow({mode:'year',year:2026},{},at);assert.equal(current.before,Math.floor(at/1000));
  const first=syncWindow({mode:'incremental'},{latestStartMs:null},at);assert.equal(first.after,Math.floor(Date.parse('2025-12-31T23:00:00Z')/1000));
  const later=syncWindow({mode:'incremental'},{latestStartMs:Date.parse('2026-12-20T08:00:00Z')},at);assert.equal(later.after,Math.floor(Date.parse('2026-12-18T08:00:00Z')/1000));
  assert.equal(syncWindow({mode:'full'},{},at).after,null);
});
test('repeating a page adds no duplicate records',async()=>{
  const s=store(),handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async()=>Response.json([ride(),ride('124','Run')])});
  const first=await (await handler('owner',{mode:'full'})).json();assert.equal(first.added,1);
  const second=await (await handler('owner',{mode:'full'})).json();assert.equal(second.added,0);assert.equal(second.existing,1);
  assert.equal(s.headers.size,1);
});
test('year and incremental modes send Strava after/before windows',async()=>{
  const s=store(),urls=[];
  const handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async url=>{urls.push(new URL(url));return Response.json([ride('300','Ride',{start_date:'2021-06-01T08:00:00Z'})]);}});
  const year=await (await handler('owner',{mode:'year',year:2021})).json();
  assert.equal(year.added,1);assert.deepEqual(year.years,[2021]);assert.equal(urls[0].searchParams.get('after'),String(Math.floor(yearStartMs(2021)/1000)-1));
  await handler('owner',{mode:'incremental'});
  assert.equal(urls[1].searchParams.get('after'),String(Math.floor((Date.parse('2021-06-01T08:00:00Z')-2*86400000)/1000)));
  assert.equal((await handler('owner',{mode:'year',year:1999})).status,400);
});
test('429 preserves checkpoint and defers without polling',async()=>{
  const s=store();s.checkpoints.set('full',{athleteId:'42',consentAt:10,page:7,before:Math.floor(now()/1000),after:null,key:'full'});let calls=0;
  const handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async()=>{calls++;return new Response('',{status:429,headers:{'X-ReadRateLimit-Limit':'100,1000','X-ReadRateLimit-Usage':'2,1000'}});}});
  const response=await handler('owner',{mode:'full'});assert.equal(response.status,429);assert.equal(s.checkpoints.get('full').page,7);
  assert(s.state.retryAt>now());
  // The pause applies to every mode, so startup and year scans also wait.
  for(const body of [{mode:'full'},{mode:'incremental'},{mode:'year',year:2020}])assert.equal((await handler('owner',body)).status,429);
  assert.equal(calls,1);
});
test('a revoked Strava grant disables sync and reports it',async()=>{
  const s=store();
  const handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async()=>new Response('{}',{status:401})});
  const r=await handler('owner',{mode:'incremental'});assert.equal(r.status,401);assert.equal((await r.json()).revoked,true);assert.equal(s.disabled,1);assert.equal(s.headers.size,0);
});
test('client stops on rate limit and reports partial progress',async()=>{
  let calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>++calls===1?Response.json({added:2,review:0,years:[2020],done:false}):Response.json({retryAt:123},{status:429}),notify:n=>notices.push(n)});
  await sync.run();assert.equal(calls,2);assert.equal(notices[0].status,'waiting');assert.equal(notices[0].added,2);
  await sync.run();assert.equal(calls,2);
});
test('client startup runs one incremental check per owner; manual year sync sends the year',async()=>{
  const bodies=[],notices=[],refreshed=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async(path,init)=>{bodies.push(JSON.parse(init.body));return Response.json({added:bodies.length===1?0:3,review:0,years:bodies.length===1?[]:[2019],done:true});},notify:n=>notices.push(n),refresh:async y=>refreshed.push(y)});
  await sync.run();await sync.run();
  assert.deepEqual(bodies,[{mode:'incremental'}]);assert.equal(notices[0].startup,true);assert.equal(notices[0].status,'done');
  assert.equal(syncResultMessage(notices[0],true),'Strava gecontroleerd: geen nieuwe ritten.');
  await sync.run({manual:true,mode:'year',year:2019});
  assert.deepEqual(bodies[1],{mode:'year',year:2019});assert.deepEqual(refreshed,[[2019]]);
  assert.equal(syncResultMessage(notices[1],true),'Strava-sync klaar (2019): 3 ritten toegevoegd.');
  await assert.rejects(sync.run({manual:true,mode:'year'}),/Invalid Strava sync selection/);
  assert.equal(syncResultMessage({status:'done',startup:true,added:1},true),'Strava: 1 nieuwe rit opgeslagen.');
  assert.match(syncResultMessage({status:'revoked',added:0},true),/ingetrokken/);
  assert.match(syncResultMessage({status:'waiting',added:4},true),/limiet.*Al opgeslagen: 4/);
});
test('client reports revoked access without retrying',async()=>{
  let calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>{calls++;return Response.json({revoked:true},{status:401});},notify:n=>notices.push(n)});
  await sync.run({manual:true,mode:'full'});assert.equal(calls,1);assert.equal(notices[0].status,'revoked');
});
