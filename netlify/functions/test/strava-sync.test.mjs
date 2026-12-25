import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaHandler} from '../strava/core.mjs';
import {createSyncPageHandler,safeErrorText,parseStravaJson,parseSyncRequest,planApiRide,syncWindow,yearStartMs,SYNC_CONSENT} from '../strava/sync.mjs';
import {createStravaSync,syncResultMessage,syncErrorSummary,stravaTileModel,formatSyncDebug} from '../../../assets/strava-sync.mjs';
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
    async advanceSync(uid,c,{done,firstYear,latestStartMs}){if(done)checkpoints.delete(c.key);else checkpoints.set(c.key,{...c,page:c.page+1,offset:undefined,offsetId:undefined});if(Number.isInteger(firstYear))state.firstYear=state.firstYear===null?firstYear:Math.min(state.firstYear,firstYear);if(latestStartMs)state.latestStartMs=Math.max(state.latestStartMs||0,latestStartMs);state.retryAt=0;},
    async setSyncCheckpointOffset(uid,c,offset,offsetId){const old=checkpoints.get(c.key);if(old&&old.page===c.page)checkpoints.set(c.key,{...old,offset,offsetId});},
    async deferSync(uid,retryAt){state.retryAt=Math.max(state.retryAt,retryAt);},
    async disableSync(){this.disabled++;}
  };
}
const call=(path,method='GET',origin,token)=>new Request('https://ride.example'+path,{method,headers:{...(origin?{Origin:origin}:{}),...(token?{Authorization:'Bearer '+token}:{})}});
const config={clientId:'test',clientSecret:'test',callbackUrl:'https://ride.example/api/strava/callback',appOrigin:'https://ride.example'};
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
  const later=syncWindow({mode:'incremental'},{latestStartMs:Date.parse('2026-12-20T08:00:00Z')},at);assert.equal(later.after,Math.floor(Date.parse('2026-12-06T08:00:00Z')/1000));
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
  assert.equal(urls[1].searchParams.get('after'),String(Math.floor((Date.parse('2021-06-01T08:00:00Z')-14*86400000)/1000)));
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

test('explicit background checks may run after the startup check',async()=>{
  const notices=[];let calls=0;
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>{calls++;return Response.json({added:0,years:[],done:true});},notify:n=>notices.push(n)});
  await sync.run();await sync.run({background:true,mode:'incremental'});await sync.run();
  assert.equal(calls,2);assert.equal(notices[1].background,true);assert.equal(notices[1].status,'done');
});

test('a stopped background check does not follow another page',async()=>{
  let enabled=true,calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>{
    calls++;enabled=false;return Response.json({added:0,years:[],done:false});},notify:n=>notices.push(n)});
  await sync.run({background:true,shouldContinue:()=>enabled});
  assert.equal(calls,1);assert.equal(notices.length,0);
});
test('client reports revoked access without retrying',async()=>{
  let calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>{calls++;return Response.json({revoked:true},{status:401});},notify:n=>notices.push(n)});
  await sync.run({manual:true,mode:'full'});assert.equal(calls,1);assert.equal(notices[0].status,'revoked');
});

