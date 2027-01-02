import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {makeRoadIndex,makeRoadSamples} from '../assets/world-roadbed.js';
const id='bay-to-pienza-high',beforeLength=19408,fromStation=10500,toStation=15100;
const graph=WORLD_MAP_GRAPH,edge=graph.segments.find(e=>e.id===id);
const baselineGraph={...graph,segments:graph.segments.map(e=>e.id===id?{...e,lengthMeters:beforeLength,elevationProfile:[[0,0],[beforeLength,471.2]],bayPienzaReview:undefined}:e)};
const old=buildWorldRouteGeometry(baselineGraph),next=buildWorldRouteGeometry(graph),a=old.segments.find(e=>e.id===id),b=next.segments.find(e=>e.id===id);
const xy=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const oldAt=createPolylineSampler(a.mapPoints),newAt=createPolylineSampler(b.mapPoints),oldH=createElevationProfileSampler(a.elevationProfile),newH=createElevationProfileSampler(b.elevationProfile);
const delta=b.lengthMeters-a.lengthMeters;
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} != ${y}`);
test('only fictional connector changes; topology, all original geometry and certified prefix stations remain exact',()=>{
 const topology=g=>g.segments.map(({id,from,to,kind})=>({id,from,to,kind})).sort((a,b)=>a.id.localeCompare(b.id));
 assert.equal(new Set(graph.segments.map(s=>s.id)).size,graph.segments.length);assert.deepEqual(topology(baselineGraph),topology(graph));assert.deepEqual(topology(old),topology(next));assert.deepEqual(topology(old),topology(graph));assert.equal(edge.kind,'gpx-connector');assert.equal(edge.from,'bay-junction');assert.equal(edge.to,'pienza-start');assert.ok(delta>1400&&delta<1500,delta);
 assert.equal(old.segments.length,next.segments.length);assert.deepEqual(old.nodes,next.nodes);assert.deepEqual(old.junctions,next.junctions);
 for(const e of old.segments.filter(e=>e.id!==id))assert.deepEqual(next.segments.find(x=>x.id===e.id),e,e.id);
 for(const m of [0,120,675,716.7,749.7,950,1980,2200,2270,10000,fromStation]){assert.ok(xy(oldAt(m/a.lengthMeters),newAt(m/b.lengthMeters))<1e-6,m);near(oldH(m),newH(m));}
 for(const m of [toStation,16000,18000,beforeLength]){assert.ok(xy(oldAt(m/a.lengthMeters),newAt((m+delta)/b.lengthMeters))<1e-6,m);near(oldH(m),newH(m+delta));}
});
test('real route and virtual connector stay far apart and geometry has no false station scaling',()=>{
 near(routePolylineLength(a.mapPoints)/a.lengthMeters,routePolylineLength(b.mapPoints)/b.lengthMeters);
 const samplers=new WeakMap();const samples=makeRoadSamples(next.segments,(profile,m)=>{if(!samplers.has(profile))samplers.set(profile,createElevationProfileSampler(profile));return samplers.get(profile)(m);},10);const roads=makeRoadIndex(samples.filter(p=>p.segmentId!==id));let d=Infinity;
 for(let m=fromStation+25;m<toStation+delta-25;m+=25){const p=newAt(m/b.lengthMeters),r=roads.nearest(...p,700);if(r)d=Math.min(d,r.d);}
 assert.ok(d>350,d);
 const xl=WORLD_CIRCUITS.find(c=>c.id==='stelvio-pienza-xl');near(compileWorldCircuit(graph,xl).distanceMeters-compileWorldCircuit(baselineGraph,xl).distanceMeters,2*delta);
 const fl=WORLD_CIRCUITS.find(c=>c.id==='tuesday-group-ride-flanders');near(compileWorldCircuit(graph,fl).distanceMeters,compileWorldCircuit(baselineGraph,fl).distanceMeters);
});
test('anchor heights and gradual climbing grade preserved, no sharp turn at the detour joins',()=>{
 near(oldH(fromStation),newH(fromStation));near(oldH(toStation),newH(toStation+delta));
 let maxGrade=0,maxChange=0,last=null;for(let m=fromStation-100;m<=toStation+delta+100;m+=5){const grade=100*(newH(m+5)-newH(m-5))/10;assert.ok(grade>0);maxGrade=Math.max(maxGrade,grade);if(last!==null)maxChange=Math.max(maxChange,Math.abs(grade-last));last=grade;}
 assert.ok(maxGrade<2.6,maxGrade);assert.ok(maxChange<.03,maxChange);
 for(const m of [fromStation,toStation+delta]){const p=newAt((m-10)/b.lengthMeters),q=newAt(m/b.lengthMeters),r=newAt((m+10)/b.lengthMeters);const angle=Math.acos(Math.max(-1,Math.min(1,((q[0]-p[0])*(r[0]-q[0])+(q[1]-p[1])*(r[1]-q[1]))/(xy(p,q)*xy(q,r)))))*180/Math.PI;assert.ok(angle<3,angle);}
});

test('native route runtime traverses both join stations in either direction and owns the same connector',()=>{
 for(const direction of ['forward','reverse']){
  const forward=direction==='forward',start=forward?b.from:b.to;
  const rt=createWorldRouteRuntime({graph:next,startNodeId:start,direction,itinerary:[{edgeId:id,fromNodeId:start,reverse:!forward}],finite:true});
  for(const anchor of [fromStation,toStation+delta]){
   const m=forward?anchor:b.lengthMeters-anchor;const p=rt.sampleAt(m-5),q=rt.sampleAt(m),r=rt.sampleAt(m+5);assert.equal(p.segmentId,id);assert.equal(q.segmentId,id);assert.equal(r.segmentId,id);
   assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>4.8&&Math.hypot(r.x-q.x,r.z-q.z)>4.8);
   near(q.elevationMeters,newH(anchor));
  }
  rt.advance(b.lengthMeters+10,{cadenceRpm:80,elapsedMs:1000});assert.equal(rt.getState().finished,true);near(rt.getState().progressMeters,b.lengthMeters);
 }
});
import {readFileSync} from 'node:fs';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {createSharedRoadCorridor,sharedRoadOptionsFor} from '../assets/road-corridor.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import {connectPienzaRoadSurface,connectBorderlandsRoadSurface} from '../assets/ride-surface.js';
import {connectWorldCrossingHeights} from '../assets/world-crossing-heights.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
test('full renderer preparation preserves all other road positions, elevations and native detours',()=>{
 const prepare=raw=>{const g=buildWorldRouteGeometry(raw),cache=new WeakMap(),h=(p,s)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(s);};harmonizeWorldRouteElevations(g);for(const e of g.segments.filter(e=>e.kind==='gpx-route')){const c=createSharedRoadCorridor(e.mapPoints,r=>h(e.elevationProfile,r*e.lengthMeters),sharedRoadOptionsFor(e));if(c.ranges.length)e.sharedRoad=c;}applyWorldConnectorDetours(g);connectPienzaRoadSurface(g.segments,h);connectBorderlandsRoadSurface(g.segments,h);connectWorldCrossingHeights(g.segments,h);connectStreetFanLevels(g,h);return makeRoadSamples(g.segments,h,6);};
 const before=prepare(baselineGraph),after=prepare(graph);assert.deepEqual(after.filter(p=>p.segmentId!==id),before.filter(p=>p.segmentId!==id));
 const x=before.filter(p=>p.segmentId===id&&p.segmentProgressMeters<9000),y=after.filter(p=>p.segmentId===id&&p.segmentProgressMeters<9000);assert.equal(x.length,y.length);
 for(let i=0;i<x.length;i++){assert.ok(Math.hypot(x[i].x-y[i].x,x[i].z-y[i].z)<1e-6);near(x[i].segmentProgressMeters,y[i].segmentProgressMeters);near(x[i].y,y[i].y);}
});


test('route picker and service worker share exact candidate versioned graph, terrain and bridge assets',()=>{
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');for(const file of ['world-map-graph.js','world-route-geometry.js','world-circuits.js','stelvio-road-support.js','bay-pienza-landscape.mjs']){const regex=new RegExp('/assets/'+file.replaceAll('.', '\\.')+'\\?v=\\d+','g');const ridePins=[...new Set(ride.match(regex)||[])],swPins=[...new Set(sw.match(regex)||[])];assert.equal(ridePins.length,1,file);assert.deepEqual(swPins,ridePins,file);}assert.ok(sw.includes('/assets/bay-pienza-reroute.mjs'));
});
