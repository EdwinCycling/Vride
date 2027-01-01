import test from 'node:test';import assert from 'node:assert/strict';
import {resolveSnowridgeMarkerGround} from '../assets/world-roadside.js';import {resolveScenicPlantGround,scenicPlantRootRadius} from '../assets/scenic-foreground.mjs';import {makeFeedVergeHeightSampler} from '../assets/feed-edge.mjs';import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
test('scenic owner lift preserves outside roots, reseats exact center, rejects unsafe root',()=>{
 const p={x:1,z:2,y:3};assert.equal(resolveScenicPlantGround(undefined,p,.15,.035),3);assert.equal(resolveScenicPlantGround(()=>undefined,p,.15,.035),3);assert.equal(resolveScenicPlantGround(()=>null,p,.15,.035),null);assert.equal(resolveScenicPlantGround((x,z,r)=>{assert.deepEqual([x,z,r],[1,2,.15]);return {y:4};},p,.15,.035),3.965);
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([.1,0,0,.2,.01,0,3,2,4],3));assert.ok(Math.abs(scenicPlantRootRadius(g)-.2)<1e-6);
});
test('Snowridge normal markers preserve source station and use actual visible same-owner verge only',()=>{
 const h={x:0,z:0,y:100},hubs=new Map([['scenicloop-snowridge-n3',h]]),road={x:70,z:0,y:101,segmentId:'scenicloop-snowridge-3'};
 const args={road,hubs,x:70,z:5,groundAt:()=>100,vergeAt:(x,z)=>100.5+(z-5)*.2};assert.equal(resolveSnowridgeMarkerGround(args),100.5);assert.equal(resolveSnowridgeMarkerGround({...args,road:{...road,segmentId:'other'}}),undefined);assert.equal(resolveSnowridgeMarkerGround({...args,vergeAt:()=>null}),undefined);assert.equal(resolveSnowridgeMarkerGround({...args,vergeAt:(x,z)=>100.5+(z-5)*4}),null);
});
test('shared mounted verge sampler optionally reads reverse-wound visible faces without changing feed defaults',()=>{
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,2,0,1,2,0,0,2,1],3)).setIndex([0,1,2]);assert.equal(makeFeedVergeHeightSampler(g)(.2,.2),null);assert.equal(makeFeedVergeHeightSampler(g,{doubleSided:true})(.2,.2),2);
});
