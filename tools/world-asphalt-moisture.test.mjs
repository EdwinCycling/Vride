import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {worldAsphaltWeather,applyWorldAsphaltWeather,installWorldAsphaltMoisture} from '../assets/world-asphalt-moisture.mjs';
test('dry world roads retain broad diffuse reflection, real rain retains wet map and snow unchanged',()=>{
 const golden=worldAsphaltWeather({rain:0,snow:0,rough:1,tint:1});assert.deepEqual(golden,{moisture:0,roughness:1,tint:1});
 const rain=worldAsphaltWeather({rain:1,snow:0,rough:.32,tint:.55});assert.deepEqual(rain,{moisture:1,roughness:.32,tint:.55});
 const mist=worldAsphaltWeather({rain:0,snow:0,rough:.7,tint:.85});assert(mist.moisture>0&&mist.moisture<.4);
 const snow=worldAsphaltWeather({rain:0,snow:1,rough:.5,tint:.62});assert.equal(snow.moisture,1);
});
test('scoped material update and shader hook preserve weather and previous regional/snow shader',()=>{
 const uniform={value:0},m={roughness:1,roughnessMap:{},color:{setScalar(x){this.scalar=x;}},onBeforeCompile(s){s.fragmentShader+='\n// prior retained';},customProgramCacheKey(){return 'old'}};
 assert.equal(installWorldAsphaltMoisture(m,uniform),true);assert.equal(installWorldAsphaltMoisture(m,uniform),false);
 const shader={uniforms:{},fragmentShader:'#include <roughnessmap_fragment>'};m.onBeforeCompile(shader);assert(shader.fragmentShader.includes('// prior retained'));assert.match(shader.fragmentShader,/mix\(max\(roughnessFactor,\.87\),weatherSurface,uWorldAsphaltMoisture\)/);assert.equal(shader.uniforms.uWorldAsphaltMoisture,uniform);assert.equal(m.customProgramCacheKey(),'old|world-asphalt-moisture-v2');
 applyWorldAsphaltWeather(new Set([m]),uniform,{rain:1,rough:.32,tint:.55});assert.equal(uniform.value,1);assert.equal(m.roughness,.32);assert.equal(m.color.scalar,.55);
 const nonRoad={roughness:0.5};assert.equal(installWorldAsphaltMoisture(nonRoad,uniform),false);assert.equal(nonRoad.roughness,.5);
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert(html.includes('applyWorldAsphaltWeather(worldWeatherAsphaltMaterials,worldAsphaltMoisture,visualWx,worldAsphaltRain)'));assert(html.includes('registerWorldAsphalt(worldJunctionRoadMaterial)'));assert(html.includes('registerWorldAsphalt(nativeValleyRoadMaterial)'));
});
test('wet asphalt keeps local puddle contrast without a full-surface mirror, dry and snow are unchanged',async()=>{
 const {worldAsphaltSurfaceRoughness}=await import('../assets/world-asphalt-moisture.mjs');
 const puddle=worldAsphaltSurfaceRoughness(.32*.27,1,1),lane=worldAsphaltSurfaceRoughness(.32*.74,1,1);
 assert(puddle>=.31&&lane>puddle+.10&&lane<.50);
 for(const raw of [.08,.24,.74,.91]){assert.equal(worldAsphaltSurfaceRoughness(raw,0,0),Math.max(raw,.87));assert.equal(worldAsphaltSurfaceRoughness(raw,1,0),raw);}
});
