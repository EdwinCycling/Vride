import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTrainingSensors,readTrainingSensors} from '../assets/strava-training-sensors.mjs';
import {summarizeStravaStreams} from '../assets/strava-stream-analysis.mjs';
import {stravaTrainingActivities,stravaInsightActivities} from '../assets/training-strava-enrichment.mjs';
import {createTrainingInsightsSource} from '../assets/training-insights-details.mjs';
import {buildTrainingView} from '../assets/training-ui-model.mjs';
import {buildTrainingInsights} from '../assets/training-insights-model.mjs';
import {createStravaAutoSync,createMemoryAutoStore,rideFingerprint,TRAINING_SENSOR_UPGRADE_BATCH} from '../assets/strava-auto-sync.mjs';
import {cloudStatusAfterOperation} from '../firebase/cloud-storage-watcher.mjs';
import {normalizeEnrichmentEntry} from '../netlify/functions/strava/enrichment.mjs';

const day='2026-12-20',startedAt=day+'T10:00:00.000Z';
const ride=id=>({id:'strava-export-'+id,stravaActivityId:String(id),source:'strava-api',type:'outdoor',rideType:'outdoor',
 startedAt,day,routeName:'Rit',distanceMeters:1000,movingSeconds:100,elapsedSeconds:100,
 summaryMetrics:{averagePower:200,weightedAveragePower:210}});
function response(r){
 const time=Array.from({length:101},(_,i)=>i);
 return {ok:true,status:200,data:{activity:{...r,stravaDetailMetadata:{}},streams:{time,distance:time.map(i=>i*10),
  heartrate:time.map(()=>140),watts:time.map(()=>200)}}};
}
const ftpTimeline=[{effectiveAt:'2026-01-01T00:00:00.000Z',watts:250}];

test('sensor summaries respect gaps, stationary intervals, duration and missing channels',()=>{
 const s=[{elapsed:0,segment:0,distanceMeters:0,heartRate:140,power:200},
  {elapsed:2,segment:0,distanceMeters:20,heartRate:142,power:210},
  {elapsed:4,segment:0,distanceMeters:20,heartRate:150,power:250},
  {elapsed:30,segment:1,distanceMeters:40,heartRate:150,power:250},
  {elapsed:32,segment:1,distanceMeters:60,heartRate:null,power:0}];
 const bins=summarizeTrainingSensors(s,3);
 assert.deepEqual(bins.heartRate,[{value:141,seconds:2}]);
 assert.deepEqual(bins.power,[{value:125,seconds:1},{value:205,seconds:2}]);
 assert.deepEqual(readTrainingSensors(bins,3),{heartRate:bins.heartRate,power:bins.power});
 assert.equal(readTrainingSensors({...bins,power:[{value:200,seconds:4}]},3),null);
 assert.equal(readTrainingSensors({...bins,version:99},3),null);
 assert.equal(summarizeTrainingSensors(s,0),null);
 const indoor=summarizeTrainingSensors(s.slice(1,3),2,{indoor:true});
 assert.equal(indoor.heartRate[0].seconds,2);
});

test('derived sensors survive server normalization and feed both Training views with honest coverage',()=>{
 const r=ride(1),analysis=summarizeStravaStreams(r,response(r).data);
 assert.equal(analysis.trainingSensors.heartRate[0].value,140);
 const normalized=normalizeEnrichmentEntry({id:r.id,fingerprint:rideFingerprint(r),checkedAt:1,result:analysis});
 assert.deepEqual(normalized.result.trainingSensors,analysis.trainingSensors);
 const studio=stravaTrainingActivities([r, {...ride(2),summaryMetrics:{}}],[analysis],{dayOf:()=>day});
 const view=buildTrainingView({asOfDay:day,weekContaining:day,ftpTimeline,measuredActivities:studio,selectedEffortRideId:r.id});
 assert.equal(view.measuredCount,0);
 assert.equal(view.rideDrilldown.selected.threshold,null);
 assert.equal(view.rideDrilldown.selected.metrics.normalizedPowerWatts,null);
 assert.equal(view.rideDrilldown.selected.metrics.trainingLoad,100*100/3600*(210/250)**2);
 assert.equal(view.powerZones.estimatedClassifiedSeconds,100);
 assert.equal(view.powerZones.measuredSeconds,0);
 assert.equal(view.powerZones.unmeasuredSeconds,100);
 assert.equal(view.studioSeries.days.find(d=>d.startDay===day).observedRideCount,2);
 const activities=stravaInsightActivities([r],[analysis]);
 const insights=buildTrainingInsights({rows:[r],activities,asOfDay:day,ftpTimeline,maxHeartRate:190,archiveComplete:true});
 assert.equal(insights.zones.heartRate.measuredSeconds,100);
 assert.equal(insights.zones.power.measuredSeconds,100);
 assert.equal(insights.zones.power.estimated,true);
});

