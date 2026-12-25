import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSmoothTerrain,blendSmoothTerrain,patchWorldTerrainCut} from '../assets/world-terrain-smoothing.mjs';
import {buildTerrainPatch} from '../assets/world-terrain-worker.js';

function grid(fn,side=9){
 const heights=Float32Array.from({length:side*side},(_,i)=>fn(i%side,Math.floor(i/side)));
 return {width:side,height:side,originX:0,originZ:0,step:10,heights};
}
test('curved terrain reproduces vertices and planes without overshooting a ridge',()=>{
 const plane=grid((x,z)=>2*x+3*z+5);
 assert.ok(Math.abs(sampleSmoothTerrain(plane,23,37)-20.7)<1e-6);
 const ridge=grid((x,z)=>x<4?x*10:(8-x)*10);
 for(let x=0;x<=80;x+=.5){const h=sampleSmoothTerrain(ridge,x,32);assert.ok(h>=0&&h<=40);}
 assert.equal(sampleSmoothTerrain(ridge,40,30),40);
});
test('road contact stays on the original triangulation',()=>{
 assert.equal(blendSmoothTerrain(20,30,0),20);
 assert.equal(blendSmoothTerrain(20,30,12),20);
 assert.equal(blendSmoothTerrain(20,30,40),30);
 assert.ok(blendSmoothTerrain(20,30,26)>20&&blendSmoothTerrain(20,30,26)<30);
});
test('detail normals follow the curved surface and the coarse cut is limited to its patch',()=>{
 const base=grid((x,z)=>x*x+z*z);
 base.colors=new Float32Array(81*3).fill(1);base.normals=new Float32Array(81*3);base.mix=new Float32Array(81*2);base.shade=new Float32Array(81).fill(1);
 for(let i=0;i<81;i++)base.normals[i*3+1]=1;
 const patch=buildTerrainPatch({base,center:{x:40,z:40},config:{halfSize:20,subdivisions:8,spacing:5},roads:[]});
 assert.ok([...patch.normals].every(Number.isFinite));
 const shader={uniforms:{},fragmentShader:'#include <clipping_planes_fragment>\nvoid main(){}'},uniform={value:{x:0,y:0,z:0}};
 patchWorldTerrainCut(shader,uniform);
 assert.equal(shader.uniforms.uWorldTerrainPatch,uniform);
 assert.match(shader.fragmentShader,/uWorldTerrainPatch.z>0.*discard/);
});
