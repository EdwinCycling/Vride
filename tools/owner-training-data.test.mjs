import {test} from 'node:test';import assert from 'node:assert/strict';
import {createOwnerTrainingDataLoader} from '../assets/owner-training-data.mjs';
import {buildTrainingView} from '../assets/training-ui-model.mjs';
const date='2026-12-22T11:00:00.000Z',id='ride-'+Date.parse(date);
const row={id,startedAt:date,nativeMeasurementExpected:true,samples:[{power:999}]};
const evidence={schemaVersion:1,method:'vride-measured-observed-second-v1',startedAt:date,finalized:true,elapsedMs:600000,activeSpansMs:[[0,600000]],observations:Array.from({length:600},(_,i)=>[i,500,200,'cps','power-meter',1])};
const setup=(over={})=>({owner:'me',getOwner:()=> 'me',listNativeRides:async()=>[row],getEvidenceStore:()=>({readEvidence:async()=>evidence}),now:()=>new Date('2026-12-23T12:00Z'),...over});
test('native finalized observed power loads, missing FTP and days stay unknown',async()=>{
 const data=await createOwnerTrainingDataLoader(setup())(),view=buildTrainingView({...data,weekContaining:data.asOfDay});
 assert.equal(data.measuredActivities.length,1);assert.equal(view.records[0].watts,200);
 assert.equal(view.ftp,null);assert.equal(view.trend,null);assert.equal(view.weekly.actual.load,null);assert.equal(view.weekly.actual.durationSeconds,null);assert.deepEqual(data.dayStatus,[]);
});
test('no legacy, API, archive, duplicate or unmarked summaries requested',async()=>{
 let called=0;const items=[row,{...row,source:'strava-api'}, {...row,id:'ride-1760000000000',startedAt:new Date(1760000000000).toISOString(),source:'strava-export'}, {...row,id:'legacy-123'}, {...row,id:'ride-1760000000001',startedAt:new Date(1760000000001).toISOString(),nativeMeasurementExpected:false}];
 const d=await createOwnerTrainingDataLoader(setup({listNativeRides:()=>items,getEvidenceStore:()=>({readEvidence:()=>{called++;return evidence;}})}))();
 assert.equal(called,0);assert.equal(d.measuredActivities.length,0);
});
test('reject checkpoint, wrong startedAt, original-file method and corrupt/absent evidence',async()=>{
 for(const bad of [{...evidence,finalized:false},{...evidence,startedAt:'2026-12-22T11:00:01.000Z'},{...evidence,method:'vride-owner-original-observed-second-v1'},{...evidence,observations:[[4,500,999,'simulation','simulation',1]]},null]){
  const d=await createOwnerTrainingDataLoader(setup({getEvidenceStore:()=>({readEvidence:()=>bad})}))();assert.equal(d.measuredActivities.length,0);
 }
});
test('owner changes mid-read fail closed, not partial cross-account output',async()=>{
 let owner='me';const load=createOwnerTrainingDataLoader(setup({getOwner:()=>owner,getEvidenceStore:()=>({readEvidence:()=>{owner='other';return evidence;}})}));
 await assert.rejects(load,/Account changed/);
});
test('explicit timestamped historical FTP allowed; no default fabricated when absent',async()=>{
 const load=createOwnerTrainingDataLoader(setup({loadOwnerFtpTimeline:()=>[{effectiveAt:'2026-12-23T07:00:00Z',watts:240}]}));
 const data=await load(),view=buildTrainingView({...data,weekContaining:data.asOfDay});assert.equal(view.ftp.watts,240);assert.equal(view.weekly.actual.load,null);assert.equal(view.trend,null);
});
test('partial real observations never filled; rejected/unavailable evidence disclosed',async()=>{
 const d=await createOwnerTrainingDataLoader(setup({getEvidenceStore:()=>({readEvidence:()=>({...evidence,observations:evidence.observations.slice(0,20)})})}))();
 const v=buildTrainingView({...d,weekContaining:d.asOfDay});assert.equal(v.records[0].status,'observed-partial');assert.equal(v.records[1].watts,null);
});
import {readFileSync} from 'node:fs';
test('observed week subtotal counts only measured seconds and work, never promotes unknown week to complete',async()=>{
 const d=await createOwnerTrainingDataLoader(setup({getEvidenceStore:()=>({readEvidence:()=>({...evidence,observations:evidence.observations.slice(0,20)})})}))();
 const current=buildTrainingView({...d,weekContaining:d.asOfDay});assert.deepEqual(current.observedWeek,{rideCount:1,seconds:20,workKj:4,loadCount:0,knownLoad:0});assert.equal(current.weekly.actual.durationSeconds,null);assert.equal(current.weekly.actual.load,null);assert.equal(current.trend,null);
 const previous=buildTrainingView({...d,weekContaining:'2026-12-15'});assert.equal(previous.observedWeek,null);
});
test('training entrypoint checks signed-in owner, ready cloud data, and excludes private QA/test trainer before loading',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');const line=html.split('\n').find(x=>x.includes("$('openTrainingWorkspace').onclick="));
 assert.ok(html.includes('generation===trainingGeneration'));assert.ok(html.includes("sessionStorage.getItem('vride-firebase-ready')"));assert.ok(html.includes('privateQa:PRIVATE_SOURCE_QA,testTrainer:testTrainerEnabled'));assert.ok(line.includes('listNativeRides:()=>localHistoryRows()'));assert.ok(line.includes('createTrainingLaunchScope'));assert.ok(html.includes('vride-auth-state-changing\',resetTrainingWorkspace'));const launcher=readFileSync(new URL('../assets/owner-training-launcher.mjs',import.meta.url),'utf8');assert.ok(launcher.includes('user.isAnonymous===false'));assert.ok(launcher.includes("cloudState==='ready'"));
});
test('day-level evidence candidate coverage derived from the same existing bounded reads, no extra requests',async()=>{const item=d=>({...row,id:'ride-'+Date.parse(d),startedAt:d});const miss=item('2026-12-21T11:00:00.000Z'),older=item('2026-12-15T11:00:00.000Z');let reads=0;const data=await createOwnerTrainingDataLoader(setup({maxRides:2,listNativeRides:()=>[row,miss,older],getEvidenceStore:()=>({readEvidence:id=>{reads++;return id===row.id?evidence:null;}})}))();assert.equal(reads,2);assert.deepEqual(data.evidenceDays.map(d=>[d.candidates,d.accepted,d.unavailable,d.limited]),[[1,1,0,0],[1,0,1,0],[1,0,0,1]]);const x=buildTrainingView({...data,weekContaining:data.asOfDay}).weekComparison;assert.equal(x.selected.candidateCount,2);assert.equal(x.selected.rides,1);assert.equal(x.previous.candidateCount,1);assert.equal(x.previous.rides,null);});
