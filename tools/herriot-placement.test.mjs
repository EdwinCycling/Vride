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
import {herriotPlacementSites,planHerriotLandscape,clearHerriotAccess,clearHerriotParkingAccess} from '../assets/landscape-objects/herriot-placement.mjs';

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
 mesh.name='Earth and stone road support ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¾ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¾ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¾ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¾ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· test';scene.add(mesh);
 for(const accelerate of [false,true]){
  const probe=createScenePlacementProbe(THREE,scene,{areas:[{x:0,z:0,radius:12}],accelerate,herriotSupport:true});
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


import {DARROWBY_PILOT,DARROWBY_FRONTAGE} from '../assets/james-herriot-darrowby-plan.mjs';
import {herriotPavingInfluence,herriotFrontageAt} from '../assets/james-herriot-pads.mjs';
import {buildHerriotWaterTerrain,herriotTerrainRegions} from '../assets/james-herriot-water.mjs';
import {overlaps,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';

// Model reservations and ground contact are measured against the actual
// triangulated fine terrain builder at both coarse-grid detail ranges.
function pilotTerrain(step,{group='darrowby',x0=-15650,z0=-13500,width=900,depth=740,crossings=[]}={}){
 const nx=Math.ceil(width/step),nz=Math.ceil(depth/step),w=nx+1,n=w*(nz+1),height=new Float32Array(n);
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)height[j*w+i]=herriotRelief(x0+i*step,z0+j*step);
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.max(0,Math.min(nx-1,Math.floor(fx))),j=Math.max(0,Math.min(nz-1,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-i)),v=Math.max(0,Math.min(1,fz-j)),k=j*w+i,a=height[k],b=height[k+w],c=height[k+w+1],d=height[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const geo=new THREE.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(n*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE,frames:crossings,pads:HERRIOT_PADS.filter(p=>p.group===group),coarseGeometry:geo,coarseGrid:{x0,z0,step,nx,nz},coarseHeightAt,roadHeightAt:(x,z,h)=>shapeHerriotRoadHeight(x,z,h,(x,z,d)=>roads.nearest(x,z,d),samples)});
 return {mesh,ground:(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z)};
}
test('Darrowby is a coherent two-sided licensed-library street, not scattered houses',()=>{
 const at=sourceSampler(physical),byId=new Map(manifest.assets.map(a=>[a.id,a])),q=planHerriotLandscape(sites,physical,manifest,environment(),'summer'),keys=new Set(q.items.map(i=>i.objectId));
 const buildings=DARROWBY_PILOT.filter(p=>p.role==='building');assert.equal(buildings.length,24);assert.equal(new Set(buildings.map(p=>p.asset)).size,4);
 for(const side of [-1,1])assert.ok(buildings.filter(p=>p.side===side).length>=11);
 for(const p of DARROWBY_PILOT){const f=at('herriot-dales-road',p.station);assert.ok(Math.abs((p.x-f.x)*-f.tz+(p.z-f.z)*f.tx-p.side*p.offset)<1e-5,p.anchor);assert.ok(byId.has('yorkshire.1940.'+p.asset));if(p.role==='building'||p.role==='paving')assert.ok(keys.has(JSON.stringify(['herriot-dales-road',p.anchor])),p.anchor);}
 assert.ok(q.items.some(i=>i.assetId==='yorkshire.1940.pub')&&q.items.some(i=>i.assetId==='yorkshire.1940.square')&&q.items.some(i=>i.assetId==='yorkshire.1940.surgery'));
 for(const station of [179,271]){const p=DARROWBY_PILOT.filter(p=>p.station===station&&p.role==='paving');assert.equal(p.length,3);for(let n=0;n<40;n++){const f=at('herriot-dales-road',station),off=4.5+n*.58;assert.ok(herriotPavingInfluence(f.x+f.tz*off,f.z-f.tx*off)>.2,`side-lane gap ${station} ${off}`);}}
 const reverse=planHerriotLandscape([...sites].reverse(),[...physical].reverse(),manifest,environment(),'summer');assert.deepEqual(q.items.map(i=>[i.objectId,i.variant]),reverse.items.map(i=>[i.objectId,i.variant]));
});
test('Darrowby model footprints, road clearance and entrance reservations survive real triangulated ground at two detail resolutions',()=>{
 for(const step of [58,125]){const {mesh,ground}=pilotTerrain(step),env={...environment(),ground,walkGround:ground};const q=planHerriotLandscape(sites.filter(s=>s.segment==='herriot-dales-road'),physical,manifest,env,'summer');const items=q.items.filter(i=>i.objectId.includes('darrowby')||i.objectId.includes('drovers')||i.objectId.includes('skeldale'));const failures=q.decisions.filter(d=>!d.ok&&d.key.includes('darrowby'));console.log('Darrowby fine',step,items.length,failures.map(f=>[f.key,f.reason]),mesh.audit);assert.ok(items.length>=43,JSON.stringify(failures));for(const site of DARROWBY_PILOT.filter(p=>p.role==='building'))assert.ok(items.some(i=>i.objectId.includes(site.anchor)),site.anchor+' '+JSON.stringify(failures));
  const reservations=env.index.items.filter(i=>i.kind==='herriot');for(let i=0;i<reservations.length;i++)for(let j=i+1;j<reservations.length;j++)assert.equal(overlaps(reservations[i],reservations[j],.19),false,'model overlap');
  for(const item of items){if(item.kind==='herriot-wall')continue;const a=manifest.assets.find(a=>a.id===item.assetId),cx=(a.min[0]+a.max[0])/2,cz=(a.min[2]+a.max[2])/2;for(const dx of [-a.size[0]/2,0,a.size[0]/2])for(const dz of [-a.size[2]/2,0,a.size[2]/2]){const p=localPoint(item,cx+dx,cz+dz);assert.ok(env.roadDistance(p.x,p.z)>1.5,item.objectId+' road');if(a.category==='building'||a.category==='scene')assert.ok(Math.abs(ground(p.x,p.z)-item.y)<.31,item.objectId+' terrain');}}
  assert.ok(mesh.audit.vertices<400000,'bounded dense terrain');
 }
});


test('frontage remains contiguous on both pedestrian verges, physically separate from the riding surface',()=>{
 const at=sourceSampler(physical),env=environment();let checked=0;
 assert.equal(DARROWBY_FRONTAGE.length,2);assert.ok(!graph.segments.some(s=>s.id.includes('darrowby-frontage')));
 for(const side of [-1,1])for(let station=105;station<=390;station+=1){const f=at('herriot-dales-road',station),x=f.x-f.tz*side*6.2,z=f.z+f.tx*side*6.2,p=herriotFrontageAt(x,z);assert.ok(p&&p.weight>.97,`path gap ${side}/${station}`);assert.ok(env.roadDistance(x,z)>2,`path shoulder ${side}/${station}`);assert.equal(herriotPadClearance(x,z,.1),true);assert.ok(herriotPavingInfluence(f.x,f.z)<.01,'never paint the main road');checked++;}
 for(const step of [58,125]){const {ground}=pilotTerrain(step);let maxGrade=0,maxDelta=0,worst=null;for(const side of [-1,1]){let prev=null;for(let station=106;station<=388;station+=2){const f=at('herriot-dales-road',station),x=f.x-f.tz*side*6.2,z=f.z+f.tx*side*6.2,y=ground(x,z);maxDelta=Math.max(maxDelta,Math.abs(y-(f.y-.2)));if(prev){const g=Math.abs(y-prev.y)/Math.hypot(x-prev.x,z-prev.z);if(g>maxGrade){maxGrade=g;worst={side,station,y,prev};}};prev={x,z,y};}}console.log('frontage audit',step,maxGrade,maxDelta,worst);assert.ok(maxGrade<.28,'frontage grade '+maxGrade);assert.ok(maxDelta<.8,'frontage height '+maxDelta);}
 assert.equal(checked,572);
});


test('Darrowby artwork does not change remote beck/farm regional grid ownership or terrain datum',()=>{
 const original=HERRIOT_PADS.filter(p=>!p.role),swale=frames.find(f=>f.id==='swaledale-beck');assert.ok(swale);
 for(const step of [58,125]){const grid={x0:-20000,z0:-20000,step,nx:Math.ceil(40000/step),nz:Math.ceil(40000/step)};
  const pick=pads=>herriotTerrainRegions(frames,pads,grid).find(r=>r.frames.some(f=>f.id===swale.id)),old=pick(original),next=pick(HERRIOT_PADS);
  assert.ok(old&&next);assert.deepEqual([next.i0,next.i1,next.j0,next.j1,next.frames.map(f=>f.id),next.pads.map(p=>p.anchor)],[old.i0,old.i1,old.j0,old.j1,old.frames.map(f=>f.id),old.pads.map(p=>p.anchor)]);
 }
 for(let dx=-80;dx<=80;dx+=5)for(let dz=-80;dz<=80;dz+=5){const x=swale.x+dx,z=swale.z+dz,h=herriotRelief(x,z);assert.equal(shapeHerriotPadHeight(x,z,h),shapeHerriotPadHeight(x,z,h,original));assert.equal(herriotFrontageAt(x,z),null);}
});


// The historic Askrigg names stay on their original route, but the old steep
// candidate stations were never accepted. One compact, measured village uses
// the existing physical IDs, not a second fake village or a new road.
test('Askrigg core and Wensley field sites use canonical stations and stable existing IDs',()=>{
 const byName=new Map(sites.map(s=>[s.anchor,s]));
 const core=['askrigg-houses','askrigg-west-terrace','askrigg-shop','askrigg-west-cottage','askrigg-east-cottage','askrigg-east-terrace','askrigg-grocer'];
 for(const a of core){const s=byName.get(a);assert.ok(s,a);assert.equal(s.segment,'herriot-askrigg-road');assert.ok(s.alternatives.length===1&&s.alternatives[0].station>=60&&s.alternatives[0].station<=126,a);assert.equal(sites.filter(q=>q.anchor===a).length,1,a);}
 assert.equal(byName.get('askrigg-houses').alternatives[0].station,64);
 assert.equal(byName.get('askrigg-shop').alternatives[0].station,105);
 const env=environment(),q=planHerriotLandscape(sites,physical,manifest,env,'summer'),ids=new Set(q.items.map(i=>i.objectId));
 for(const a of [...core,'askrigg-shop-produce','askrigg-baker-chat'])assert.ok(ids.has(JSON.stringify(['herriot-askrigg-road',a])),a+' not approved');
 for(const a of ['wensley-field-barn','wensley-pony','wensley-meadow'])assert.ok(ids.has(JSON.stringify(['herriot-wensleydale',a])),a+' not approved');
 const r=planHerriotLandscape([...sites].reverse(),[...physical].reverse(),manifest,environment(),'summer');assert.deepEqual(q.items.map(i=>[i.objectId,i.variant]),r.items.map(i=>[i.objectId,i.variant]));
 assert.ok(q.items.some(i=>i.objectId.includes('tan-inn')));
});


import {HERRIOT_SECONDARY_PILOT} from '../assets/james-herriot-secondary-plan.mjs';
test('Askrigg and Wensley new foundations meet the actual fine triangles at both detail ranges, without touching pavement',()=>{
 const at=sourceSampler(physical),names=new Set(HERRIOT_SECONDARY_PILOT.map(p=>p.anchor));
 const config=[{group:'askrigg',edge:'herriot-askrigg-road',x0:-15750,z0:-15100,width:500,depth:500},
   {group:'wensley-farm',edge:'herriot-wensleydale',x0:-16400,z0:-15900,width:500,depth:500}];
 for(const c of config)for(const step of [58,125]){
  const {mesh,ground}=pilotTerrain(step,c),env={...environment(),ground,walkGround:ground};
  const selected=sites.filter(s=>s.segment===c.edge&&(names.has(s.anchor)||s.anchor==='wensley-farm'));
  const q=planHerriotLandscape(selected,physical,manifest,env,'summer'),rejected=q.decisions.filter(d=>!d.ok),seen=new Set(q.items.map(i=>JSON.parse(i.objectId)[1]));
  console.log('secondary fine',c.group,step,q.items.length,rejected.map(d=>[d.key,d.reason]),mesh.audit);
  for(const p of HERRIOT_SECONDARY_PILOT.filter(p=>p.group===c.group&&(p.role==='building'||p.role==='decor')))assert.ok(seen.has(p.anchor),p.anchor+' '+JSON.stringify(rejected));
  if(c.group==='wensley-farm')assert.ok(seen.has('wensley-farm'),'original farm lost');
  for(const item of q.items){if(item.kind==='herriot-wall')continue;const a=manifest.assets.find(a=>a.id===item.assetId),cx=(a.min[0]+a.max[0])/2,cz=(a.min[2]+a.max[2])/2;for(const dx of [-a.size[0]/2,0,a.size[0]/2])for(const dz of [-a.size[2]/2,0,a.size[2]/2]){const p=localPoint(item,cx+dx,cz+dz);assert.ok(env.roadDistance(p.x,p.z)>1.5,item.objectId+' road');if(a.category==='building'||a.category==='scene')assert.ok(Math.abs(ground(p.x,p.z)-item.y)<.31,item.objectId+' terrain');}}
  const reserved=env.index.items.filter(i=>i.kind==='herriot');for(let i=0;i<reserved.length;i++)for(let j=i+1;j<reserved.length;j++)assert.equal(overlaps(reserved[i],reserved[j],.19),false,'model overlap');
  for(let m=40;m<=155;m+=1){const f=at(c.edge,m);for(const q of [-1,0,1]){const w=c.group==='askrigg'?2.7:2.3,x=f.x-f.tz*w*q,z=f.z+f.tx*w*q;assert.ok(ground(x,z)<=f.y+.15,c.edge+' pavement '+m);assert.ok(herriotPavingInfluence(x,z)<.01,'scenery does not paint road');}}
  assert.ok(mesh.audit.vertices<400000,'bounded secondary terrain');
 }
});

test('Swaledale flock preserves the exact original canonical candidate search and physical ID',()=>{
 const s=sites.find(p=>p.anchor==='swale-flock'),at=sourceSampler(physical);assert.equal(sites.filter(p=>p.anchor==='swale-flock').length,1);assert.equal(s.station,820);assert.equal(s.pilotRole,undefined);
 const expected=[];for(const delta of [0,-18,18,-36,36,-60,60]){const station=820+delta,f=at('herriot-swaledale',station);for(const side of [1,-1])for(const extra of [0,6,14]){const offset=6+s.asset.clearance[1]/2+extra,x=f.x-f.tz*side*offset,z=f.z+f.tx*side*offset;expected.push({x,z,yaw:Math.atan2(f.x-x,f.z-z),station,side,rank:Math.abs(delta)+extra*1.4+(side<0?5:0)});}}
 assert.equal(expected.length,42);assert.deepEqual(s.alternatives,expected);
 assert.equal(HERRIOT_SECONDARY_PILOT.some(p=>p.anchor==='swale-flock'),false);
});


test('Askrigg enclosure keeps every existing site and adds two measured stone walls and parked period vehicles',()=>{
 const requested=['askrigg-west-middle-wall','askrigg-east-middle-wall','askrigg-bakery-van','askrigg-grocer-roadster'];
 const prior=['askrigg-houses','askrigg-west-terrace','askrigg-shop','askrigg-west-cottage','askrigg-east-cottage','askrigg-east-terrace','askrigg-grocer','askrigg-shop-produce','askrigg-baker-chat','askrigg-entry-wall-west','askrigg-entry-wall-east','askrigg-exit-wall-west','askrigg-exit-wall-east'];
 const subset=sites.filter(s=>s.segment==='herriot-askrigg-road'&&s.anchor.startsWith('askrigg-'));
 for(const a of requested)assert.equal(subset.filter(s=>s.anchor===a).length,1,a);
 for(const step of [58,125]){const {ground}=pilotTerrain(step,{group:'askrigg',x0:-15750,z0:-15100,width:500,depth:500}),env={...environment(),ground,walkGround:ground};
  const q=planHerriotLandscape(subset,physical,manifest,env,'summer'),ids=new Set(q.items.map(i=>JSON.parse(i.objectId)[1]));console.log('enclosure',step,q.items.length,q.decisions.filter(d=>!d.ok));for(const a of [...prior,...requested])assert.ok(ids.has(a),a+' rejected');
  for(const p of HERRIOT_PADS.filter(p=>p.group==='askrigg'&&p.role==='parking')){
    const dx=p.access.x-p.x,dz=p.access.z-p.z,len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len;let grade=0;
    for(let d=p.depth/2;d<=len-1.6;d+=.5)for(const side of [-1.6,0,1.6]){const x=p.x+tx*d+tz*side,z=p.z+tz*d-tx*side;assert.ok(env.roadDistance(x,z)>1.1,p.anchor+' driveway');grade=Math.max(grade,Math.abs(ground(x+tx*.5,z+tz*.5)-ground(x,z))/.5);}
    assert.ok(grade<=.18,p.anchor+' parking approach grade '+grade);
  }
  const reservations=env.index.items.filter(i=>i.kind==='herriot');for(let i=0;i<reservations.length;i++)for(let j=i+1;j<reservations.length;j++)assert.equal(overlaps(reservations[i],reservations[j],.19),false,'model overlap');
 }
});

test('Askrigg stone verge forms narrow visual frontage while preserving real road width and source terrain grade',()=>{
 const at=sourceSampler(physical),env=environment();let count=0;
 for(const side of [-1,1])for(let station=58;station<=136;station++){const f=at('herriot-askrigg-road',station),x=f.x-f.tz*side*5,z=f.z+f.tx*side*5;assert.ok(herriotPavingInfluence(x,z)>.9,side+'/'+station+' paving');assert.ok(herriotPadClearance(x,z,.1));assert.ok(env.roadDistance(x,z)>2.2);assert.ok(herriotPavingInfluence(f.x-f.tz*side*2.7,f.z+f.tx*side*2.7)<.01,'road never painted');count++;}
 assert.equal(count,158);
 for(const step of [58,125]){const {ground}=pilotTerrain(step,{group:'askrigg',x0:-15750,z0:-15100,width:500,depth:500});let maxGrade=0,worst=null;for(const side of [-1,1]){let prev=null;for(let station=57;station<=137;station++){const f=at('herriot-askrigg-road',station),x=f.x-f.tz*side*5,z=f.z+f.tx*side*5,y=ground(x,z);if(prev){const g=Math.abs(y-prev.y)/Math.hypot(x-prev.x,z-prev.z);if(g>maxGrade){maxGrade=g;worst={side,station,y,prev};}}prev={x,z,y};const xx=f.x-f.tz*side*2.7,zz=f.z+f.tx*side*2.7;assert.ok(ground(xx,zz)<=f.y+.15,'pavement clearance');}}console.log('Askrigg frontage grade',step,maxGrade,worst);assert.ok(maxGrade<.35,'do not impose steep seam '+maxGrade);}
});


test('Parking access rejects side obstructions and steeper grades even when a pedestrian centreline passes',()=>{
 const entrance={x:0,z:0},road={x:0,z:12,y:0},good={index:new ObjectIndex(),ground:()=>0,water:()=>false,roadDistance:(_x,z)=>Math.max(0,12-z-3),obstacleAt:()=>false};
 assert.ok(clearHerriotParkingAccess(entrance,road,good,2.674));
 const sideBlocked={...good,obstacleAt:(x,z)=>x>1.3&&z>2&&z<5};assert.ok(clearHerriotAccess(entrance,road,sideBlocked));assert.equal(clearHerriotParkingAccess(entrance,road,sideBlocked,2.674),false);
 const steep={...good,ground:(_x,z)=>z*.25},up={...road,y:3};assert.ok(clearHerriotAccess(entrance,up,steep));assert.equal(clearHerriotParkingAccess(entrance,up,steep,2.674),false);
});
test('Reeth hamlet joins the original road with compact two-sided period sites, real terrain and no road intrusion',()=>{
 const at=sourceSampler(physical),edge='herriot-dales-road',subset=sites.filter(s=>s.anchor.startsWith('reeth-'));
 const previousPads=HERRIOT_PADS.filter(p=>p.group!=='reeth');for(const step of [58,125]){const grid={x0:-20000,z0:-20000,step,nx:Math.ceil(40000/step),nz:Math.ceil(40000/step)},signature=r=>JSON.stringify([r.i0,r.i1,r.j0,r.j1,r.frames.map(f=>f.id),r.pads.map(p=>p.anchor)]),old=herriotTerrainRegions(frames,previousPads,grid).map(signature),next=herriotTerrainRegions(frames,HERRIOT_PADS,grid);const existing=next.filter(r=>!r.pads.some(p=>p.group==='reeth')).map(signature);assert.deepEqual(existing,old,'exact old regions preserved');assert.equal(next.filter(r=>r.pads.some(p=>p.group==='reeth')).length,1);assert.ok(next.find(r=>r.pads.some(p=>p.group==='reeth')).pads.every(p=>p.group==='reeth'),'no remote cell ownership merge');}

 assert.equal(subset.length,15);
 for(const step of [58,125]){
 const {ground,mesh}=pilotTerrain(step,{group:'reeth',x0:-16350,z0:-13400,width:400,depth:400}),env={...environment(),ground,walkGround:ground};
 const q=planHerriotLandscape(subset,physical,manifest,env,'summer'),rejected=q.decisions.filter(d=>!d.ok),seen=new Set(q.items.map(i=>JSON.parse(i.objectId)[1]));
 console.log('Reeth fine',step,q.items.length,rejected.map(d=>[d.key,d.reason]),mesh.audit);
 for(const s of subset)assert.ok(seen.has(s.anchor),s.anchor+' '+JSON.stringify(rejected));
 for(const item of q.items){if(item.kind==='herriot-wall')continue;const a=manifest.assets.find(a=>a.id===item.assetId),cx=(a.min[0]+a.max[0])/2,cz=(a.min[2]+a.max[2])/2;for(const dx of [-a.size[0]/2,0,a.size[0]/2])for(const dz of [-a.size[2]/2,0,a.size[2]/2]){const p=localPoint(item,cx+dx,cz+dz);assert.ok(env.roadDistance(p.x,p.z)>1.5,item.objectId+' road');if(a.category==='building'||a.category==='scene')assert.ok(Math.abs(ground(p.x,p.z)-item.y)<.31,item.objectId+' terrain');}}
 const reserved=env.index.items.filter(i=>i.kind==='herriot');for(let i=0;i<reserved.length;i++)for(let j=i+1;j<reserved.length;j++)assert.equal(overlaps(reserved[i],reserved[j],.19),false,'model overlap');
 for(let m=1170;m<=1310;m++){const f=at(edge,m);for(const q of [-1,0,1]){const x=f.x-f.tz*3*q,z=f.z+f.tx*3*q;assert.ok(ground(x,z)<=f.y+.15,'Reeth road '+m);assert.ok(herriotPavingInfluence(x,z)<.01,'no road paint');}}
 assert.ok(mesh.audit.vertices<400000,'bounded Reeth terrain');
 }
});

test('Reeth compact frontage uses low cottage variants, close source lots, shared shop and off-road material',()=>{
 const rows=HERRIOT_SECONDARY_PILOT.filter(p=>p.group==='reeth'),west=rows.filter(p=>p.role==='building'&&p.side===-1).sort((a,b)=>a.station-b.station),at=sourceSampler(physical),env=environment();
 const originalNames=['reeth-west-entry','reeth-west-terrace','reeth-east-cottage','reeth-east-terrace','reeth-west-cottage','reeth-west-exit','reeth-east-cart','reeth-east-horse','reeth-east-yard-wall','reeth-west-field-wall'];for(const name of originalNames)assert.equal(rows.filter(p=>p.anchor===name).length,1,name+' stable physical ID');
 const existingPads=HERRIOT_PADS.filter(p=>p.group!=='reeth'),existingSites=sites.filter(s=>!s.anchor.startsWith('reeth-'));
 const baseEnv=environment(),withoutReeth={...baseEnv,index:new ObjectIndex(),ground:(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z),existingPads))};
 const basePlan=planHerriotLandscape(existingSites,physical,manifest,withoutReeth,'summer'),current=planHerriotLandscape(sites,physical,manifest,environment(),'summer');
 assert.deepEqual(current.items.filter(p=>!JSON.parse(p.objectId)[1].startsWith('reeth-')),basePlan.items,'old physical plan exact');assert.deepEqual(current.decisions.filter(p=>!JSON.parse(p.key)[1].startsWith('reeth-')),basePlan.decisions,'old decisions exact');

 assert.equal(west.length,5);assert.ok(west.some(p=>p.asset==='store'));
 for(let i=1;i<west.length;i++){assert.ok(west[i].station-west[i-1].station>=12&&west[i].station-west[i-1].station<=18,'compact spacing');}
 assert.ok(west.filter(p=>p.asset==='cottage'&&p.variant<2).length>=2);
 for(const step of [58,125]){const {ground}=pilotTerrain(step,{group:'reeth',x0:-16350,z0:-13400,width:400,depth:400});let maxGrade=0,worst=null;
  for(const [side,start,end] of [[-1,1196,1245],[1,1200,1237]]){let prev=null;for(let m=start;m<=end;m++){const f=at('herriot-dales-road',m),x=f.x-f.tz*side*5.8,z=f.z+f.tx*side*5.8,y=ground(x,z);assert.ok(herriotPadClearance(x,z,.1),'vegetation clearance');if(prev){let grade=Math.abs(y-prev.y)/Math.hypot(x-prev.x,z-prev.z);if(grade>maxGrade){maxGrade=grade;worst={side,m,y,prev};}}prev={x,z,y};}}console.log('Reeth frontage grade',step,maxGrade,worst);assert.ok(maxGrade<.35,'no artificial severe frontage seam '+maxGrade);}
 for(let m=1196;m<=1245;m++){let f=at('herriot-dales-road',m),x=f.x+f.tz*5.8,z=f.z-f.tx*5.8;assert.ok(herriotPavingInfluence(x,z)>.9,'connected west frontage '+m);assert.ok(env.roadDistance(x,z)>1.5,'off-road frontage');for(const off of [4.75,6.85])assert.ok(env.roadDistance(f.x+f.tz*off,f.z-f.tx*off)>.7,'material envelope clear');assert.ok(herriotPavingInfluence(f.x+f.tz*3,f.z-f.tx*3)<.01,'no road paint');}
});

