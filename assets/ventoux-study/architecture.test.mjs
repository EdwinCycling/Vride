import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three/0.160.0/build/three.module.js';
import {createFrenchArchitecture,VENTOUX_LANDMARKS} from './french-architecture.mjs';

const compiled=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));
test('named landmarks use distinct mapped building footprints',()=>{
  const buildings=new Map(compiled.features.filter(f=>f.kind==='building').map(f=>[f.osmId,f]));
  for(const [id,landmark] of Object.entries(VENTOUX_LANDMARKS)){
    assert.ok(buildings.get(id)?.ring.length>=4,id);
    assert.ok(landmark.name&&landmark.style);
  }
  assert.equal(VENTOUX_LANDMARKS['83906092'].name,'Le Chalet Reynard');
});
test('architectural details remain finite and share reusable geometry',()=>{
  const group=new THREE.Group(),batch=createFrenchArchitecture(THREE)(group);
  const f={osmId:'45024500',ring:[[0,0],[12,0],[12,20],[0,20],[0,0]],
    box:[0,0,12,20],tags:{building:'church'}};
  batch.add(f,100,11.6,0,{tileHeight:()=>100,detail:true});batch.finish();
  assert.ok(group.children.length>0);
  for(const mesh of group.children){
    assert.ok(mesh.isInstancedMesh&&mesh.userData.sharedGeometry);
    assert.ok([...mesh.instanceMatrix.array].every(Number.isFinite));
    assert.ok(mesh.count>0);
  }
});

test('Chalet Reynard has a separate glazed frontage and terrace',()=>{
  const group=new THREE.Group(),batch=createFrenchArchitecture(THREE)(group);
  const f={osmId:'83906092',ring:[[0,0],[17,0],[17,12],[0,12],[0,0]],
    box:[0,0,17,12],tags:{building:'yes'}};
  batch.add(f,100,6.2,0,{tileHeight:()=>100,detail:true});batch.finish();
  assert.ok(group.children.reduce((n,m)=>n+m.count,0)>25);
  assert.ok(group.children.every(m=>[...m.instanceMatrix.array].every(Number.isFinite)));
});
