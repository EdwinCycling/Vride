import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRideSummaries} from '../assets/analysis-ride-comparison.mjs';

const rows=[
 {id:'a',distanceMeters:10000,movingSeconds:1800,averagePower:0,averageHeartRate:null},
 {id:'b',distanceMeters:15000,movingSeconds:1800,averagePower:100,averageHeartRate:140},
 {id:'c',distanceMeters:0,movingSeconds:0,averageSpeedKmh:12,averagePower:null}
];
const metric=(result,key)=>result.metrics.find(m=>m.key===key).values;

test('comparison preserves selection order and computes deltas against the chosen ride',()=>{
 const result=compareRideSummaries(rows,['b','a','c'],'b');
 assert.deepEqual(result.rides.map(r=>r.id),['b','a','c']);assert.equal(result.baselineId,'b');
 assert.deepEqual(metric(result,'distanceMeters')[1],{id:'a',value:10000,derived:false,delta:-5000,percent:-100/3});
 assert.equal(metric(result,'averageHeartRate')[1].delta,null);
});

test('unknowns and zero baselines do not produce percentages; derived speed requires positive time',()=>{
 const result=compareRideSummaries(rows,['a','b','c'],'a');
 assert.equal(metric(result,'averagePower')[1].percent,null);
 assert.deepEqual(metric(result,'averageSpeedKmh')[0],{id:'a',value:20,derived:true,delta:0,percent:0});
 assert.equal(metric(result,'averageSpeedKmh')[2].derived,false);
 const noTime=compareRideSummaries([{id:'z',distanceMeters:500,movingSeconds:0}],['z']);
 assert.equal(metric(noTime,'averageSpeedKmh')[0].value,null);
 assert.throws(()=>compareRideSummaries(rows,['a','a']));
 assert.equal(compareRideSummaries(rows,['missing','b'],'missing').baselineId,'b');
});