test('partial legacy results merge with requested streams and refresh without leaking accounts',async()=>{
 const r=ride(1);let owner='a',stored=[{id:r.id,source:'strava-owner-streams',power:[{durationSeconds:300,watts:310}]}],reads=0;
 const source=createTrainingInsightsSource({getOwner:()=>owner,getRides:async()=>[r],discoverYears:async()=>[2026],loadYears:async()=>{},
  getStravaAutoResults:uid=>uid==='a'?stored:[],requestStravaStreams:async()=>{reads++;return response(r);},canAutoLoadDetails:async()=>true,
  wait:async()=>{},timezone:()=>'UTC',now:()=>new Date(startedAt)});
 const options={startDay:day,endDay:day,types:['outdoor']};
 assert.equal((await source.getSnapshot()).measuredActivities[0].activity.powerEfforts[0].watts,310);
 assert.equal(await source.canAutoLoad(options),true);
 const loaded=await source.loadDetails(options);
 assert.ok(loaded.activities[0].activity.heartRateSamples.length);
 assert.equal(loaded.activities[0].activity.powerEfforts.find(e=>e.durationSeconds===300).watts,310);
 await source.loadDetails(options);assert.equal(reads,1);
 stored=[summarizeStravaStreams(r,response(r).data)];source.invalidate();
 assert.equal((await source.getSnapshot()).measuredActivities[0].activity.heartRateSamples[0].value,140);
 owner='b';source.invalidate();assert.equal((await source.getSnapshot()).measuredActivities.length,0);
 source.reset();stored=[];assert.equal((await source.getSnapshot()).measuredActivities.length,0);
});

test('rate limits leave legacy details retryable and preserve stored efforts',async()=>{
 const r=ride(1);let limited=true,reads=0;
 const source=createTrainingInsightsSource({getOwner:()=>'a',getRides:async()=>[r],discoverYears:async()=>[2026],loadYears:async()=>{},
  getStravaAutoResults:()=>[{id:r.id,power:[{durationSeconds:300,watts:300}]}],
  requestStravaStreams:async()=>{reads++;return limited?{status:429,retryAt:123}:response(r);},
  wait:async()=>{},timezone:()=>'UTC',now:()=>new Date(startedAt)});
 const opts={startDay:day,endDay:day,types:['outdoor']};
 let result=await source.loadDetails(opts);assert.equal(result.rateLimited,true);assert.equal(result.retryAt,123);
 assert.equal(result.activities[0].activity.powerEfforts[0].watts,300);
 limited=false;result=await source.loadDetails(opts);assert.equal(result.rateLimited,false);assert.equal(reads,2);
});

test('legacy sensor upgrades are bounded, prioritize new rides and preserve prior data on 404',async()=>{
 const rows=Array.from({length:TRAINING_SENSOR_UPGRADE_BATCH+2},(_,i)=>ride(i+1));
 const store=createMemoryAutoStore(),calls=[];
 for(const r of rows.slice(0,-1))await store.put('a',{owner:'a',id:r.id,fingerprint:rideFingerprint(r),fetchedAt:1,
  analysis:{id:r.id,source:'strava-owner-streams',power:[{durationSeconds:300,watts:310}]},
  checkpoints:[{kind:'start',geoPlace:'Utrecht'}]});
 const sync=createStravaAutoSync({getOwner:()=>'a',getStatus:()=>({syncEnabled:true}),runIndex:async()=>({status:'done'}),listRides:async()=>rows,
  fetchDetails:async id=>{calls.push(id);return id==='1'?{ok:false,status:404}:response(ride(id));},
  analyze:async r=>({id:r.id,source:'strava-owner-streams',power:[{durationSeconds:300,watts:300}],
   trainingSensors:{version:1,heartRate:[{value:140,seconds:100}],power:[]}}),
  store,sleep:async()=>{},setTimer:()=>0,clearTimer:()=>{},now:()=>1000});
 await sync.start();
 assert.equal(calls[0],String(rows.length));assert.equal(calls.length,TRAINING_SENSOR_UPGRADE_BATCH+1);
 await sync.cycle();assert.equal(calls.length,rows.length);
 const one=(await store.list('a')).find(e=>e.id===rows[0].id);
 assert.equal(one.unavailable,false);assert.equal(one.analysis.power[0].watts,310);
 assert.equal(one.analysis.trainingSensors.unavailable,true);assert.equal(one.checkpoints[0].geoPlace,'Utrecht');
 await sync.cycle();assert.equal(calls.length,rows.length);
});

test('successful cloud operations preserve readiness and failed operations remain visible',()=>{
 const ready={state:'ready',errors:[]};
 assert.equal(cloudStatusAfterOperation(ready,{state:'saved',key:'a'}),ready);
 assert.equal(cloudStatusAfterOperation(ready,{state:'local-delete',key:'a'}),ready);
 const error={state:'error',key:'a'};assert.equal(cloudStatusAfterOperation(ready,error),error);
 assert.equal(cloudStatusAfterOperation(error,{state:'saved',key:'b'}),error);
 assert.equal(cloudStatusAfterOperation(error,{state:'saved',key:'a'}).state,'ready');
 const conflict={state:'conflict',key:'a'};assert.equal(cloudStatusAfterOperation(conflict,{state:'saved',key:'a'}),conflict);
});
