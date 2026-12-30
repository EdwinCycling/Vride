import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createCoastFineDuneVerge,coastDuneLegacyShoulderIndices} from '../assets/simulated-coast-cycle-surface.mjs';
const origin=[79048.78,459499.035],local=(e,n)=>[e-origin[0],origin[1]-n];
test('mapped fine dune witness corrects conservative coarse road raster, not real cycle pavement or unknown outside ROI',()=>{
 const s=createCoastFineDuneVerge(origin);assert(s);
 for(const r of [[73021.68,451732.60],[73023.09,451734.55],[73022.89,451733.33],[73023.65,451734.94]])assert(s(...local(...r)),String(r));
 assert(!s(...local(73011.526,451726.434)));assert(!s(...local(72969.99,451735)));assert(!s(...local(73085,451735)));assert(!s(NaN,0));assert.equal(createCoastFineDuneVerge(null),null);
});
test('fine certifies only coarse class9, never other excluded classes; owner, bridge, endpoint/midpoint and original topology remain guarded',()=>{
 const p0=local(73021.68,451732.60),p1=local(73023.09,451734.55),positions=new T.Float32BufferAttribute([p0[0]-2,1,p0[1],p0[0],1,p0[1],p1[0]-2,1,p1[1],p1[0],1,p1[1]],3),indices=new Uint32Array([0,1,2,1,3,2]),fineDuneAt=createCoastFineDuneVerge(origin),args={side:1,positions,shoulderSpans:new Uint8Array([2]),bridgeRows:new Uint8Array([0,0]),habitatAt:()=>9,fineDuneAt};
 assert.equal(coastDuneLegacyShoulderIndices(indices,args).omittedSpans,1);
 for(const c of [0,4,5,6,7,8,10])assert.equal(coastDuneLegacyShoulderIndices(indices,{...args,habitatAt:()=>c}).omittedSpans,0);
 assert.equal(coastDuneLegacyShoulderIndices(indices,{...args,fineDuneAt:null}).omittedSpans,0);
 const gapX=p0[0]+(p1[0]-p0[0])*.25;assert.equal(coastDuneLegacyShoulderIndices(indices,{...args,fineDuneAt:(x,z)=>Math.abs(x-gapX)>.18&&fineDuneAt(x,z)}).omittedSpans,0);
 assert.equal(coastDuneLegacyShoulderIndices(indices,{...args,bridgeRows:new Uint8Array([1,0])}).omittedSpans,0);
 assert.equal(coastDuneLegacyShoulderIndices(indices,{...args,shoulderSpans:new Uint8Array([1])}).omittedSpans,0);
});
