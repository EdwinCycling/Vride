import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sampleRideGrade} from '../assets/ride-load-transition.js';
// Inspect player/AI wheel support for all published World Map routes. No trainer,
// browser account or network is needed. Browser raycasts are the visual cross-check.
import { readFileSync,writeFileSync } from 'node:fs';
import {runInNewContext} from 'node:vm';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS,compileWorldCircuit,isWorldRoadCircuit } from '../assets/world-circuits.js';
import { compileAllWorldTimeTrials } from '../assets/world-time-trials.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createElevationProfileSampler,createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { createSharedRoadCorridor,sharedRoadOptionsFor,makeRoadSeamClipper } from '../assets/road-corridor.js';
import {connectBorderlandsRoadSurface,connectPienzaRoadSurface,createCoastSandApproach,createWorldRoadLayout,createWorldRideSurface,roadApronHeight,BICYCLE_REAR_AXLE_Z,BICYCLE_FRONT_AXLE_Z,BICYCLE_TIRE_RADIUS,bicycleProbeStations} from '../assets/ride-surface.js';
import {connectWorldCrossingHeights} from '../assets/world-crossing-heights.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import { routePolylineLength } from '../assets/world-route-geometry.js';
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), elevation=new WeakMap();
const heightAt=(profile,station)=>{if(!elevation.has(profile))elevation.set(profile,createElevationProfileSampler(profile));return elevation.get(profile)(station);};
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
for(const segment of graph.segments.filter(s=>s.kind==='gpx-route')){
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
const groundHeight=(x,z)=>(x-coast.x)*.02+(z-coast.y)*.015-.12;
const beach=createCoastSandApproach(layouts.get('sahara-dunes'),groundHeight,aprons.get('coast-start').y);
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight,sandApproaches:new Map([['sahara-dunes',beach]])});
const id='border-finish-to-pienza-low',track='tuesday-border-route',close='tuesday-border-close';
const target=graphById.get(id),closure=graphById.get(close),original=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const originalMap=new Map(original.segments.map(e=>[e.id,e]));
const hash=e=>createHash('sha256').update(JSON.stringify([e.mapPoints,e.elevationProfile])).digest('hex');
test('the verified shared Borderlands pavement owns both physical fictional exits while GPX and logical grades are preserved',()=>{
 for(const [id,digest] of Object.entries({'tuesday-border-route':'796ed0d8ea35b1fd21e7a7a25e6420d72d096a5597d41c6dc433ea824d8f388f','tuesday-border-close':'a92d5eed67c4e8e3421db202c6919c2fed125d52cb1c2e9110cac173840664ff','border-finish-to-pienza-low':'6a29dbbbef330b2790ded761f7f8a2b621c3a94979bad6a424f02c7d745b3316'}))assert.equal(hash(originalMap.get(id)),digest);
 const make=(g,id)=>{const tt=compileAllWorldTimeTrials(g).find(c=>c.id===id);return {tt,r:createWorldRouteRuntime({graph:g,startNodeId:tt.start,itinerary:tt.legs,finite:true})};};
 const {tt,r}=make(graph,'tt-remco-flanders-pienza'),base=make(original,'tt-remco-flanders-pienza');const seam=56245;
 assert.equal(r.sampleAt(seam-.5).segmentId,track);assert.equal(r.sampleAt(seam+.5).segmentId,id);
 assert.equal(tt.distanceMeters,base.tt.distanceMeters);
 for(let m=-30;m<=100;m+=.5){assert.ok(Math.abs(r.sampleAt(seam+m).elevationMeters-base.r.sampleAt(seam+m).elevationMeters)<1e-8);const grade=sampleRideGrade(d=>r.sampleAt(d).elevationMeters,seam+m,{endMeters:tt.distanceMeters}),before=sampleRideGrade(d=>base.r.sampleAt(d).elevationMeters,seam+m,{endMeters:base.tt.distanceMeters});assert.equal(grade,before);}
 // Compare the actual rendered centre and lane contact in both directions within
 // the existing geometry; the old logical 185.20m finish is not a road target.
 for(let m=-1;m<=0;m+=.5){const x=surface.sample(r.sampleSurfaceAt(seam+m),0,{}),y=surface.sample(r.sampleSurfaceAt(seam+m+1),0,{});assert.ok(Math.abs(x.y-y.y)<.12,JSON.stringify({m,x:x.y,y:y.y}));}
 assert.ok(Math.abs(target.surfaceElevation(0)-closure.surfaceElevation(0))<.02);
 for(const m of [88,100,180,300,target.lengthMeters])assert.ok(Math.abs(target.surfaceElevation(m/target.lengthMeters)-heightAt(target.elevationProfile,m))<1e-8,m);
});test('both directed Borderlands exit contacts are continuous and the raised shoulder terminates on unchanged fictional surface',()=>{
 const forward=compileAllWorldTimeTrials(graph).find(c=>c.id==='tt-remco-flanders-pienza'),fr=createWorldRouteRuntime({graph,startNodeId:forward.start,itinerary:forward.legs,finite:true});
 const reverse=compileWorldCircuit(graph,{id:'exit-reverse-qa',name:'QA',start:'border-pienza-common-junction',edges:['-border-finish-to-pienza-low','-tuesday-border-route','tuesday-border-route','border-finish-to-pienza-low']}),rr=createWorldRouteRuntime({graph,startNodeId:reverse.start,itinerary:reverse.legs});
 for(const [r,seam] of [[fr,56245],[rr,2751]])for(let m=-12;m<=12;m+=.5){
  const ref=r.sampleSurfaceAt(seam+m),a=surface.sample(r.sampleSurfaceAt(seam+m-.25),0,{}),b=surface.sample(r.sampleSurfaceAt(seam+m+.25),0,{});
  assert.ok(Math.abs(a.y-b.y)<.13,JSON.stringify({seam,m,a:a.y,b:b.y}));
  for(const lane of [-1,0,1]){const p=surface.sample(ref,lane,{}),fit={};assert.ok(p&&Number.isFinite(p.y),JSON.stringify({seam,m,lane}));assert.ok(surface.fitBicycle(ref,lane,1,fit,spread=>bicycleProbeStations(seam+m,spread).map(station=>r.sampleSurfaceAt(station)))&&fit.grounded,JSON.stringify({seam,m,lane,fit}));}
 }
});
