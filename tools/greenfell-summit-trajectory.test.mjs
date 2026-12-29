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
  if(leg.logicalOnly||!(leg.from==='hill-summit'||leg.to==='hill-summit'))continue;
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

const localHubs=new Map([...streetFanHubs].filter(([id])=>id==='hill-summit'));mergeStreetFanPavement(layouts,localHubs,clippers);const aprons=new Map([...apronNodes].filter(([id])=>id==='hill-summit').map(([id,a])=>[id,localHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const seaSand=(x,z)=>-.72;const sandApproaches=new Map();
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight:seaSand,sandApproaches});




import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {isGreenfellSummitCircuitId} from '../assets/greenfell-summit-trajectory.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
const passes=[];for(const def of WORLD_CIRCUITS){if(!isGreenfellSummitCircuitId(def.id))continue;const route=compileWorldCircuit(graph,def);let station=0;for(let i=0;i<route.legs.length;i++){const a=route.legs[i],b=route.legs[(i+1)%route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(a.edgeId==='greenfell-climb'&&!a.reverse&&b.edgeId==='greenfell-descent'&&!b.reverse)passes.push({route,station});}}
const options=p=>({graph,startNodeId:p.route.start,itinerary:p.route.legs,greenfellSummitCircuitId:p.route.id});
test('all 11 exact named paths (normal forward only) preserve the raw profile and unaffected poses, guard active inside',()=>{assert.equal(passes.length,11);for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),greenfellSummitOptical:false});for(let i=-90;i<=90;i++){const m=p.station+i*.1,pose=rt.sampleAt(m),before=base.sampleAt(m),ref=rt.sampleSurfaceAt(m);for(const f of ['y','elevationMeters','segmentId','segmentProgressMeters','surfaceKind'])assert.equal(pose[f],before[f]);if(Math.abs(i)>80){assert.deepEqual(pose,before);assert.deepEqual(ref,base.sampleSurfaceAt(m));}else{assert(ref.expeditionTurn?.greenfellSummitOptical);assert.equal(pose.x,ref.expeditionTurn.x);assert.equal(pose.z,ref.expeditionTurn.z);}}}});
test('existing actual summit pavement, sweep 3 lanes, 963 axle fits and boundary continuity',()=>{const p=passes.find(x=>x.route.id==='greenfell'),rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),greenfellSummitOptical:false});let fits=0;for(const lane of [-1.85,0,1.85]){let prev,old,qYaw=0,baseYaw=0,heightDelta=0;for(let i=-180;i<=180;i++){const m=p.station+i*.05,ref=rt.sampleSurfaceAt(m),q=surface.sample(ref,lane,{}),b=surface.sample(base.sampleSurfaceAt(m),lane,{}),out={};assert(q&&b);for(const field of ['scenicArea','segmentProgressMeters','segmentLengthMeters','canonicalDirection'])assert.equal(q[field],b[field]);if(Math.abs(i)<=160){assert(q.expeditionTurn?.greenfellSummitOptical);assert(surface.fitBicycle(ref,lane,1,out,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);fits++;}else assert.deepEqual(q,b);if(Math.abs(i)===160){assert(Math.hypot(q.x-b.x,q.z-b.z)<1e-7);assert(Math.hypot(q.tx-b.tx,q.tz-b.tz)<1e-7);}if(prev){const yaw=(a,b)=>Math.abs(Math.atan2(a.tx*b.tz-a.tz*b.tx,a.tx*b.tx+a.tz*b.tz))*180/Math.PI;qYaw=Math.max(qYaw,yaw(prev,q));baseYaw=Math.max(baseYaw,yaw(old,b));heightDelta=Math.max(heightDelta,Math.abs(q.y-prev.y));}prev=q;old=b;}console.log({lane,qYaw,baseYaw,heightDelta});assert(baseYaw>25);assert(qYaw<1.6);assert(heightDelta<.02);}assert.equal(fits,963);});
test('unknown/free/finite/race/source mismatch do not get new trajectory',()=>{const p=passes.find(x=>x.route.id==='greenfell');for(const opt of [{greenfellSummitCircuitId:null},{greenfellSummitCircuitId:'unknown'},{raceMode:true},{finite:true,itinerary:[...p.route.legs,{edgeId:'hill-to-bay',fromNodeId:'hill-gate',toNodeId:'bay-junction',reverse:false}]}]){const rt=createWorldRouteRuntime({...options(p),...opt}),base=createWorldRouteRuntime({...options(p),...opt,greenfellSummitOptical:false});for(let i=-9;i<=9;i++)assert.deepEqual(rt.sampleSurfaceAt(p.station+i),base.sampleSurfaceAt(p.station+i));}const altered={...graph,segments:graph.segments.map(s=>s.id==='greenfell-climb'?{...s,mapPoints:s.mapPoints.map((q,i)=>i>0&&i<s.mapPoints.length-1?[q[0]+2,q[1]]:q)}:s)};assert(!createWorldRouteRuntime({...options(p),graph:altered}).sampleSurfaceAt(p.station-4).expeditionTurn?.greenfellSummitOptical);});
test('normal initial/reset paths and service-worker pin are present',()=>{const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8');assert.match(page,/greenfellSummitCircuitId:circuit\?\.id/);assert.match(page,/greenfellSummitCircuitId:worldSelectedCircuit\.id/);assert(runtime.includes('./greenfell-summit-trajectory.mjs?v=2')&&sw.includes('/assets/greenfell-summit-trajectory.mjs?v=2'));});
