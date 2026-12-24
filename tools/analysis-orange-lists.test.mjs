import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSummaryIndex} from '../assets/analytics-summary.mjs';
import {orangeRank,speedy100,skcPeriods,MAX_PRESETS} from '../assets/analysis-orange-lists.mjs';

const raw=(id,type,day,extra={})=>({id,source:'strava-export',rideType:type,routeName:id,startedAt:day+'T10:00:00Z',distanceMeters:10000,movingSeconds:3600,elapsedSeconds:3620,...extra});
const rows=buildSummaryIndex([
 raw('a','outdoor','2026-01-01',{averageSpeedKmh:30,sufferScore:100,prCount:2,groupSize:3}),
 raw('b','outdoor','2026-01-02',{averageSpeedKmh:30,sufferScore:120}),
 raw('c','outdoor','2026-01-03',{averageSpeedKmh:null,elapsedSeconds:null}),
 raw('d','indoor','2026-01-04',{averageSpeedKmh:50,sufferScore:500})
]).rows;

test('rankings exclude missing values, retain ties and apply type and minimum',()=>{
 const rank=orangeRank(rows,'averageSpeedKmh',{types:['outdoor'],limit:10});
 assert.equal(rank.scope,3);assert.equal(rank.measured,2);
 assert.deepEqual(rank.rows.map(r=>[r.id,r.rank]),[['b',1],['a',1]]);
 const max=orangeRank(rows,'sufferScore',{types:['outdoor'],minimum:110});
 assert.deepEqual(max.rows.map(r=>r.id),['b']);
 assert.equal(rows[0].groupSize,3);
 assert.ok(MAX_PRESETS.some(x=>x[0]==='weightIndoor'));
 assert.throws(()=>orangeRank(rows,'unknown'));
});

test('Speedy 100 contains outdoor rides and calculates speed times distance only when known',()=>{
 const result=speedy100(rows);
 assert.deepEqual(result.rows.map(r=>r.id),['b','a']);
 assert.equal(result.rows[0].speedDistance,300);
});

test('SKC groups only outdoor rides and preserves missing times as missing',()=>{
 const months=skcPeriods(rows,'month');
 assert.equal(months.length,1);assert.equal(months[0].scope,3);assert.equal(months[0].measured,2);
 assert.equal(months[0].onPar,1);
 assert.equal(skcPeriods(rows,'weekday').length,3);
 assert.throws(()=>skcPeriods(rows,'quarter'));
});
