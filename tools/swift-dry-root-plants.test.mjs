import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCENIC_LOOPS,SCENIC_LOOP_GRAPH,scenicTerrainHeight,scenicWaterAreas} from '../assets/scenic-loop-world.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {planScenicPlacements,scenicPlantHasDryRoot} from '../assets/scenic-loop-scenery.mjs';
const waters=scenicWaterAreas(),ground=(x,z)=>scenicTerrainHeight(x,z,80);
test('dry roots reject only terrestrial woody plants in actual water extent',()=>{
 const s=waters.find(w=>w.id==='azure'),x=s.x,z=s.z;
 for(const kind of ['pine','leaf','cherry','palm']){
  assert.equal(scenicPlantHasDryRoot({kind,x,z},()=>-.2,waters),false);
  assert.equal(scenicPlantHasDryRoot({kind,x,z},()=>.19,waters),false);
  assert.equal(scenicPlantHasDryRoot({kind,x,z},()=>.2,waters),true);
  assert.equal(scenicPlantHasDryRoot({kind,x:x+s.rx*2,z},()=>-1,waters),true);
 }
 for(const kind of ['basalt','rock','sandrock','azure','village'])assert.equal(scenicPlantHasDryRoot({kind,x,z},()=>-7,waters),true);
});
test('actual 52 authored scenic-road ribbons plus all eight planners: existing dry scenery and underwater rocks retain count, no submerged trees',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),sceneIds=new Set(SCENIC_LOOP_GRAPH.segments.map(e=>e.id)),cache=new WeakMap();
 const h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);};
 const points=[];
 for(const e of graph.segments.filter(e=>sceneIds.has(e.id))){const layout=createWorldRoadLayout(e,h),N=Math.ceil(e.lengthMeters/5);for(let i=0;i<=N;i++){
  const m=i*e.lengthMeters/N,r=layout.row(m/e.lengthMeters);points.push({x:(r.a[0]+r.b[0])/2,z:(r.a[2]+r.b[2])/2,y:(r.a[1]+r.b[1])/2,kind:e.kind,segmentId:e.id,segmentProgressMeters:m});}}
 const near=makeRoadIndex(points).nearest,counts={snowridge:1204,mirage:423,redstone:479,neon:1,crown:1,sakura:1069,azure:429,arches:474};
 for(const s of SCENIC_LOOPS){const plan=planScenicPlacements(s,ground,near);assert.equal(plan.length,counts[s.id],s.id);assert.ok(plan.every(p=>scenicPlantHasDryRoot(p,ground,waters)),s.id);if(s.id==='azure'){
  assert.equal(plan.filter(p=>p.kind==='basalt').length,185);assert.equal(plan.filter(p=>p.kind==='leaf').length,199);assert.equal(plan.filter(p=>p.kind==='palm').length,44);
  assert.ok(plan.some(p=>p.kind==='basalt'&&ground(p.x,p.z)<0));assert.ok(plan.every(p=>p.kind==='basalt'||p.y<=ground(p.x,p.z)));
 }}
});
