import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {installStoneDetailFade} from '../../assets/ventoux-runtime/stone-detail-fade.mjs';

test('stone detail preserves existing material shaders and fades only instances',()=>{
  const m=new T.MeshStandardMaterial();
  m.onBeforeCompile=s=>{s.fragmentShader+='\n// existing limestone detail';};
  installStoneDetailFade(m,6,16,'gravel');
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
  m.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/#ifdef USE_INSTANCING/);
  assert.match(shader.vertexShader,/smoothstep\(6\.0,16\.0,distance\(cameraPosition,stoneCenter\)\)/);
  assert.match(shader.fragmentShader,/existing limestone detail/);
  assert.match(shader.fragmentShader,/outgoingLight\+=diffuseColor/);
  assert.equal(m.customProgramCacheKey(),'gravel');
  assert.throws(()=>installStoneDetailFade(m,10,5,'invalid'),RangeError);
});
