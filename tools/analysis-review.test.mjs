import test from 'node:test';
import assert from 'node:assert/strict';
import {activityGranularity,adjacentMonth,findRideRows} from '../assets/analysis-workspace-model.mjs';
import {highestComparisonSide} from '../assets/analysis-advanced-model.mjs';
import {compactDuration,sensorMonthlySeries} from '../assets/analysis-dashboard-charts.mjs';
import {yearProjection,progressMonthEnds} from '../assets/analysis-year-charts.mjs';
import {recordedClimbs} from '../assets/analysis-recorded-climbs.mjs';
import {rideDateContext} from '../assets/activity-analysis-chart.js';
import {loadOptionalWeatherModel} from '../assets/history-enrichment-ui.mjs';

test('calendar granularity, adjacent months and Unicode search',()=>{
 assert.equal(activityGranularity({start:'2026-01-01',end:'2026-02-01'}),'day');
 assert.equal(activityGranularity({start:'2026-01-01',end:'2026-05-01'}),'week');
 assert.equal(activityGranularity({start:'2012-01-01',end:'2026-12-24'}),'month');
 assert.equal(adjacentMonth('2026-01',-1,['2026-01','2026-02']),null);
 assert.equal(adjacentMonth('2026-01',1,['2026-01','2026-02']),'2026-02');
 assert.equal(findRideRows([{routeName:'Rit ❤️ Café'}],{query:'❤️ Cafe\u0301'}).length,1);
});
test('comparison only marks a genuinely higher measured value',()=>{
 assert.equal(highestComparisonSide(4,5),'b');assert.equal(highestComparisonSide(5,4),'a');
 assert.equal(highestComparisonSide(0,0),null);assert.equal(highestComparisonSide(null,4),null);
});
test('compact durations and monthly sensor means preserve missing and zero',()=>{
 assert.equal(compactDuration(123*3600+5*60,900*3600,'nl'),'123,1 h');
 const s=sensorMonthlySeries([{day:'2026-01-01',averagePower:0},{day:'2026-01-02',averagePower:200},{day:'2026-02-01',averagePower:null}],'averagePower');
 assert.deepEqual(s,[{month:'2026-01',count:2,mean:100,min:0,max:200},{month:'2026-02',count:0,mean:null,min:null,max:null}]);
});
test('forecast requires full year-to-date selection and preserves missing measurements',()=>{
 const rows=[{day:'2026-01-01',distanceMeters:1000,ascentMeters:null,movingSeconds:null,type:'outdoor'}],period={start:'2026-01-01',end:'2026-01-11'};
 const p=yearProjection(rows,period,'2026-01-10','distanceMeters');assert.equal(p.elapsed,10);assert.equal(p.estimate,36500);
 assert.equal(yearProjection(rows,{start:'2026-01-02',end:period.end},'2026-01-10','distanceMeters'),null);
 assert.equal(yearProjection(rows,period,'2026-01-10','ascentMeters').estimate,null);
 assert.equal(progressMonthEnds([{year:2026,points:[{day:'2026-01-01',value:1},{day:'2026-01-02',value:2}]}])[0].months['01'].value,2);
});
test('climbs require continuous verified samples',()=>{
 const samples=Array.from({length:11},(_,i)=>({elapsed:i*10,distanceMeters:i*100,elevation:i*6,segment:0}));
 // Ten-second intervals are within the twelve-second recording limit.
 const ride={id:'native',source:'vride',samples};assert.equal(recordedClimbs(ride)[0].gain,60);
 assert.equal(recordedClimbs({...ride,samples:samples.map((p,i)=>({...p,segment:i<5?0:1}))}).length,0);
 assert.throws(()=>recordedClimbs({...ride,source:'strava-api'}));
});
test('date context uses calendar days and optional model requires consent',async()=>{
 assert.deepEqual(rideDateContext('2024-01-01T12:00:00Z',new Date('2025-01-01T12:00:00Z'),'UTC'),{days:366,months:12,years:1,season:'winter'});
 const ride={checkpoints:[{kind:'start',at:'2020-01-01T12:00:00Z',latitude:52,longitude:4,sourceKind:'user-original-file'}]};
 let calls=0;await assert.rejects(loadOptionalWeatherModel(ride,{checkpoints:[{status:'missing'}]},{},new Date('2026-12-24T12:00:00Z'),()=>{calls++;}));assert.equal(calls,0);
});
