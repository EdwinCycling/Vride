import test from 'node:test';
import assert from 'node:assert/strict';
import {planLeuvenNeighborhood} from '../assets/leuven-neighborhood.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
test('Leuven streetscape joins the road without replacing it, all builds stay set back',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();
 const samples=makeRoadSamples(graph.segments,(profile,d)=>{
  if(!map.has(profile))map.set(profile,createElevationProfileSampler(profile));
  return map.get(profile)(d);
 });
 const snapshot=JSON.stringify(samples);
 const nearest=makeRoadIndex(samples).nearest;
 const plan=planLeuvenNeighborhood({samples,nearest,ground:(x,z)=>nearest(x,z,70)?.y??20});
 assert.ok(plan.buildings.length>=30);
 assert.ok(plan.branches.length>=2);
 assert.ok(plan.buildings.every(o=>nearest(o.x,o.z)?.d>=10));
 for(const b of plan.strips.filter(s=>s.kind==='branch')){
   assert.ok(b.slices[0].every(p=>nearest(p.x,p.z)?.d>=3.43&&nearest(p.x,p.z)?.d<4.2));
   assert.ok(b.slices.slice(1).flat().every(p=>nearest(p.x,p.z,24)?.d>=4.6||!nearest(p.x,p.z,24)));
 }
 assert.ok(plan.strips.filter(s=>s.kind==='walk').flatMap(s=>s.slices).flat().every(p=>nearest(p.x,p.z)?.d>=3.95));
 assert.equal(JSON.stringify(samples),snapshot);
 assert.deepEqual(planLeuvenNeighborhood({samples:samples.filter(p=>p.segmentId!=='leuven-city-route'),nearest,ground:()=>0}).buildings,[]);
});

