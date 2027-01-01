import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {NATIVE_STANDALONE_GRASS_PHOTO_GAIN,nativeGrassShadowGain,bindNativeStandaloneGrassPhotoAlbedo} from '../../assets/native-grass-atlas-albedo.mjs';

const asset=new URL('../../assets/verge-grass.webp',import.meta.url),file=readFileSync(asset);
test('standalone grass uses measured source and modest shared shadow curve, original alpha/bright texels remain',()=>{
 assert.equal(createHash('sha256').update(file).digest('hex'),'8ddeff5850cc84c425c94640f7b81ed337fbc409a77fa6288037e0c9ea79c886');
 assert.equal(NATIVE_STANDALONE_GRASS_PHOTO_GAIN,2.6);
 const gain=NATIVE_STANDALONE_GRASS_PHOTO_GAIN;
 assert.equal(nativeGrassShadowGain([.02,.03,.01],gain),gain);
 assert.equal(nativeGrassShadowGain([.18,.21,.08],gain),1);
 assert.equal(nativeGrassShadowGain([.02,.03,.01],1),1);
 const prior=.027*2.4+.02,next=.027*nativeGrassShadowGain([.025,.027,.014],gain)*2.4+.02;
 assert(next>prior*2&&next<.2);
});
test('single Albula native verge texture hook preserves the existing material and shader tint, no alpha/geometry/atlas change',()=>{
 const m=new T.MeshStandardMaterial({map:new T.Texture(),side:T.DoubleSide,roughness:.98,alphaTest:.32,alphaToCoverage:true});
 const prior=m.map;m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb=diffuseColor.rgb*vec3(2.0,2.4,1.55)+vec3(.012,.02,.004);');};
 const oldKey=m.customProgramCacheKey(),u=bindNativeStandaloneGrassPhotoAlbedo(m),s={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>\n#include <color_fragment>\n#include <alphatest_fragment>'};
 m.onBeforeCompile(s);assert.equal(m.map,prior);assert.equal(m.alphaTest,.32);assert.equal(m.alphaToCoverage,true);assert.equal(m.side,T.DoubleSide);assert.equal(m.roughness,.98);assert.equal(m.customProgramCacheKey(),oldKey+'-native-standalone-grass-photo-shadow-v1');
 assert.equal(s.uniforms.uVrideStandaloneGrassPhotoGain,u);assert.equal(u.value,2.6);assert.equal(s.vertexShader,'#include <project_vertex>');assert.match(s.fragmentShader,/1\.-smoothstep\(\.04,\.20,max\(diffuseColor\.r,max\(diffuseColor\.g,diffuseColor\.b\)\)\)/);
 assert.match(s.fragmentShader,/vec3\(2\.0,2\.4,1\.55\)/);assert(s.fragmentShader.indexOf('standaloneGrassShadowOnly=')<s.fragmentShader.indexOf('vec3(2.0,2.4,1.55)'));assert.match(s.fragmentShader,/#include <alphatest_fragment>/);assert.doesNotMatch(s.fragmentShader,/diffuseColor\.a\s*[*+]?=|uPlantAtlas|vMapUv|gl_Position/);
 const src=readFileSync(new URL('../../assets/ventoux-runtime/ride-scene.mjs',import.meta.url),'utf8');assert.equal((src.match(/bindNativeStandaloneGrassPhotoAlbedo\(m\)/g)||[]).length,1);assert.match(src,/if\(region==='albula'&&file==='verge-grass.webp'\)bindNativeStandaloneGrassPhotoAlbedo\(m\)/);assert.match(src,/instances\(vergeGeo,vergeGrass,grassSprays\)/);
});
