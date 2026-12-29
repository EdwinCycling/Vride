import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {patchScenicAtlasShader} from '../assets/scenic-foreground.mjs';
test('scenic habitat Lambert atlas preserves authored upward normals on both faces',()=>{
 const lib=THREE.ShaderLib.lambert,s={vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader};const before=s.fragmentShader,chunk=THREE.ShaderChunk.normal_fragment_begin;
 assert.match(chunk,/faceDirection = gl_FrontFacing \? 1\.0 : - 1\.0/);assert.match(chunk,/normal \*= faceDirection/);assert(before.includes('#include <normal_fragment_begin>'));
 patchScenicAtlasShader(THREE,s);assert.equal(s.fragmentShader,before.replace('#include <normal_fragment_begin>',chunk.replace('gl_FrontFacing ? 1.0 : - 1.0','1.0')));assert.match(s.vertexShader,/vMapUv=aHabitatCrop.xy\+vMapUv\*aHabitatCrop.zw/);
 assert(s.fragmentShader.includes('#include <alphatest_fragment>'));assert(s.fragmentShader.includes('#include <lights_fragment_begin>'));assert(!s.fragmentShader.includes('gl_FrontFacing ? 1.0 : - 1.0'));
 // Same synthetic dome-like normals as scenic and standard habitat crossed cards.
 for(const a of [0,Math.PI/2])for(const side of [-.5,.5])for(const front of [true,false]){const n=new THREE.Vector3(Math.cos(a)*side*.58,.90,Math.sin(a)*side*.58).normalize(),old=n.clone().multiplyScalar(front?1:-1),fixed=n.clone().multiplyScalar(Number(s.fragmentShader.match(/float faceDirection = ([0-9.]+);/)[1]));assert((front?old.y>0:old.y<0));assert(fixed.y>.95);assert.equal(fixed.y,n.y);}
});
