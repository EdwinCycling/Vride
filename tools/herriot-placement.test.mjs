import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight,HERRIOT_PADS,herriotPadClearance} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {createPlacementStream} from '../assets/landscape-objects/placement-stream.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {herriotPlacementSites,planHerriotLandscape,clearHerriotAccess} from '../assets/landscape-objects/herriot-placement.mjs';

const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map();
for(const e of graph.segments)if(e.elevationProfile)profiles.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0);
const physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),frames=herriotCrossingFrames(samples);
const roads=makeRoadIndex(samples),sites=herriotPlacementSites(physical,frames,manifest);
test('foundations and entrance walks exclude planted crowns',()=>{
 const p=HERRIOT_PADS.find(p=>p.anchor==='swale-farm');
 const front=localPointForPad(p,0,p.depth/2+40),outside=localPointForPad(p,p.width/2+30,0);
 assert.equal(herriotPadClearance(p.x,p.z,0,[p]),true);
 assert.equal(herriotPadClearance(front.x,front.z,2,[p]),true);
 assert.equal(herriotPadClearance(outside.x,outside.z,2,[p]),false);
});
function localPointForPad(p,x,z){return {x:p.x+Math.cos(p.yaw)*x+Math.sin(p.yaw)*z,z:p.z-Math.sin(p.yaw)*x+Math.cos(p.yaw)*z};}
test('access stops at the verge and rejects obstructions and steep ground',()=>{
 const entrance={x:0,z:0},road={x:0,z:12,y:0},env={ground:()=>0,water:()=>false,
   roadDistance:(_x,z)=>Math.max(0,12-z-3),obstacleAt:(_x,z)=>z>10,index:new ObjectIndex()};
 assert.equal(clearHerriotAccess(entrance,road,env),true);
 assert.equal(clearHerriotAccess(entrance,road,{...env,obstacleAt:(_x,z)=>z>4}),false);
 assert.equal(clearHerriotAccess(entrance,road,{...env,ground:(_x,z)=>z}),false);
});
function environment(){
 return {index:new ObjectIndex(),ground:(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z))),water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,
  obstacleAt:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{
   const n=roads.nearest(x,z,50);if(!n)return 100;
   const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2);
  }};
}
test('historical sites use one shared physical index and stable IDs',()=>{
 const a=planHerriotLandscape(sites,physical,manifest,environment(),'summer');
 const b=planHerriotLandscape([...sites].reverse(),[...physical].reverse(),manifest,environment(),'summer');
 assert.deepEqual(a.items.map(i=>i.objectId),b.items.map(i=>i.objectId));
 assert.ok(a.items.filter(i=>i.assetId?.includes('bridge')).length===2,JSON.stringify({samples:physical.length,frames:frames.length,sites:sites.length,decisions:a.decisions.slice(0,5)}));
 for(const name of ['pub','square','surgery','yard','isolatedInn','seven','eight'])
  assert.ok(a.items.some(i=>i.assetId==='yorkshire.1940.'+name),name+' missing '+JSON.stringify(a.decisions.filter(d=>!d.ok)));
 const ids=new Set(a.items.map(i=>i.objectId));assert.equal(ids.size,a.items.length);
 assert.ok(a.items.filter(i=>i.kind==='herriot-wall').length>=6);
 const stream=createPlacementStream(THREE,new THREE.Scene(),a.items);
 assert.equal(stream.stats().planned,a.items.length);stream.dispose();
});
test('occupied and wet terrain prevents placement',()=>{
 const env=environment();env.water=()=>true;
 const p=planHerriotLandscape(sites.filter(s=>s.type!=='bridge'),physical,manifest,env,'spring');
 assert.equal(p.items.length,0);assert.ok(p.decisions.length>0);
});

import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';

