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



import test from 'node:test';import assert from 'node:assert/strict';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createExpeditionJunctionTrajectory,isPienzaFanTurn} from '../assets/expedition-junction-trajectory.mjs';
const node='pienza-start',ids=['bay-to-pienza-high','pienza-route','pienza-close'];
const angle=(a,b,c)=>{const u=[b.x-a.x,b.z-a.z],v=[c.x-b.x,c.z-b.z],theta=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]));return {degrees:theta*180/Math.PI,radius:theta>1e-8?(Math.hypot(...u)+Math.hypot(...v))/(2*theta):Infinity};};
const definitions=WORLD_CIRCUITS.filter(c=>['stelvio-pienza-xl','scenic-bay-pienza','scenic-bay-pienza-return'].includes(c.id));
test('all six authored Bay to Pienza full-circuit joins preserve road, grade, station and smooth the existing footprint',()=>{
 let n=0,allContacts=0;
 for(const c of definitions){const route=compileWorldCircuit(graph,c),opts={graph,startNodeId:route.start,itinerary:route.legs,pienzaFanCircuitId:c.id};const rt=createWorldRouteRuntime(opts),baseline=createWorldRouteRuntime({...opts,pienzaFanTurns:false}),race=createWorldRouteRuntime({...opts,raceMode:true}),unknown=createWorldRouteRuntime({...opts,pienzaFanCircuitId:'future-unverified-loop'}),unlabelled=createWorldRouteRuntime({...opts,pienzaFanCircuitId:null});let station=0;for(let i=0;i<route.legs.length-1;i++){const a=route.legs[i],b=route.legs[i+1];station+=graphById.get(a.edgeId).lengthMeters;if(a.toNodeId!==node||![a.edgeId,b.edgeId].includes(ids[0])||!([a.edgeId,b.edgeId].includes(ids[1])||[a.edgeId,b.edgeId].includes(ids[2])))continue;n++;let count=0,yDiff=0,maxStep=0;const r=[a.edgeId,b.edgeId].includes(ids[2])?14:12,points=[],old=[],centers=[];for(let k=-340;k<=340;k++){const m=station+k*.05,ref=rt.sampleSurfaceAt(m),p=rt.sampleAt(m),before=baseline.sampleAt(m),ref0=baseline.sampleSurfaceAt(m);points.push(p);old.push(before);assert.equal(p.y,before.y);assert.equal(p.elevationMeters,before.elevationMeters);assert.equal(p.segmentProgressMeters,before.segmentProgressMeters);assert.equal(p.segmentId,before.segmentId);assert.deepEqual(race.sampleAt(m),before);assert.deepEqual(unknown.sampleAt(m),before);assert.deepEqual(unlabelled.sampleAt(m),before);if(Math.abs(k*.05)>r+1e-6)assert.deepEqual(p,before);const center=surface.sample(ref,0,{});assert(center);centers.push(center.y);if(!ref.expeditionTurn){assert.ok(Math.abs(k*.05)>=r-1e-7);continue;}for(const lane of [-1.85,0,1.85]){const contact=surface.sample(ref,lane,{}),base=surface.sample(ref0,lane,{}),fit={};assert(contact?.expeditionTurn);assert(Number.isFinite(contact.y));assert(surface.fitBicycle(ref,lane,1,fit,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(fit.laneUsed,lane);yDiff=Math.max(yDiff,Math.abs(contact.y-base.y));count++;}}const vals=points.slice(1,-1).map((p,i)=>angle(points[i],p,points[i+2])),maxYaw=Math.max(...vals.map(x=>x.degrees)),minR=Math.min(...vals.map(x=>x.radius)),oldYaw=Math.max(...old.slice(1,-1).map((p,i)=>angle(old[i],p,old[i+2]).degrees));maxStep=Math.max(...centers.slice(1).map((y,i)=>Math.abs(y-centers[i])));assert(oldYaw>85);assert(maxYaw<.24);assert(minR>10);assert(maxStep<.005);assert(yDiff<.16);assert(count>1400);allContacts+=count;console.log({route:c.id,node,station,arms:[a.edgeId,b.edgeId],oldYaw,maxYaw,minR,maxStep,yDiff,count});}}
 assert.equal(n,6);assert(allContacts>9200);
});
test('standalone Pienza retains both named climbs and rides identically; unverified directions or altered anchors rejected',()=>{for(const id of ['pienza','pienza-reverse']){const c=compileWorldCircuit(graph,WORLD_CIRCUITS.find(x=>x.id===id));const opts={graph,startNodeId:c.start,itinerary:c.legs},a=createWorldRouteRuntime(opts),b=createWorldRouteRuntime({...opts,pienzaFanTurns:false});for(let d=0;d<c.distanceMeters;d+=25)assert.deepEqual(a.sampleAt(d),b.sampleAt(d));}const a={edgeId:ids[0],reversed:false,lengthMeters:20861.95185164447,samplePosition:t=>[0,t]},b={edgeId:ids[1],reversed:false,lengthMeters:10211.828522546517,samplePosition:t=>[t,0]};assert(isPienzaFanTurn(a,b,node));assert(!createExpeditionJunctionTrajectory(a,b,node));assert(!isPienzaFanTurn({...a,reversed:true},b,node));assert(!isPienzaFanTurn(a,b,'pienza-finish'));});
