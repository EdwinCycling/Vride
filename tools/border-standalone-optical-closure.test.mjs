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





import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
const id='tuesday-group-ride-border',route=compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id===id)),opts={graph,startNodeId:route.start,itinerary:route.legs,borderClosureCircuitId:id},station=route.legs.reduce((s,l)=>s+(l.routeLengthMeters??graphById.get(l.edgeId).lengthMeters),0);
const measure=ps=>{let maxYaw=0,maxStep=0,minStep=Infinity,maxYStep=0;for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);maxStep=Math.max(maxStep,d);minStep=Math.min(minStep,d);maxYStep=Math.max(maxYStep,Math.abs(b.y-a.y));if(i<ps.length-1){const c=ps[i+1],u=c.x-b.x,v=c.z-b.z;maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(dx*v-dz*u,dx*u+dz*v))*180/Math.PI);}}return {maxYaw,maxStep,minStep,maxYStep};};

test('standalone Borderlands final 12m uses original raw center and existing lane convergence without changing source pose, finish or wheel support',()=>{
 const base=createWorldRouteRuntime({...opts,borderClosureOptical:false}),runtime=createWorldRouteRuntime(opts);assert.equal(station,33888);let allContacts=0;
 for(const lane of [-1.85,0,1.85]){const original=[],corrected=[];let yDiff=0,contacts=0;
  for(let k=-280;k<=40;k++){const m=station+k*.05,p=runtime.sampleAt(m),before=base.sampleAt(m),ref=runtime.sampleSurfaceAt(m),oldRef=base.sampleSurfaceAt(m);assert.deepEqual(p,before);const q=surface.sample(ref,lane,{}),old=surface.sample(oldRef,lane,{});assert(q&&old);
   if(k < -240||k>=0){assert.deepEqual(ref,oldRef);assert.deepEqual(q,old);}else{assert(ref.expeditionTurn?.borderClosureOptical,'scoped optical candidate missing');assert(q.expeditionTurn?.borderClosureOptical,'drawn pavement must own candidate');const out={};assert(surface.fitBicycle(ref,lane,1,out,x=>[runtime.sampleSurfaceAt(m-x),runtime.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);yDiff=Math.max(yDiff,Math.abs(q.y-old.y));contacts++;if(lane===0){assert.equal(q.x,p.x);assert.equal(q.z,p.z);}}
   original.push(old);corrected.push(q);
  }
  const old=measure(original),next=measure(corrected);console.log({lane,contacts,yDiff,old,next});assert.equal(contacts,240);assert(yDiff<.004);assert(old.maxYaw>29);assert(next.maxYaw<4.2);assert(next.maxStep<.070);assert(next.minStep>.039);assert(next.maxYStep<.0045);allContacts+=contacts;
 }assert.equal(allContacts,720);
 // A second lap uses exactly the same physical correction only before its own
 // finish. First departure, both actual geometric finish positions and all
 // source poses stay exact.
 for(const m of [0,.5,1,station,station+.5,2*station]){assert.deepEqual(runtime.sampleAt(m),base.sampleAt(m));assert.deepEqual(runtime.sampleSurfaceAt(m),base.sampleSurfaceAt(m));}
 for(let k=1;k<=12;k++)assert(runtime.sampleSurfaceAt(2*station-k).expeditionTurn?.borderClosureOptical);
});

test('no custom/unknown/free/timed/racing or changed source can opt into this named-only optical contact',()=>{
 const base=createWorldRouteRuntime({...opts,borderClosureOptical:false});for(const variant of [{borderClosureCircuitId:null},{borderClosureCircuitId:'unknown-loop'},{raceMode:true}]){const rt=createWorldRouteRuntime({...opts,...variant});const compare=variant.raceMode?createWorldRouteRuntime({...opts,...variant,borderClosureOptical:false}):base;for(let k=-12;k<=1;k++)assert.deepEqual(rt.sampleSurfaceAt(station+k),compare.sampleSurfaceAt(station+k));}
 for(const [cfg,finish] of [[{graph,startNodeId:'tuesday-border-finish',itinerary:[route.legs[1]],finite:true,borderClosureCircuitId:id},3648],[{graph,startNodeId:route.start,borderClosureCircuitId:id},station]]){const rt=createWorldRouteRuntime(cfg),comparison=createWorldRouteRuntime({...cfg,borderClosureOptical:false});for(let k=-12;k<=1;k++)assert.deepEqual(rt.sampleSurfaceAt(finish+k),comparison.sampleSurfaceAt(finish+k));}
 const changed={...graph,segments:graph.segments.map(s=>s.id==='tuesday-border-close'?{...s,mapPoints:s.mapPoints.map((p,i)=>i>0&&i<s.mapPoints.length-1?[p[0]+2,p[1]]:p)}:s)};const rt=createWorldRouteRuntime({...opts,graph:changed});assert(!rt.sampleSurfaceAt(station-4).expeditionTurn?.borderClosureOptical);
});

 test('ordinary initial and reset routes pass the exact circuit ID and current offline pins',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.match(page,/borderClosureCircuitId:circuit\?\.id,borderClosureOptical:!testTrainerEnabled/);assert.match(page,/borderClosureCircuitId:worldSelectedCircuit\.id,borderClosureOptical:!testTrainerEnabled/);
 for(const name of ['world-route-runtime.js?v=40','world-circuits.js?v=65','world-time-trials.js?v=38','ride-climb-records.js?v=17'])assert(page.includes(name)&&sw.includes('/assets/'+name),name);
});
