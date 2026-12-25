import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activitySeries,weekdaySeries,recentSensorSeries,dashboardDistanceAxis,dashboardBucketRides,dashboardCompactAxisFormat,dashboardCompactTickLabel} from '../assets/analysis-dashboard-charts.mjs';
const rows=[{id:'a',day:'2026-01-05',startedAt:'2026-01-05T12:00:00Z',type:'vride',distanceMeters:10000,movingSeconds:3600,ascentMeters:0,averagePower:0,averageHeartRate:null},{id:'b',day:'2026-01-05',startedAt:'2026-01-05T15:00:00Z',type:'outdoor',distanceMeters:20000,movingSeconds:7200,ascentMeters:null,averagePower:180,averageHeartRate:128},{id:'c',day:'2026-02-02',startedAt:'2026-02-02T12:00:00Z',type:'indoor',distanceMeters:null,movingSeconds:null,ascentMeters:null,averagePower:null,averageHeartRate:null},{id:'d',day:'2026-03-03',startedAt:'2026-03-03T12:00:00Z',type:'outdoor',distanceMeters:40000,movingSeconds:7200,ascentMeters:100,averagePower:240,averageHeartRate:140}];
test('activity series selects readable calendar granularity, preserves unknown distance and exact type totals',()=>{const p={start:'2026-01-01',end:'2026-07-01'},s=activitySeries(rows,p,'distanceMeters');assert.equal(s.granularity,'month');assert.deepEqual(s.buckets.slice(0,4).map(x=>[x.key,x.total,x.coverage,x.sessions]),[['2026-01',30000,2,2],['2026-02',null,0,1],['2026-03',40000,1,1],['2026-04',null,0,0]]);assert.equal(s.buckets[0].types.vride,10000);assert.equal(s.buckets[0].types.outdoor,20000);assert.equal(s.buckets[0].types.indoor,null);assert.equal(activitySeries(rows,{start:'2026-01-01',end:'2026-02-01'},'distanceMeters').granularity,'week');assert.equal(activitySeries(rows,{start:'2020-01-01',end:'2026-04-01'},'distanceMeters').granularity,'year');});
test('weekday series is Monday-first, unique active days and missing metrics separate',()=>{const p={start:'2026-01-01',end:'2026-03-01'},s=weekdaySeries(rows,p,'activeDays');assert.equal(s[0].total,2);assert.equal(s[0].sessions,3);assert.equal(s[1].total,null);assert.equal(weekdaySeries(rows,p,'ascentMeters')[0].total,0);});
test('recent sensor series preserves real zero and missing, orders selected rows and caps at 100',()=>{const s=recentSensorSeries(rows,'averagePower');assert.deepEqual(s.map(x=>x.value),[0,180,null,240]);assert.deepEqual(recentSensorSeries(rows,'averageHeartRate').map(x=>x.value),[null,128,null,140]);assert.equal(recentSensorSeries(Array.from({length:110},(_,i)=>({...rows[0],id:String(i),startedAt:new Date(Date.UTC(2026,0,i+1)).toISOString()})),'averagePower').length,100);});

test('distance axes use the selected unit and cover the largest value',()=>{
 const km=dashboardDistanceAxis([10200,null,0]),mi=dashboardDistanceAxis([10200,null,0],'us');
 assert.equal(km.unit,'km');assert.equal(km.divisor,1000);assert.ok(km.max>=10200);
 assert.equal(mi.unit,'mi');assert.equal(mi.divisor,1609.344);assert.ok(mi.max>=10200);
 assert.ok(Number.isFinite(dashboardDistanceAxis([0,null]).max));
});

test('chart drill-through matches the same calendar buckets across years and weekdays',()=>{
 const edge=[...rows,{id:'e',day:'2021-01-01',startedAt:'2021-01-01T10:00:00Z'},{id:'f',day:'2020-12-31',startedAt:'2020-12-31T10:00:00Z'}];
 assert.deepEqual(dashboardBucketRides(edge,'2020-W53','week').map(r=>r.id),['e','f']);
 assert.deepEqual(dashboardBucketRides(edge,'2026-01','month').map(r=>r.id),['b','a']);
 assert.deepEqual(dashboardBucketRides(edge,'0','weekday').map(r=>r.id),['c','b','a']);
 assert.deepEqual(dashboardBucketRides(edge,'2026','year').map(r=>r.id),['d','c','b','a']);
 assert.deepEqual(dashboardBucketRides(edge,'','week'),[]);
});

test('compact chart labels preserve units and distinguish months across years',()=>{
 const format=(_k,v)=>String(v);
 assert.equal(dashboardCompactAxisFormat('distanceMeters',1609.344,4000,'en','us',format),'1 mi');
 assert.equal(dashboardCompactAxisFormat('ascentMeters',0.3048,4,'en','us',format),'1 ft');
 assert.equal(dashboardCompactAxisFormat('movingSeconds',3600,7200,'en','metric',format),'1 h');
 assert.equal(dashboardCompactTickLabel('2025-01','month','en',String,true),'Jan ’25');
 assert.equal(dashboardCompactTickLabel('2026-W03','week','nl',String,true),'W03');
});
