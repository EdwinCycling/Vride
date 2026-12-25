import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachStravaLiveStreams} from '../assets/strava-live-details.mjs';
import {recordedEffortSource} from '../assets/analysis-advanced-model.mjs';
import {canAttachStravaOriginal,addOriginalDetailToRide} from '../assets/strava-original-detail-store.mjs';
import {bestRecordedDistance,bestRecordedPower} from '../assets/analytics-efforts.mjs';
import {renderRideDetail,withStravaDisplayGrade} from '../assets/activity-detail-dashboard.js';
import {planOriginalDetailAttachment,createDurableRideArchive} from '../firebase/durable-ride-archive.mjs';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT,planApiRide} from '../netlify/functions/strava/sync.mjs';

const ride={id:'strava-export-1234',source:'strava-api',stravaActivityId:'1234',rideType:'outdoor',
  startedAt:'2026-12-10T10:00:00Z',distanceMeters:10000,elapsedSeconds:600,movingSeconds:590,durationSeconds:590,
  samples:[],summaryMetrics:{averagePower:199},stravaApi:{summaryOnly:true}};
const response={activity:{...ride,source:'strava-api'},streams:{time:[0,5,10,40,45],distance:[0,50,100,400,450],
  watts:[0,200,null,250,250],velocity_smooth:[10,10,10,10,10],heartrate:[0,130,131,132,133],altitude:[1,2,3,4,5],latlng:[[1,2]]}};

