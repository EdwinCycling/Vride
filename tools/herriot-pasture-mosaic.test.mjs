import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {HERRIOT_BOUNDS} from '../assets/james-herriot-terrain.mjs';

const file='../assets/herriot-pasture-mosaic.mjs';
let api=null;
try{api=await import(file);}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;}
const bounds={minX:-1000,maxX:1000,minZ:-1000,maxZ:1000};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const shadeBase='varying vec3 vTerrainWorld;\nvoid main(){float rockAmt=0.;float snowAmt=0.;float desert=0.;gc *= 0.91 + 0.18 * l3;\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <dithering_fragment>\n}';
function pixel(map,x,z){
 const b=map.bounds,u=Math.min(map.size-1,Math.max(0,Math.floor((x-b.minX)/(b.maxX-b.minX)*map.size))),v=Math.min(map.size-1,Math.max(0,Math.floor((z-b.minZ)/(b.maxZ-b.minZ)*map.size)));
 return [...map.rgba.slice(4*(v*map.size+u),4*(v*map.size+u)+4)];
}
test('Yorkshire pasture has deterministic non-repeating muted field tones',()=>{
 assert.ok(api?.buildHerriotPastureMosaic,'missing pasture mosaic implementation');
 const a=api.buildHerriotPastureMosaic({bounds,size:128,samples:[]}),b=api.buildHerriotPastureMosaic({bounds,size:128,samples:[]});
 assert.deepEqual(a.rgba,b.rgba);
 assert.equal(a.rgba.length,128*128*4);
 const colors=new Set();for(let z=-700;z<=700;z+=50)for(let x=-700;x<=700;x+=50){const p=pixel(a,x,z);assert(p[0]>=86&&p[0]<=153&&p[1]>=110&&p[1]<=164&&p[2]>=86&&p[2]<=150,p.join(','));colors.add(p.slice(0,3).join(','));}
 assert(colors.size>18,'varied natural pasture tones');assert(pixel(a,0,0)[3]>160,'inner fields exist');
 assert(pixel(a,-999,0)[3]<8&&pixel(a,0,999)[3]<8,'outer boundary softly fades');
});
test('road buffer follows actual physical segment, without connecting unrelated edges',()=>{
 assert.ok(api?.buildHerriotPastureMosaic,'missing pasture mosaic implementation');
 const samples=[{x:-600,z:0,segmentId:'one',roadWidthMeters:6},{x:600,z:0,segmentId:'one',roadWidthMeters:6},{x:0,z:500,segmentId:'two',roadWidthMeters:4},{x:500,z:500,segmentId:'two',roadWidthMeters:4}];
 const a=api.buildHerriotPastureMosaic({bounds,size:256,samples});
 assert(pixel(a,0,0)[3]<5,'paved road and near shoulder protected');assert(pixel(a,0,10)[3]<45,'near edge stays subtle');assert(pixel(a,0,30)[3]>150,'pasture returns beyond short natural verge');
 assert(pixel(a,0,75)[3]>120,'distant field returns');assert(pixel(a,350,250)[3]>120,'no diagonal bridge between unrelated segments');
 assert(pixel(a,250,500)[3]<5,'second physical edge protected');
});
test('pasture shader is scoped, fails closed if injection marker is absent, and never modifies vertex shader',()=>{
 assert.ok(api?.patchHerriotPastureShader,'missing pasture shader implementation');
 const T={Vector4:class{constructor(...v){this.values=v}}};
 const shader={uniforms:{},fragmentShader:shadeBase,vertexShader:'unchanged'};
 assert.equal(api.patchHerriotPastureShader(shader,T,{},HERRIOT_BOUNDS,false),false);
 assert.equal(shader.fragmentShader,shadeBase);
 assert.equal(api.patchHerriotPastureShader(shader,T,{},HERRIOT_BOUNDS,true),true);
 assert.equal(shader.vertexShader,'unchanged');assert(shader.fragmentShader.includes('uHerriotPastureMap')&&shader.fragmentShader.includes('vTerrainDist')&&shader.fragmentShader.includes('hFieldSlope'));
 const absent={uniforms:{},vertexShader:'keep',fragmentShader:'no target'};assert.equal(api.patchHerriotPastureShader(absent,T,{},HERRIOT_BOUNDS,true),false);assert.equal(absent.fragmentShader,'no target');assert.deepEqual(absent.uniforms,{});
});
test('runtime contains only Herriot terrain material hookup, not route or placement rewrites',()=>{
 const ride=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert(ride.includes('herriotPastureMosaic')&&ride.includes('herriotTerrainDemand')&&ride.includes('patchHerriotPastureShader'));
});
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples} from '../assets/world-roadbed.js';
test('actual Herriot road samples and all physical routes keep their shoulders unpainted',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edges=graph.segments.filter(e=>e.id.startsWith('herriot-')),profiles=new Map(),height=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
 const samples=makeRoadSamples(edges,height),ts=performance.now(),a=api.buildHerriotPastureMosaic({samples});const ms=performance.now()-ts;
 let n=0;for(let i=0;i<samples.length;i+=7){const s=samples[i],b=a.bounds;if(s.x<=b.minX+12||s.x>=b.maxX-12||s.z<=b.minZ+12||s.z>=b.maxZ-12)continue;assert(pixel(a,s.x,s.z)[3]<8,s.segmentId+' '+s.segmentProgressMeters);n++;}
 assert(n>500);assert(a.roadMaskWrites>1000);
 console.log('actual Herriot mosaic',edges.length,'edges',samples.length,'samples',n,'protected checks',a.roadMaskWrites,'road mask writes',Math.round(ms),'ms');
 // Boot is bounded: 1 MiB texture, not a new mesh or any ongoing per-frame CPU job.
 assert.equal(a.rgba.byteLength,1048576);
});
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
function bilinearAlpha(map,x,z){
 const b=map.bounds,u=Math.min(map.size-1,Math.max(0,(x-b.minX)/(b.maxX-b.minX)*map.size-.5)),v=Math.min(map.size-1,Math.max(0,(z-b.minZ)/(b.maxZ-b.minZ)*map.size-.5)),i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j,I=Math.min(map.size-1,i+1),J=Math.min(map.size-1,j+1),get=(a,c)=>map.rgba[4*(c*map.size+a)+3];
 return (get(i,j)*(1-fx)+get(I,j)*fx)*(1-fz)+(get(i,J)*(1-fx)+get(I,J)*fx)*fz;
}
test('actual bilinear texture coverage protects both road shoulders and historical pad footprints',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edges=graph.segments.filter(e=>e.id.startsWith('herriot-')),profiles=new Map(),height=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
 const samples=makeRoadSamples(edges,height),a=api.buildHerriotPastureMosaic({samples,pads:HERRIOT_PADS});
 let max=0,n=0;for(let i=0;i<samples.length;i+=9){const s=samples[i],b=a.bounds;if(s.x<=b.minX+12||s.x>=b.maxX-12||s.z<=b.minZ+12||s.z>=b.maxZ-12)continue;const half=(s.roadWidthMeters??6)/2;for(const lane of [-half-1,0,half+1]){const k=bilinearAlpha(a,s.x-s.tz*lane,s.z+s.tx*lane);max=Math.max(max,k);n++;}}
 assert(n>1000&&max<25,'bilinear shoulder coverage max '+max);
 for(const p of HERRIOT_PADS){assert(bilinearAlpha(a,p.x,p.z)<10,'pad protected '+p.anchor);}
 console.log('actual bilinear road checks',n,'max alpha',max,'pads',HERRIOT_PADS.length);
});
test('pasture sampling and slope derivatives are branch-independent; no moving near ring and protected rock/snow',()=>{
 const T={Vector4:class{constructor(...v){this.values=v}}},s={uniforms:{},fragmentShader:shadeBase};api.patchHerriotPastureShader(s,T,{},HERRIOT_BOUNDS,true);
 assert(!s.fragmentShader.includes('if(vTerrainDist'), 'no divergent derivative/sampler branch');
 assert(!s.fragmentShader.includes('smoothstep(22.0,70.0,vTerrainDist)'),'no camera-relative near bloom');
 assert(s.fragmentShader.includes('vMix.x')&&s.fragmentShader.includes('vMix.y'),'rock and snow mask');
 assert(s.fragmentShader.includes('texture2DLodEXT(uHerriotPastureMap,hFieldClamped,0.0).a'),'alpha independently samples base map');
 assert(s.fragmentShader.indexOf('hFieldPresence')>s.fragmentShader.indexOf('#include <color_fragment>'),'tint actual vertex-colored diffuse, not preliminary gc');
 assert(s.fragmentShader.includes('hGroundTone=dot(diffuseColor.rgb,hLumaWeights)*hFieldChroma'));
 assert(!s.fragmentShader.includes('uHerriotPastureDebug'));assert(!s.uniforms.uHerriotPastureDebug);
});
test('conservative texture mip coverage never paints a protected road or pad pixel',()=>{
 const m={size:2,rgba:new Uint8Array([100,120,140,235,120,140,160,1,140,160,180,200,160,180,200,235])};
 const levels=api.buildHerriotPastureMips(m);assert.equal(levels.length,2);assert.equal(levels[0].data,m.rgba);assert.deepEqual([...levels[1].data],[130,150,170,1]);assert.equal(levels[1].width,1);assert.equal(levels[1].height,1);
});

 test('local trainer diagnostics share one uniform and production has no diagnostic branch',()=>{
 const T={Vector4:class{constructor(...v){this.values=v}}},debug={value:0},s={uniforms:{},fragmentShader:shadeBase,vertexShader:'unchanged'};assert.ok(api.patchHerriotPastureShader(s,T,{},HERRIOT_BOUNDS,true,{debugUniform:debug}));assert.equal(s.uniforms.uHerriotPastureDebug,debug);assert.equal(s.vertexShader,'unchanged');
 assert(s.fragmentShader.indexOf('gl_FragColor=vec4(hDebug*hInside,1.0)')>s.fragmentShader.indexOf('#include <metalnessmap_fragment>'));assert(s.fragmentShader.includes('step(5.5,uHerriotPastureDebug)'));assert(s.fragmentShader.includes('vec3(hField.a)')&&s.fragmentShader.includes('vec3(hBaseAlpha)')&&s.fragmentShader.includes('vec3(hFieldSlope,hLowerPasture,hGrassMask)'));
 assert.equal(api.patchHerriotPastureShader(s,T,{},HERRIOT_BOUNDS,true,{debugUniform:debug}),false,'never inject twice');
 const bad={uniforms:{},fragmentShader:shadeBase.replace('#include <dithering_fragment>','')};assert.equal(api.patchHerriotPastureShader(bad,T,{},HERRIOT_BOUNDS,true,{debugUniform:debug}),false);assert.deepEqual(bad.uniforms,{});
 const ride=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert(ride.includes('herriotPastureDebug=testTrainerEnabled&&herriotPastureMosaic?{value:0}:null'));assert(ride.includes('if(testTrainerEnabled&&herriotPastureMosaic){'));assert(ride.includes("|herriot-pasture-chroma-v3"));
 });
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
test('trainer ray diagnostic identifies actual terrain owner, interpolated mix, and active compiled uniform',()=>{
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.1,100),g=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial();g.setAttribute('position',new THREE.Float32BufferAttribute([-5,0,-5,0,0,5,5,0,-5],3));g.setAttribute('aMix',new THREE.Float32BufferAttribute([.1,.2,.1,.2,.1,.2],2));g.setAttribute('color',new THREE.Float32BufferAttribute([.7,.8,.9,.7,.8,.9,.7,.8,.9],3));const mesh=new THREE.Mesh(g,mat);mesh.name='Herriot terrain';scene.add(mesh);camera.position.set(0,5,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);const program={id:8,getUniforms:()=>({map:{uHerriotPastureMap:{},uHerriotPastureDebug:{}}})},renderer={domElement:{clientWidth:100,clientHeight:100},properties:{get:m=>m===mat?{currentProgram:program}:{}}},debugUniform={value:0},qa=api.createHerriotPastureQa({THREE,scene,camera,renderer,terrainMaterial:mat,debugUniform,compile:{attempts:1,applied:1},pasture:{bounds,audit:{bytes:1}}});assert.equal(qa.setDebug(4),4);assert.equal(debugUniform.value,4);assert.throws(()=>qa.setDebug(8));assert(qa.inspect().materials[0].pastureActive);const hit=qa.probe(50,50);assert.equal(hit.mesh,'Herriot terrain');assert.equal(hit.material.program,8);assert.ok(Math.abs(hit.attributes.aMix[0]-.1)<1e-6&&Math.abs(hit.attributes.normalY-1)<1e-6);assert.ok(Math.abs(hit.world[1])<1e-6);assert.equal(qa.setDebug(0),0);
});
test('high-resolution independent verge mask protects physical pavement/pads and restores nearby grass',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edges=graph.segments.filter(e=>e.id.startsWith('herriot-')),profiles=new Map(),height=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
 const samples=makeRoadSamples(edges,height),a=api.buildHerriotPastureProximityMask({samples,pads:HERRIOT_PADS}),b=a.bounds;assert.equal(a.data.byteLength,1048576);
 const color={size:a.size,bounds:b,rgba:new Uint8Array(a.size*a.size*4)};for(let i=0;i<a.data.length;i++)color.rgba[4*i+3]=a.data[i];
 let max=0,near=[];for(let i=0;i<samples.length;i+=9){const s=samples[i];if(s.x<=b.minX+12||s.x>=b.maxX-12||s.z<=b.minZ+12||s.z>=b.maxZ-12)continue;const half=(s.roadWidthMeters??6)/2;for(const lane of [-half-1,0,half+1])max=Math.max(max,bilinearAlpha(color,s.x-s.tz*lane,s.z+s.tx*lane));for(const lane of [-half-10,half+10])near.push(bilinearAlpha(color,s.x-s.tz*lane,s.z+s.tx*lane));}
 assert(max<25,'physical shoulder maximum '+max);for(const p of HERRIOT_PADS)assert(bilinearAlpha(color,p.x,p.z)<10,'pad protected '+p.anchor);assert(near.filter(n=>n>80).length>near.length*.35,'meaningful near grass coverage');console.log('near-mask actual road max',max,'clear 10m grass ratio',near.filter(n=>n>80).length/near.length);
});
test('when supplied, high resolution red-channel proximity is bound instead of legacy alpha; QA toggle remains local',()=>{
 const T={Vector4:class{constructor(...v){this.values=v}}},mask={},s={uniforms:{},fragmentShader:shadeBase};assert(api.patchHerriotPastureShader(s,T,{},HERRIOT_BOUNDS,true,{maskTexture:mask}));assert.equal(s.uniforms.uHerriotPastureMask.value,mask);assert(s.fragmentShader.includes('uniform sampler2D uHerriotPastureMask;'));assert(s.fragmentShader.includes('texture2D(uHerriotPastureMask,hFieldClamped).r'));assert(!s.fragmentShader.includes('texture2DLodEXT(uHerriotPastureMap'));assert(!s.fragmentShader.includes('uHerriotPastureDebug'));
});
