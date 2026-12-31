import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight,HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {herriotCrossFieldSites} from '../assets/landscape-objects/herriot-cross-field-sites.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map();for(const e of graph.segments)if(e.elevationProfile)profiles.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));
const samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),frames=herriotCrossingFrames(samples),roads=makeRoadIndex(samples),sourceAt=sourceSampler(physical);
const raw=(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z)));const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,raw(x,z),(x,z,d)=>roads.nearest(x,z,d),samples);
function groundAt(step){const cache=new Map(),base=-20000;const v=(i,j)=>{const k=i+','+j;if(!cache.has(k))cache.set(k,Math.fround(shaped(base+i*step,base+j*step)));return cache.get(k)};return (x,z)=>{const i=Math.floor((x-base)/step),j=Math.floor((z-base)/step),u=(x-base)/step-i,w=(z-base)/step-j,a=v(i,j),b=v(i,j+1),c=v(i+1,j+1),d=v(i+1,j);return u+w<=1?a+(d-a)*u+(b-a)*w:c+(b-c)*(1-u)+(d-c)*(1-w)}};
const roadDistance=(x,z)=>{const n=roads.nearest(x,z,65);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)};const water=(x,z)=>herriotWaterProtection(frames,x,z,2)>.03;
function env(ground){return {index:new ObjectIndex(),ground,water,obstacleAt:()=>false,walkMargin:1.5,roadDistance}}
import {createHash} from 'node:crypto';import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';import {HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH} from '../assets/landscape-objects/herriot-private-road-mouth.mjs';
const privateMouth=[HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH].map(({segment,ownerAnchor,station})=>({segment,ownerAnchor,station}));
import {herriotPastureBoundarySites} from '../assets/landscape-objects/herriot-pasture-boundary-sites.mjs';
const pasture=herriotPastureBoundarySites(physical,manifest);
const expected=[
 {step:58,items:114,decisions:232,itemsSha:'dd7274d07bdb80153a63014e51b5c330276a2c0ba7478aef8518ca02c2fb100b',decisionsSha:'178e9337de155e4e3adc29d469252be2b34eba2174cba97e947652f59c44b8ee'},
 {step:125,items:111,decisions:232,itemsSha:'d1fb51a8e9bf1a1edbc25ac429990cb1ea48300297d45e712c27c81feded67a2',decisionsSha:'3caa11cbccb4de3b82dfdf982d65627f28ccec507c664b1d433a467128c62bdb'},
 {step:2,items:220,decisions:232,itemsSha:'38393975ab8d4381e8670aba07da0112ea575ff0e8bd2bd154c7a73b58b7744c',decisionsSha:'711574fab507eea0993e0caf4c3099a426c9d0f329201747e61a9696688ffa02'},
];
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
test('two native-approved long irregular pasture runs use canonical source station without replacing earlier boundaries',()=>{
 assert.equal(pasture.length,2);assert.deepEqual(pasture,herriotPastureBoundarySites([...physical].reverse(),manifest));
 assert.ok(pasture.every(s=>s.length>=100&&s.length<125&&s.path.length<=151));
 assert.equal(herriotPastureBoundarySites(physical.filter(p=>p.segmentId==='herriot-askrigg-road'),manifest).length,0);
 const current=[...herriotFieldSites(physical,manifest),...herriotCrossFieldSites(physical,manifest)];
 assert.ok(pasture.every(s=>!current.some(c=>s.anchor===c.anchor)));
 for(const c of pasture){let minRoad=Infinity,minPad=Infinity;for(let i=0;i<c.path.length;i++){const p=c.path[i];minRoad=Math.min(minRoad,roadDistance(p.x,p.z));minPad=Math.min(minPad,...HERRIOT_PADS.map(q=>Math.hypot(q.x-p.x,q.z-p.z)-Math.hypot(q.width,q.depth)/2-(q.feather??0)));if(i)assert.ok(Math.hypot(p.x-c.path[i-1].x,p.z-c.path[i-1].z)<=.98);assert.equal(water(p.x,p.z),false);}assert.ok(minRoad>10);assert.ok(minPad>200);}
});
test('actual source terrain across 58/125/2m grids accepts both, exact prior decisions/records and private access unchanged',()=>{
 for(const b of expected){const e=env(groundAt(b.step)),r=createPlacementPlan({routeId:'pasture-boundary-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:e.ground,roadDistance:e.roadDistance,water:e.water,season:'summer',privateMouth});assert.equal(sha(r.items.slice(0,b.items)),b.itemsSha);assert.equal(sha(r.decisions.slice(0,b.decisions)),b.decisionsSha);assert.equal(sha(r.privateRoads),'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945');assert.equal(r.items.length,b.items+2,JSON.stringify(r.decisions.slice(b.decisions)));assert.equal(r.decisions.length,b.decisions+2);const stats=[];for(const wall of r.items.slice(b.items)){let maxSlope=0,minRoad=Infinity,length=0;assert.equal(wall.kind,'herriot-wall');assert.equal(wall.assetId,'yorkshire.1940.wallCurve');for(let i=0;i<wall.points.length;i++){const [x,y,z]=wall.points[i];assert.ok(Math.abs(y-e.ground(x,z)-.015)<1e-6);minRoad=Math.min(minRoad,roadDistance(x,z));if(i){const [x0,y0,z0]=wall.points[i-1],len=Math.hypot(x-x0,z-z0);length+=len;maxSlope=Math.max(maxSlope,Math.abs(y-y0)/len);}}assert.ok(minRoad>10);assert.ok(maxSlope<.2);stats.push({id:wall.objectId,length,minRoad,maxSlope,vertices:wall.points.length});}console.log(JSON.stringify({step:b.step,priorItems:b.items,priorDecisions:b.decisions,stats}));}
});
test('same shared wall renderer and explicit terrain or owner obstruction reject without moving the blocker',()=>{for(const guard of [{water:()=>true},{ground:()=>NaN},{obstacleAt:()=>true}])assert.equal(planHerriotLandscape(pasture,physical,manifest,{...env(()=>0),...guard}).items.length,0);const e=env(groundAt(58)),p=pasture[0].path[40];e.index.reserve({x:p.x,z:p.z,width:2,depth:2,yaw:0,kind:'existing'});const old=structuredClone(e.index.items);const out=planHerriotLandscape(pasture,physical,manifest,e);assert.equal(out.items.length,1);assert.equal(out.decisions.find(d=>d.key.includes(pasture[0].anchor)).ok,false);assert.deepEqual(e.index.items.slice(0,old.length),old);});
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
test('expanded physical scene probe denies a mesh at the new wall while preserving exact old coordinator decisions',()=>{
 const e=env(groundAt(58)),scene=new T.Scene(),point=pasture[0].path[45],mesh=new T.Mesh(new T.BoxGeometry(.4,.8,.4),new T.MeshBasicMaterial());mesh.name='Existing static field owner';mesh.position.set(point.x,e.ground(point.x,point.z)+.4,point.z);scene.add(mesh);
 const r=createPlacementPlan({routeId:'pasture-boundary-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:e.ground,roadDistance:e.roadDistance,water:e.water,season:'summer',privateMouth,scene,T});
 const b=expected[0];assert.equal(sha(r.items.slice(0,b.items)),b.itemsSha);assert.equal(sha(r.decisions.slice(0,b.decisions)),b.decisionsSha);assert.equal(r.items.length,b.items+1);assert.equal(r.decisions.find(d=>d.key?.includes(pasture[0].anchor)).ok,false);assert.ok(r.probeStats.pastureScene.queries>100);assert.equal(scene.children[0],mesh);
});