test('Upper Dale manor is a distinctive isolated shared hall with physical approach and flanking landscape',()=>{
 const rows=HERRIOT_SECONDARY_PILOT.filter(p=>p.group==='upper-manor'),edge='herriot-upper-dale',at=sourceSampler(physical),subset=sites.filter(s=>s.anchor.startsWith('upper-manor-'));
 assert.equal(rows.length,4);assert.equal(subset.length,4);const hall=rows.find(p=>p.asset==='hall');assert.equal(hall.station,1050);assert.equal(hall.offset,26);


 // Keep the precise native blocker at the first (1075m) proposed lot.
 const originalBlock={x:-14579.265940452342,z:-15514.8629005103,width:2.144635018208646,depth:2.1436427739554347,yaw:0},owned=manifest.assets.find(a=>a.id==='yorkshire.1940.hall'),hallCentre=localPoint(hall,(owned.min[0]+owned.max[0])/2,(owned.min[2]+owned.max[2])/2);
 assert.equal(overlaps({...hallCentre,yaw:hall.yaw,width:owned.clearance[0],depth:owned.clearance[1]},originalBlock,.2),false,'first lot native obstacle survives outside new footprint');
 const olderPads=HERRIOT_PADS.filter(p=>p.group!=='upper-manor'),olderSites=sites.filter(p=>!p.anchor.startsWith('upper-manor-'));
 const prior=planHerriotLandscape(olderSites,physical,manifest,{...environment(),ground:(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z),olderPads))},'summer');
 const updated=planHerriotLandscape(sites,physical,manifest,environment(),'summer'),newItems=updated.items.filter(p=>JSON.parse(p.objectId)[1].startsWith('upper-manor-'));assert.equal(newItems.length,4);assert.equal(updated.items.length,prior.items.length+4);
 const changed=updated.items.filter(p=>!newItems.includes(p)).filter(p=>JSON.stringify(p)!==JSON.stringify(prior.items.find(q=>q.objectId===p.objectId)));assert.deepEqual(changed.map(p=>p.objectId),[],'all existing physical records exact');
 assert.deepEqual(updated.decisions.filter(p=>!JSON.parse(p.key)[1].startsWith('upper-manor-')),prior.decisions,'old decisions exact');
 const previousPads=HERRIOT_PADS.filter(p=>p.group!=='upper-manor');for(const step of [58,125]){const grid={x0:-20000,z0:-20000,step,nx:Math.ceil(40000/step),nz:Math.ceil(40000/step)},signature=r=>JSON.stringify([r.i0,r.i1,r.j0,r.j1,r.frames.map(f=>f.id),r.pads.map(p=>p.anchor)]),old=herriotTerrainRegions(frames,previousPads,grid).map(signature),next=herriotTerrainRegions(frames,HERRIOT_PADS,grid);assert.deepEqual(next.filter(r=>!r.pads.some(p=>p.group==='upper-manor')).map(signature),old,'all old regions exact');assert.equal(next.filter(r=>r.pads.some(p=>p.group==='upper-manor')).length,1);assert.ok(next.find(r=>r.pads.some(p=>p.group==='upper-manor')).pads.every(p=>p.group==='upper-manor'),'no remote cell merge');
 const {ground,mesh}=pilotTerrain(step,{group:'upper-manor',x0:-14720,z0:-15730,width:400,depth:400}),env={...environment(),ground,walkGround:ground},q=planHerriotLandscape(subset,physical,manifest,env,'summer'),rejected=q.decisions.filter(d=>!d.ok),seen=new Set(q.items.map(i=>JSON.parse(i.objectId)[1]));console.log('Manor fine',step,q.items.length,rejected.map(d=>[d.key,d.reason]),mesh.audit);for(const site of subset)assert.ok(seen.has(site.anchor),site.anchor+' '+JSON.stringify(rejected));
 const item=q.items.find(i=>i.assetId==='yorkshire.1940.hall'),a=manifest.assets.find(a=>a.id===item.assetId),cx=(a.min[0]+a.max[0])/2,cz=(a.min[2]+a.max[2])/2;
 for(const dx of [-a.size[0]/2,0,a.size[0]/2])for(const dz of [-a.size[2]/2,0,a.size[2]/2]){const p=localPoint(item,cx+dx,cz+dz);assert.ok(env.roadDistance(p.x,p.z)>10,item.objectId+' road');assert.ok(Math.abs(ground(p.x,p.z)-item.y)<.31,item.objectId+' terrain');}
 for(let m=1015;m<=1120;m++){const f=at(edge,m);for(const q of [-1,0,1]){const x=f.x-f.tz*2.8*q,z=f.z+f.tx*2.8*q;assert.ok(ground(x,z)<=f.y+.15,'Manor original road '+m);assert.ok(herriotPavingInfluence(x,z)<.01,'no road paint');}}
 let prev=null,maxGrade=0;for(let off=7;off<=16;off++){const f=at(edge,1050),x=f.x+f.tz*off,z=f.z-f.tx*off,y=ground(x,z);assert.ok(herriotPavingInfluence(x,z)>.9,'narrow drive material '+off);assert.ok(env.roadDistance(x,z)>2,'off road');if(prev)maxGrade=Math.max(maxGrade,Math.abs(y-prev));prev=y;for(const lateral of [-1.4,1.4])assert.ok(herriotPavingInfluence(x+f.tx*lateral,z+f.tz*lateral)>.65,'material width');}console.log('Manor visual approach grade',step,maxGrade);assert.ok(maxGrade<.12,'minor slope only');
 assert.ok(mesh.audit.vertices<400000,'bounded manor terrain');
 }
});

