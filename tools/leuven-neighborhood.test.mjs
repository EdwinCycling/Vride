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
 assert.deepEqual([...new Set(plan.animals.map(a=>a.kind))],['dwerggeit','konijn-wildkleur']);
 assert.ok(plan.animals.every(a=>nearest(a.x,a.z)?.d>=7));
 assert.ok(plan.animals.every(a=>plan.buildings.every(b=>Math.hypot(a.x-b.x,a.z-b.z)>=9)));
 assert.ok(plan.buildings.every(o=>nearest(o.x,o.z)?.d>=10));
 for(const b of plan.strips.filter(s=>s.kind==='branch')){
   assert.ok(b.slices[0].every(p=>nearest(p.x,p.z)?.d>=3.43&&nearest(p.x,p.z)?.d<4.2));
   assert.ok(b.slices.slice(1).flat().every(p=>nearest(p.x,p.z,24)?.d>=4.6||!nearest(p.x,p.z,24)));
 }
 assert.ok(plan.strips.filter(s=>s.kind==='walk').flatMap(s=>s.slices).flat().every(p=>nearest(p.x,p.z)?.d>=3.95));
 assert.equal(JSON.stringify(samples),snapshot);
 assert.deepEqual(planLeuvenNeighborhood({samples:samples.filter(p=>p.segmentId!=='leuven-city-route'),nearest,ground:()=>0}).buildings,[]);
});


test('Leuven reuses genuine animated animal GLBs and retains the source notice',async()=>{
 const {readFile}=await import('node:fs/promises');
 const dir=new URL('../assets/leuven-streets/',import.meta.url);
 for(const [name,clips] of [['dwerggeit',['dwerggeit.Stap']],['konijn-wildkleur',['konijn-wildkleur.Rust','konijn-wildkleur.Hup']]]){
  const b=await readFile(new URL(name+'.glb',dir));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  const meta=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.deepEqual(meta.animations.map(x=>x.name),clips);
  assert.ok(meta.animations.every(a=>a.channels.length>20));
 }
 assert.match(await readFile(new URL('SLEUTELSTAD-LICENSE.txt',dir),'utf8'),/MIT License[\s\S]*Copyright \(c\) 2026 Edwin/);
});
