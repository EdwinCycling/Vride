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
const apronNodes=new Map([...junctions,...gpxNodes,...streetFanHubs.keys(),'valley-junction'].map(id=>{
  const node=graph.nodes.find(n=>n.id===id);
  const edge=graph.segments.find(e=>e.from===id||e.to===id);
  const y=Number.isFinite(Number(node.elevationMeters)) ? Number(node.elevationMeters) : heightAt(edge.elevationProfile,edge.from===id?0:edge.lengthMeters);
  return [id,{node,y,radius:id==='track-gate'?6.5:junctions.has(id)||id==='valley-junction'?5.5:4.1}];
}));
const layouts=new Map(),clippers=new Map();
const frame=new Function(`return (${page.match(/function worldPolylineFrameAt\(points, ratio\) \{[\s\S]*?\n\}/)[0]})`)();
for(const leg of graph.segments){
  if(leg.logicalOnly||!(leg.from==='valley-junction'||leg.to==='valley-junction'))continue;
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

const localHubs=new Map([...streetFanHubs].filter(([id])=>id==='valley-junction'));mergeStreetFanPavement(layouts,localHubs,clippers);const aprons=new Map([...apronNodes].filter(([id])=>id==='valley-junction').map(([id,a])=>[id,localHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const seaSand=(x,z)=>-.72;const sandApproaches=new Map();
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight:seaSand,sandApproaches});





import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createRibbonRideSurface} from '../assets/ride-surface.js';
import {isValleyJunctionCircuitId} from '../assets/valley-junction-trajectory.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
const pair=(a,b)=>a.edgeId==='valley-b-to-link'&&!a.reverse&&b.edgeId==='greenfell-valley-link'&&b.reverse||a.edgeId==='greenfell-valley-link'&&!a.reverse&&b.edgeId==='valley-b-to-link'&&b.reverse;
const passes=[];for(const def of WORLD_CIRCUITS){if(!isValleyJunctionCircuitId(def.id))continue;const route=compileWorldCircuit(graph,def);let station=0;for(let i=0;i<route.legs.length;i++){const a=route.legs[i],b=route.legs[(i+1)%route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(pair(a,b))passes.push({route,station,forward:a.edgeId==='valley-b-to-link'});}}
const options=p=>({graph,startNodeId:p.route.start,itinerary:p.route.legs,valleyJunctionCircuitId:p.route.id});
const ribbons=new Map([...layouts].map(([id,l])=>[id,createRibbonRideSurface(l.chunks.flatMap(c=>c.runs),l.row,{clip:clippers.get(id)?.clip,wraps:l.closed})]));const apron=aprons.get('valley-junction');
function owners(x,z){const h=[];for(const [id,l] of layouts){const rb=ribbons.get(id),from=l.segment.from==='valley-junction';for(const d of [0,3.5,7,10.5,14,17.5,21]){const r=(from?d/l.segment.lengthMeters:1-d/l.segment.lengthMeters),y=rb.heightAt(r,x,z,1000);if(Number.isFinite(y))h.push({id,y});}}if(Math.hypot(x-apron.x,z-apron.z)<=apron.radius*.996)h.push({id:'apron',y:apron.y});return h.sort((a,b)=>b.y-a.y);}
test('all 3 exact named passages preserve raw logical metadata and other joins',()=>{assert.equal(passes.length,3);assert.equal(passes.filter(p=>p.forward).length,2);for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),valleyJunctionOptical:false});for(let i=-130;i<=130;i++){const m=p.station+i*.1,pose=rt.sampleAt(m),before=base.sampleAt(m),ref=rt.sampleSurfaceAt(m);const {x,z,...logical}=pose,{x:_x,z:_z,...baseline}=before;assert.deepEqual(logical,baseline);if(Math.abs(i)>120){assert.deepEqual(pose,before);assert.deepEqual(ref,base.sampleSurfaceAt(m));}else{assert(ref.expeditionTurn?.valleyJunctionOptical,p.route.id+' '+i);assert.equal(pose.x,ref.expeditionTurn.x);assert.equal(pose.z,ref.expeditionTurn.z);}}
let station=0;for(let i=0;i<p.route.legs.length;i++){const a=p.route.legs[i],b=p.route.legs[(i+1)%p.route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(pair(a,b))continue;for(const off of [-12,-3,0,3,12]){if(station+off<0)continue;assert.deepEqual(rt.sampleSurfaceAt(station+off),base.sampleSurfaceAt(station+off));assert.deepEqual(rt.sampleAt(station+off),base.sampleAt(station+off));}}}});
test('all production CPU local triangles, actual 5.5m apron: exact highest center and wheel height for both directions',()=>{let fits=0,axles=0;assert.equal(apron.radius,5.5);assert(!localHubs.has('valley-junction'));assert.equal(layouts.size,3);for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),valleyJunctionOptical:false});for(const lane of [-1.85,0,1.85]){let prev,old,qYaw=0,baseYaw=0,heightDelta=0,baseDelta=0;for(let i=-520;i<=520;i++){const m=p.station+i*.025,ref=rt.sampleSurfaceAt(m),q=surface.sample(ref,lane,{}),b=surface.sample(base.sampleSurfaceAt(m),lane,{}),out={};assert(q&&b);for(const f of ['scenicArea','segmentProgressMeters','segmentLengthMeters','canonicalDirection'])assert.equal(q[f],b[f]);if(Math.abs(i)<=480){assert(q.expeditionTurn?.valleyJunctionOptical);assert(surface.fitBicycle(ref,lane,1,out,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);assert(out.grounded);const h=owners(q.x,q.z)[0];assert(h&&h.id!=='valley-link-to-a');assert(Math.abs(h.y-q.y)<1e-8,'center top mismatch '+JSON.stringify({i,lane,h,q:q.y}));for(const [x,y,z] of [[out.frontX,out.frontY,out.frontZ],[out.rearX,out.rearY,out.rearZ]]){const h=owners(x,z)[0];assert(h&&h.id!=='valley-link-to-a');assert(Math.abs(h.y-y)<1e-8,'axle top mismatch');axles++;}fits++;}else assert.deepEqual(q,b);if(Math.abs(i)===480){assert(Math.hypot(q.x-b.x,q.z-b.z)<1e-7);assert(Math.hypot(q.tx-b.tx,q.tz-b.tz)<1e-7);}if(prev){const yaw=(a,b)=>Math.abs(Math.atan2(a.tx*b.tz-a.tz*b.tx,a.tx*b.tx+a.tz*b.tz))*180/Math.PI;qYaw=Math.max(qYaw,yaw(prev,q));baseYaw=Math.max(baseYaw,yaw(old,b));heightDelta=Math.max(heightDelta,Math.abs(q.y-prev.y));baseDelta=Math.max(baseDelta,Math.abs(b.y-old.y));}prev=q;old=b;}console.log({route:p.route.id,station:p.station,lane,qYaw,baseYaw,heightDelta,baseDelta});assert(baseYaw>73);assert(qYaw<.45);assert(heightDelta<.005);}}assert.equal(fits,8649);assert.equal(axles,17298);});
test('wrong identifier, race, finite, free, changed source and malformed apron fail closed',()=>{const p=passes[0];for(const opt of [{valleyJunctionCircuitId:null},{valleyJunctionCircuitId:'unknown'},{raceMode:true},{finite:true,itinerary:p.route.legs.slice(0,p.route.legs.findIndex(l=>l.edgeId==='valley-b-to-link')+2)}]){const rt=createWorldRouteRuntime({...options(p),...opt}),base=createWorldRouteRuntime({...options(p),...opt,valleyJunctionOptical:false});for(let i=-12;i<=12;i++)assert.deepEqual(rt.sampleSurfaceAt(p.station+i),base.sampleSurfaceAt(p.station+i));}const altered={...graph,segments:graph.segments.map(s=>s.id==='valley-b-to-link'?{...s,mapPoints:s.mapPoints.map((q,i)=>i>0&&i<s.mapPoints.length-1?[q[0]+2,q[1]]:q)}:s)};assert(!createWorldRouteRuntime({...options(p),graph:altered}).sampleSurfaceAt(p.station-4).expeditionTurn?.valleyJunctionOptical);const free=createWorldRouteRuntime({graph,startNodeId:'valley-junction',valleyJunctionCircuitId:p.route.id});assert(!free.sampleSurfaceAt(0).expeditionTurn?.valleyJunctionOptical);const badSurface=createWorldRideSurface(layouts,{clippers,aprons:new Map([['valley-junction',{...apron,y:apron.y+.1}]])});const rt=createWorldRouteRuntime(options(p));assert(!badSurface.sample(rt.sampleSurfaceAt(p.station),0,{}).expeditionTurn?.valleyJunctionOptical);});
test('initial/reset activation and offline dependency pin present',()=>{const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8');assert.match(page,/valleyJunctionCircuitId:circuit\?\.id/);assert.match(page,/valleyJunctionCircuitId:worldSelectedCircuit\.id/);assert(runtime.includes('./valley-junction-trajectory.mjs?v=1')&&sw.includes('/assets/valley-junction-trajectory.mjs?v=1'));});
