import test from 'node:test';
import assert from 'node:assert/strict';
import {coralBermStyle,installCoralBermTexture} from '../assets/coral-berm.mjs';

test('dry land shoulder is gravel/olive, ocean floor remains exactly existing from 1020 to 8890m',()=>{
 for(const m of [0,100,720,9230,9900,10000])assert.equal(coralBermStyle(3.6,m).weight,1);
 for(const m of [1020,2000,3100,6000,8890])assert.equal(coralBermStyle(6,m).weight,0);
 assert.equal(coralBermStyle(-3.6,100).outer,0);assert.equal(coralBermStyle(6,100).outer,1);
 assert.ok(coralBermStyle(6,850).weight>0&&coralBermStyle(6,850).weight<1);
 assert.ok(coralBermStyle(6,9100).weight>0&&coralBermStyle(6,9100).weight<1);
 assert.deepEqual(coralBermStyle(6,0),coralBermStyle(-6,10000));
});
test('berm shader retains existing hooks and uses one world fixed gravel sampler at positive exterior weight',()=>{
 const T={},texture={};let calls=0;const m={onBeforeCompile(s){calls++;s.uniforms.original={value:7};},customProgramCacheKey:()=> 'old'};
 installCoralBermTexture(T,m,texture);const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};m.onBeforeCompile(s,{});
 assert.equal(calls,1);assert.equal(s.uniforms.original.value,7);assert.equal(s.uniforms.uCoralBermGravel.value,texture);assert.ok(s.vertexShader.includes('aCoralBermWeight'));assert.ok(s.fragmentShader.includes('vCoralBermWeight>0.'));assert.ok(m.customProgramCacheKey().includes('old'));
});

test('current production wiring enables Coral only and preserves local baseline disable and offline shader pin',async()=>{
 const {readFile}=await import('node:fs/promises');const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),scene=await readFile(new URL('../assets/expedition-scene.mjs',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
 assert(ride.includes("coralBerm:id==='coral-passage'&&(!testTrainerEnabled||localTestParams?.get('qaCoralBerm')!=='off')"));assert(!ride.includes("get('qaCoralBerm')==='on'"));assert(scene.includes('if(sea&&coralBerm)'));assert(scene.includes('coral-berm.mjs?v=1')&&sw.includes('/assets/coral-berm.mjs?v=1'));assert(ride.includes('expedition-scene.mjs?v=11')&&sw.includes('/assets/expedition-scene.mjs?v=11'));
});
