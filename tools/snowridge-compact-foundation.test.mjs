import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {clearRoadEarthFootprint} from '../assets/stelvio-road-support.js';
import {planSnowridgeCompactFoundation} from '../assets/snowridge-compact-foundation.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
harmonizeWorldRouteElevations(graph);
connectStreetFanLevels(graph,h);
const segment=graph.segments.find(e=>e.id==='sceniclink-snowridge-crown-east'),f=24/routePolylineLength(segment.mapPoints),layout=createWorldRoadLayout(segment,h,{junctionRanges:[[0,f],[1-f,1]]});
// Actual native base terrain triangle at 6830. The stable local plane is measured
// at the two asphalt edges and longitudinal witness ±8m, not a fictional hill.
const g=(x,z)=>16.05235014727977+.00301*(x+5680.050345488248)+.00056*(z+19895.50093425608);
const interval=(start,end)=>({segment,from:start/segment.lengthMeters,to:end/segment.lengthMeters,positions:new Float32Array(Array.from({length:17},(_,i)=>{const r=layout.row((start+(end-start)*i/16)/segment.lengthMeters);return [...r.a.slice(0,3),...r.b.slice(0,3)]}).flat()),vergeValid:Array.from({length:34},(_,i)=>i%2===0),groundAt:g,dryLandAt:()=>true});
const index=makeRoadIndex(makeRoadSamples(graph.segments.filter(e=>e.id.includes('crown')),h));
const clear=(a,b)=>clearRoadEarthFootprint(index,a,b,{allLevels:true});
test('captured 6830 source lane edge has compact grounded, all-level-clear footing only on omitted side',()=>{
 const args=interval(6822,6838),result=planSnowridgeCompactFoundation({...args,clearFootprint:clear});
 assert.equal(result.length,16);assert.ok(result.every(x=>x.side===1));
 for(const row of result)for(const face of row.faces){assert.ok(face.every(p=>Number.isFinite(p.y)));assert.ok(face.some(p=>Math.abs(p.y-g(p.x,p.z)+.035)<1e-8));assert.ok(face.some(p=>p.y-g(p.x,p.z)>.60));}
 assert.equal(planSnowridgeCompactFoundation({...args,vergeValid:Array(34).fill(true),clearFootprint:clear}).length,0);
 assert.equal(planSnowridgeCompactFoundation({...args,groundAt:(x,z)=>g(x,z)-.35,clearFootprint:clear}).length,0);
 assert.equal(planSnowridgeCompactFoundation({...args,clearFootprint:()=>false}).length,0);
 assert.equal(planSnowridgeCompactFoundation({...args,dryLandAt:()=>false,clearFootprint:clear}).length,0);
 assert.equal(planSnowridgeCompactFoundation({...interval(7790,7806),clearFootprint:clear}).length,0);
 assert.equal(planSnowridgeCompactFoundation({...args,segment:{...segment,snowridgeEastCrownProfileTaper:false},clearFootprint:clear}).length,0);
});
// Exercise the exact live ride.html lexical function (not merely the pure planner).
// Lightweight geometry constructors verify the real output path without WebGL.
test('live makeWorldVergeRibbon consumes its actual position parameter and emits finite footing geometry',()=>{
 class Attribute {constructor(array,itemSize){this.array=array;this.itemSize=itemSize;}}
 class Geometry {constructor(){this.attributes={};}setAttribute(k,v){this.attributes[k]=v;}setIndex(i){this.index=i;}computeVertexNormals(){this.normalsReady=true;}}
 const code=page.match(/function makeWorldVergeRibbon\(position,groundAt,segment,from,to,roadIndex\) \{[\s\S]*?\n\}/)[0];
 const colors=page.match(/const worldVergeColors=Object\.freeze\(.*?\);/)[0];
 const make=runInNewContext(colors+';'+code+';makeWorldVergeRibbon',{THREE:{BufferGeometry:Geometry,BufferAttribute:Attribute,Float32BufferAttribute:Attribute},planSnowridgeCompactFoundation,clearRoadEarthFootprint,worldShorelineZ:()=>0,pinePondContains:()=>false,pineNearBridge:()=>false,pineWaterHabitatProtection:()=>0,windCanyonVergeWidth:(_id,_x,_z,_gap,foot)=>foot,alpineVergeWidth:(_id,_y,_g,foot)=>foot,vergeClear:()=>false,snowVertexAttribute:(_id,p)=>new Float32Array(p.length/3*2),XMAS:false,swiftFanVergeClip:null,herriotFrames:[]});
 const args=interval(6822,6838),result=make(args.positions,g,segment,args.from,args.to,index);
 assert.equal(result.verge,null);assert.ok(result.foundation?.normalsReady);assert.ok(result.foundation.attributes.position.array.length>0);assert.ok(result.foundation.attributes.position.array.every(Number.isFinite));
 assert.ok(result.foundation.attributes.uv.array.every(Number.isFinite));
 const untouched=make(args.positions,g,{...segment,id:'ordinary-road'},args.from,args.to,index);assert.equal(untouched.foundation,null);
});

// Native Crown shoreline counterpart: same actual low-gap omission, but a
// distinct existing edge. Preserve the supported side and the rest of the loop.
test('both independently measured Crown shore approaches get compact footing only on omitted sides',()=>{
 const road=graph.segments.find(e=>e.id==='scenicloop-crown-0'),r=24/routePolylineLength(road.mapPoints),l=createWorldRoadLayout(road,h,{junctionRanges:[[0,r],[1-r,1]]});
 const measures=[{start:41.4847432659562,end:57.4847432659562,ground:(x,z)=>13.306643411080202-.0026*(x+5426.665810813162)-.0048*(z+20792.770983107217)},
 {start:974.484743265956,end:990.484743265956,ground:(x,z)=>15.958403062408353+.0016*(x+5683.828034949558)+.0028*(z+19907.576649886636)}];
 for(const a of measures){const args={segment:road,from:a.start/road.lengthMeters,to:a.end/road.lengthMeters,positions:new Float32Array(Array.from({length:17},(_,i)=>{const q=l.row((a.start+i)/road.lengthMeters);return [...q.a.slice(0,3),...q.b.slice(0,3)]}).flat()),vergeValid:Array.from({length:34},(_,i)=>i%2===0),groundAt:a.ground,dryLandAt:()=>true,clearFootprint:clear};
  // The actual missing −1 travel side corresponds to b. Ensure the entire
  // captured 16m source interval, including both endpoints, remains supported.
  const result=planSnowridgeCompactFoundation(args);assert.equal(result.length,16);assert.ok(result.every(x=>x.side===1));
  for(const s of result)for(const face of s.faces){assert.ok(face.some(p=>Math.abs(p.y-a.ground(p.x,p.z)+.035)<1e-8));assert.ok(face.some(p=>p.y-a.ground(p.x,p.z)>.60));}
  if(a.start<100){const both=planSnowridgeCompactFoundation({...args,vergeValid:args.vergeValid.map((v,i)=>i<6?false:v)});assert.equal(both.filter(x=>x.side===0).length,3);assert.equal(both.filter(x=>x.side===1).length,16);}
  assert.equal(planSnowridgeCompactFoundation({...args,vergeValid:Array(34).fill(true)}).length,0);
  assert.equal(planSnowridgeCompactFoundation({...args,from:200/road.lengthMeters,to:216/road.lengthMeters}).length,0);
 }
});