test('owner stream model preserves summary, units, gaps and missing values without retaining coordinates',()=>{
 const full=attachStravaLiveStreams(ride,response);
 assert.deepEqual(full.summaryMetrics,ride.summaryMetrics);assert.equal(ride.samples.length,0);
 assert.equal(full.samples[0].power,0);assert.equal(full.samples[0].heartRate,null);
 assert.equal(full.samples[1].speed,36);assert.equal(full.samples[3].segment,1);
 assert.equal(full.samples[2].power,null);assert.equal(full.stravaLiveDetails.coverage.distanceMeters,5);
 assert.equal(full.latlng,undefined);assert.equal(full.samples[0].latlng,undefined);
 assert.equal(recordedEffortSource(full).kind,'strava-streams');
});
test('rejects mismatched owner activity, time and distance and ignores unaligned channels',()=>{
 for(const bad of [{...response,activity:{...response.activity,id:'strava-export-999'}},
  {...response,activity:{...response.activity,distanceMeters:20000}},
  {...response,streams:{...response.streams,time:[0,0]}},
  {...response,streams:{...response.streams,distance:[0,50,40,400,450]}}])
   assert.throws(()=>attachStravaLiveStreams(ride,bad));
 const full=attachStravaLiveStreams(ride,{...response,streams:{time:[0,1],watts:[200],heartrate:[130,131]}});
 assert.equal(full.samples[0].power,null);assert.equal(full.samples[0].heartRate,130);
});
test('original files may be attached to API summaries without changing their provenance',()=>{
 const samples=[0,5].map((elapsed,i)=>({elapsed,segment:0,recordedAt:new Date(Date.parse(ride.startedAt)+elapsed*1000).toISOString(),power:100+i}));
 const plan={targetId:ride.id,status:'ready',sourceKind:'user-supplied-strava-original-file',summaryPreserved:true,samples,
  sourceDetails:{format:'fit',sourceKind:'user-supplied-strava-original-file',sampleCount:2,geometryRetained:false,summaryPreserved:true}};
 assert(canAttachStravaOriginal(ride));const full=addOriginalDetailToRide(ride,plan);
 assert.equal(full.source,'strava-api');assert.equal(full.stravaApi.summaryOnly,false);assert.equal(full.stravaExport,undefined);
 assert.equal(recordedEffortSource(full).kind,'original');assert.equal(canAttachStravaOriginal(full),false);
});
test('interval calculations use measured continuous windows and handle stationary plateaus',()=>{
 const samples=[{elapsed:0,distanceMeters:0,power:200},{elapsed:5,distanceMeters:0,power:200},
  {elapsed:10,distanceMeters:100,power:200},{elapsed:15,distanceMeters:200,power:200},
  {elapsed:60,distanceMeters:300,power:400},{elapsed:65,distanceMeters:400,power:400}];
 const best=bestRecordedDistance(samples,[100,250]).efforts;
 assert.equal(best[0].best.timeSeconds,5);assert.equal(best[0].best.startSeconds,5);assert.equal(best[1].best,null);
 assert.equal(bestRecordedPower(samples,[15,20]).efforts[0].best.averageWatts,200);
 assert.equal(bestRecordedPower(samples,[15,20]).efforts[1].best,null);
});
test('display slope uses recorded distance and elevation and stops at gaps',()=>{
 const samples=[{elapsed:0,distanceMeters:0,elevation:10},{elapsed:5,distanceMeters:50,elevation:12},
  {elapsed:30,distanceMeters:100,elevation:20},{elapsed:35,distanceMeters:150,elevation:25}];
 const graded=withStravaDisplayGrade(samples);
 assert.equal(graded[1].grade,4);assert.equal(graded[2].grade,undefined);
 assert.equal(graded[3].grade,10);assert.equal(samples[1].grade,undefined);
});
test('detail view shows automatic loading status and renders measured intervals without saving streams',()=>{
 const root={innerHTML:'',insertAdjacentHTML(){},querySelector:()=>null};
 renderRideDetail(root,ride,{t:s=>s,stravaLoadStatus:'Loading automatically'});
 assert.match(root.innerHTML,/data-strava-load-status/);assert.doesNotMatch(root.innerHTML,/data-load-strava|GPX|TCX|FIT/);assert.match(root.innerHTML,/SKC/);
 const full=attachStravaLiveStreams(ride,response),parts=[];
 const range={value:'0',addEventListener(){},focus(){}},output={},values={};
 Object.assign(root,{insertAdjacentHTML:(position,html)=>parts.push(html),querySelector:s=>s==='input'?range:s==='output'?output:values,querySelectorAll:()=>[]});
 renderRideDetail(root,full,{t:s=>s,thresholds:[100,200],heartThresholds:[120,150]});
 assert.match(root.innerHTML,/Best efforts/);assert.match(parts.join(''),/Fastest distance intervals/);
 assert.match(parts.join(''),/Recorded climbs/);assert.equal(output.textContent,'0:00');
 assert.equal(ride.samples.length,0);
});
test('API original attachment preflight preserves provenance and rejects invalid points',async()=>{
 const samples=[0,5].map((elapsed,i)=>({elapsed,segment:0,recordedAt:new Date(Date.parse(ride.startedAt)+elapsed*1000).toISOString(),power:100+i}));
 const plan={targetId:ride.id,status:'ready',sourceKind:'user-supplied-strava-original-file',summaryPreserved:true,samples,
  sourceDetails:{format:'fit',sourceKind:'user-supplied-strava-original-file',sampleCount:2,geometryRetained:false,summaryPreserved:true}};
 const full=addOriginalDetailToRide(ride,plan),prepared=await planOriginalDetailAttachment(full);
 assert.equal(prepared.header.sampleCount,2);assert.equal(prepared.detail.coverage.power,2);
 assert.equal(prepared.chunks[0].sha256.length,64);assert.equal(full.source,'strava-api');
 await assert.rejects(planOriginalDetailAttachment({...full,samples:[samples[0],samples[0]]}));
});
test('API archive attachment keeps its immutable base and reads back original points',async()=>{
 const api=planApiRide({id:'1234',athlete:{id:'42'},sport_type:'Ride',start_date:ride.startedAt,
  distance:10000,moving_time:590,elapsed_time:600,device_watts:true},'42');
 const docs=new Map([['users/owner/rideArchive/'+ride.id,api.header]]),key=(...parts)=>parts.slice(1).join('/');
 const snap=k=>({exists:()=>docs.has(k),data:()=>docs.get(k)});
 const sdk={doc:key,getDocFromServer:async k=>snap(k),serverTimestamp:()=>0,
  runTransaction:async(_db,fn)=>fn({get:async k=>snap(k),set:(k,v)=>docs.set(k,structuredClone(v)),
   update:(k,v)=>docs.set(k,{...docs.get(k),...v})})};
 let owner='owner';const store=createDurableRideArchive({db:{},sdk,owner,getOwner:()=>owner});
 const samples=[0,300,600].map((elapsed,i)=>({elapsed,segment:0,recordedAt:new Date(Date.parse(ride.startedAt)+elapsed*1000).toISOString(),
  distanceMeters:i*5000,power:100+i}));
 const plan={targetId:ride.id,status:'ready',sourceKind:'user-supplied-strava-original-file',summaryPreserved:true,samples,
  sourceDetails:{format:'fit',sourceKind:'user-supplied-strava-original-file',fileStart:ride.startedAt,
   sampleCount:3,recordedDurationSeconds:600,fileDistanceMeters:10000,geometryRetained:false,summaryPreserved:true}};
 const before=structuredClone(api.header);
 assert.equal((await store.attachOriginalDetails(ride.id,plan,{ownDataConfirmed:true})).alreadyAttached,false);
 const full=await store.readRide(ride.id);assert.equal(full.source,'strava-api');assert.equal(full.stravaApi.summaryOnly,false);
 assert.equal(full.samples.length,3);assert.equal(full.stravaExport,undefined);
 assert.equal(docs.get('users/owner/rideArchive/'+ride.id).summaryJson,before.summaryJson);
 assert.equal(docs.get('users/owner/rideArchive/'+ride.id).payloadHash,before.payloadHash);
 assert.equal((await store.attachOriginalDetails(ride.id,plan,{ownDataConfirmed:true})).alreadyAttached,true);
 owner='other';await assert.rejects(store.readRide(ride.id),/Account changed/);
});
test('stream endpoint enforces owner and consent and removes estimated watts',async()=>{
 const now=Date.UTC(2026,11,10),calls=[];
 let consent=true,detailConsent=true,device=false,revokeOnStream=false,athlete='42';
 const handler=createStravaHandler({verifyIdToken:async token=>{if(token!=='owner')throw Error();return {uid:'owner'};},
  config:{clientId:'test',clientSecret:'test',callbackUrl:'https://example.test/callback',appOrigin:'https://example.test'},now:()=>now,
  store:{getConnection:async()=>({athlete:{id:'42'},scope:'activity:read_all',syncConsentVersion:consent?SYNC_CONSENT:null,
   detailConsentVersion:detailConsent?'strava-own-selected-details-v1':null,detailConsentAt:detailConsent?now:null,accessToken:'test',expiresAt:now/1000+3600})},
  fetchImpl:async url=>{calls.push(String(url));if(String(url).includes('/streams')&&revokeOnStream)detailConsent=false;return String(url).includes('/streams')?Response.json({time:{data:[0,1]},watts:{data:[100,120]}}):
   Response.json({id:'1234',athlete:{id:athlete},sport_type:'Ride',start_date:ride.startedAt,distance:10000,moving_time:590,elapsed_time:600,device_watts:device});}});
 const request=token=>new Request('https://example.test/api/strava/activities/1234?streams=1',{headers:{authorization:'Bearer '+token}});
 assert.equal((await handler(request('other'))).status,401);consent=false;assert.equal((await handler(request('owner'))).status,403);
 consent=true;detailConsent=false;assert.equal((await handler(request('owner'))).status,403);assert.equal(calls.length,0);detailConsent=true;
 consent=true;athlete='43';assert.equal((await handler(request('owner'))).status,404);assert.equal(calls.length,1);
 athlete='42';let data=await (await handler(request('owner'))).json();assert.equal(data.streams.watts,undefined);
 device=true;data=await (await handler(request('owner'))).json();assert.deepEqual(data.streams.watts,[100,120]);
 revokeOnStream=true;assert.equal((await handler(request('owner'))).status,403);
});
