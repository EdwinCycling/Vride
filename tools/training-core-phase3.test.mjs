import test from 'node:test';
import assert from 'node:assert/strict';
import {compileFtpTimeline, ftpAt, analyseMeasuredPower, bestMeasuredEfforts} from '../assets/training-power-core.mjs';
import {fitnessSeries, weeklyPlanActual, compileWorkout, workoutTargetAt, estimatedWorkoutLoad} from '../assets/training-planning-core.mjs';
const date='2026-12-01T10:00:00+01:00';
const ftp=compileFtpTimeline([{effectiveAt:'2026-01-01T00:00:00Z',watts:200},{effectiveAt:'2026-12-01T11:00:00+01:00',watts:240}]);
const segment=(startSecond,duration,watts,source='power-meter')=>({startSecond,durationSeconds:duration,source,watts:Array.from({length:duration},(_,i)=>typeof watts==='function'?watts(i):watts)});
const req=(segments,activeDurationSeconds,overrides={})=>({startedAt:date,activeDurationSeconds,segments,ftpTimeline:ftp,...overrides});
const near=(actual,expected,eps=1e-8)=>assert.ok(Math.abs(actual-expected)<eps,`${actual} != ${expected}`);
test('FTP timeline uses effective instant, no future or inferred threshold',()=>{
 assert.equal(ftpAt(ftp,date).watts,200);assert.equal(ftpAt(ftp,'2026-12-01T10:00:00Z').watts,240);
 assert.equal(ftpAt(ftp,'2025-01-01T00:00:00Z'),null);
 assert.throws(()=>compileFtpTimeline([{effectiveAt:'2026-01-01',watts:200}]));
 assert.throws(()=>compileFtpTimeline([{effectiveAt:'2026-01-01T00:00:00Z',watts:0}]));
 assert.throws(()=>compileFtpTimeline([{effectiveAt:date,watts:200},{effectiveAt:'2026-12-01T09:00:00Z',watts:210}]));
});
test('constant measured one hour FTP gives normalized 200W, IF=1, load=100, work=720kJ',()=>{
 const result=analyseMeasuredPower(req([segment(0,3600,200)],3600));
 assert.equal(result.status,'complete');near(result.normalizedPowerWatts,200);near(result.intensityFactor,1);near(result.trainingLoad,100);near(result.workKj,720);
 assert.equal(result.windowCount,3571);assert.equal(result.ftpWatts,200);
});
test('measured zero valid; null, simulated, summary and unknown are not measured zeros',()=>{
 let r=analyseMeasuredPower(req([segment(0,600,0)],600)); assert.equal(r.trainingLoad,0);assert.equal(r.normalizedPowerWatts,0);
 for(const power of [null,undefined,NaN,'200',-1]) {r=analyseMeasuredPower(req([segment(0,600,i=>i===10?power:200)],600));assert.equal(r.trainingLoad,null);assert.equal(r.normalizedPowerWatts,null);assert.equal(r.measuredSeconds,599);}
 for(const source of ['estimated','summary','simulated','unknown']) {r=analyseMeasuredPower(req([segment(0,600,200,source)],600)); assert.equal(r.measuredSeconds,0);assert.equal(r.trainingLoad,null);}
});
test('NP uses rolling thirty measured seconds, fourth power, fourth root',()=>{
 const p=Array.from({length:600},(_,i)=>i<300?0:300);
 const expected=Math.pow(p.slice(29).reduce((sum,_,i)=>sum+Math.pow(p.slice(i,i+30).reduce((a,b)=>a+b)/30,4),0)/571,0.25);
 near(analyseMeasuredPower(req([segment(0,600,i=>p[i])],600)).normalizedPowerWatts,expected);
});
test('short efforts and missing FTP suppress load and/or normalized power',()=>{
 assert.equal(analyseMeasuredPower(req([segment(0,599,200)],599)).normalizedPowerWatts,null);
 let r=analyseMeasuredPower(req([segment(0,600,200)],600,{ftpTimeline:[]}));assert.equal(r.normalizedPowerWatts,200);assert.equal(r.intensityFactor,null);assert.equal(r.trainingLoad,null);
});
test('pause resets rolling window, overlap rejected, missing active duration leaves load empty',()=>{
 const r=analyseMeasuredPower(req([segment(0,600,200),segment(660,600,200)],1200));
 assert.equal(r.windowCount,1142);assert.equal(r.trainingLoad,1200/3600*100);
 assert.throws(()=>analyseMeasuredPower(req([segment(0,600,200),segment(599,10,200)],610)));
 assert.equal(analyseMeasuredPower(req([segment(0,600,200)],610)).trainingLoad,null);
 const fragmented=Array.from({length:20},(_,i)=>segment(i*40,30,200));
 assert.equal(analyseMeasuredPower(req(fragmented,600)).normalizedPowerWatts,null);
});
test('best effort respects physical gaps, missing readings and measured source',()=>{
 const result=bestMeasuredEfforts(req([segment(0,100,100),segment(150,30,300),segment(181,40,i=>i===20?null:350)],170),[5,30,60,180]);
 assert.equal(result[0].watts,350);assert.equal(result[1].watts,300);assert.equal(result[2].watts,100);assert.equal(result[3].watts,null);
 assert.equal(result[1].startSecond,150);assert.equal(result[0].status,'observed-partial');
});
test('fitness/fatigue EWMA with explicit baseline, confirmed rest, start-of-day form',()=>{
 const days=fitnessSeries({startDay:'2026-12-01',endDay:'2026-12-03',baseline:{day:'2026-11-30',fitness:40,fatigue:45},days:[{day:'2026-12-01',status:'complete',load:100},{day:'2026-12-02',status:'rest'},{day:'2026-12-03',status:'complete',load:0}]});
 near(days[0].fitness,40+(100-40)*(1-Math.exp(-1/42)));near(days[0].fatigue,45+(100-45)*(1-Math.exp(-1/7)));near(days[0].form,-5);
 near(days[1].fitness,days[0].fitness*Math.exp(-1/42));near(days[1].form,days[0].fitness-days[0].fatigue);
 assert.equal(days[1].load,0);
});
test('unknown days not rest; prior unknown cannot be silently re-seeded',()=>{
 const r=fitnessSeries({startDay:'2026-12-01',endDay:'2026-12-03',baseline:{day:'2026-11-30',fitness:40,fatigue:45},days:[{day:'2026-12-02',status:'complete',load:100},{day:'2026-12-03',status:'rest'}]});
 assert.equal(r[0].load,null);assert.equal(r[0].fitness,null);assert.equal(r[1].fitness,null);assert.equal(r[2].fitness,null);
 assert.throws(()=>fitnessSeries({startDay:'2026-12-01',endDay:'2026-12-02',baseline:{day:'2026-11-29',fitness:40,fatigue:45},days:[]}));
});
test('weekly planning Monday to Sunday, known subtotal vs missing, future planned separate',()=>{
 const r=weeklyPlanActual({weekContaining:'2026-12-30',asOfDay:'2026-12-30',planned:[{id:'p',day:'2026-12-28',durationSeconds:3600,estimatedLoad:75},{id:'q',day:'2027-01-01',durationSeconds:1800,estimatedLoad:null}],actual:[{id:'a',day:'2026-12-28',durationSeconds:3500,load:70},{id:'b',day:'2026-12-30',durationSeconds:600,load:null}],dayStatus:[{day:'2026-12-28',status:'complete'},{day:'2026-12-29',status:'rest'}]});
 assert.equal(r.startDay,'2026-12-28');assert.equal(r.endDay,'2027-01-03');assert.equal(r.actual.knownLoad,70);assert.equal(r.actual.load,null);assert.equal(r.actual.knownDurationSeconds,4100);
 assert.equal(r.planned.knownLoad,75);assert.equal(r.planned.load,null);assert.equal(r.days[4].state,'future');assert.equal(r.difference.load,null);
});
test('workout repeats and ramps validated; exact boundary and end',()=>{
 const w=compileWorkout({id:'s',name:'Synthetic',steps:[{kind:'steady',durationSeconds:300,percentFtp:50},{kind:'repeat',count:2,steps:[{kind:'ramp',durationSeconds:120,fromPercentFtp:70,toPercentFtp:100},{kind:'steady',durationSeconds:60,percentFtp:40}]}]});
 assert.equal(w.durationSeconds,660);assert.equal(w.intervals.length,5);near(workoutTargetAt(w,300,200).watts,140);near(workoutTargetAt(w,360,200).watts,170);near(workoutTargetAt(w,420,200).watts,80);assert.equal(workoutTargetAt(w,660,200),null);assert.equal(workoutTargetAt(w,0,null).watts,null);
 assert.equal(estimatedWorkoutLoad(w,200).kind,'planned-estimate');assert.ok(estimatedWorkoutLoad(w,200).estimatedLoad>0);
});
test('structured malformed plans fail closed',()=>{
 for(const steps of [[{kind:'steady',durationSeconds:0,percentFtp:70}],[{kind:'steady',durationSeconds:50,percentFtp:-1}],[{kind:'repeat',count:10000,steps:[]}],[{kind:'steady',durationSeconds:100000,percentFtp:70}],[{kind:'free',durationSeconds:600}]]) assert.throws(()=>compileWorkout({id:'x',name:'x',steps}));
});

