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
import {herriotMoorFloraSites} from '../assets/landscape-objects/herriot-moor-flora-sites.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map();
for(const e of graph.segments)if(e.elevationProfile)profiles.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),frames=herriotCrossingFrames(samples),roads=makeRoadIndex(samples);
const old=herriotPlacementSites(physical,frames,manifest),newSites=herriotMoorFloraSites(physical,manifest);
const raw=(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z)));
const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,raw(x,z),(x,z,d)=>roads.nearest(x,z,d),samples);
function groundAt(step){const cache=new Map(),base=-20000;const v=(i,j)=>{const k=i+','+j;if(!cache.has(k))cache.set(k,Math.fround(shaped(base+i*step,base+j*step)));return cache.get(k)};return (x,z)=>{const i=Math.floor((x-base)/step),j=Math.floor((z-base)/step),u=(x-base)/step-i,w=(z-base)/step-j,a=v(i,j),b=v(i,j+1),c=v(i+1,j+1),d=v(i+1,j);return u+w<=1?a+(d-a)*u+(b-a)*w:c+(b-c)*(1-u)+(d-c)*(1-w)}};
function env(ground){return {index:new ObjectIndex(),ground,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)}}}
test('upland sites canonical, sparse, two source edges only, no clipped extrapolation',()=>{
 assert.equal(newSites.length,18); assert.equal(herriotMoorFloraSites(physical.filter(p=>![/moor-return$/, /buttertubs-north$/].some(r=>r.test(p.segmentId))),manifest).length,0);
 assert.equal(herriotMoorFloraSites(physical.filter(p=>p.segmentProgressMeters<380),manifest).length,0);
 assert.deepEqual(newSites,herriotMoorFloraSites([...physical].reverse(),manifest));
 assert.ok(old.some(s=>s.anchor==='heather-1100')&&old.some(s=>s.anchor==='heather-350'));
});
test('Upland sites follow source land and preserve all previous shared reservations at two coarse detail samples',()=>{
 for(const step of [58,125]){
  const e=env(groundAt(step));const base=planHerriotLandscape(old,physical,manifest,e),before=structuredClone(e.index.items);
  const result=planHerriotLandscape(newSites,physical,manifest,e);
  console.log('Moor detail',step,result.items.map(i=>[i.objectId,i.station]),result.decisions.filter(i=>!i.ok));
  assert.deepEqual(e.index.items.slice(0,before.length),before);assert.ok(result.items.length>=8,JSON.stringify(result.decisions));
  for(const p of result.items){if(p.kind==='herriot-wall'){for(const [x,y,z] of p.points){assert.ok(Math.abs(y-e.ground(x,z)-.015)<1e-6);assert.ok(e.roadDistance(x,z)>=2)}}else{assert.ok(Math.abs(p.y-e.ground(p.x,p.z)-.015)<(p.assetId.endsWith('.boulder')?.31:1e-6));assert.ok(e.roadDistance(p.x,p.z)>1.5)}}
  const reverse=env(groundAt(step));const baseR=planHerriotLandscape([...old].reverse(),[...physical].reverse(),manifest,reverse),r=planHerriotLandscape([...newSites].reverse(),[...physical].reverse(),manifest,reverse);
  assert.deepEqual(base.items,baseR.items);assert.deepEqual(result.items,r.items);
 }
});
test('new layer fails closed for occupied, wet or unavailable ground',()=>{
 for(const change of [{obstacleAt:()=>true},{water:()=>true},{ground:()=>NaN}]){const e={...env(()=>0),...change};assert.equal(planHerriotLandscape(newSites,physical,manifest,e).items.length,0);}
});

