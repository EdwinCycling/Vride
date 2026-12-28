import test from 'node:test';import assert from 'node:assert/strict';import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';import {COAST_NORTH_CITY_SOURCE as k} from '../assets/simulated-coast-katwijk-city-source.mjs';import {COAST_NORTH_CITY_SOURCE as n} from '../assets/simulated-coast-noordwijk-city-source.mjs';import {planCoastalLandmarkFinish,mountAccurateCoastalLandmark,noordwijkWallUV} from '../assets/simulated-coast-landmark-finish.mjs';
const models=[k.models.find(x=>x.landmark),n.models.find(x=>x.landmark)];
test('current official white towers retain source height/footprint, representative deck/lantern bounded',()=>{for(const m of models){const b={...m,cx:0,cz:0,lift:0,foundation:[]},p=planCoastalLandmarkFinish(b);assert(p.white&&p.wall.length>0&&p.roof.length>0);const maxY=Math.max(...m.roof.filter((_,i)=>i%3===1));assert.equal(p.top,maxY);assert(p.rails.length>=2);if(m.landmark.includes('Katwijk'))assert(p.plinth.length>0&&!p.lantern);else assert(p.lantern&&p.lantern.top===maxY&&p.lantern.deck<maxY);const scene=new T.Scene(),v=mountAccurateCoastalLandmark(T,scene,b,null),box=new T.Box3().setFromObject(v.group);assert(Math.abs(box.max.y-maxY)<.005,JSON.stringify({name:m.landmark,maxY,actual:box.max.y}));assert(box.min.x>=m.bboxRD[0]-m.originRD[0]-.05&&box.max.x<=m.bboxRD[2]-m.originRD[0]+.05);assert(box.min.z>=m.originRD[1]-m.bboxRD[3]-.05&&box.max.z<=m.originRD[1]-m.bboxRD[1]+.05);assert(v.group.children.length<15);assert.equal(v.group.userData.sourceFootprint,true);v.dispose();assert.equal(scene.children.length,0);}});

test('Noordwijk representative vertical facade uses face-aligned UVs without changing landmark geometry',()=>{
 const b={...models[1],cx:0,cz:0,lift:0,foundation:[]},p=planCoastalLandmarkFinish(b);
 const uv=noordwijkWallUV(p.wall,p.deck);assert.equal(uv.length,p.wall.length/3*2);
 assert.ok(uv.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
 for(let i=0;i<uv.length;i+=6)assert.ok(Math.max(uv[i],uv[i+2],uv[i+4])-Math.min(uv[i],uv[i+2],uv[i+4])>0.00001);
 const scene=new T.Scene(),base=mountAccurateCoastalLandmark(T,scene,b,null),candidate=mountAccurateCoastalLandmark(T,scene,b,null,{towerFacade:true});
 assert.equal(base.group.children.length,candidate.group.children.length);
 for(let i=0;i<base.group.children.length;i++){
  const a=base.group.children[i],c=candidate.group.children[i];
  assert.deepEqual(a.geometry.attributes.position.array,c.geometry.attributes.position.array);
  assert.deepEqual(a.geometry.attributes.normal.array,c.geometry.attributes.normal.array);
  assert.deepEqual(a.position.toArray(),c.position.toArray());
 }
 assert.deepEqual(candidate.group.children[0].geometry.attributes.uv.array,new Float32Array(uv));
 base.dispose();candidate.dispose();
});

test('normal production facade is scoped to exact mapped Noordwijk ID and non-Christmas coast',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8'),north=await readFile(new URL('../assets/simulated-coast-north-cities.mjs',import.meta.url),'utf8');
 assert.equal(models[1].id,'0575100000069661');
 assert.match(ride,/towerFacade:SIM_COAST&&!XMAS&&\(!testTrainerEnabled\|\|localTestParams\?\.get\('qaNoordwijkTowerFacade'\)!=='off'\)/);
 assert.equal((ride.match(/towerFacade:/g)||[]).length,1);
 assert(ride.includes('simulated-coast-north-cities.mjs?v=5')&&sw.includes('/assets/simulated-coast-north-cities.mjs?v=5'));
 assert(north.includes('simulated-coast-landmark-finish.mjs?v=2')&&sw.includes('/assets/simulated-coast-landmark-finish.mjs?v=2'));
 for(const source of [{...models[1],id:'different-id'},models[0]]){
  const b={...source,cx:0,cz:0,lift:0,foundation:[]},scene=new T.Scene();
  const a=mountAccurateCoastalLandmark(T,scene,b,null),c=mountAccurateCoastalLandmark(T,scene,b,null,{towerFacade:true});
  assert.deepEqual(a.group.children[0].geometry.attributes.uv.array,c.group.children[0].geometry.attributes.uv.array);
  a.dispose();c.dispose();
 }
});