test('original second observations require explicit source, do not fill holes or duplicates',async()=>{
 const {assembleMeasuredActivity}=await import('../assets/training-power-core.mjs');
 const observations=Array.from({length:600},(_,i)=>({offsetSeconds:i+0.25,watts:200,source:'power-meter'}));
 const make=items=>assembleMeasuredActivity({startedAt:date,activeSpans:[{startSecond:0,durationSeconds:600}],observations:items,ftpTimeline:ftp});
 let a=make(observations);assert.equal(analyseMeasuredPower(a).normalizedPowerWatts,200);
 a=make(observations.slice(1));assert.equal(a.assembly.ambiguousOrMissingSeconds,1);assert.equal(analyseMeasuredPower(a).trainingLoad,null);
 a=make([...observations,{offsetSeconds:20.8,watts:200,source:'power-meter'}]);assert.equal(a.assembly.ambiguousOrMissingSeconds,1);assert.equal(analyseMeasuredPower(a).normalizedPowerWatts,null);
 a=make(observations.map((v,i)=>i===80?{...v,source:'estimated'}:v));assert.equal(analyseMeasuredPower(a).measuredSeconds,599);
});
test('daily load derives only from complete measured analysis and explicit completeness; absent is unknown not rest',async()=>{
 const {dailyMeasuredLoads}=await import('../assets/training-planning-core.mjs');
 const analysis=analyseMeasuredPower(req([segment(0,3600,200)],3600));
 const activities=[{id:'one',day:'2026-12-01',analysis},{id:'two',day:'2026-12-02',analysis},{id:'missing',day:'2026-12-02',analysis:{trainingLoad:90}}];
 const r=dailyMeasuredLoads({startDay:'2026-12-01',endDay:'2026-12-05',activities,dayStatus:[{day:'2026-12-01',status:'complete'},{day:'2026-12-02',status:'complete'},{day:'2026-12-03',status:'rest'},{day:'2026-12-04',status:'complete'}]});
 assert.equal(r[0].load,100);assert.equal(r[1].load,null);assert.equal(r[1].knownLoad,100);assert.equal(r[2].load,0);assert.equal(r[3].load,null);assert.equal(r[4].load,null);
 assert.throws(()=>dailyMeasuredLoads({startDay:'2026-12-01',endDay:'2026-12-01',activities:[activities[0],activities[0]]}));
});

