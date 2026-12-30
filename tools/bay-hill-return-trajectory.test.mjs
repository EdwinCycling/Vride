// Production world surface preparation mirrors audit-world-crossings.mjs; no browser, network or trainer.
import { readFileSync } from 'node:fs';
import {runInNewContext} from 'node:vm';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createElevationProfileSampler } from '../assets/world-route-runtime.js';
import { createSharedRoadCorridor,sharedRoadOptionsFor,makeRoadSeamClipper } from '../assets/road-corridor.js';
import {connectBorderlandsRoadSurface,connectPienzaRoadSurface,createWorldRoadLayout,createWorldRideSurface,roadApronHeight,triangleHeightAt,createCoastSandApproach} from '../assets/ride-surface.js';
import { connectWorldCrossingHeights } from '../assets/world-crossing-heights.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import { routePolylineLength } from '../assets/world-route-geometry.js';
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), elevation=new WeakMap();
const heightAt=(profile,station)=>{if(!elevation.has(profile))elevation.set(profile,createElevationProfileSampler(profile));return elevation.get(profile)(station);};
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
for(const segment of graph.segments.filter(s=>s.kind==='gpx-route'&&!s.nativeRouteSection)){
  const corridor=createSharedRoadCorridor(segment.mapPoints,r=>heightAt(segment.elevationProfile,r*segment.lengthMeters),sharedRoadOptionsFor(segment));
  if(corridor.ranges.length)segment.sharedRoad=corridor;
}
applyWorldConnectorDetours(graph);
connectPienzaRoadSurface(graph.segments,heightAt);
connectBorderlandsRoadSurface(graph.segments,heightAt);
connectWorldCrossingHeights(graph.segments,heightAt);
const streetFanHubs=connectStreetFanLevels(graph,heightAt);
const graphById=new Map(graph.segments.map(leg=>[leg.id,leg]));
const junctions=new Set(graph.junctions.map(j=>j.id));
const gpxNodes=new Set(graph.segments.filter(s=>s.kind==='gpx-route').flatMap(s=>[s.from,s.to]));
const apronNodes=new Map([...junctions,...gpxNodes,...streetFanHubs.keys(),'hill-summit'].map(id=>{
  const node=graph.nodes.find(n=>n.id===id);
  const edge=graph.segments.find(e=>e.from===id||e.to===id);
  const y=Number.isFinite(Number(node.elevationMeters)) ? Number(node.elevationMeters) : heightAt(edge.elevationProfile,edge.from===id?0:edge.lengthMeters);
  return [id,{node,y,radius:id==='track-gate'?6.5:junctions.has(id)||id==='hill-summit'?5.5:4.1}];
}));
const layouts=new Map(),clippers=new Map();
const frame=new Function(`return (${page.match(/function worldPolylineFrameAt\(points, ratio\) \{[\s\S]*?\n\}/)[0]})`)();
for(const leg of graph.segments){
  if(leg.logicalOnly)continue;
  const len=routePolylineLength(leg.mapPoints), clear=id=>junctions.has(id)||streetFanHubs.has(id)?24:gpxNodes.has(id)?16:0;
  const from=Math.min(.49,clear(leg.from)/len),to=1-Math.min(.49,clear(leg.to)/len);
  const marks=['trail','track'].includes(leg.kind)?[]:[...(from>0?[[0,from]]:[]),...(to<1?[[to,1]]:[])];
  const decks=(leg.scenery?.footbridges??[]).map(spec=>({...spec,...frame(leg.mapPoints,spec.at),deckWidthMeters:spec.deckWidthMeters||2.55}));
  const layout=createWorldRoadLayout(leg,heightAt,{junctionRanges:marks,bridges:decks});
  layouts.set(leg.id,layout);
  if(leg.sharedRoad){
    const primary=makeRoadSeamClipper(leg.sharedRoad,layout.chunks.flatMap(c=>c.runs),ratio=>{const r=layout.row(ratio);return [r.a,r.b];});
    clippers.set(leg.id,primary);
    const connector=graph.segments.find(edge=>edge.kind==='gpx-connector'&&edge.from===leg.to&&edge.to===leg.from);
    if(connector){const zone=Math.min(.3,64/connector.lengthMeters);clippers.set(connector.id,primary.forConnector(r=>r<zone||r>1-zone));}
  }
}
// Sand is normally measured from the real rendered terrain (checked separately
// in Chromium); an inclined test plane here checks lateral/axle geometry only.
mergeStreetFanPavement(layouts,streetFanHubs,clippers);
const aprons=new Map([...apronNodes].map(([id,a])=>[id,streetFanHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const coast=graph.nodes.find(n=>n.id==='coast-start');
const seaSand=(x,z)=>-.72; // externally measured underlying seabed about -.68 to -.73m on checked plateau
const sandApproaches=new Map([['sahara-dunes', createCoastSandApproach(layouts.get('sahara-dunes'),seaSand,aprons.get('coast-start').y)]]);
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight:seaSand,sandApproaches});




import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';

import test from 'node:test';
import assert from 'node:assert/strict';
import {isBayHillReturnCircuitId} from '../assets/bay-hill-return-trajectory.mjs';
const node='bay-junction',first='hill-to-bay',second='bay-to-coast-start',passes=[];
// The new reverse named ride maps this legacy turn token through its own physical provider.
for(const def of WORLD_CIRCUITS.filter(c=>c.id!=='fjord-frost-windy-reverse')){const route=compileWorldCircuit(graph,def);let station=0;for(let i=0;i<route.legs.length;i++){const a=route.legs[i],b=route.legs[(i+1)%route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(a.toNodeId!==node||b.fromNodeId!==node)continue;if(a.edgeId===first&&!a.reverse&&b.edgeId===second&&!b.reverse||a.edgeId===second&&a.reverse&&b.edgeId===first&&b.reverse)passes.push({route,station,reverse:a.reverse,closure:i===route.legs.length-1});}}
const options=p=>({graph,startNodeId:p.route.start,itinerary:p.route.legs,bayHillReturnCircuitId:p.route.id});
const measure=ps=>{let maxYaw=0,maxStep=0,minStep=Infinity,maxYStep=0;for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);maxStep=Math.max(maxStep,d);minStep=Math.min(minStep,d);maxYStep=Math.max(maxYStep,Math.abs(b.y-a.y));if(i<ps.length-1){const c=ps[i+1],u=c.x-b.x,v=c.z-b.z;maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(dx*v-dz*u,dx*u+dz*v))*180/Math.PI);}}return {maxYaw,maxStep,minStep,maxYStep};};
const same=(a,b)=>{for(const key of ['x','z','tx','tz','laneFactor'])assert(Math.abs(a[key]-b[key])<1e-7,key);assert.deepEqual(a.refs,b.refs);};

