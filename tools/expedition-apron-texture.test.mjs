import test from 'node:test';
import assert from 'node:assert/strict';
import {expeditionApronRoadId,apronBlendAt,apronTextureUV,installExpeditionApronBlend} from '../assets/expedition-apron-texture.mjs';

test('only paved Coral and Fjord access/loop use the optional apron treatment',()=>{
 for(const id of ['coral-passage','fjord-frost'])for(const tail of ['', '-access'])assert.equal(expeditionApronRoadId(id+tail),id);
 for(const id of ['emerald-canopy','emerald-canopy-access','coast-west','fjord-frost-extra','sahara-dunes'])assert.equal(expeditionApronRoadId(id),null);
});
test('all apron vertices at 12.5m share one planar texture and full weight with incident roads',()=>{
 const center=[500,-600],r=12.5;
 for(let i=0;i<72;i++){const a=i/72*Math.PI*2,p=[center[0]+r*Math.cos(a),center[1]+r*Math.sin(a)];assert.equal(apronBlendAt(p,center,r),1);const uv=apronTextureUV(p,center),dx=p[0]-center[0],dz=p[1]-center[1];assert.ok(Math.abs((uv[0]-.5)*7*.8660254037844386-(uv[1]-.5)*10*.5-dx)<1e-10);assert.ok(Math.abs((uv[0]-.5)*7*.5+(uv[1]-.5)*10*.8660254037844386-dz)<1e-10);}
 assert.equal(apronBlendAt([center[0]+28,center[1]],center,r),0);assert.ok(apronBlendAt([center[0]+13.251,center[1]],center,r)>.999999);assert.ok(apronBlendAt([center[0]+27.249,center[1]],center,r)<.000001);
 const a=apronTextureUV(center,center),b=apronTextureUV([center[0]+7,center[1]],center);assert.ok(Math.abs(a[0]-b[0])<1.01&&Math.abs(a[1]-b[1])<1.01);
});
test('shader chain preserves original hooks and uses one world-space blend for diffuse, normal and roughness',()=>{
 const map={},appearance={value:1},rough={value:.88};let calls=0;
 const material={onBeforeCompile(shader){calls++;shader.uniforms.existing={value:7};},customProgramCacheKey:()=> 'old'};
 const opt={center:[5,9],radius:12.5,map,tint:appearance,roughness:rough};
 installExpeditionApronBlend(material,opt);const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_begin>\n#include <metalnessmap_fragment>\n#include <emissivemap_fragment>'};material.onBeforeCompile(shader,{});
 assert.equal(calls,1);assert.equal(shader.uniforms.existing.value,7);assert.equal(shader.uniforms.uExpApronMap.value,map);assert.equal(shader.uniforms.uExpApronTint,appearance);assert.ok(shader.vertexShader.includes('modelMatrix*vec4(transformed,1.)'));assert.ok(shader.fragmentShader.includes('smoothstep'));assert.ok(shader.fragmentShader.includes('normal=normalize(mix'));assert.ok(material.customProgramCacheKey().includes('old'));
});

test('current production wiring loads the exact paved pair only with their fan; local diagnostics can only disable',async()=>{
 const {readFile}=await import('node:fs/promises');const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
 assert.match(ride,/hasPavedExpeditionApron=worldRouteGraph\.segments\.some\(segment=>\['coral-passage','coral-passage-access','fjord-frost','fjord-frost-access'\]\.includes\(segment\.id\)&&streetFanHubs\.has/);
 assert(ride.includes("hasPavedExpeditionApron&&(!testTrainerEnabled||localTestParams?.get('qaExpeditionApronBlend')!=='off')"));assert(!ride.includes("get('qaExpeditionApronBlend')==='on'"));assert(ride.includes('if(!id||!fan)return material;'));assert(ride.includes('expedition-apron-texture.mjs?v=1')&&sw.includes('/assets/expedition-apron-texture.mjs?v=1'));
});
