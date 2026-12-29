import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {finiteBloomSample,patchFiniteBloomPass} from '../assets/finite-bloom-pass.mjs';
const vendor=new URL('../assets/vendor/three/0.160.0/examples/jsm/shaders/',import.meta.url);
const shader=async name=>{const code=await readFile(new URL(name,vendor),'utf8');const m=code.match(/fragmentShader:\s*(?:\/\* glsl \*\/)?\s*`([\s\S]*?)`/);assert.ok(m);return m[1];};
const material=fragmentShader=>({fragmentShader,needsUpdate:false});
test('all finite HalfFloat HDR channels and high-threshold positive bloom are unchanged',()=>{
  const values=[-65504,-123,-0,0,.0056,.5,1,2.9492,3.5,4,16,128,1024,65504];assert.deepEqual(finiteBloomSample(values),values);
  assert.deepEqual(finiteBloomSample([NaN,Infinity,-Infinity,65505,-65505,2.5]),[0,0,0,0,0,2.5]);
  const high=(rgb)=>{const l=rgb[0]*.299+rgb[1]*.587+rgb[2]*.114,a=Math.max(0,Math.min(1,(l-3.5)/.01)),w=a*a*(3-2*a);return rgb.map(x=>x*w);};
  for(const sample of [[.2,.3,.4,1],[2.9492,2.94,1.8,1],[4,6,9,1],[65504,1024,6,1]])assert.deepEqual(high(finiteBloomSample(sample)),high(sample));
  assert.ok(high(finiteBloomSample([4,6,9])).some(v=>v>3.5));
});
test('rare invalid samples cannot poison high-pass even when every valid pixel is below threshold',()=>{
 const pixels=Array.from({length:64},(_,i)=>i===14?[NaN,NaN,NaN,1]:[2.94921875,.8,.2,1]);
 const high=(rgb)=>{const l=rgb[0]*.299+rgb[1]*.587+rgb[2]*.114,a=Math.max(0,Math.min(1,(l-3.5)/.01)),w=a*a*(3-2*a);return rgb.slice(0,3).map(x=>x*w);};
 assert.ok(high(pixels[14]).every(Number.isNaN));const safe=pixels.map(p=>high(finiteBloomSample(p)));assert.ok(safe.flat().every(x=>x===0));
 // The actual blur uses positive normalized weights; finite zero input stays zero.
 const blur=safe.map((p,i)=>p.map((_,c)=>(safe[Math.max(i-1,0)][c]+2*p[c]+safe[Math.min(i+1,safe.length-1)][c])/4));assert.ok(blur.flat().every(x=>x===0));
});
test('patch exact vendored high-pass before luminance and final additive copy before opacity, idempotent',async()=>{
 const high=await shader('LuminosityHighPassShader.js'),copy=await shader('CopyShader.js'),pass={materialHighPassFilter:material(high),blendMaterial:material(copy),enabled:true,needsSwap:false};
 assert.ok(patchFiniteBloomPass(pass));assert.equal(pass.enabled,true);assert.equal(pass.needsSwap,false);
 for(const m of [pass.materialHighPassFilter,pass.blendMaterial]){assert.ok(m.needsUpdate);assert.equal((m.fragmentShader.match(/float vrideFiniteBloomChannel\(/g)||[]).length,1);assert.ok(m.fragmentShader.includes('vec4 texel = vrideFiniteBloomSample(texture2D( tDiffuse, vUv ));'));assert.ok(m.fragmentShader.includes('c >= -65504.0 && c <= 65504.0 ? c : 0.0'));}
 assert.ok(pass.materialHighPassFilter.fragmentShader.indexOf('vec4 texel = vrideFiniteBloomSample')<pass.materialHighPassFilter.fragmentShader.indexOf('float v = dot( texel.xyz, luma );'));assert.ok(pass.blendMaterial.fragmentShader.indexOf('vec4 texel = vrideFiniteBloomSample')<pass.blendMaterial.fragmentShader.indexOf('gl_FragColor = opacity * texel;'));
 const before=[pass.materialHighPassFilter.fragmentShader,pass.blendMaterial.fragmentShader];assert.ok(patchFiniteBloomPass(pass));assert.deepEqual([pass.materialHighPassFilter.fragmentShader,pass.blendMaterial.fragmentShader],before);
 const missing={materialHighPassFilter:material(high),blendMaterial:material('changed vendor shader')};assert.equal(patchFiniteBloomPass(missing),false);assert.equal(missing.materialHighPassFilter.fragmentShader,high);
});
test('product retains all passes and emergency guard; only synthetic QA can turn finite bloom patch off',async()=>{
 const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');for(const code of ['composer.addPass(new RenderPass(scene, camera));','composer.addPass(bloom);','composer.addPass(rays);','composer.addPass(new OutputPass());','composer.addPass(lens);','patchFiniteBloomPass(bloom)','!testTrainerEnabled||localTestParams?.get(\'qaFiniteBloom\')!==\'off\'','rideRenderGuard.render(riding&&activeGraphicsProfile.composerEnabled,composer,frameNow)'])assert.ok(ride.includes(code));assert.ok(sw.includes('/assets/finite-bloom-pass.mjs?v=1'));
});

test('rays skip zero-contribution accumulation and sanitize invalid samples only in the supported path',async()=>{
 const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8');assert.ok(ride.includes('uFiniteSamples: { value: finiteBloomEnabled ? 1 : 0 }'));assert.ok(ride.includes('uFiniteSamples>.5 && (uAmt<=0.'));assert.ok(ride.includes('if(inb>.5) c = finiteRaySample(texture2D(tDiffuse, uv).rgb);'));assert.ok(ride.includes('c >= -65504.0 && c <= 65504.0 ? c : 0.0'));assert.ok(ride.includes('acc += c * smoothstep(uThr, uThr * 2.5'));
 const base=[.7,.8,.9],bad=[NaN,NaN,NaN];assert.ok(base.map((v,i)=>v+bad[i]*0).every(Number.isNaN));assert.deepEqual(base.map((v,i)=>v+finiteBloomSample(bad)[i]*0),base);const finite=[4.2,6.1,2.4];assert.deepEqual(finiteBloomSample(finite),finite);
});