test('all 14 named internal joins mirror the same physical pair; source grades, station and every off-turn source pose remain exact',()=>{
 assert.equal(passes.length,14);assert.equal(passes.filter(p=>p.reverse).length,1);assert(passes.every(p=>!p.closure));assert.deepEqual(WORLD_CIRCUITS.filter(c=>isBayHillReturnCircuitId(c.id)).map(c=>c.id).sort(),passes.map(p=>p.route.id).sort());
 const reps=new Map();let total=0;for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),bayHillReturnOptical:false}),key=p.reverse?'R':'F';let count=0;if(!reps.has(key))reps.set(key,[]);const rep=reps.get(key),existing=rep.length>0;for(let k=-400;k<=400;k++){const m=p.station+k*.05,pose=rt.sampleAt(m),before=base.sampleAt(m),ref=rt.sampleSurfaceAt(m),old=base.sampleSurfaceAt(m);for(const field of ['y','elevationMeters','segmentId','segmentProgressMeters','surfaceKind'])assert.equal(pose[field],before[field]);if(Math.abs(k)>360){assert.deepEqual(pose,before);assert.deepEqual(ref,old);}else{assert(ref.expeditionTurn?.bayHillReturnOptical,`${p.route.id}: missing approved optical contact ${k}`);assert.equal(pose.x,ref.expeditionTurn.x);assert.equal(pose.z,ref.expeditionTurn.z);if(existing)same(ref.expeditionTurn,rep[count]);else rep.push(ref.expeditionTurn);count++;}}assert.equal(count,721);total+=count;}assert.equal(total,10094);
});

