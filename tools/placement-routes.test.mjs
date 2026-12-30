import test from 'node:test';
import assert from 'node:assert/strict';
import {routeFixture} from './placement-route-fixtures.mjs';
import {worldPlacementEvents} from '../assets/landscape-objects/placement-runtime.mjs';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {lifeCandidates} from '../assets/landscape-objects/placement-context.mjs';
import {roadsideWindow} from '../assets/ride-roadside-life.js';

for(const [id,laps] of [['tt-stelvio-pass',1],['track-one',2],['greenfell-alpine-valley',2],['greenfell-alpine-valley-reverse',2]]){
  test('real route geometry '+id+' with '+laps+' lap(s)',()=>{
    const f=routeFixture(id,laps);
    const events=worldPlacementEvents(f.route,f.graph.segments,laps,(edge,dir)=>dir==='forward'&&edge.climb?[edge.climb]:[]);
    assert.equal(events.filter(e=>e.kind==='finish').length,1);
    assert.equal(events.at(-1).station,f.length*laps);
    const plan=createPlacementPlan({routeId:id,direction:id.includes('reverse')?'reverse':'forward',variant:id,
      frameAt:f.frameAt,ground:f.ground,roadDistance:f.roadDistance,events,season:'summer'});
    assert.ok(plan.decisions.length>0);
    assert.ok(plan.items.every(p=>[p.x,p.y,p.z,p.yaw].every(Number.isFinite)));
    assert.ok(plan.items.filter(p=>p.kind==='briefing').length<=1);
    for(const p of plan.items)if(p.goalStation!==undefined)assert.ok(p.goalStation<=f.length*laps);
    if(laps===2){
      const a=f.frameAt(f.length*.3),b=f.frameAt(f.length*1.3);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.001);
    }
  });
}

test('village, forest, mapped fields and pass candidates require physical context',()=>{
  const sourceAt=(_,s)=>({x:0,z:-s,y:0,tx:0,tz:-1});
  const base={segment:'edge',station:100,x:20,z:-100,yaw:0,side:1,confirmed:true,walkClear:true};
  const land=[{...base,kind:'pasture',place:'meadow',boundary:true},
    {...base,kind:'windsock',place:'pass',x:30},{...base,kind:'hay',place:'field',confirmed:false}];
  const out=lifeCandidates({land,forest:[{edge:'edge',station:500,x:18,z:-500,biome:'forest',range:'tall'}],
    anchors:[{...base,place:'cafe',doorClear:true}],sourceAt,season:'autumn'});
  assert.ok(out.some(p=>p.kind==='pasture'));assert.ok(out.some(p=>p.kind==='windsock'));
  assert.ok(out.some(p=>p.kind==='bikes'));assert.ok(!out.some(p=>p.kind==='hay'));
});

test('legacy studio actors keep their cell and seed across repeated world laps',()=>{
  const budget={rear:40,ahead:300},a=roadsideWindow('track-one',200,budget,'flat',1000);
  const b=roadsideWindow('track-one',1200,budget,'flat',1000);
  assert.ok(a.length);assert.equal(a.length,b.length);
  assert.deepEqual(a.map(x=>x.plan.cell),b.map(x=>x.plan.cell));
  assert.deepEqual(a.map(x=>x.plan.kind),b.map(x=>x.plan.kind));
  a.forEach((p,i)=>assert.equal(b[i].plan.position-p.plan.position,1000));
});