test('time budget stops between batches without advancing the checkpoint; next call resumes idempotently',async()=>{
  const s=store();let t=0;const rows=Array.from({length:120},(_,i)=>ride(String(1000+i)));
  const realSave=s.saveSyncHeaders.bind(s);s.saveSyncHeaders=async(uid,entries,c)=>{t+=5000;return realSave(uid,entries,c);};
  const handler=createSyncPageHandler({store:s,now,clock:()=>t,budgetMs:7000,tokenFor:async()=> 'secret-token',fetchImpl:async()=>Response.json(rows)});
  const first=await (await handler('owner',{mode:'full'})).json();
  assert.equal(first.partial,true);assert.equal(first.hasMore,true);assert.equal(first.done,false);assert.equal(first.added,100);
  assert.equal(first.debug.phase,'firestore-write');assert.equal(first.debug.batches,2);assert.equal(first.debug.lastSavedActivityId,'1099');
  assert.equal(s.checkpoints.get('full').page,1);
  const later=[];let added=first.added;
  for(let i=0;i<5;i++){t=0;const next=await (await handler('owner',{mode:'full'})).json();later.push(next);added+=next.added;if(next.done)break;}
  assert.equal(later.at(-1).done,true);assert.equal(added,120);assert.equal(s.headers.size,120);assert.equal(later.length,1);assert.equal(later[0].debug.resumeOffset,100);assert.equal(later[0].added,20);assert.equal(later[0].existing,0);
  assert.doesNotMatch(JSON.stringify([first,...later]),/secret-token/);
});
test('a failing database write returns structured debug data without credentials',async()=>{
  const s=store();s.saveSyncHeaders=async()=>{throw Error('DEADLINE_EXCEEDED Bearer abc.def access_token=xyz');};
  const handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'tok',fetchImpl:async()=>new Response(JSON.stringify([ride('77')]),{headers:{'X-ReadRateLimit-Limit':'100,1000','X-ReadRateLimit-Usage':'5,50'}})});
  const r=await handler('owner',{mode:'year',year:2020});assert.equal(r.status,500);const j=await r.json();
  assert.equal(j.debug.error.phase,'firestore-write');assert.equal(j.debug.stravaStatus,200);assert.equal(j.debug.rateLimit.readUsage15Min,5);
  assert.equal(j.debug.lastActivityId,'77');assert.equal(j.debug.failed,1);assert.ok(Number.isFinite(j.debug.elapsedMs));
  assert.doesNotMatch(JSON.stringify(j),/abc\.def|xyz/);assert.match(j.debug.error.message,/DEADLINE_EXCEEDED/);
  assert.equal(safeErrorText('refresh_token: "r1" client_secret=s2'),'refresh_token: "[redacted]" client_secret=[redacted]');
});
test('client follows partial batches, retries transient gateway timeouts and reports debug data',async()=>{
  const replies=[()=>Response.json({added:50,review:0,existing:0,years:[2026],done:false,partial:true,hasMore:true,debug:{page:1,lastSavedActivityId:'9'}}),
    ()=>new Response('<html>Task timed out</html>',{status:502}),
    ()=>Response.json({added:66,review:0,existing:50,years:[2026],done:false,debug:{page:1}}),
    ()=>Response.json({added:0,review:0,existing:0,years:[],done:true,debug:{page:2}})];
  let calls=0;const notices=[],progress=[],slept=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>replies[calls++](),notify:n=>notices.push(n),progress:p=>progress.push(p),sleep:async ms=>slept.push(ms)});
  await sync.run({manual:true,mode:'year',year:2026});
  assert.equal(calls,4);assert.equal(notices.length,1);assert.equal(notices[0].status,'done');assert.equal(notices[0].added,116);
  const d=notices[0].debug;assert.equal(d.retries,1);assert.equal(d.partialBatches,1);assert.equal(d.pages,2);assert.equal(d.requests,4);assert.equal(d.lastPage,2);assert.equal(d.error,null);
  assert.ok(progress.some(p=>p.status==='retrying'));assert.deepEqual(slept,[1500]);
});
test('client gives up after repeated failures with phase and status in debug',async()=>{
  let calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>{calls++;return Response.json({error:'x',added:calls===1?116:0,hasMore:true,debug:{phase:'firestore-write',error:{phase:'firestore-write',message:'DEADLINE_EXCEEDED'}}},{status:500});},notify:n=>notices.push(n),sleep:async()=>{}});
  await sync.run({manual:true,mode:'year',year:2026});
  assert.equal(calls,4);assert.equal(notices[0].status,'error');assert.equal(notices[0].added,116);
  assert.equal(notices[0].debug.error.phase,'firestore-write');assert.equal(notices[0].debug.error.httpStatus,500);
  assert.match(syncErrorSummary(notices[0].debug,true),/opslaan in database · HTTP 500 · DEADLINE_EXCEEDED/);
  assert.match(syncResultMessage(notices[0],true),/Al opgeslagen: 116/);
});