test('two mirrored native-equivalent routes all 4,326 actual lane and axle fits inside the unchanged fan, no lateral reduction or fallbacks',()=>{let contacts=0;for(const p of passes.filter(x=>['coast-greenfell','scenic-dunes-greenfell-return'].includes(x.route.id))){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),bayHillReturnOptical:false});let count=0,yDiff=0;for(const lane of [-1.85,0,1.85]){const next=[],old=[];for(let k=-400;k<=400;k++){const m=p.station+k*.05,ref=rt.sampleSurfaceAt(m),q=surface.sample(ref,lane,{}),b=surface.sample(base.sampleSurfaceAt(m),lane,{});assert(q&&b);if(Math.abs(k)<=360){assert(q.expeditionTurn?.bayHillReturnOptical);const out={};assert(surface.fitBicycle(ref,lane,1,out,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);count++;yDiff=Math.max(yDiff,Math.abs(q.y-b.y));}next.push(q);old.push(b);}const oldM=measure(old),newM=measure(next);assert(oldM.maxYaw>75);assert(newM.maxYaw<1.2);assert(newM.maxStep<.053);assert(newM.minStep>.031);assert(newM.maxYStep<.0003);console.log({route:p.route.id,lane,old:oldM,next:newM});}assert.equal(count,2163);assert(yDiff<.00001);contacts+=count;}assert.equal(contacts,4326);});

test('unknown/custom, unlabelled, race, timed, free, other arms and changed source stay off',()=>{
 const p=passes.find(x=>x.route.id==='coast-greenfell'),base=createWorldRouteRuntime({...options(p),bayHillReturnOptical:false});for(const variant of [{bayHillReturnCircuitId:null},{bayHillReturnCircuitId:'future-circuit'},{raceMode:true}]){const rt=createWorldRouteRuntime({...options(p),...variant}),compare=variant.raceMode?createWorldRouteRuntime({...options(p),...variant,bayHillReturnOptical:false}):base;for(let k=-20;k<=20;k++)assert.deepEqual(rt.sampleSurfaceAt(p.station+k),compare.sampleSurfaceAt(p.station+k));}
 const cfg={graph,startNodeId:'hill-gate',itinerary:[{edgeId:first,fromNodeId:'hill-gate',toNodeId:node,reverse:false},{edgeId:second,fromNodeId:node,toNodeId:'coast-start',reverse:false}],finite:true,bayHillReturnCircuitId:p.route.id};const finite=createWorldRouteRuntime(cfg),finiteBase=createWorldRouteRuntime({...cfg,bayHillReturnOptical:false});for(let k=-20;k<=20;k++)assert.deepEqual(finite.sampleSurfaceAt(3900+k),finiteBase.sampleSurfaceAt(3900+k));
 const freeCfg={graph,startNodeId:p.route.start,bayHillReturnCircuitId:p.route.id},free=createWorldRouteRuntime(freeCfg),freeBase=createWorldRouteRuntime({...freeCfg,bayHillReturnOptical:false});for(let k=0;k<200;k+=5)assert.deepEqual(free.sampleSurfaceAt(k),freeBase.sampleSurfaceAt(k));
 const changed={...graph,segments:graph.segments.map(s=>s.id===first?{...s,mapPoints:s.mapPoints.map((p,i)=>i>0&&i<s.mapPoints.length-1?[p[0]+2,p[1]]:p)}:s)};const invalid=createWorldRouteRuntime({...options(p),graph:changed});assert(!invalid.sampleSurfaceAt(p.station-4).expeditionTurn?.bayHillReturnOptical);
});

test('ordinary route start/reset and offline dependencies use the exact named-only Bay gate',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8');
 assert.match(page,/bayHillReturnCircuitId:circuit\?\.id,bayHillReturnOptical:!testTrainerEnabled/);assert.match(page,/bayHillReturnCircuitId:worldSelectedCircuit\.id,bayHillReturnOptical:!testTrainerEnabled/);
 for(const name of ['world-route-runtime.js?v=41','world-circuits.js?v=66','world-time-trials.js?v=39','ride-climb-records.js?v=18'])assert(page.includes(name)&&sw.includes('/assets/'+name),name);
 assert(runtime.includes('bay-hill-return-trajectory.mjs?v=2')&&sw.includes('/assets/bay-hill-return-trajectory.mjs?v=2'));
});
