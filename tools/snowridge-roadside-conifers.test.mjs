import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {floraLibrary,matureRoadsideConifer,MATURE_CONIFER_ROADSIDE_METERS} from '../assets/flora-library.mjs';
const bytes=readFileSync(new URL('../assets/flora-trees.bin',import.meta.url));
const model=floraLibrary(T,Uint8Array.from(bytes).buffer);
const source=(p)=>readFileSync(new URL('../assets/'+p,import.meta.url),'utf8');
test('current real mature conifer meshes retain complete grounded stems and adequate clearance at every placement size',()=>{
 for(const species of [1,2,4]){
  const m=model(species),lower=m.crown.boundingBox.min.y/m.height;
  assert.ok(lower>.16&&lower<.41);assert.ok(m.trunk.boundingBox.min.y<0&&m.trunk.boundingBox.min.y>-.06);
  assert.ok(m.trunk.boundingBox.max.y/m.height>.97);
  for(const size of [.65,1,1.45])assert.ok(lower*11*size-.18>.95);
 }
 for(const species of [0,3])assert.ok(model(species).crown.boundingBox.min.y/model(species).height<.03);
});
test('only low-crown conifers in the bounded roadside placement change; deterministic, no camera or detail dependency',()=>{
 let used=new Set();for(let seed=-30;seed<90;seed++)for(let species=0;species<16;species++){
  for(const distance of [0,14,45]){
   const n=matureRoadsideConifer(species,seed,distance);
   assert.equal(n,matureRoadsideConifer(species,seed,distance));
   if(species===0||species===3){assert.ok([1,2,4].includes(n));used.add(n);}else assert.equal(n,species);
  }
  for(const distance of [-1,46,Infinity,NaN])assert.equal(matureRoadsideConifer(species,seed,distance),species);
 }assert.equal(MATURE_CONIFER_ROADSIDE_METERS,45);assert.equal(used.size,3);
});
test('only Snowridge pine placement opts in; near tree remains rooted at the same transform and far proxy remains intact',()=>{
 const s=source('scenic-loop-scenery.mjs'),f=source('scenic-foreground.mjs');
 assert.match(s,/if\(s.id==='snowridge'&&kind==='pine'\)p.roadsideDistance=near\(x,z,MATURE_CONIFER_ROADSIDE_METERS\)\?\.d\?\?Infinity/);
 assert.match(f,/area==='snowridge'&&kind==='pine'\?matureRoadsideConifer\(species,seed,roadsideDistance\):species/);
 assert.match(f,/scenicTreeSpecies\(kind,p.area,p.x,p.z,p.roadsideDistance\)/);
 assert.match(f,/put\(b.trunk,i,p.x,p.y,p.z,p.yaw,sx,sy,sx,shade\)/);
 assert.match(f,/put\(b.crown,i,p.x,p.y,p.z,p.yaw,sx,sy,sx,shade\)/);
 assert.match(s,/filter\(p=>!closeTrees.has\(p\)\)/);
 assert.match(s,/dummy.position.set\(p.x,p.y,p.z\)/);
 const glb=readFileSync(new URL('../assets/scenic-loops/pine.glb',import.meta.url));
 assert.equal(glb.toString('ascii',0,4),'glTF');
 const g=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 const foliage=g.meshes.filter(m=>m.name.startsWith('pine_pine')).flatMap(m=>m.primitives.map(p=>g.accessors[p.attributes.POSITION]));
 const timber=g.meshes.find(m=>m.name==='pine_timber').primitives.map(p=>g.accessors[p.attributes.POSITION]);
 const clearance=Math.min(...foliage.map(a=>a.min[1])),height=Math.max(...foliage.map(a=>a.max[1]));
 assert.ok(clearance>2.19&&clearance<2.22&&height>11.8);
 assert.ok(Math.min(...timber.map(a=>a.min[1]))<0);
 assert.ok(clearance/height>.18&&clearance/height<.20);
 // A real distant proxy has an exposed bole around 19% of tree height.
 // Larch/cedar are close matches and Scots pine is a plausible taller-bole variant.
});
