import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {applyWorldAsphaltWeather,installWorldAsphaltMoisture,worldAsphaltWeather,worldAsphaltSurfaceRoughness} from '../assets/world-asphalt-moisture.mjs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('standalone simulated native asphalt installs existing weather-roughness shader after native rain ripple hook, not on surveyed or track materials',()=>{
 const install='if(SIM_ROUTE&&!WORLD_ROUTE&&!TRACK_ROUTE&&riderRoadMaterials.includes(nativeRoadMaterial))registerWorldAsphalt(nativeRoadMaterial);';
 const nativeHook=html.indexOf('for(const material of riderRoadMaterials)material.onBeforeCompile'),nativeRipple=html.indexOf('uRoadRainRippleGain * uRain',nativeHook),nextMarkup=html.indexOf('// Build two continuous gritted verges',nativeRipple),activation=html.indexOf(install);
 assert(nativeHook>=0&&nativeRipple>nativeHook&&nextMarkup>nativeRipple);
 assert(activation>nativeRipple&&activation<nextMarkup,'missing scoped SIM registration after native rain normal hook');
 assert.equal((html.match(/registerWorldAsphalt\(nativeRoadMaterial\)/g)||[]).length,1);
 assert(html.includes('applyWorldAsphaltWeather(worldWeatherAsphaltMaterials,worldAsphaltMoisture,visualWx,worldAsphaltRain)'));
 assert(html.includes('roughnessMap: wetTex()'));
});
test('real THREE native material preserves rain normal hook, normal and roughness textures, and continuous dry/rain/snow state',()=>{
 const roughnessMap=new THREE.Texture(),normalMap=new THREE.Texture(),map=new THREE.Texture();const m=new THREE.MeshStandardMaterial({roughnessMap,normalMap,map,roughness:1,normalScale:new THREE.Vector2(1.2,1.2)}),originalRipple={value:.5};
 m.onBeforeCompile=s=>{s.uniforms.uRoadRainRippleGain=originalRipple;s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n// ripple retained');};
 const beforeKey=m.customProgramCacheKey();const moisture={value:0},rain={value:0};assert(installWorldAsphaltMoisture(m,moisture,rain));assert(!installWorldAsphaltMoisture(m,moisture,rain));
 const shader={uniforms:{},fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};m.onBeforeCompile(shader);assert(shader.fragmentShader.includes('// ripple retained'));assert.equal(shader.uniforms.uRoadRainRippleGain,originalRipple);assert.equal(shader.uniforms.uWorldAsphaltMoisture,moisture);assert.equal(shader.uniforms.uWorldAsphaltRain,rain);assert.match(m.customProgramCacheKey(),/world-asphalt-moisture-v2$/);assert.notEqual(m.customProgramCacheKey(),beforeKey);
 const materials=new Set([m]);for(const wx of [{rain:0,rough:1,tint:1},{rain:0,rough:.9,tint:.9},{rain:.35,rough:.76,tint:.84},{rain:1,rough:.32,tint:.55},{rain:0,snow:1,rough:.5,tint:.62}]){const state=applyWorldAsphaltWeather(materials,moisture,wx,rain);assert.equal(state.moisture,worldAsphaltWeather(wx).moisture);assert.equal(m.roughness,wx.rough);assert.equal(m.color.r,wx.tint);assert.equal(rain.value,wx.rain);assert.equal(m.normalScale.x,1.2);assert.equal(m.map,map);assert.equal(m.roughnessMap,roughnessMap);assert.equal(m.normalMap,normalMap);}
});
test('dry texture puddles are visually suppressed while rain preserves localized contrast, snow map response remains exactly original',()=>{
 const rawDryPuddle=.27,rawDryLane=.74;assert.equal(worldAsphaltSurfaceRoughness(rawDryPuddle,0,0),.87);assert.equal(worldAsphaltSurfaceRoughness(rawDryLane,0,0),.87);
 const wetPuddle=worldAsphaltSurfaceRoughness(rawDryPuddle*.32,1,1),wetLane=worldAsphaltSurfaceRoughness(rawDryLane*.32,1,1);assert(wetPuddle>=.31&&wetLane-wetPuddle>.10&&wetLane<.50);
 for(const val of [.27,.74])assert.equal(worldAsphaltSurfaceRoughness(val*.5,1,0),val*.5);
 const mid=worldAsphaltSurfaceRoughness(rawDryPuddle*.76,.35,.35);assert(mid>wetPuddle&&mid<.87);assert.equal(worldAsphaltWeather({rain:0,rough:.9,tint:.9}).moisture,0);
});
