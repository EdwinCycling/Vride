import {hillGateRenderedGraph} from '../assets/hill-gate-graph-provider.mjs';
import {createPineTrailheadRoundabout} from '../assets/pine-trailhead-roundabout.mjs';
import {createRoadChunkCoverageIndex,digestPhysicalGeometry,digestPhysicalOwnerRecords} from '../assets/landscape-objects/placement-source-readiness.mjs';
// Production world surface preparation mirrors audit-world-crossings.mjs; no browser, network or trainer.
import { readFileSync } from 'node:fs';
import {runInNewContext} from 'node:vm';
import { WORLD_MAP_GRAPH,selectWorldExpeditionGraph } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createElevationProfileSampler } from '../assets/world-route-runtime.js';
import { createSharedRoadCorridor,sharedRoadOptionsFor,makeRoadSeamClipper } from '../assets/road-corridor.js';
import {connectBorderlandsRoadSurface,connectPienzaRoadSurface,createWorldRoadLayout,createWorldRideSurface,roadApronHeight,triangleHeightAt,createCoastSandApproach} from '../assets/ride-surface.js';
import { connectWorldCrossingHeights } from '../assets/world-crossing-heights.js';
import {connectStreetFanLevels,mergeStreetFanPavement,mergeHillRoundaboutPavement,mergePineTrailheadPavement} from '../assets/world-junctions.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import { routePolylineLength } from '../assets/world-route-geometry.js';
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
let graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()));const elevation=new WeakMap();
const heightAt=(profile,station)=>{if(!elevation.has(profile))elevation.set(profile,createElevationProfileSampler(profile));return elevation.get(profile)(station);};
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
graph=hillGateRenderedGraph(graph,true);graph=createPineTrailheadRoundabout(graph);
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
  const marks=(leg.hillRoundaboutPhysical||leg.pineRoundaboutPhysical)?[[0,1]]:['trail','track'].includes(leg.kind)?[]:[...(from>0?[[0,from]]:[]),...(to<1?[[to,1]]:[])];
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
const proof=JSON.parse(readFileSync(process.argv[2],'utf8'));
const sourceVersion=readFileSync(new URL('../version.js',import.meta.url),'utf8').match(/VRIDE_VERSION\s*=\s*'([^']+)'/)?.[1],proofVersion=proof.meta?.version;
const sameRelease=!!sourceVersion&&sourceVersion===proofVersion;
const areas=proof.sceneWitness[0].coverage,expectedNative=Number(proof.sceneWitness[0].roadChunksTotal);
const sourceLayouts=[...layouts.values()].filter(l=>!l.segment.mountainCatalogueManaged);
const memory0=process.memoryUsage().heapUsed,t0=performance.now(),index=createRoadChunkCoverageIndex(sourceLayouts),t1=performance.now();
const areaRows=areas.map(a=>({a,expected:index.forArea(a)})),t2=performance.now(),unique=new Set(areaRows.flatMap(r=>r.expected.map(e=>e.ownerId))),uncovered=areaRows.filter(r=>r.a.roadBatch===0),missingWithExpected=uncovered.filter(r=>r.expected.length>0),missingIds=new Set(missingWithExpected.flatMap(r=>r.expected.map(e=>e.ownerId)));
console.log(JSON.stringify({sourceVersion,proofVersion,proofCommit:proof.commit,historicalCoordinateAudit:!sameRelease,exactNativeDescriptorCount:sameRelease&&index.count===expectedNative,sourceDescriptors:index.count,nativeDescriptors:expectedNative,areas:areas.length,expectedRoadUnion:unique.size,uncoveredAreas:uncovered.length,uncoveredWithAuthoredRoad:missingWithExpected.length,uncoveredExpectedRoadUnion:missingIds.size,areaMax:Math.max(...areaRows.map(r=>r.expected.length)),createMs:t1-t0,queryMs:t2-t1,heapDelta:process.memoryUsage().heapUsed-memory0,descriptorSample:missingWithExpected.slice(0,3).map(r=>({a:r.a,expected:r.expected.map(e=>e.ownerId)}))},null,2));