test('owner-defined zones respect boundaries, historical FTP, exact zero and unknown duration',async()=>{
 const {measuredPowerZones}=await import('../assets/training-power-core.mjs');
 const zones=[{id:'a',label:'A',upperPercentFtp:50},{id:'b',label:'B',upperPercentFtp:100},{id:'c',label:'C',upperPercentFtp:null}];
 const activity=req([segment(0,600,i=>[0,100,200,null][i%4])],600);
 const r=measuredPowerZones(activity,zones);
 assert.deepEqual(r.zones.map(z=>z.measuredSeconds),[150,150,150]);assert.equal(r.unknownSeconds,150);assert.deepEqual(r.zones.map(z=>z.percentOfActiveDuration),[25,25,25]);
 assert.equal(measuredPowerZones({...activity,ftpTimeline:[]},zones).zones[0].measuredSeconds,null);
 assert.throws(()=>measuredPowerZones(activity,[zones[0],{...zones[1],upperPercentFtp:40},zones[2]]));
});
test('weekly complete-empty is unknown unless rest explicitly confirmed',()=>{
 const r=weeklyPlanActual({weekContaining:'2026-12-28',asOfDay:'2026-12-28',dayStatus:[{day:'2026-12-28',status:'complete'}]});
 assert.equal(r.actual.load,null);assert.equal(r.days[0].state,'unknown');
});

test('forged compiled workout cannot trigger disproportionate loop or wrong target',()=>{
 const fake={durationSeconds:600,intervals:[{kind:'steady',startSecond:0,endSecond:1e9,durationSeconds:1e9,fromPercentFtp:60,toPercentFtp:60}]};
 assert.throws(()=>estimatedWorkoutLoad(fake,200));assert.throws(()=>workoutTargetAt(fake,0,200));
});
import {detectedThresholdEfforts} from '../assets/training-power-core.mjs';
test('threshold blocks stop exactly at every below-threshold, missing, pause and source boundary; no guessed FTP',()=>{
 const s=(start,watts,source='power-meter')=>({startSecond:start,durationSeconds:watts.length,source,watts});const f=(w,n)=>Array(n).fill(w);
 const activity={startedAt:'2026-12-22T10:00:00Z',activeDurationSeconds:185,ftpTimeline:compileFtpTimeline([{effectiveAt:'2026-12-01T00:00:00Z',watts:250}]),segments:[s(0,[...f(250,30),249,...f(300,29),null,...f(260,30)]),s(100,f(270,30)),s(130,f(280,30),'smart-trainer-measured'),s(160,f(500,20),'simulation'),s(200,f(250,14))]};
 const d=detectedThresholdEfforts(activity);assert.equal(d.total,4);assert.deepEqual(d.blocks.map(x=>[x.startSecond,x.endSecondExclusive,x.durationSeconds,x.averageWatts,x.peakWatts]),[[0,30,30,250,250],[61,91,30,260,260],[100,130,30,270,270],[130,160,30,280,280]]);assert.equal(d.thresholdWatts,250);assert.equal(d.blocks[0].percentFtp,100);assert.equal(detectedThresholdEfforts(activity,{maxShown:2}).blocks.length,2);assert.equal(detectedThresholdEfforts(activity,{maxShown:2}).total,4);
 const unknown=detectedThresholdEfforts({...activity,ftpTimeline:[]});assert.equal(unknown.total,null);assert.deepEqual(unknown.blocks,[]);
});
