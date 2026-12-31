import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {roadDressing,roadDressingAttribute,installWorldRoadDressing,roadRenderDressing,historicHerriotApronPlans,historicHerriotApronWeights,historicHerriotApronAttribute} from '../assets/world-road-materials.js';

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

test('shader replaces legacy cracked albedo and normal only for historic attribute, with ordinary weathered treatment unchanged and no texture allocation',()=>{
 const material={onBeforeCompile(){},customProgramCacheKey(){return 'test';}};
 const THREE={Vector2:class{}};
 installWorldRoadDressing(THREE,material,{finish:3});
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.roadFinishAlbedo.value,null);
 assert.match(shader.fragmentShader,/vec3 patina=diffuseColor\.rgb\*\(\.91\+\.16\*broad-\.10\*repairs\);/);
  assert.match(shader.fragmentShader,/if\(finish>3\.5\)patina=historicHerriotMacadam\(vRoadWorld,localRoadDetail\)\*diffuse/);
 assert.match(shader.fragmentShader,/vec3 historicHerriotMacadam\(vec2 world,float detail\).*?return vec3\(\.102,\.142,\.153\)/s);
 assert.match(shader.fragmentShader,/historicFilteredCloud\(vec2 world,float frequency\).*?dFdx\(uv\).*?dFdy\(uv\).*?smoothstep\(\.35,1\.05,footprint\)/s);
 assert.match(shader.fragmentShader,/else if\(finish>3\.5&&dressing>\.0001\).*?mix\(normal,unpaintedRoadNormal,dressing\).*?historicSharpAggregate\(vRoadWorld\+vec2\(17\.2,36\.1\)\).*?dressedNormal/s);
 assert.doesNotMatch(shader.fragmentShader,/dot\(patina,vec3/);
 assert.match(material.customProgramCacheKey(),/regional-pavement-v8\|3/);
 assert.match(shader.fragmentShader,/diffuseColor\.rgb=mix\(diffuseColor\.rgb,patina,dressing\)/);
});