if(process.argv.includes('--pavement')){
 // Execute the actual production road-run function. Its position/index path
 // is independent of the painted UV/material branch. This CPU audit deliberately
 // disables verge/foundation generation because no actual source meshH field
 // is available outside the renderer; it is PAVEMENT ONLY, never a complete
 // road or terrain/static source certificate.
 const THREE=await import('../assets/vendor/three/0.160.0/build/three.module.js');
 const utilsURL=new URL('../assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js',import.meta.url),threeURL=new URL('../assets/vendor/three/0.160.0/build/three.module.js',import.meta.url);
 const utils=readFileSync(utilsURL,'utf8').replace("from 'three'","from '"+threeURL.href+"'");const {mergeGeometries}=await import('data:text/javascript;base64,'+Buffer.from(utils).toString('base64'));
 mergeStreetFanPavement(layouts,streetFanHubs,clippers);mergeHillRoundaboutPavement(layouts,clippers);mergePineTrailheadPavement(layouts,clippers);
 const body=page.match(/  const buildGraphRoadRun = \(layout, fromRatio, toRatio, material, steps, unpainted\) => \{[\s\S]*?\n  \};/)[0];
 const build=new Function('THREE','roadFrameAt','worldSeamClippers','renderedAsphalt',body+';return buildGraphRoadRun;')(THREE,(layout,ratio)=>{const r=layout.row(ratio);return [r.a,r.b];},clippers,()=>false);
 const nativeBounds=proof.sceneWitness[0].roadBounds.filter(r=>r.name==='World road batch'),wanted=[...new Map(areaRows.flatMap(r=>r.expected).map(x=>[x.ownerId,x])).values()];const matrix=Array.from({length:16},(_,i)=>i%5===0?1:0);
 const one=async order=>{const rows=[],t=performance.now();let bytes=0;for(const descriptor of order){const layout=layouts.get(descriptor.segmentId),chunk=layout.chunks.find(c=>c.from===descriptor.from&&c.to===descriptor.to);if(!chunk)throw Error('Missing source chunk '+descriptor.ownerId);const parts=chunk.runs.map(run=>build(layout,run.from,run.to,null,run.steps,run.unpainted).geometry);const g=parts.length===1?parts[0]:mergeGeometries(parts);if(!g)throw Error('Road geometry merge failed');g.computeBoundingBox();const min=g.boundingBox.min.toArray(),max=g.boundingBox.max.toArray(),vertices=g.attributes.position.count,indices=g.index?.count??null,shapeDigest=await digestPhysicalGeometry({positions:g.attributes.position.array,indices:g.index?.array??null});bytes+=g.attributes.position.array.byteLength+(g.index?.array.byteLength??0);const residentBounds=nativeBounds.filter(q=>q.vertices===vertices&&q.indices===indices&&JSON.stringify(q.min)===JSON.stringify(min)&&JSON.stringify(q.max)===JSON.stringify(max)).length;rows.push({ownerId:descriptor.ownerId,shapeDigest,matrix,vertices,indices,min,max,residentBounds});new Set([...parts,g]).forEach(x=>x.dispose());}
 return {rows,ms:performance.now()-t,bytes,digest:await digestPhysicalOwnerRecords(rows.map(({ownerId,shapeDigest,matrix})=>({ownerId,shapeDigest,matrix})))};};
 const a=await one(wanted),b=await one([...wanted].reverse());console.log(JSON.stringify({pavementOnly:true,sourceVersion,proofVersion,historicalCoordinateAudit:!sameRelease,sourceOwnerCount:a.rows.length,exactRepeat:a.digest===b.digest,digest:a.digest,firstMs:a.ms,reverseOrderMs:b.ms,physicalPositionAndIndexBytes:a.bytes,nativeResidentBoundsMatches:a.rows.filter(r=>r.residentBounds===1).length,residentHashVerified:false,sourceComplete:false,terrainComplete:false,staticComplete:false},null,2));
 if(a.digest!==b.digest)throw Error('Actual pavement digest changed with generation order');
}
