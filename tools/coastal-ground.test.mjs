import test from 'node:test';
import assert from 'node:assert/strict';
import {coastalGroundMask,buildCoastalGroundTexture,patchCoastalGroundShading} from '../assets/coastal-ground.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
const samples=Array.from({length:41},(_,i)=>({segmentId:'coast-west',kind:'coast',x:i*20,z:0,y:4,segmentProgressMeters:i*20}));
const shore=()=>89,ground=()=>4,nearest=(x,z)=>({kind:'coast',d:Math.abs(z)}),args={samples,shore,ground,nearest,water:()=>false};
test('coastal dune material is deterministic and irregular, blends dry terrain only, preserves roads, steep slopes and non-coast',()=>{
 const tex=buildCoastalGroundTexture(args),again=buildCoastalGroundTexture(args);assert.deepEqual(tex,again);
 assert.ok(tex.data.length>500&&tex.data.length<=512*512);
 assert.ok(Math.max(...tex.data)>75);
 for(let x=20;x<800;x+=10){
  assert.equal(coastalGroundMask(x,0,args),0);assert.equal(coastalGroundMask(x,12,args),0);
  assert.equal(coastalGroundMask(x,76,args),0);
  assert.equal(coastalGroundMask(x,-120,args),0);
  assert.equal(coastalGroundMask(x,45,{...args,water:()=>true}),0);
  assert.equal(coastalGroundMask(x,45,{...args,ground:(a,b)=>a*2+b*3}),0);
  assert.equal(coastalGroundMask(x,45,{...args,nearest:()=>({d:35,kind:'connector'})}),0);
 }
 const mosaic=Array.from({length:50},(_,i)=>coastalGroundMask(40+i*10,48,args));
 assert.ok(Math.max(...mosaic)-Math.min(...mosaic)>.15);assert.ok(mosaic.some(v=>v>.15));
 assert.equal(buildCoastalGroundTexture({...args,shore:()=>800}),null);
});
test('existing terrain shader gains a bounded texture blend without modifying geometry or road shaders',()=>{
 const texture=buildCoastalGroundTexture(args);
 const shader={uniforms:{},fragmentShader:'void main(){float vTerrainDist=0.;vec3 vTerrainWorld=vec3(0.);float vShade=1.;float uSunAmt=1.;vec4 diffuseColor=vec4(1.);\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n}'};
 const enabled={value:1};assert.equal(patchCoastalGroundShading(shader,THREE,texture,enabled),true);
 assert.equal(shader.uniforms.uVrideCoastalGroundEnabled,enabled);assert.ok(shader.uniforms.uVrideCoastalGround.value.isDataTexture);
 assert.ok(shader.fragmentShader.includes('coastalGroundMask'));assert.ok(shader.fragmentShader.includes('vrideDuneSand'));
});