test('home tile is hidden without a Strava connection and summarizes sync state otherwise',()=>{
  assert.equal(stravaTileModel({status:null}).visible,false);
  assert.equal(stravaTileModel({status:{connected:false,syncEnabled:false}}).visible,false);
  const off=stravaTileModel({status:{connected:true,syncEnabled:false},counts:{strava:0,total:5}});
  assert.equal(off.visible,true);assert.equal(off.state,'disabled');assert.equal(off.action,'Sync inschakelen');
  const err=stravaTileModel({status:{connected:true,syncEnabled:true},counts:{strava:116,total:121},last:{status:'error',added:116,mode:'year',year:2026,resume:{mode:'year',year:2026}}});
  assert.equal(err.state,'error');assert.equal(err.badge,'Niet afgerond');assert.equal(err.meta,'116 Strava-ritten · +116 nieuw');assert.equal(err.action,'Sync hervatten (2026)');assert.deepEqual(err.resume,{mode:'year',year:2026});
  const run=stravaTileModel({status:{connected:true,syncEnabled:true},running:true,live:{status:'running',added:40}});
  assert.equal(run.state,'running');assert.equal(run.actionDisabled,true);assert.match(run.fresh,/\+40 nieuw opgeslagen/);
  const check=stravaTileModel({status:{connected:true,syncEnabled:true,stravaRideCount:116},running:true,live:{status:'running',mode:'incremental',added:0}});
  assert.equal(check.when,'Controleren op nieuwe ritten…');assert.equal(check.count,'116 Strava-ritten');
  const year=stravaTileModel({status:{connected:true,syncEnabled:true},running:true,live:{status:'running',mode:'year',year:2026,added:0,debug:{pages:1,partialBatches:0}}});
  assert.equal(year.when,'Synchroniseren (2026 · batch 2)…');assert.equal(year.fresh,'Ritten opslaan…');
  const loading=stravaTileModel({status:{connected:true,syncEnabled:true,cached:true,stravaRideCount:116}});assert.equal(loading.when,'Status ophalen…');
  const idle=stravaTileModel({status:{connected:true,syncEnabled:true,stravaRideCount:116,archiveRideCount:121},last:{status:'done',added:0,at:Date.now()}});
  assert.equal(idle.meta,'116 Strava-ritten · Bijgewerkt');assert.equal(idle.total,121);assert.match(idle.when,/^laatste sync /);
  assert.equal(stravaTileModel({status:{connected:true,syncEnabled:true,stravaRideCount:116},last:{status:'done',added:3,at:Date.now()}}).meta,'116 Strava-ritten · +3 nieuw');
  for(const m of [run,check,year,loading,idle,err,off])assert.doesNotMatch(JSON.stringify(m),/tellen/);
  const wait=stravaTileModel({status:{connected:true,syncEnabled:true,syncRetryAt:Date.now()+60000}});assert.equal(wait.state,'waiting');
  const text=formatSyncDebug({status:'error',added:116,mode:'year',year:2026,at:Date.now(),debug:{requests:4,retries:3,lastHttpStatus:502,lastPage:2,lastActivityId:'99',error:{phase:'client-response',httpStatus:502,message:'HTTP 502 without JSON body (possible function timeout).'},server:{phase:'strava-list',budgetMs:7000},rateLimit:{readUsage15Min:12,readLimit15Min:100}}},true);
  assert.match(text,/Laatste pagina: 2/);assert.match(text,/laatste activiteit-ID: 99/);assert.match(text,/read 15 min 12\/100/);assert.match(text,/serverantwoord · HTTP 502/);
});
