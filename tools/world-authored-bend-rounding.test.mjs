import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';import {roundAuthoredWorldBends} from '../assets/world-authored-bend-rounding.mjs';import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';import {createWorldRoadLayout,createRibbonRideSurface} from '../assets/ride-surface.js';
const base=buildWorldRouteGeometry(WORLD_MAP_GRAPH,{roundedAuthoredBends:false}),candidate=roundAuthoredWorldBends(base),g=candidate.graph,keys=['east-bay-to-pine-trailhead','leck-south-valley-link'];const map=new Map(base.segments.map(e=>[e.id,e])),newMap=new Map(g.segments.map(e=>[e.id,e]));
const hCache=new WeakMap(),h=(p,s)=>{if(!hCache.has(p))hCache.set(p,createElevationProfileSampler(p));return hCache.get(p)(s);};

test('only two physically authored virtual shared connectors change; measured/native road geometry and all route metadata unchanged',()=>{
 assert.deepEqual(buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.map(s=>s.mapPoints),g.segments.map(s=>s.mapPoints));
 assert.deepEqual(g.nodes,base.nodes);assert.deepEqual(g.junctions,base.junctions);
 for(const a of base.segments){const b=newMap.get(a.id);assert.equal(a.lengthMeters,b.lengthMeters,a.id);assert.deepEqual(a.elevationProfile,b.elevationProfile);assert.deepEqual(a.geometryPoints,b.geometryPoints);assert.equal(a.kind,b.kind);
  if(!keys.includes(a.id)){assert.strictEqual(a,b);continue;}
  assert.notDeepEqual(a.mapPoints,b.mapPoints);assert.deepEqual(a.mapPoints[0],b.mapPoints[0]);assert.deepEqual(a.mapPoints.at(-1),b.mapPoints.at(-1));assert(Math.abs(routePolylineLength(a.mapPoints)-routePolylineLength(b.mapPoints))<1e-6);assert(!a.nativeRouteSection&&!a.sharedRoad);}
});
test('approved windows preserve physical length and clear tubes, make curvature substantially rounder, and fail closed on changed control',()=>{
 for(const id of keys){const q=candidate.proof[id];assert(!q.held,id);assert(q.after4<q.before4*.80&&q.after8<q.before8*.85,id);assert(q.minNewBeyond>=8.5&&q.maxOffset<=2.55&&q.maxDegreesPerM<=6,id);assert(Math.abs(q.oldLength-q.newLength)<1e-6);}
 const changed={...base,segments:base.segments.map(s=>s.id!==keys[0]?s:{...s,mapPoints:s.mapPoints.map((p,i)=>i===3?[p[0]+.001,p[1]]:p)})};assert(roundAuthoredWorldBends(changed).proof[keys[0]].held);
 const source={...base,segments:base.segments.map(s=>s.id!==keys[0]?s:{...s,source:'Measured GPX'})};assert(roundAuthoredWorldBends(source).proof[keys[0]].held);
});
test('all world circuits retain route stats, and new lane triangles and virtual path align in both directions',()=>{
 let affected=0,count=0;for(const c of WORLD_CIRCUITS){const a=compileWorldCircuit(base,c),b=compileWorldCircuit(g,c);assert.equal(a.distanceMeters,b.distanceMeters,c.id);assert.equal(a.ascentMeters,b.ascentMeters,c.id);assert.deepEqual(a.legs,b.legs,c.id);if(b.legs.some(l=>keys.includes(l.edgeId)))affected++;
  const r=createWorldRouteRuntime({graph:g,startNodeId:b.start,direction:'forward',itinerary:b.legs});const p=r.sampleAt(0),q=r.sampleAt(b.distanceMeters);assert(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-5,c.id);count++;}
 assert.equal(count,WORLD_CIRCUITS.length);assert(affected>=5);
 for(const id of keys){const s=newMap.get(id),layout=createWorldRoadLayout(s,h),runs=layout.chunks.flatMap(c=>c.runs),surface=createRibbonRideSurface(runs,layout.row),win=candidate.proof[id];
  for(const direction of [false,true]){const r=createWorldRouteRuntime({graph:g,startNodeId:direction?s.to:s.from,direction:'forward',finite:true,itinerary:[{edgeId:id,fromNodeId:direction?s.to:s.from,toNodeId:direction?s.from:s.to,reverse:direction}]});for(let m=win.from;m<=win.to+.01;m+=.5){const ratio=m/layout.mapLength,station=(direction?1-ratio:ratio)*s.lengthMeters,ref=r.sampleSurfaceAt(station),v=r.sampleAt(station);assert.equal(ref.id,id);const c=surface.sample(ref.ratio,0,.0,{});assert(c&&Math.hypot(c.x-v.x,c.z-v.z)<.26,JSON.stringify({id,direction,m,ref,c,v,gap:c?Math.hypot(c.x-v.x,c.z-v.z):null}));const row=layout.row(ref.ratio);assert(Math.abs(row.aLane-row.bLane-7)<1e-8);for(const lane of [-1.25,0,1.25]){const p=surface.sample(ref.ratio,direction?-lane:lane,0,{});assert(p&&Number.isFinite(p.y)&&Math.abs(p.y-c.y)<.06);}}}
 }
});
test('cache and runtime import updated, same native map graph source path unchanged',()=>{const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');assert(ride.includes('world-route-geometry.js?v=26'));assert(sw.includes('world-route-geometry.js?v=26'));assert(sw.includes('world-authored-bend-rounding.mjs?v=1'));});
