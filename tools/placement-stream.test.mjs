
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createPlacementStream} from '../assets/landscape-objects/placement-stream.mjs';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {placementIdentity} from '../assets/landscape-objects/placement-engine.mjs';

const item=(kind,x,z)=>{const p={kind,x,y:0,z,yaw:0,width:2,depth:1,height:2,variant:0,species:'deer'};
  return {...p,...placementIdentity(p)};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('stream loads visible groups, respects detail and keeps identity after reload',async()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,200);
  camera.position.set(0,1.6,0);camera.updateMatrixWorld(true);
  const items=[item('bench',0,-12),item('flowers',2,-15),item('bench',1000,-12)];
  const stream=createPlacementStream(T,scene,items);
  stream.update(camera.position,0,20,0,1,camera);await flush();
  assert.equal(stream.stats().ready,1);const id=scene.children[0].userData.objectId;
  stream.update(camera.position,0,80,1,1,camera);await flush();
  assert.equal(stream.stats().ready,2);assert.ok(scene.children.some(o=>o.userData.objectId===id));
  camera.rotation.y=Math.PI;camera.updateMatrixWorld(true);
  stream.update(camera.position,0,80,10,1,camera);await flush();
  assert.equal(stream.stats().ready,0);
  camera.rotation.y=0;camera.updateMatrixWorld(true);
  stream.update(camera.position,0,80,11,1,camera);await flush();
  assert.ok(scene.children.some(o=>o.userData.objectId===id));
  stream.dispose();assert.equal(scene.children.length,0);
});

test('moving actors do not contaminate the static geometry probe',()=>{
  const scene=new T.Scene(),group=new T.Group();
  group.userData.placementDynamic=true;group.add(new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial()));
  scene.add(group);
  const probe=createScenePlacementProbe(T,scene,{areas:[{x:0,z:0,radius:10}]});
  assert.equal(probe(0,0,-.5,.5),false);
  group.children[0].geometry.dispose();group.children[0].material.dispose();
});

import {herriotWallNear} from '../assets/landscape-objects/placement-stream.mjs';
test('near end of measured long field wall keeps detailed stones even when midpoint is distant',()=>{
 const wall={x:38,z:5,width:76,depth:4,near:36,points:[[0,0,5],[38,0,5],[76,0,5]]};
 assert.equal(herriotWallNear(wall,{x:-25,z:5},85),true);
 assert.equal(herriotWallNear(wall,{x:38,z:42},85),false);
 assert.equal(herriotWallNear(wall,{x:38,z:42},85,true),true);
 assert.equal(herriotWallNear(wall,{x:38,z:50},85,true),false);
 assert.equal(herriotWallNear(wall,{x:0,z:5},40),false);
 assert.equal(herriotWallNear(wall,{x:200,z:5},85),false);
});
