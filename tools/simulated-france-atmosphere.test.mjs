import test from 'node:test';import assert from 'node:assert/strict';
import {acesDisplayLinearFog,renderDirectWithDisplayFog} from '../assets/simulated-france-atmosphere.mjs';
const source=[1.1409770250320435,1.0816056728363037,1.0730959177017212];
test('measured high-dynamic range French golden fog maps to display-linear rather than clipping white',()=>{
 const result=acesDisplayLinearFog(source,.33);assert(result.every(v=>v>.4&&v<.5));assert(result[0]>result[1]&&result[1]>result[2]);assert.deepEqual(source,[1.1409770250320435,1.0816056728363037,1.0730959177017212]);
 assert(acesDisplayLinearFog([0,0,0],.33).every(v=>v===0));assert.equal(acesDisplayLinearFog([Infinity,1,1],.33),null);assert.equal(acesDisplayLinearFog(source,-.1),null);
});
test('restores original HDR fog after direct rendering including exceptions',()=>{
 const THREE={ACESFilmicToneMapping:4};let seen;const makeColor=values=>({rgb:values.slice(),toArray(){return this.rgb.slice()},fromArray(v){this.rgb=v.slice();return this},clone(){return makeColor(this.rgb)}}),color=makeColor(source),scene={fog:{isFogExp2:true,color}},camera={};
 const renderer={toneMapping:4,toneMappingExposure:.33,render:(s,c)=>{assert.equal(s,scene);assert.equal(c,camera);seen=s.fog.color.toArray();assert.deepEqual(color.toArray(),source);}};
 renderDirectWithDisplayFog(THREE,renderer,scene,camera);assert.deepEqual(seen,acesDisplayLinearFog(source,.33));assert.equal(scene.fog.color,color);assert.deepEqual(color.toArray(),source);
 renderer.render=()=>{throw Error('WebGL')};assert.throws(()=>renderDirectWithDisplayFog(THREE,renderer,scene,camera),/WebGL/);assert.equal(scene.fog.color,color);assert.deepEqual(color.toArray(),source);
 renderer.toneMapping=0;renderer.render=(s)=>{seen=s.fog.color.toArray()};renderDirectWithDisplayFog(THREE,renderer,scene,camera);assert.deepEqual(seen,source);
});

test('actual ride final render guards display fog to French SIM direct only; cache and source remain scoped',async()=>{const {readFile}=await import('node:fs/promises'),[ride,sw,build]=await Promise.all(['../ride.html','../sw.js','../tools/build-netlify.cjs'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));assert.match(ride,/rideRenderGuard\.render\(riding&&activeGraphicsProfile\.composerEnabled,composer,frameNow\)/);assert.match(ride,/createRideRenderGuard\(THREE,renderer,sienaNativeWorld\?\.scene\?\?scene,camera,\{renderDirect:\(\)=>\{if\(SIM_ROUTE && real\?\.terrainOriginEPSG2154\) renderDirectWithDisplayFog\(THREE,renderer,scene,camera\);else renderer\.render\(sienaNativeWorld\?\.scene\?\?scene,camera\);\}\}\)/);assert.equal((ride.match(/renderDirectWithDisplayFog\(THREE,renderer,scene,camera\)/g)||[]).length,1);assert(ride.includes("./assets/landscape-sky.js?v=7"));assert(ride.includes("./assets/simulated-france-atmosphere.mjs?v=1"));assert(sw.includes('/assets/landscape-sky.js?v=7')&&sw.includes('/assets/simulated-france-atmosphere.mjs?v=1'));assert(build.includes('simulated-france-atmosphere.test.mjs'));});
