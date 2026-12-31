import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight,HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {planHabitatStations} from '../assets/landscape-habitats.js';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),edges=graph.segments.filter(e=>e.id.startsWith('herriot-')&&!e.logicalOnly);
for(const e of graph.segments)if(e.elevationProfile)profiles.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),frames=herriotCrossingFrames(samples),roads=makeRoadIndex(samples);
const raw=(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z)));
const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,raw(x,z),(x,z,d)=>roads.nearest(x,z,d),samples);
const ground=(x,z)=>{
 // Bound the runtime coarse lattice sensitivity using both known spacing grids.
 let best=shaped(x,z);for(const step of [58,125]){
 const i=Math.floor((x+20000)/step),j=Math.floor((z+20000)/step),bx=-20000+i*step,bz=-20000+j*step,u=(x-bx)/step,v=(z-bz)/step;
 const a=shaped(bx,bz),b=shaped(bx,bz+step),c=shaped(bx+step,bz+step),d=shaped(bx+step,bz);
 best=Math.max(best,u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v));
 }return best;
};
const tall=planHabitatStations({segments:edges,nearRoad:(x,z,d)=>roads.nearest(x,z,d),groundHeight:shaped,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03}).filter(p=>p.range==='tall');
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const plan=createPlacementPlan({routeId:'herriot-overflight-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:shaped,roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)},water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,season:'summer'});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
export function candidate(s){
 const x=s.x,z=s.z,near=physical.filter(p=>p.segmentId===s.segmentId),idx=near.indexOf(s),a=near[idx-3],b=near[idx+3];if(!a||!b)return null;
 const n=Math.hypot(b.x-a.x,b.z-a.z),tx=(b.x-a.x)/n,tz=(b.z-a.z)/n;
 // Bird starts 25m behind at screen-right; overtake at 2-3 s;
 // fly straight with a gradual sideways departure. AGL anchored to road and
 // a gentle climb, not a series of terrain-conforming kinks.
 const h=ground(x,z)+6.5;
 const path=t=>{const along=-25+18*t,side=2.1*(1-smooth(t/2.5))+.7+65*smooth((t-4)/8)-95*smooth(-t/9);return {x:x+tx*along-tz*side,z:z+tz*along+tx*side,y:h+9*smooth(-t/7)+Math.max(0,t-3)*1.25}};
 const intercepts=[4,6,9].map(speed=>{
   let closest=null;for(let i=0;i<50;i++){
     const t=i/10,station=s.segmentProgressMeters+speed*t;
     const rider=near.reduce((best,p)=>Math.abs(p.segmentProgressMeters-station)<Math.abs(best.segmentProgressMeters-station)?p:best,near[0]);
     const bird=path(t),d=Math.hypot(bird.x-rider.x,bird.z-rider.z);
     if(!closest||d<closest.horizontal)closest={speed,t,horizontal:d,eyeClearance:bird.y-rider.y-1.6};
   }return closest;
 });
 let minGround=Infinity,minTree=Infinity,minPad=Infinity,minRoad=Infinity,minOwner=Infinity,ownerId=null,otherRoad=false;
 for(let i=-120;i<=220;i++){
  const p=path(i/10),g=ground(p.x,p.z);minGround=Math.min(minGround,p.y-g);
  // A tree's conservative full crown cylinder and vertical envelope.
  for(const tr of tall){const d=Math.hypot(p.x-tr.x,p.z-tr.z)-tr.radius;if(d<2.1)minTree=Math.min(minTree,p.y-(tr.y+tr.height));}
  for(const o of plan.items){if(![o.x,o.y,o.z,o.width,o.depth,o.height].every(Number.isFinite))continue;
    if(Math.hypot(p.x-o.x,p.z-o.z)<Math.hypot(o.width,o.depth)/2+1.6){const c=p.y-o.y-o.height;if(c<minOwner){minOwner=c;ownerId=o.objectId}}}
  for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p.x-pad.x,p.z-pad.z)-Math.hypot(pad.width,pad.depth)/2-(pad.feather??0));
  const r=roads.nearest(p.x,p.z,20);if(r){const road=samples[r.i];minRoad=Math.min(minRoad,p.y-road.y);if(road.segmentId!==s.segmentId)otherRoad=true;}
 }
 return {id:s.segmentId,station:s.segmentProgressMeters,x,z,tx,tz,h,minGround,minTree:Number.isFinite(minTree)?minTree:null,minPad,minRoad,minOwner:Number.isFinite(minOwner)?minOwner:null,ownerId,otherRoad,intercepts};
}

const source=physical.find(s=>s.segmentId==='herriot-dales-road'&&Math.abs(s.segmentProgressMeters-601.9997671355651)<.01);
assert.ok(source);
const r=candidate(source);assert.ok(r);
console.log(JSON.stringify({candidate:r,tallTrees:tall.length,measuredOwners:plan.items.length},null,2));
assert.ok(r.minGround>4.5&&r.minRoad>4.5&&r.minPad>20&&!r.otherRoad);
assert.ok(r.minTree===null||r.minTree>2.1);
assert.ok(r.minOwner===null||r.minOwner>2.1);
assert.ok(r.intercepts.every(v=>v.horizontal<2.5&&v.eyeClearance>3.2&&v.t>=1.5&&v.t<=3.5));
