import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {floraLibrary,treeNames,shrubNames,grassNames} from '../assets/flora-library.mjs';
import {SCENIC_TREE_SPECIES,scenicTreeSpecies} from '../assets/scenic-foreground.mjs';
import {worldWildlifeRegion,REGIONAL_WILDLIFE} from '../assets/ride-roadside-life.js';
import {SCENIC_LOOPS} from '../assets/scenic-loop-world.mjs';
const pack=(name,n)=>floraLibrary(T,Uint8Array.from(readFileSync(new URL('../assets/'+name,import.meta.url))).buffer,n);
test('scenic tree species use the original Vride flora and remain deterministic',()=>{
 for(const area of SCENIC_LOOPS.map(s=>s.id)){
  for(const kind of ['pine','leaf','cherry']){
   for(let i=0;i<30;i++){
    const species=scenicTreeSpecies(kind,area,i*23,i*17);
    assert.ok(species>=0&&species<treeNames.length);
    assert.equal(species,scenicTreeSpecies(kind,area,i*23,i*17));
   }
  }
  for(const pool of Object.values(SCENIC_TREE_SPECIES[area]??{}))
   assert.ok(pool.every(i=>i>=0&&i<treeNames.length));
 }
});
test('original shrub and grass geometry exports all fourteen usable variants',()=>{
 const build=pack('flora-understory.bin',14);
 assert.equal(shrubNames.length+grassNames.length,14);
 for(let i=0;i<14;i++){
  const m=build(i);
  assert.ok(m.width>0&&m.height>0&&m.triangles>0);
  assert.ok(m.crown.attributes.position.count>0);
  m.trunk.dispose();m.crown.dispose();
 }
});
test('wildlife uses the existing regional species scheduler on scenic routes',()=>{
 for(const s of SCENIC_LOOPS){
  const region=worldWildlifeRegion('scenicloop-'+s.id+'-0');
  assert.equal(region,'scenic-'+s.id);
  assert.ok(REGIONAL_WILDLIFE[region]?.length);
 }
 assert.equal(worldWildlifeRegion('alpine-valley-native-a-b'),'valley');
});

test('new street models are valid binary glTF assets',()=>{
 for(const id of ['neonarcade','neonmarket','neonhall','crownterrace','crowncorner','crownshops']){
  const b=readFileSync(new URL('../assets/scenic-loops/'+id+'.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
 }
});
