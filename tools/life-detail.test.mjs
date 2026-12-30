import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {supporterMotion,spectatorProfile} from '../assets/spectator-studio.mjs';
import {animalRhythm} from '../assets/wildlife-studio.mjs';
import {lifeSites,createRouteLife} from '../assets/landscape-objects/route-life.mjs';

test('adjacent animals keep independent timing and repeatable finishes',()=>{
 const herd=Array.from({length:32},(_,i)=>animalRhythm('field'+i));
 assert.equal(new Set(herd.map(v=>v.coat)).size,4);
 assert.equal(new Set(herd.map(v=>v.rate)).size,32);
 assert.ok(Math.max(...herd.map(v=>v.phase))-Math.min(...herd.map(v=>v.phase))>.7);
 assert.deepEqual(herd[1],animalRhythm('field1'));
});
test('body proportions vary within poses, gesture timing is independent of model reuse',()=>{
 for(let j=0;j<8;j++){
   const sizes=Array.from({length:5},(_,i)=>spectatorProfile(j+i*8).build);
   assert.equal(new Set(sizes).size,5);
 }
 assert.deepEqual(supporterMotion('p1'),supporterMotion('p1'));
 assert.notDeepEqual(supporterMotion('p1'),supporterMotion('p2'));
});
test('one material for six finishes plus base, complete attributes on all batches',()=>{
 const kit=createRouteLife(T),types=new Set(),paints=new Set();
 for(const kind of Object.keys(lifeSites)){
   kit.make(kind).traverse(o=>{
     if(!o.isMesh)return;
     paints.add(o.material);
     const {finishId,position}=o.geometry.attributes;
     assert.equal(finishId.count,position.count);
     for(const v of finishId.array)types.add(v);
   });
 }
 assert.deepEqual([...types].sort(),[0,1,2,3,4,5,6]);
 assert.equal(paints.size,1);
 kit.dispose();
});
