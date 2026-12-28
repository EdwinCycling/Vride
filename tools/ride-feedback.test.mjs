import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roundHorizontalSamples} from '../assets/ride-horizontal-rounding.mjs';
import {previewRideCorner,trimRideCornerSpeed} from '../assets/ride-cornering.js';
import {riderDraft,pacerDraftState} from '../assets/ride-drafting.mjs';
import {stepRoadWetness} from '../assets/ride-road-puddles.mjs';
import {chooseRideWeather} from '../assets/ride-weather-selection.mjs';
test('rounding softens corners without changing elevation or shifting the route far',()=>{
 const points=Array.from({length:80},(_,i)=>({x:i<40?i:40,z:i<40?0:i-40,y:i*.2}));
 const rounded=roundHorizontalSamples(points,1,{loop:false});
 assert.ok(rounded[40].x<40&&rounded[40].z>0);
 for(let i=0;i<points.length;i++){assert.equal(rounded[i].y,points[i].y);assert.ok(Math.hypot(rounded[i].x-points[i].x,rounded[i].z-points[i].z)<=2.500001);}
 assert.deepEqual(rounded[0],points[0]);assert.deepEqual(rounded.at(-1),points.at(-1));
});
test('a slow sharp bend needs no braking, a fast approach does',()=>{
 const path=s=>s<0?{x:s,z:0}:{x:8*Math.sin(s/8),z:8*(1-Math.cos(s/8))};
 const slow=previewRideCorner(path,0,3),fast=previewRideCorner(path,-35,20);
 assert.ok(slow.maxSpeed>3);assert.equal(trimRideCornerSpeed(3,slow.maxSpeed,.05,0),3);
 assert.ok(fast.maxSpeed<20);assert.ok(trimRideCornerSpeed(20,fast.maxSpeed,.05,0)<20);
 const straight=previewRideCorner(s=>({x:s,z:0}),0,30);assert.equal(straight.maxSpeed,Infinity);
});
test('draft weakens with distance and lateral separation and ignores unavailable riders',()=>{
 assert.ok(riderDraft(2,0)<riderDraft(12,0));assert.ok(riderDraft(4,.8)>riderDraft(4,0));
 assert.equal(riderDraft(4,1.1),1);assert.equal(riderDraft(-1,0),1);
 const d=pacerDraftState([{id:'a',lane:0,gap:3},{id:'b',lane:0,gap:1,pending:true}],r=>r.gap,0);
 assert.equal(d.id,'a');assert.ok(d.active&&d.factor<1);
});
test('puddles grow with sustained heavy rain and dry gradually',()=>{
 assert.equal(stepRoadWetness(0,.3,1),0);
 let wet=0;for(let i=0;i<60;i++)wet=stepRoadWetness(wet,1,1);
 const early=wet;for(let i=0;i<60;i++)wet=stepRoadWetness(wet,1,1);
 assert.ok(wet>early&&wet<=1);
 assert.ok(stepRoadWetness(wet,0,1)<wet);
});
test('weather selection includes snow and balances rain by category',()=>{
 const names=['golden','rain','drizzle','snow','hail'];let n=0;
 const r=()=>[.65,.1][n++%2];assert.equal(chooseRideWeather(names,null,r),'drizzle');
 n=0;const snow=()=>[.88,.1][n++%2];assert.equal(chooseRideWeather(names,null,snow),'snow');
 assert.notEqual(chooseRideWeather(names,'rain',()=>.65),'rain');
});

import {localWeather} from '../assets/route-climate.mjs';
import {WEATHER_OPTIONS} from '../assets/ride-weather.mjs';
import {DEATH_NATIVE} from '../assets/native-mountain-death-world.mjs';
test('snow is selectable and an explicit choice survives a warm route',()=>{
 assert.ok(['lightSnow','snow','heavySnow'].every(id=>WEATHER_OPTIONS.some(([v])=>v===id)));
 const weather={snow:.65,rain:0},climate={snow:0};
 assert.equal(localWeather(weather,'emerald-canopy',null,false,climate,{},()=>{},0,true).snow,.65);
 assert.equal(localWeather(weather,'emerald-canopy',null,false,climate,{},()=>{},0,false).snow,0);
});
test('Mountain of Death uses the same speed-sensitive corner limits in both directions',()=>{
 for(const direction of ['forward','reverse']){
  const path=s=>DEATH_NATIVE.sample(s,direction);let fastBrakes=0;
  for(let s=0;s<DEATH_NATIVE.lengthM;s+=35){
   const slow=previewRideCorner(path,s,3),fast=previewRideCorner(path,s,20);
   assert.equal(trimRideCornerSpeed(3,slow.maxSpeed,.05,0),3);
   if(trimRideCornerSpeed(20,fast.maxSpeed,.05,0)<20)fastBrakes++;
  }
  assert.ok(fastBrakes>0);
 }
});
