import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeStravaStreams,summarizeClimbSensors,stravaAnalysisCandidate,runStravaAnalysisBatch,nextStravaWindow,STRAVA_ANALYSIS_BATCH_LIMIT} from '../assets/strava-stream-analysis.mjs';
import {createStravaAnalysisManager} from '../assets/strava-stream-analysis-manager.mjs';
const row={id:'strava-export-123',source:'strava-export',type:'outdoor',startedAt:'2025-01-01T10:00:00Z',day:'2025-01-01',routeName:'Test',distanceMeters:1200,movingSeconds:120,elapsedSeconds:120};
function response(){const times=Array.from({length:121},(_,i)=>i);
 return {activity:{...row,source:'strava-api',stravaActivityId:'123',rideType:'outdoor'},
  streams:{time:times,distance:times.map(i=>i*10),altitude:times.map(i=>i),velocity_smooth:times.map(()=>10),
   heartrate:times.map(()=>130),cadence:times.map(()=>85),watts:times.map(()=>200)}};}
test('verified streams produce bounded derived efforts and climbs without storing samples or coordinates',()=>{
 const result=summarizeStravaStreams(row,response());
 assert.equal(result.sampleCount,121);assert.equal(result.power[0].watts,200);
 assert.equal(result.distance[0].seconds,100);assert.equal(result.climbs[0].gain,120);
 assert.equal(result.climbs[0].averagePower,200);assert.equal(result.climbs[0].averageHeartRate,130);
 assert.equal(result.climbs[0].averageSpeedKmh,36);
 for(const key of ['samples','latitude','longitude','streams'])assert.equal(Object.hasOwn(result,key),false);
 assert.throws(()=>summarizeStravaStreams(row,{...response(),activity:{...response().activity,stravaActivityId:'456'}}),/match/);
 assert.equal(stravaAnalysisCandidate({...row,source:'native'}),false);
});

test('climb sensor averages exclude gaps, missing readings and segment changes',()=>{
 const samples=[{elapsed:0,segment:0,power:200,heartRate:0},{elapsed:5,segment:0,power:null,heartRate:120},
  {elapsed:10,segment:0,power:300,heartRate:140},{elapsed:40,segment:1,power:400,heartRate:150},
  {elapsed:45,segment:1,power:500,heartRate:160}];
 const s=summarizeClimbSensors(samples,{start:0,end:45});
 assert.equal(s.averagePower,300);assert.equal(s.averageHeartRate,135);
 assert.deepEqual(s.sensorSeconds,{power:10,heartRate:10,speed:0});assert.equal(s.averageSpeedKmh,null);
});
test('batches are bounded, sequential and resume from completed results',async()=>{
 const rows=Array.from({length:40},(_,i)=>({...row,id:'strava-export-'+(i+1)})),completed=new Map(),requested=[];
 const options={rows,completed,owner:'a',getOwner:()=> 'a',confirmed:true,wait:async()=>{},
  request:async id=>{requested.push(id);return {ok:true,status:200,data:{activity:{},streams:{}}};},
  analyze:async r=>({id:r.id})};
 const first=await runStravaAnalysisBatch(options);
 assert.equal(first.reason,'batch-complete');assert.equal(requested.length,STRAVA_ANALYSIS_BATCH_LIMIT);
 const second=await runStravaAnalysisBatch(options);
 assert.equal(second.reason,'complete');assert.equal(completed.size,40);assert.equal(new Set(requested).size,40);
});
test('rate limit and authorization stop immediately without caching the failed ride',async()=>{
 const completed=new Map();let calls=0;
 const options={rows:[row],completed,owner:'a',getOwner:()=> 'a',confirmed:true,now:()=>1000,
  request:async()=>{calls++;return {ok:false,status:429};},analyze:async()=>({})};
 assert.deepEqual(await runStravaAnalysisBatch(options),{reason:'rate-limit',retryAt:901000,done:0,remaining:1});
 assert.equal(calls,1);assert.equal(completed.size,0);
 assert.equal((await runStravaAnalysisBatch({...options,request:async()=>({ok:false,status:403})})).reason,'authorization');
 assert.equal(nextStravaWindow(1000,true),86401000);
});
test('quota guard stops after a successful result and account changes prevent caching',async()=>{
 const completed=new Map();let owner='a';
 const options={rows:[row,{...row,id:'strava-export-124'}],completed,owner:'a',getOwner:()=>owner,confirmed:true,wait:async()=>{},
  request:async()=>({ok:true,status:200,data:{activity:{},streams:{},rateLimit:{readLimit15Min:100,readUsage15Min:96}}}),
  analyze:async r=>({id:r.id}),now:()=>1000};
 assert.equal((await runStravaAnalysisBatch(options)).reason,'rate-limit');assert.equal(completed.size,1);
 await assert.rejects(runStravaAnalysisBatch({...options,completed:new Map(),request:async()=>{owner='b';return {ok:true,data:{}};}}),/Account changed/);
 await assert.rejects(runStravaAnalysisBatch({...options,confirmed:false}),/consent/);
});

test('manager binds the authenticated owner and abort signal to each request',async()=>{
 let owner='a',args;
 const manager=createStravaAnalysisManager({getOwner:()=>owner,
  request:async(...a)=>{args=a;return {ok:true,status:200,data:response()};},
  makeWorker:()=>({analyze:async r=>({id:r.id}),close(){}})});
 await manager.start({owner,rows:[row],confirmed:true});
 assert.equal(args[0],'123');assert.equal(args[1],'a');assert.ok(args[2] instanceof AbortSignal);
 assert.equal(manager.getResults('a').length,1);
 owner='b';assert.deepEqual(manager.getResults('a'),[]);assert.deepEqual(manager.getResults('b'),[]);
 manager.reset();assert.deepEqual(manager.getResults('a'),[]);
});
