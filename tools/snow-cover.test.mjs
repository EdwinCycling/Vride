import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial, ShaderLib} from '../assets/vendor/three/0.160.0/build/three.module.js';
import {installSnowCover,stepSnowCover} from '../assets/snow-cover.mjs';
test('snowfall builds from dry ground with distinct limits and persists in lighter snow',()=>{
  assert.equal(stepSnowCover(0,0,1),0);
  assert.equal(stepSnowCover(0,60,1),.5);
  assert.equal(stepSnowCover(0,120,1),1);
  assert.equal(stepSnowCover(1,60,.3),1);
  for(const [rate,limit] of [[.3,.352],[.65,.716],[1,1]]){
    assert.ok(Math.abs(stepSnowCover(0,600,rate)-limit)<1e-6);
  }
});
test('cover is frame-rate independent and melts faster in rain',()=>{
  for(const fps of [20,60,120]){
    let depth=0;
    for(let i=0;i<90*fps;i++)depth=stepSnowCover(depth,1/fps,1);
    assert.ok(Math.abs(depth-.75)<1e-8);
  }
  assert.equal(stepSnowCover(1,60,0),.75);
  assert.equal(stepSnowCover(1,60,0,1),0);
  assert.equal(stepSnowCover(0,120,0),0);
});
test('winter shader preserves prior material hooks and raw road UVs, respects survey roofs',()=>{
  const keys=new Set(),depth={value:0};
  for(const kind of ['ground','road','atlas','survey','junction','trail','verge']){
    const material=new MeshStandardMaterial();
    material.onBeforeCompile=s=>{s.uniforms.existing=true;};
    installSnowCover(material,depth,kind);
    const shader={...ShaderLib.standard,uniforms:{}};
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.existing,true);
    assert.equal(shader.uniforms.uWinterDepth,depth);
    assert.equal(shader.vertexShader.includes('uv1.x'),kind==='atlas');
    assert.equal(shader.vertexShader.includes('aOpenSky'),kind==='survey');
    assert.match(shader.fragmentShader,/float powder=0/);
    keys.add(material.customProgramCacheKey());
  }
  assert.equal(keys.size,7);
});