test('Reeth east anchor is one period workshop and postbox, with preserved field exit',()=>{
 const rows=HERRIOT_SECONDARY_PILOT.filter(p=>p.group==='reeth'),at=sourceSampler(physical),env=environment(),shop=rows.find(p=>p.anchor==='reeth-east-workshop'),post=rows.find(p=>p.anchor==='reeth-east-postbox');

 const isNew=p=>p.anchor==='reeth-east-workshop'||p.anchor==='reeth-east-postbox',oldPads=HERRIOT_PADS.filter(p=>!isNew(p)),oldSites=sites.filter(p=>!isNew(p));
 const prior=planHerriotLandscape(oldSites,physical,manifest,{...environment(),ground:(x,z)=>frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z),oldPads))},'summer');
 const updated=planHerriotLandscape(sites,physical,manifest,environment(),'summer'),newItems=updated.items.filter(p=>['reeth-east-workshop','reeth-east-postbox'].includes(JSON.parse(p.objectId)[1]));
 assert.equal(newItems.length,2);assert.equal(updated.items.length,prior.items.length+2);
 const changed=updated.items.filter(p=>!newItems.includes(p)).filter(p=>JSON.stringify(p)!==JSON.stringify(prior.items.find(q=>q.objectId===p.objectId)));assert.deepEqual(changed.map(p=>p.objectId),[],'all existing physical records exact');
 assert.deepEqual(updated.decisions.filter(p=>!['reeth-east-workshop','reeth-east-postbox'].includes(JSON.parse(p.key)[1])),prior.decisions,'old decisions exact');
 assert.equal(shop.asset,'cycles');assert.equal(shop.station,1232);assert.equal(post.asset,'postbox');assert.equal(post.station,1225);
 assert.equal(rows.find(p=>p.anchor==='reeth-east-cart').station,1250);assert.equal(rows.find(p=>p.anchor==='reeth-east-horse').station,1268);assert.equal(rows.find(p=>p.anchor==='reeth-east-yard-wall').station,1250);
 for(let m=1224;m<=1237;m++){let f=at('herriot-dales-road',m),x=f.x-f.tz*5.8,z=f.z+f.tx*5.8;assert.ok(herriotPavingInfluence(x,z)>.9,'east frontage continuous '+m);assert.ok(env.roadDistance(x,z)>1.5);}
 for(let m=1244;m<=1290;m++){let f=at('herriot-dales-road',m),x=f.x-f.tz*5.8,z=f.z+f.tx*5.8;assert.ok(herriotPavingInfluence(x,z)<.01,'pasture exit not paved');}
});