test('entrance walks follow the measured road embankment and reject steep transitions',()=>{
 const entrance={x:0,z:0},road={x:0,z:12,y:1};
 const env={ground:()=>0,walkGround:(_x,z)=>z*.12,water:()=>false,roadDistance:(_x,z)=>Math.max(0,9-z),
   obstacleAt:(_x,_z,_lo,_hi,y)=>!Number.isFinite(y),index:new ObjectIndex()};
 assert.equal(clearHerriotAccess(entrance,road,env),true);
 assert.equal(clearHerriotAccess(entrance,road,{...env,walkGround:(_x,z)=>z*.65}),false);
});

test('road embankment height is measured on its triangles without ignoring elevated obstacles',()=>{
 const scene=new THREE.Scene(),geometry=new THREE.PlaneGeometry(20,20,20,20);
 geometry.rotateX(-Math.PI/2);geometry.translate(0,1,0);
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
 mesh.name='Earth and stone road support · test';scene.add(mesh);
 for(const accelerate of [false,true]){
  const probe=createScenePlacementProbe(THREE,scene,{areas:[{x:0,z:0,radius:12}],accelerate});
  assert.equal(probe.supportHeightAt(0,0,0),1);
  assert.equal(probe.supportHeightAt(30,0,0),null);
  assert.equal(probe(0,0,.08,2,{groundContact:true,groundY:0}),true);
  assert.equal(probe(0,0,1.08,3,{groundContact:true,groundY:1}),false);
 }
 geometry.dispose();mesh.material.dispose();
});

test('surveyed entrance grading stays continuous and clears the road verge',()=>{
 for(const p of HERRIOT_PADS.filter(p=>p.access)){
  const length=Math.hypot(p.access.x-p.x,p.access.z-p.z);
  let previous=null;
  for(let i=0;i<=200;i++){
   const t=i/200,x=p.x+(p.access.x-p.x)*t,z=p.z+(p.access.z-p.z)*t;
   const y=shapeHerriotPadHeight(x,z,herriotRelief(x,z));
   assert.ok(Number.isFinite(y),p.anchor);
   if(previous!==null)assert.ok(Math.abs(y-previous)/(length/200)<.3,p.anchor+' approach grade '+i);
   previous=y;
  }
  assert.ok(Math.abs(previous-(p.access.y-.15))<1e-6,p.anchor+' verge');
  const x=p.x+(p.access.x-p.x)*.5+(p.access.z-p.z)/length*22;
  const z=p.z+(p.access.z-p.z)*.5-(p.access.x-p.x)/length*22;
  const noAccess={...p,access:undefined};
  assert.equal(shapeHerriotPadHeight(x,z,herriotRelief(x,z),[p]),
   shapeHerriotPadHeight(x,z,herriotRelief(x,z),[noAccess]),p.anchor+' outside approach');
 }
});

test('rural building earthworks blend into the surrounding slopes',()=>{
 for(const p of HERRIOT_PADS.filter(p=>p.access)){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const h=(x,z)=>shapeHerriotPadHeight(x,z,herriotRelief(x,z));
  for(let u=-80;u<=80;u+=2)for(let v=-80;v<=80;v+=2){
   const x=p.x+c*u+s*v,z=p.z-s*u+c*v,y=h(x,z);
   const grade=Math.hypot(h(x+1,z)-y,h(x,z+1)-y);
   assert.ok(grade<.95,p.anchor+' earthwork grade '+grade.toFixed(2));
  }
 }
});

test('road cuts keep graded lots below the riding surface and fade into the verge',()=>{
 const samples=[{segmentId:'herriot-dales-road',roadWidthMeters:6.5}];
 const nearest=distance=>()=>({i:0,d:distance,y:100});
 assert.equal(shapeHerriotRoadHeight(0,0,102,nearest(0),samples),99.65);
 assert.equal(shapeHerriotRoadHeight(0,0,98,nearest(0),samples),98);
 assert.equal(shapeHerriotRoadHeight(0,0,102,nearest(10),samples),102);
 const shoulder=shapeHerriotRoadHeight(0,0,102,nearest(4.4),samples);
 assert.ok(shoulder>99.65&&shoulder<102);
 assert.equal(shapeHerriotRoadHeight(0,0,102,nearest(0),[{segmentId:'other'}]),102);
});