import {installWorldAsphaltMoisture} from '../assets/world-asphalt-moisture.mjs';
import {installSnowCover} from '../assets/snow-cover.mjs';
test('historic replacement keeps the shared weather material hooks, rain/roughness and snow applied after pavement colour',()=>{
 const m={roughnessMap:{},onBeforeCompile(){},customProgramCacheKey(){return 'test';}};
 installWorldRoadDressing({Vector2:class{}},m,{finish:3,detail:85});
 const moisture={value:0},rain={value:0},snow={value:0};installWorldAsphaltMoisture(m,moisture,rain);installSnowCover(m,snow,'atlas');
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <normal_fragment_maps>'};m.onBeforeCompile(shader);
 assert.equal(shader.uniforms.uWorldAsphaltMoisture,moisture);assert.equal(shader.uniforms.uWorldAsphaltRain,rain);assert.equal(shader.uniforms.uWinterDepth,snow);assert.equal(shader.uniforms.localRoadDetail.value,.85);
 assert.ok(shader.fragmentShader.indexOf('patina=historicHerriotMacadam')<shader.fragmentShader.indexOf('if(uWinterDepth>.001)'));assert.match(shader.fragmentShader,/weatherSurface/);assert.match(shader.fragmentShader,/roughnessFactor=mix\(roughnessFactor, \(finish/);
});

import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
test('actual Herriot junction plans use measured source mouths and leave unrelated roads and physical fan vertices intact',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),plans=historicHerriotApronPlans(graph),fans=connectStreetFanLevels(graph,()=>100);
 assert.equal(plans.size,10);assert.ok([...plans.keys()].every(id=>id.startsWith('herriot-')));
 for(const [id,p] of plans){assert.ok(p.arms.every(a=>a.id.startsWith('herriot-')));for(const a of p.arms){const [g,l]=historicHerriotApronWeights(p,p.x+a.tx*6,p.z+a.tz*6);if(a.type==='ash')assert.deepEqual([g,l],[0,0]);else if(a.type==='gravel')assert.ok(g>.5&&g<.8&&l===0);else assert.ok(l>.2&&l<.4&&g===0);}}
 for(const id of ['herriot-darrowby','herriot-reeth']){const fan=fans.get(id),vertices=[fan.x,fan.y,fan.z,...fan.patch.flatMap(v=>v.slice(0,3))],copy=vertices.slice(),attr=historicHerriotApronAttribute(plans.get(id),vertices);assert.deepEqual(vertices,copy);assert.equal(attr.length,vertices.length/3*4);assert.deepEqual([...attr.slice(0,4)],[0,0,1,6]);assert.ok([...attr].filter((v,i)=>i%4===0||i%4===1).some(v=>v>.1));assert.ok([...attr].filter((v,i)=>i%4===3).every(v=>v===6));}
 assert.equal(roadRenderDressing({id:'other',kind:'gpx-route'},plans),0);assert.equal(roadRenderDressing({id:'herriot-access',kind:'gpx-route'},plans),3);assert.equal(roadDressing({id:'herriot-access',kind:'gpx-route'}),0);
 const road=graph.segments.find(e=>e.id==='herriot-dales-road'),u=Float32Array.from([0,0,.5,1,1,road.lengthMeters/10]);const v=roadDressingAttribute(road,u,road.roadWidthMeters,road.lengthMeters,{historicalAprons:plans});assert.deepEqual([...v].filter((_,i)=>i%4===2),[1,1,1]);
 const access=graph.segments.find(e=>e.id==='herriot-access'),a=roadDressingAttribute(access,Float32Array.from([0,0,.5,(access.lengthMeters-25)/10,1,(access.lengthMeters-6)/10,.5,access.lengthMeters/10]),6,access.lengthMeters,{historicalAprons:plans});assert.equal(a[2],0);assert.equal(a[6],0);assert.ok(a[10]>.6&&a[10]<.8);assert.ok(a[14]>.999);
 const gravel=graph.segments.find(e=>e.id==='herriot-moor-return'),plan=plans.get(gravel.from),arm=plan.arms.find(a=>a.id===gravel.id),pos=Float32Array.from([plan.x,0,plan.z,plan.x+arm.tx*6,0,plan.z+arm.tz*6]);const f=roadDressingAttribute(gravel,Float32Array.from([0,0,.5,.6]),gravel.roadWidthMeters,gravel.lengthMeters,{historicalAprons:plans,positions:pos});assert.equal(f[3],5);assert.ok(f[6]>.5&&f[6]<.8);
});

test('scope the mixed apron shader to actual world position and keep non-Herriot material attributes exact',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),plans=historicHerriotApronPlans(graph);
 for(const e of graph.segments.filter(e=>!e.id.startsWith('herriot-'))){const u=Float32Array.from([0,0,.5,1,1,e.lengthMeters/10]);assert.equal(roadRenderDressing(e,plans),roadDressing(e));assert.deepEqual(roadDressingAttribute(e,u,e.roadWidthMeters??6,e.lengthMeters,{historicalAprons:plans}),roadDressingAttribute(e,u,e.roadWidthMeters??6,e.lengthMeters),e.id);}
 const m={onBeforeCompile(){},customProgramCacheKey(){return 'test';}};installWorldRoadDressing({Vector2:class{}},m,{finish:3,worldPosition:true});const shader={uniforms:{},vertexShader:'#define STANDARD\n#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};m.onBeforeCompile(shader);assert.match(shader.vertexShader,/vRoadWorld;\n#define STANDARD/);assert.match(shader.vertexShader,/vRoadWorld=\(modelMatrix\*vec4\(position,1\.\)\)\.xz/);assert.match(shader.fragmentShader,/historicApron=finish>5\.5/);assert.match(shader.fragmentShader,/diffuseColor\.rgb=mix\(mix\(ash,lime,axis\.x\),legacy,axis\.y\)/);assert.match(m.customProgramCacheKey(),/world-apron/);
});
