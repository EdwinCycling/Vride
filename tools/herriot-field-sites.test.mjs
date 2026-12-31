import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {ObjectIndex,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map();
for(const e of graph.segments)if(e.elevationProfile)profiles.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),frames=herriotCrossingFrames(samples),roads=makeRoadIndex(samples);
const old=herriotPlacementSites(physical,frames,manifest),newSites=herriotFleetMossSites(physical,manifest);
const raw=(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z)));
const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,raw(x,z),(x,z,d)=>roads.nearest(x,z,d),samples);
function groundAt(step){const cache=new Map(),base=-20000;const v=(i,j)=>{const k=i+','+j;if(!cache.has(k))cache.set(k,Math.fround(shaped(base+i*step,base+j*step)));return cache.get(k)};return (x,z)=>{const i=Math.floor((x-base)/step),j=Math.floor((z-base)/step),u=(x-base)/step-i,w=(z-base)/step-j,a=v(i,j),b=v(i,j+1),c=v(i+1,j+1),d=v(i+1,j);return u+w<=1?a+(d-a)*u+(b-a)*w:c+(b-c)*(1-u)+(d-c)*(1-w)}};
function env(ground){return {index:new ObjectIndex(),ground,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)}}}
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
const field=herriotFieldSites(physical,manifest);
test('field layer proposes six irregular wall lengths and grazing sheep only on the chosen physical edges',()=>{
 assert.equal(field.filter(s=>s.type==='wall').length,6);assert.equal(field.filter(s=>s.type==='asset').length,8);
 assert.ok(field.filter(s=>s.type==='wall').every(s=>s.length>=30&&s.length<=65&&Math.abs(s.offset)>=5.8));
 assert.ok(field.filter(s=>s.type==='wall'&&Math.abs(s.offset)<7).length>=4);
 assert.ok(field.filter(s=>s.type==='asset').every(s=>s.asset.id==='yorkshire.1940.sheep'&&s.habitat==='pasture'));
 assert.deepEqual(field,herriotFieldSites([...physical].reverse(),manifest));
 assert.equal(herriotFieldSites([],manifest).length,0);
 assert.deepEqual(herriotFieldSites(physical.filter(p=>p.segmentId==='herriot-askrigg-road'),manifest),[]);
});
test('field additions preserve prior placement index and are terrain checked in both source directions',()=>{
 for(const step of [58,125]){
  const e=env(groundAt(step));const base=planHerriotLandscape(old,physical,manifest,e),fleet=planHerriotLandscape(newSites,physical,manifest,e),before=structuredClone(e.index.items);
  const result=planHerriotLandscape(field,physical,manifest,e);
  console.log('fields',step,result.items.map(i=>[i.objectId,i.station]),result.decisions.filter(i=>!i.ok));
  assert.deepEqual(e.index.items.slice(0,before.length),before);
  assert.ok(result.items.filter(i=>i.kind==='herriot-wall').length>=4);assert.ok(result.items.filter(i=>i.assetId==='yorkshire.1940.sheep').length>=4);
  for(const p of result.items){if(p.kind==='herriot-wall'){for(const [x,y,z] of p.points){assert.ok(Math.abs(y-e.ground(x,z)-.015)<1e-6);assert.ok(e.roadDistance(x,z)>=2)}}else{assert.ok(Math.abs(p.y-e.ground(p.x,p.z)-.015)<1e-6);assert.ok(e.roadDistance(p.x,p.z)>1.5)}}
  const rev=env(groundAt(step));planHerriotLandscape([...old].reverse(),[...physical].reverse(),manifest,rev);planHerriotLandscape([...newSites].reverse(),[...physical].reverse(),manifest,rev);
  assert.deepEqual(result.items,planHerriotLandscape([...field].reverse(),[...physical].reverse(),manifest,rev).items);
 }
});
test('walls and sheep fail closed on invalid terrain, water and occupied ground',()=>{
 for(const change of [{obstacleAt:()=>true},{water:()=>true},{ground:()=>NaN}])assert.equal(planHerriotLandscape(field,physical,manifest,{...env(()=>0),...change}).items.length,0);
});
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
test('current shared coordinator appends the field layer after all prior scenery',()=>{
 const e=env(groundAt(58));const result=createPlacementPlan({routeId:'herriot-field-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:e.ground,roadDistance:e.roadDistance,water:e.water,season:'summer'});
 const ids=new Set(result.items.map(p=>p.objectId));
 assert.ok(ids.has('["herriot-dales-road","dales-verge-stone"]'));
 assert.ok(ids.has('["herriot-dales-road","dales-pasture-ewe-a"]'));
 assert.ok(ids.has('["herriot-fleet-moss-road","fleet-sheep"]'));
 assert.ok(result.items.findIndex(p=>p.objectId==='["herriot-dales-road","dales-verge-stone"]')>result.items.findIndex(p=>p.objectId==='["herriot-fleet-moss-road","fleet-upland-wall-remnant"]'));
});
