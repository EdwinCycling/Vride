import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainingStudioSeries} from '../assets/training-studio-analytics.mjs';
import {buildTrainingView} from '../assets/training-ui-model.mjs';

const weekly={startDay:'2026-01-05',endDay:'2026-01-11'};
const asOfDay='2026-01-07';
const workout=(day,seconds,load,watts)=>({day,compiled:{durationSeconds:seconds},estimate:{estimatedLoad:load,normalizedTargetWatts:watts}});
const ride=(day,activeSeconds,measuredSeconds,load)=>({day,load,analysis:{activeDurationSeconds:activeSeconds,measuredSeconds}});

test('calendar windows cross years and aggregate only measured rides through the as-of day',()=>{
 const result=buildTrainingStudioSeries({weekly,asOfDay,
  workouts:[workout('2025-11-17',600,10,200),workout('2026-01-05',1200,20,200),workout('2026-01-11',600,5,100),workout('2026-01-12',600,8,100)],
  valid:[ride('2025-11-17',900,800,12),ride('2026-01-05',1200,1000,18),ride('2026-01-05',400,300,null),ride('2026-01-06',600,0,20),ride('2026-01-08',1000,1000,30),ride('2026-01-12',900,900,20)],
  evidenceDays:[{day:'2025-11-17',candidates:1},{day:'2026-01-05',candidates:3},{day:'2026-01-08',candidates:2}]
 });
 assert.equal(result.days.length,7);assert.equal(result.weeks.length,8);
 assert.equal(result.weeks[0].startDay,'2025-11-17');assert.equal(result.weeks[0].endDay,'2025-11-23');
 assert.equal(result.weeks.at(-1).startDay,'2026-01-05');assert.equal(result.weeks.at(-1).endDay,'2026-01-11');
 assert.deepEqual(result.days[0],{startDay:'2026-01-05',endDay:'2026-01-05',plannedCount:1,plannedSeconds:1200,plannedLoad:20,observedRideCount:2,observedActiveSeconds:1600,observedMeasuredSeconds:1300,observedEstimatedSeconds:null,observedLoad:18,loadRideCount:1,candidateCount:3});
 assert.deepEqual(result.weeks.at(-1),{startDay:'2026-01-05',endDay:'2026-01-11',plannedCount:2,plannedSeconds:1800,plannedLoad:25,observedRideCount:2,observedActiveSeconds:1600,observedMeasuredSeconds:1300,observedEstimatedSeconds:null,observedLoad:18,loadRideCount:1,candidateCount:3});
 assert.equal(result.days[3].observedRideCount,0);assert.equal(result.days[3].observedLoad,null);assert.equal(result.days[3].candidateCount,null);
});

test('missing FTP propagates planned load, while zero is a valid measured load',()=>{
 const s=buildTrainingStudioSeries({weekly,asOfDay,workouts:[workout('2026-01-05',600,10,null),workout('2026-01-05',600,5,100),workout('2026-01-06',600,0,0)],
  valid:[ride('2026-01-05',600,600,0),ride('2026-01-06',600,200,null)],evidenceDays:[]});
 assert.equal(s.days[0].plannedLoad,null);assert.equal(s.days[1].plannedLoad,0);assert.equal(s.days[2].plannedLoad,0);
 assert.equal(s.weeks.at(-1).plannedLoad,null);assert.equal(s.days[0].observedLoad,0);assert.equal(s.days[0].loadRideCount,1);
 assert.equal(s.days[1].observedLoad,null);assert.equal(s.days[1].observedMeasuredSeconds,200);
 assert.equal(s.days[2].observedActiveSeconds,null);assert.equal(s.days[2].candidateCount,0);
});

test('unknown evidence is distinct from no candidates and entirely future weeks are not observed',()=>{
 const unknown=buildTrainingStudioSeries({weekly,asOfDay});
 assert.ok(unknown.days.every(d=>d.candidateCount===null));assert.equal(unknown.weeks.at(-1).candidateCount,null);
 const future=buildTrainingStudioSeries({weekly,asOfDay:'2025-12-01',evidenceDays:[{day:'2026-01-05',candidates:3}],valid:[ride('2026-01-05',600,600,20)]});
 assert.equal(future.weeks.at(-1).candidateCount,null);assert.equal(future.weeks.at(-1).observedRideCount,0);
 assert.equal(future.weeks.at(-1).observedMeasuredSeconds,null);
 assert.throws(()=>buildTrainingStudioSeries({weekly:{...weekly,endDay:'2026-01-12'},asOfDay}),RangeError);
 assert.throws(()=>buildTrainingStudioSeries({weekly,asOfDay:'2026-02-30'}),RangeError);
});

test('training view includes the series and handles planning without FTP',()=>{
 const plan=[{id:'p1',name:'Rustig',day:'2026-01-05',steps:[{kind:'steady',durationSeconds:1200,percentFtp:60}]}];
 const args={plan,weekContaining:'2026-01-07',asOfDay};
 const noFtp=buildTrainingView(args).studioSeries;
 assert.equal(noFtp.days[0].plannedCount,1);assert.equal(noFtp.days[0].plannedSeconds,1200);assert.equal(noFtp.days[0].plannedLoad,null);
 const withFtp=buildTrainingView({...args,ftpTimeline:[{effectiveAt:'2026-01-01T00:00:00Z',watts:250}]}).studioSeries;
 assert.ok(withFtp.days[0].plannedLoad>0);assert.equal(withFtp.days[1].plannedLoad,0);
});
