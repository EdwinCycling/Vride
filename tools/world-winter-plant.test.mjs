import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {bindWorldWinterPlant,winterPlantWeights} from '../assets/world-winter-plant.mjs';
import {createRoadsideDetail,usePlantAtlas} from '../assets/roadside-detail.mjs';
import {bindNativeGrassAtlasAlbedo} from '../assets/native-grass-atlas-albedo.mjs';
import {mountHabitatLayer} from '../assets/landscape-habitats.js';
import {installSnowCover} from '../assets/snow-cover.mjs';
const kinds=['grass','shrub','scrub','flower','habitat'];
const source=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const shader=(type='standard')=>({...T.ShaderLib[type],uniforms:{}});
test('dry and comparison off exact identity; local powder rises continuously without RNG or camera',()=>{
 for(const kind of kinds)for(let i=0;i<1000;i++){
  const x=-3000+i*.791,z=-7000+i*.41,h=(i%99)/98;
  assert.deepEqual(winterPlantWeights(kind,x,z,h,0),{dormant:0,frost:0,rank:0});
  assert.deepEqual(winterPlantWeights(kind,x,z,h,1,0),{dormant:0,frost:0,rank:0});
  let p={dormant:0,frost:0};for(let k=0;k<=100;k++){
   const q=winterPlantWeights(kind,x,z,h,k/100);assert(q.dormant>=p.dormant-1e-12&&q.frost>=p.frost-1e-12);
   assert(q.dormant<=1&&q.frost<=1);p=q;
  }
  assert.equal(p.dormant,1);assert.deepEqual(p,winterPlantWeights(kind,x,z,h,1));
 }
});
test('fully covered grass has buried-looking bases and heterogeneous snow tips / dormant stems',()=>{
 const bases=[],tips=[];for(let i=0;i<1000;i++){bases.push(winterPlantWeights('grass',i*.43,-i*.79,0,1).frost);tips.push(winterPlantWeights('grass',i*.43,-i*.79,1,1).frost);}
 assert(bases.every(b=>Math.abs(b-.96)<1e-12));
 assert(tips.filter(v=>v<.05).length>100);assert(tips.filter(v=>v>.7).length>300);
 assert(winterPlantWeights('shrub',6,7,0,1).frost<winterPlantWeights('grass',6,7,0,1).frost);
});
test('real standard grass atlas/native tint callbacks compose; meadow retains wxz origin and alpha',()=>{
 const depth={value:.5},strength={value:1};
 for(const meadow of [false,true]){
  const m=new T.MeshStandardMaterial({map:new T.Texture()});
  m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',meadow?'vec2 wxz = vec2(0.); vec3 transformed = vec3(position);':'#include <begin_vertex>');};
  usePlantAtlas(m,2);bindNativeGrassAtlasAlbedo(m);bindWorldWinterPlant(m,depth,strength,'grass',{meadow});
  const a=shader();m.onBeforeCompile(a);assert(m.userData.worldWinterPlantCompiled);assert.equal(a.uniforms.uPlantWinterDepth,depth);assert.equal(a.uniforms.uPlantWinterStrength,strength);
  assert(a.uniforms.uPlantAtlas&&a.uniforms.uVrideGrassPhotoGain);assert.match(a.fragmentShader,/#include <alphatest_fragment>/);assert.match(a.fragmentShader,/uPlantWinterDepth>\.001&&uPlantWinterStrength>\.001/);
  assert(!a.fragmentShader.includes('discard;'));assert(!a.vertexShader.includes('transformed *= '));assert.equal(a.vertexShader.includes('vec2 plantRoot=wxz'),meadow);
  const old=m.customProgramCacheKey();bindWorldWinterPlant(m,depth,strength,'grass',{meadow});assert.equal(m.customProgramCacheKey(),old);
 }
});
test('existing ground/road snow unaffected; missing anchor keeps original shader renderable',()=>{
 const depth={value:.3},strength={value:1},ground=new T.MeshStandardMaterial();installSnowCover(ground,depth,'ground');const g=shader();ground.onBeforeCompile(g);assert.equal(g.uniforms.uWinterDepth,depth);assert(!g.fragmentShader.includes('uPlantWinterDepth'));
 const m=new T.MeshStandardMaterial(),s={vertexShader:'unchanged',fragmentShader:'unchanged',uniforms:{}};bindWorldWinterPlant(m,depth,strength,'shrub');m.onBeforeCompile(s);assert.equal(s.vertexShader,'unchanged');assert.equal(s.fragmentShader,'unchanged');assert.equal(m.userData.worldWinterPlantCompiled,false);
});
test('all shrub/flower LOD replacements incl delayed photo atlas preserve shader and matrices; rocks untouched',async()=>{
 const depth={value:1},strength={value:1},requests=[];
 const d=createRoadsideDetail(T,30,{loadTexture:url=>new Promise(resolve=>requests.push({url,resolve})),plantFinish:(mat,kind)=>bindWorldWinterPlant(mat,depth,strength,kind)});
 const ms=['shrub','scrub','flower','rock'].map(kind=>{const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(2,3,4));d.add(mesh,kind);return{kind,mesh,matrix:mesh.instanceMatrix.array.slice()};});
 const check=()=>{for(const {kind,mesh,matrix} of ms){const s=shader();mesh.material.onBeforeCompile(s);assert.deepEqual(mesh.instanceMatrix.array,matrix);assert.equal(mesh.material.userData.worldWinterPlantCompiled,kind==='rock'?undefined:true);assert.equal(s.uniforms.uPlantWinterDepth,kind==='rock'?undefined:depth);}};
 check();d.setDetail(55);check();d.setDetail(100);check();for(const r of requests)r.resolve(new T.Texture());await Promise.resolve();check();d.setDetail(30);check();d.setDetail(100);check();
});
test('actual habitat short Lambert crop hook keeps stones/tall cards unchanged without changing batch geometry',()=>{
 const depth={value:1},strength={value:1};const spots=[{type:'grass',range:'short',x:10,y:15,z:0,width:1,height:.6,rotation:0,rank:.2,biome:'alpine'},{type:'stone',range:'short',x:15,y:15,z:0,width:1,height:.6,rotation:0,rank:.3,biome:'alpine'},{type:'spruce',range:'tall',x:20,y:15,z:0,width:4,height:9,rotation:0,rank:.1,biome:'alpine'}];
 const off=new T.Scene(),on=new T.Scene(),tex=new T.Texture();mountHabitatLayer(T,off,tex,spots);mountHabitatLayer(T,on,tex,spots,{shortPlantFinish:mat=>bindWorldWinterPlant(mat,depth,strength,'habitat')});
 for(let i=0;i<on.children.length;i++){const a=on.children[i],b=off.children[i],s=shader('lambert');a.material.onBeforeCompile(s);assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array);assert.deepEqual(a.geometry.attributes.aHabitatCrop.array,b.geometry.attributes.aHabitatCrop.array);if(a.name==='Habitat short'){assert(a.material.userData.worldWinterPlantCompiled);assert.match(s.vertexShader,/winterEligible=float\(/);assert.match(s.fragmentShader,/vWinterPlant.w>\.5/);}else assert.equal(s.uniforms.uPlantWinterDepth,undefined);}
});
test('production wiring is WORLD-only, preserves Christmas, uniform already driven by real regionalSnowCover, cache pins agree',()=>{
 const ride=source('ride.html'),sw=source('sw.js');assert.match(ride,/function configureWorldWinterPlant\(mat,kind,options\)\{if\(WORLD_ROUTE&&!XMAS\)bindWorldWinterPlant\(mat,winterDepth,plantWinterStrength,kind,options\);\}/);assert.match(ride,/winterDepth.value=regionalSnowCover\(/);assert.match(ride,/configureWorldWinterPlant\(mat,'grass',\{meadow:true\}\)/);
 for(const pin of ['world-winter-plant.mjs?v=1','roadside-detail.mjs?v=7','landscape-habitats.js?v=6'])assert(ride.includes(pin)&&sw.includes('/assets/'+pin));
});
