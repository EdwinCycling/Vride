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
const apronNodes=new Map([...junctions,...gpxNodes,...streetFanHubs.keys(),'stelvio-gate'].map(id=>{
  const node=graph.nodes.find(n=>n.id===id);
  const edge=graph.segments.find(e=>e.from===id||e.to===id);
  const y=Number.isFinite(Number(node.elevationMeters)) ? Number(node.elevationMeters) : heightAt(edge.elevationProfile,edge.from===id?0:edge.lengthMeters);
  return [id,{node,y,radius:id==='track-gate'?6.5:junctions.has(id)||id==='stelvio-gate'?5.5:4.1}];
}));
const layouts=new Map(),clippers=new Map();
const frame=new Function(`return (${page.match(/function worldPolylineFrameAt\(points, ratio\) \{[\s\S]*?\n\}/)[0]})`)();
for(const leg of graph.segments){
  if(leg.logicalOnly||!(leg.from==='stelvio-gate'||leg.to==='stelvio-gate'))continue;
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

const localHubs=new Map([...streetFanHubs].filter(([id])=>id==='stelvio-gate'));mergeStreetFanPavement(layouts,localHubs,clippers);const aprons=new Map([...apronNodes].filter(([id])=>id==='stelvio-gate').map(([id,a])=>[id,localHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const seaSand=(x,z)=>-.72;const sandApproaches=new Map();
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight:seaSand,sandApproaches});




import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createRibbonRideSurface} from '../assets/ride-surface.js';
import {isStelvioGateCircuitId} from '../assets/stelvio-gate-trajectory.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
const passes=[];for(const def of WORLD_CIRCUITS){if(!isStelvioGateCircuitId(def.id))continue;const route=compileWorldCircuit(graph,def);let station=0;for(let i=0;i<route.legs.length;i++){const a=route.legs[i],b=route.legs[(i+1)%route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(a.edgeId==='alpine-junction-to-stelvio-gate'&&!a.reverse&&b.edgeId==='stelvio-ai-climb'&&!b.reverse)passes.push({route,station,closure:i===route.legs.length-1});}}
const options=p=>({graph,startNodeId:p.route.start,itinerary:p.route.legs,stelvioGateCircuitId:p.route.id});
const ribbons=new Map([...layouts].map(([id,l])=>[id,createRibbonRideSurface(l.chunks.flatMap(c=>c.runs),l.row,{clip:clippers.get(id)?.clip,wraps:l.closed})]));const apron=aprons.get('stelvio-gate');function physical(x,z){const h=[];for(const [id,l] of layouts){const rb=ribbons.get(id),from=l.segment.from==='stelvio-gate';for(const d of [0,3.5,7,10.5,14,17.5,21]){const r=(from?d/l.segment.lengthMeters:1-d/l.segment.lengthMeters),y=rb.heightAt(r,x,z,1000);if(Number.isFinite(y))h.push(y);}}if(Math.hypot(x-apron.x,z-apron.z)<=apron.radius*.996)h.push(apron.y);return Math.max(...h);}
test('all 10 passages, 6 exact named routes and 4 lap closures preserve raw logical metadata and other turns',()=>{assert.equal(passes.length,10);assert.equal(new Set(passes.map(p=>p.route.id)).size,6);assert.equal(passes.filter(p=>p.closure).length,4);for(const p of passes){const rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),stelvioGateOptical:false});for(let i=-100;i<=100;i++){const m=p.station+i*.1,pose=rt.sampleAt(m),before=base.sampleAt(m),ref=rt.sampleSurfaceAt(m);const {x,z,...logical}=pose,{x:_x,z:_z,...baseline}=before;assert.deepEqual(logical,baseline);if(Math.abs(i)>90){assert.deepEqual(pose,before);assert.deepEqual(ref,base.sampleSurfaceAt(m));}else{assert(ref.expeditionTurn?.stelvioGateOptical,p.route.id+' '+i);assert.equal(pose.x,ref.expeditionTurn.x);assert.equal(pose.z,ref.expeditionTurn.z);}}}});
test('existing road triangles and actual 5.5m apron: exact top centre and wheel height for all 1083 axle fits',()=>{const p=passes.find(x=>x.route.id==='stelvio'),rt=createWorldRouteRuntime(options(p)),base=createWorldRouteRuntime({...options(p),stelvioGateOptical:false});let fits=0,axles=0;assert.equal(apron.radius,5.5);assert(!localHubs.has('stelvio-gate'));assert.equal(layouts.size,3);for(const lane of [-1.85,0,1.85]){let prev,old,qYaw=0,baseYaw=0,heightDelta=0,baseDelta=0;for(let i=-200;i<=200;i++){const m=p.station+i*.05,ref=rt.sampleSurfaceAt(m),q=surface.sample(ref,lane,{}),b=surface.sample(base.sampleSurfaceAt(m),lane,{}),out={};assert(q&&b);for(const f of ['scenicArea','segmentProgressMeters','segmentLengthMeters','canonicalDirection'])assert.equal(q[f],b[f]);if(Math.abs(i)<=180){assert(q.expeditionTurn?.stelvioGateOptical);assert(surface.fitBicycle(ref,lane,1,out,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)]));assert.equal(out.laneUsed,lane);assert(out.grounded);assert(Math.abs(physical(q.x,q.z)-q.y)<1e-8,'centre top mismatch');for(const [x,y,z] of [[out.frontX,out.frontY,out.frontZ],[out.rearX,out.rearY,out.rearZ]]){assert(Math.abs(physical(x,z)-y)<1e-8,'axle top mismatch');axles++;}fits++;}else assert.deepEqual(q,b);if(Math.abs(i)===180){assert(Math.hypot(q.x-b.x,q.z-b.z)<1e-7);assert(Math.hypot(q.tx-b.tx,q.tz-b.tz)<1e-7);}if(prev){const yaw=(a,b)=>Math.abs(Math.atan2(a.tx*b.tz-a.tz*b.tx,a.tx*b.tx+a.tz*b.tz))*180/Math.PI;qYaw=Math.max(qYaw,yaw(prev,q));baseYaw=Math.max(baseYaw,yaw(old,b));heightDelta=Math.max(heightDelta,Math.abs(q.y-prev.y));baseDelta=Math.max(baseDelta,Math.abs(b.y-old.y));}prev=q;old=b;}console.log({lane,qYaw,baseYaw,heightDelta,baseDelta});assert(baseYaw>69);assert(qYaw<.45);assert(heightDelta<.007);}assert.equal(fits,1083);assert.equal(axles,2166);});
test('generic owner on the identical path is rejected: it produces a real unsafe height seam',()=>{const p=passes.find(x=>x.route.id==='stelvio'),rt=createWorldRouteRuntime(options(p));let bad=0;for(const lane of [-1.85,0,1.85]){let prev;for(let i=-180;i<=180;i++){const ref=rt.sampleSurfaceAt(p.station+i*.05);const old={...ref,expeditionTurn:{...ref.expeditionTurn,stelvioGateOptical:false,trackAlpineOptical:true}};const q=surface.sample(old,lane,{});assert(q);if(prev)bad=Math.max(bad,Math.abs(q.y-prev.y));prev=q;}}console.log({genericOwnerSeamMeters:bad});assert(bad>.25);});
test('wrong identifier, race, finite, free and changed source stay on former behavior',()=>{const p=passes.find(x=>x.route.id==='coral-passage-stelvio');for(const opt of [{stelvioGateCircuitId:null},{stelvioGateCircuitId:'unknown'},{raceMode:true},{finite:true,itinerary:p.route.legs.slice(0,p.route.legs.findIndex(l=>l.edgeId==='alpine-junction-to-stelvio-gate')+2)}]){const rt=createWorldRouteRuntime({...options(p),...opt}),base=createWorldRouteRuntime({...options(p),...opt,stelvioGateOptical:false});for(let i=-10;i<=10;i++)assert.deepEqual(rt.sampleSurfaceAt(p.station+i),base.sampleSurfaceAt(p.station+i));}const altered={...graph,segments:graph.segments.map(s=>s.id==='alpine-junction-to-stelvio-gate'?{...s,mapPoints:s.mapPoints.map((q,i)=>i>0&&i<s.mapPoints.length-1?[q[0]+2,q[1]]:q)}:s)};assert(!createWorldRouteRuntime({...options(p),graph:altered}).sampleSurfaceAt(p.station-4).expeditionTurn?.stelvioGateOptical);const free=createWorldRouteRuntime({graph,startNodeId:'stelvio-gate',stelvioGateCircuitId:'stelvio'});assert(!free.sampleSurfaceAt(0).expeditionTurn?.stelvioGateOptical);});
test('ordinary normal initial/reset activation and offline dependency pin present',()=>{const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8');assert.match(page,/stelvioGateCircuitId:circuit\?\.id/);assert.match(page,/stelvioGateCircuitId:worldSelectedCircuit\.id/);assert(runtime.includes('./stelvio-gate-trajectory.mjs?v=1')&&sw.includes('/assets/stelvio-gate-trajectory.mjs?v=1'));});

test('new owner coexists with prior exact trajectory guards and cannot affect other joins',()=>{for(const id of ['stelvio-pienza-xl','coral-passage-stelvio']){const p=passes.find(x=>x.route.id===id),opts={...options(p),pienzaFanCircuitId:id,borderClosureCircuitId:id,bayHillReturnCircuitId:id,trackAlpineCircuitId:id,leuvenFlandersCircuitId:id,greenfellSummitCircuitId:id,pineHillGateCircuitId:id},rt=createWorldRouteRuntime(opts),base=createWorldRouteRuntime({...opts,stelvioGateOptical:false});let station=0,other=0;for(let i=0;i<p.route.legs.length;i++){const a=p.route.legs[i],b=p.route.legs[(i+1)%p.route.legs.length];station+=a.routeLengthMeters??graphById.get(a.edgeId).lengthMeters;if(a.edgeId==='alpine-junction-to-stelvio-gate'&&!a.reverse&&b.edgeId==='stelvio-ai-climb'&&!b.reverse){assert(rt.sampleSurfaceAt(station).expeditionTurn?.stelvioGateOptical);continue;}for(const off of [-9,-3,0,3,9]){assert.deepEqual(rt.sampleSurfaceAt(station+off),base.sampleSurfaceAt(station+off));assert.deepEqual(rt.sampleAt(station+off),base.sampleAt(station+off));if(base.sampleSurfaceAt(station+off).expeditionTurn)other++;}}assert(other>0,id);}});
