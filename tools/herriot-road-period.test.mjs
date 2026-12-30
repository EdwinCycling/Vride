import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {roadDressing,roadDressingAttribute,installWorldRoadDressing} from '../assets/world-road-materials.js';

const runsOf=layout=>layout.chunks.flatMap(c=>c.runs);
const heightAt=()=>100;
const junctionRanges=[[0,.01],[.99,1]];
const opts={junctionRanges};

test('all twelve local period lanes omit continuous modern edge markings; approach and junction rules stay intact',()=>{
 let local=0, access=0;
 for(const e of HERRIOT_EDGES){
  const layout=createWorldRoadLayout(e,heightAt,opts), runs=runsOf(layout);
  assert.ok(runs.length>0,e.id);
  if(e.id==='herriot-access'){
   assert.ok(runs.some(r=>!r.unpainted));assert.ok(runs.some(r=>r.unpainted));access++;
  }else{
   assert.ok(runs.every(r=>r.unpainted),e.id);local++;
  }
  // The decoration flag alone must not modify the road ribbon, even at cut points.
  const ordinary=createWorldRoadLayout({...e,id:e.id.replace('herriot-','control-')},heightAt,opts);
  assert.equal(layout.width,ordinary.width);assert.equal(layout.mapLength,ordinary.mapLength);
  assert.deepEqual(runs.map(({unpainted,...r})=>r),runsOf(ordinary).map(({unpainted,...r})=>r));
  for(const sample of [0,.001,.1,.33,.5,.75,.99,1])assert.deepEqual(layout.row(sample),ordinary.row(sample),e.id);
 }
 assert.equal(local,12);assert.equal(access,1);
});

test('historical ash-grey marker is visual only, preserves gravel, endpoint fade, public finish and all other attribute components',()=>{
 for(const e of HERRIOT_EDGES){
  const uv=Float32Array.from([0,0,.5,.5,1,2.4,.5,e.lengthMeters/10]);
  const a=roadDressingAttribute(e,uv,e.roadWidthMeters??7,e.lengthMeters);
  const b=roadDressingAttribute({...e,id:e.id.replace('herriot-','control-')},uv,e.roadWidthMeters??7,e.lengthMeters);
  const historic=e.id!=='herriot-access'&&e.roadFinish==='weathered-asphalt';
  assert.equal(roadDressing(e),historic?3:e.roadFinish==='limestone-gravel'?1:0);
  for(let i=0;i<a.length;i++)assert.equal(a[i],historic&&i%4===3?4:b[i],e.id+' '+i);
 }
});

test('shader uses grey patina only for historic attribute, with ordinary weathered treatment unchanged and no texture allocation',()=>{
 const material={onBeforeCompile(){},customProgramCacheKey(){return 'test';}};
 const THREE={Vector2:class{}};
 installWorldRoadDressing(THREE,material,{finish:3});
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.roadFinishAlbedo.value,null);
 assert.match(shader.fragmentShader,/vec3 patina=diffuseColor\.rgb\*\(\.91\+\.16\*broad-\.10\*repairs\);/);
 assert.match(shader.fragmentShader,/if\(finish>3\.5\)\s*\{[^}]*dot\(patina,vec3\(/s);
 assert.match(shader.fragmentShader,/diffuseColor\.rgb=mix\(diffuseColor\.rgb,patina,dressing\)/);
});
