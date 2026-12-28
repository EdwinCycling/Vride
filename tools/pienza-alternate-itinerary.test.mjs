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

import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit,canonicalWorldCatalogueId} from '../assets/world-circuits.js';
import {worldLibraryRoutes} from '../assets/route-library-data.mjs';import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {reverseWorldLegs} from '../assets/scenic-world-itineraries.mjs';
const old='scenic-border-pienza-alternate',now=old+'-v2',get=id=>WORLD_CIRCUITS.find(c=>c.id===id);
const oldEdges=['tuesday-border-route','tuesday-border-close','border-start-outbound-to-pienza','border-pienza-common-north','border-pienza-common-tail','border-pienza-entry-south','-pienza-route','-pienza-close','-border-pienza-return-south','-border-pienza-common-tail','-border-pienza-common-north','-border-return-north-branch','-border-start-to-pienza-low'];
const corrected=oldEdges.map(e=>e==='border-pienza-entry-south'?'border-pienza-return-south':e==='-border-pienza-return-south'?'-border-pienza-entry-south':e);
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('new IDs preserve exact legacy route direction/history and hide only the two superseded cards',()=>{
 assert.deepEqual(get(old).edges,oldEdges);assert.deepEqual(get(old+'-return').edges,reverseWorldLegs(oldEdges));assert.deepEqual(get(now)?.edges,corrected);assert.deepEqual(get(now+'-return')?.edges,reverseWorldLegs(corrected));
 assert.equal(canonicalWorldCatalogueId(old),now);assert.equal(canonicalWorldCatalogueId(old+'-return'),now+'-return');assert.equal(canonicalWorldCatalogueId(now),now);
 const rows=worldLibraryRoutes({graph,definitions:WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});assert(!rows.some(x=>x.id===old||x.id===old+'-return'));assert(rows.some(x=>x.id===now)&&rows.some(x=>x.id===now+'-return'));assert.equal(get(old).name,get(now).name);
 const untouched=WORLD_CIRCUITS.filter(r=>!r.id.startsWith(old));assert.equal(untouched.length,103);assert.equal(sha(untouched),'9a158dd7531d7a24f7a4e645e17b6aca098d5a5fe790524ce9725a46273ce912');
});
function turn(a,b,c){const u=[b.x-a.x,b.z-a.z],v=[c.x-b.x,c.z-b.z];return Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]))*180/Math.PI;}
function verify(id){const c=compileWorldCircuit(graph,get(id)),rt=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs,finite:false});let m=0,all=[];for(let i=0;i<c.legs.length;i++){const a=c.legs[i],b=c.legs[(i+1)%c.legs.length];m+=graphById.get(a.edgeId).lengthMeters;const pts=[];for(let s=Math.max(0,m-34);s<=m+34;s+=2){const p=surface.sample(rt.sampleSurfaceAt(s),0,{});assert(p,id+' missing surface data');pts.push(p);}const turns=pts.slice(2,-2).map((p,j)=>turn(pts[j],p,pts[j+4]));const max=Math.max(...turns);all.push({key:a.edgeId+' -> '+b.edgeId,node:a.toNodeId,m,max});}return {length:c.distanceMeters,ascent:c.ascentMeters,all,max:Math.max(...all.map(x=>x.max))};}
test('same existing road segments, exact original distance, negligible ascent change, and no abrupt connection in either direction',()=>{for(const suffix of ['','-return']){const a=verify(old+suffix),b=verify(now+suffix);assert.equal(a.length,b.length);assert(Math.abs(a.ascent-b.ascent)<.05);assert(a.max>149&&b.max<51);assert.equal(a.all.filter(x=>x.max>90).length,2);assert.equal(b.all.filter(x=>x.max>90).length,0);assert(b.all.filter(x=>x.node==='pienza-finish').every(x=>x.max<35));console.log({id:now+suffix,length:b.length,ascent:b.ascent,previousMax:a.max,currentMax:b.max});}});
