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

const node='track-alpine-junction'; const pairs=[['stelvio-valley-return','coast-to-track'],['coast-to-track','alpine-junction-to-stelvio-gate']];
const passes=[];
for(const def of WORLD_CIRCUITS){const route=compileWorldCircuit(graph,def);let station=0;for(let i=0;i<route.legs.length;i++){const a=route.legs[i],b=route.legs[(i+1)%route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(a.toNodeId!==node||b.fromNodeId!==node)continue;const pair=pairs.findIndex(p=>p.includes(a.edgeId)&&p.includes(b.edgeId)&&a.edgeId!==b.edgeId);if(pair<0)continue;passes.push({route,station,pair,a,b,closure:i===route.legs.length-1});}}
import test from 'node:test';
import assert from 'node:assert/strict';
import {isTrackAlpineCircuitId} from '../assets/track-alpine-trajectory.mjs';
const options=p=>({graph,startNodeId:p.route.start,itinerary:p.route.legs,trackAlpineCircuitId:p.route.id});
function measure(ps){let maxYaw=0,maxStep=0,minStep=Infinity;for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);minStep=Math.min(minStep,d);maxStep=Math.max(maxStep,d);if(i+1<ps.length){const v=ps[i+1],x=v.x-b.x,z=v.z-b.z;maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(dx*z-dz*x,dx*x+dz*z))*180/Math.PI);}}return {maxYaw,minStep,maxStep};}
test('all 11 exact named internal passes preserve every logical station, elevation, grade, segment and off-turn source pose',()=>{assert.equal(passes.length,11);assert.deepEqual(passes.map(p=>p.pair).sort(),[0,0,0,0,0,0,0,0,1,1,1]);assert.equal(passes.filter(p=>p.pair===0&&p.a.edgeId==='coast-to-track').length,2);assert(passes.every(p=>!p.closure));assert.deepEqual(WORLD_CIRCUITS.filter(c=>isTrackAlpineCircuitId(c.id)).map(c=>c.id).sort(),[...new Set(passes.map(p=>p.route.id))].sort());let contacts=0;for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),trackAlpineOptical:false});for(let i=-300;i<=300;i++){const k=i*.05,m=p.station+k,pose=rt.sampleAt(m),before=base.sampleAt(m),ref=rt.sampleSurfaceAt(m),old=base.sampleSurfaceAt(m);for(const field of ['y','elevationMeters','segmentId','segmentProgressMeters','surfaceKind'])assert.equal(pose[field],before[field]);if(Math.abs(i)>280){assert.deepEqual(pose,before);assert.deepEqual(ref,old);}else{assert(ref.expeditionTurn?.trackAlpineOptical,`${p.route.id} ${p.pair} ${k}`);assert.equal(pose.x,ref.expeditionTurn.x);assert.equal(pose.z,ref.expeditionTurn.z);contacts++;}}}assert.equal(contacts,6171);});
test('three physically distinct selected route passes have exact existing pavement/axle contact and no boundary seam after blending',()=>{const reps=[passes.find(x=>x.pair===0),passes.find(x=>x.pair===0&&x.a.edgeId==='coast-to-track'),passes.find(x=>x.pair===1)];let total=0;for(const p of reps){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),trackAlpineOptical:false});for(const lane of [-1.85,0,1.85]){const next=[],old=[];let yDelta=0;for(let i=-300;i<=300;i++){const offset=i*.05,m=p.station+offset,ref=rt.sampleSurfaceAt(m),q=surface.sample(ref,lane,{}),b=surface.sample(base.sampleSurfaceAt(m),lane,{}),out={};assert(q&&b);const active=Math.abs(i)<=280;if(active){assert(q.expeditionTurn?.trackAlpineOptical);assert(surface.fitBicycle(ref,lane,1,out,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);yDelta=Math.max(yDelta,Math.abs(q.y-b.y));total++;}else assert.deepEqual(q,b);if(Math.abs(i)===280){assert(Math.hypot(q.x-b.x,q.z-b.z)<1e-7);assert(Math.hypot(q.tx-b.tx,q.tz-b.tz)<1e-7);}next.push(q);old.push(b);}const pre=measure(old),post=measure(next);assert(pre.maxYaw>75);assert(post.maxYaw<1.5,JSON.stringify(post));assert(post.maxStep<.063,JSON.stringify(post));assert(post.minStep>.034);assert(yDelta<.00001);console.log({route:p.route.id,pair:p.pair,lane,pre,post,yDelta});}}assert.equal(total,5049);});
test('unknown/free/finite/race and modified source do not get the new trajectory',()=>{const p=passes.find(x=>x.pair===0),base=createWorldRouteRuntime({...options(p),trackAlpineOptical:false});for(const variant of [{trackAlpineCircuitId:null},{trackAlpineCircuitId:'future-circuit'},{raceMode:true}]){const rt=createWorldRouteRuntime({...options(p),...variant}),compare=variant.raceMode?createWorldRouteRuntime({...options(p),...variant,trackAlpineOptical:false}):base;for(let k=-15;k<=15;k++)assert.deepEqual(rt.sampleSurfaceAt(p.station+k),compare.sampleSurfaceAt(p.station+k));}const cfg={graph,startNodeId:p.a.fromNodeId,itinerary:[p.a,p.b],finite:true,trackAlpineCircuitId:p.route.id},finite=createWorldRouteRuntime(cfg),finiteBase=createWorldRouteRuntime({...cfg,trackAlpineOptical:false});for(let k=-15;k<=15;k++)assert.deepEqual(finite.sampleSurfaceAt(graphById.get(p.a.edgeId).lengthMeters+k),finiteBase.sampleSurfaceAt(graphById.get(p.a.edgeId).lengthMeters+k));const altered={...graph,segments:graph.segments.map(s=>s.id===p.a.edgeId?{...s,mapPoints:s.mapPoints.map((q,i)=>i>0&&i<s.mapPoints.length-1?[q[0]+2,q[1]]:q)}:s)};const invalid=createWorldRouteRuntime({...options(p),graph:altered});assert(!invalid.sampleSurfaceAt(p.station-4).expeditionTurn?.trackAlpineOptical);});

test('normal initial and reset routes pass the exact named gate and current offline dependency pins',()=>{
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8');
 assert.match(page,/trackAlpineCircuitId:circuit\?\.id/);assert.match(page,/trackAlpineCircuitId:worldSelectedCircuit\.id/);
 assert.equal((page.match(/trackAlpineOptical:!testTrainerEnabled\|\|localTestParams\?\.get\('qaTrackAlpineOptical'\)!=='off'/g)||[]).length,2);
 assert(runtime.includes('./track-alpine-trajectory.mjs?v=1')&&sw.includes('/assets/track-alpine-trajectory.mjs?v=1'));
 for(const name of ['world-route-runtime.js?v=42','ride-surface.js?v=31','world-circuits.js?v=68','world-time-trials.js?v=41','ride-climb-records.js?v=19','world-cut-banks.js?v=21','pienza-fan-support.mjs?v=13'])assert(page.includes(name)&&sw.includes('/assets/'+name),name);
});