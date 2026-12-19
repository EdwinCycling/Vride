import assert from 'node:assert/strict';
import test from 'node:test';
import {planLeuvenLandmarks} from '../assets/leuven-landmarks.js';
const samples=Array.from({length:112},(_,i)=>({x:0,z:i*12,tx:0,tz:1,y:0,segmentProgressMeters:i*12,segmentId:'leuven-city-route'}));
const empty={buildings:[],secondary:[],villageNodes:[],branches:[],animals:[]};
test('deterministic distinct church, linden and bridge with off-road margin',()=>{
 const run=()=>planLeuvenLandmarks(samples,x=>({d:Math.abs(x)}),()=>0,empty);
 assert.deepEqual(run(),run());
 assert.deepEqual(run().map(x=>x.kind),['kerk','linde','brug']);
 for(const a of run())assert.ok(Math.abs(a.x)-a.w/2>8);
});
test('refuses road conflicts and unsuitable land',()=>{
 assert.deepEqual(planLeuvenLandmarks(samples,()=>({d:3}),()=>0,empty),[]);
 assert.deepEqual(planLeuvenLandmarks(samples,x=>({d:Math.abs(x)}),()=>NaN,empty),[]);
 assert.deepEqual(planLeuvenLandmarks([],x=>({d:Math.abs(x)}),()=>0,empty),[]);
});
