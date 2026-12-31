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
import {herriotCrossFieldSites} from '../assets/landscape-objects/herriot-cross-field-sites.mjs';
const field=herriotFieldSites(physical,manifest),cross=herriotCrossFieldSites(physical,manifest);
test('cross-field boundaries are physical swept paths, stable in either source order, without new route edges',()=>{
 assert.equal(cross.length,4);assert.deepEqual(cross,herriotCrossFieldSites([...physical].reverse(),manifest));
 assert.ok(cross.every(s=>s.type==='wall'&&s.path.length>=35&&s.path.length<100));
 assert.equal(herriotCrossFieldSites(physical.filter(p=>p.segmentId==='herriot-askrigg-road'),manifest).length,0);
 for(const c of cross){const first=c.path[0],last=c.path.at(-1),start=roads.nearest(first.x,first.z,100)?.d,end=roads.nearest(last.x,last.z,100)?.d;assert.ok(Number.isFinite(start)&&Number.isFinite(end)&&end-start>20,`${c.anchor}: ${start} to ${end}`);for(let i=1;i<c.path.length;i++)assert.ok(Math.hypot(c.path[i].x-c.path[i-1].x,c.path[i].z-c.path[i-1].z)<=.98);}
});
test('each field path is actually measured and does not displace prior reservations',()=>{
 for(const step of [58,125]){const e=env(groundAt(step));planHerriotLandscape(old,physical,manifest,e);planHerriotLandscape(newSites,physical,manifest,e);planHerriotLandscape(field,physical,manifest,e);const before=structuredClone(e.index.items);const out=planHerriotLandscape(cross,physical,manifest,e);console.log(step,out.items.map(q=>[q.objectId,q.points.length]),out.decisions.filter(q=>!q.ok));assert.deepEqual(e.index.items.slice(0,before.length),before);assert.ok(out.items.length>=3,JSON.stringify(out.decisions));for(const q of out.items)for(const [x,y,z] of q.points){assert.ok(Math.abs(y-e.ground(x,z)-.015)<1e-6);assert.ok(e.roadDistance(x,z)>=2);}}
});
test('explicit paths never place a wall through water, missing ground or obstacle',()=>{for(const guard of [{water:()=>true},{ground:()=>NaN},{obstacleAt:()=>true}])assert.equal(planHerriotLandscape(cross,physical,manifest,{...env(()=>0),...guard}).items.length,0);});import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
test('shared coordinator appends four measured cross-field walls after existing field scene',()=>{const e=env(groundAt(58));const result=createPlacementPlan({routeId:'herriot-cross-field-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:e.ground,roadDistance:e.roadDistance,water:e.water,season:'summer'});const prior=result.items.findIndex(p=>p.objectId==='["herriot-dales-road","dales-verge-stone"]');assert.ok(prior>=0);assert.ok(result.items.filter(p=>p.objectId.includes('cross-field-wall')).length===4);assert.ok(result.items.findIndex(p=>p.objectId.includes('cross-field-wall'))>prior);});
