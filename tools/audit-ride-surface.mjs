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
import {connectStreetFanLevels,mergeStreetFanPavement,connectOwnedPienzaApproach} from '../assets/world-junctions.js';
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
connectOwnedPienzaApproach(layouts,clippers);
mergeStreetFanPavement(layouts,streetFanHubs,clippers);
const aprons=new Map([...apronNodes].map(([id,a])=>[id,streetFanHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const coast=graph.nodes.find(n=>n.id==='coast-start');
const groundHeight=(x,z)=>(x-coast.x)*.02+(z-coast.y)*.015-.12;
const beach=createCoastSandApproach(layouts.get('sahara-dunes'),groundHeight,aprons.get('coast-start').y);
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight,sandApproaches:new Map([['sahara-dunes',beach]])});
const courses=WORLD_CIRCUITS.map(c=>compileWorldCircuit(graph,c)).concat(compileAllWorldTimeTrials(graph));
const routeIds=process.argv.slice(3);
const report=[];
let c={},bike={};
for(const course of courses.filter(c=>!routeIds.length||routeIds.includes(c.id))){
  const finite=course.type==='time-trial', end=course.distanceMeters;
  const runtime=createWorldRouteRuntime({graph,startNodeId:course.start,itinerary:course.legs,finite});
  const roadRace=!finite&&isWorldRoadCircuit(graph,course);
  const samples=new Set();
  const step=Number(process.env.VRIDE_AUDIT_STEP)||6;
  for(let m=0;m<end;m+=step)samples.add(m);
  let join=0;
  for(const leg of course.legs){
    for(let i=-6;i<=6;i+=.3)if(join+i>=0&&join+i<end)samples.add(join+i);
    join+=leg.routeLengthMeters??graphById.get(leg.edgeId).lengthMeters;
  }
  for(const m of [end-.001,end-.75,...[8800,8780,8815,8835,19865,19905,21635,13558,19702,27550,27600,3081,10186,15370,925,500,520,440,4199,4200,4202,10600,10950,10952].filter(m=>m<end)])samples.add(m);
  const row={id:course.id,km:end/1000,type:course.type??'circuit',frames:0,requests:0,pathMiss:0,centerMiss:0,movedInward:0,wheelMiss:0,maxWheelOffset:0,minEdgeReserve:Infinity,examples:[],joins:[]};
  for(const m of [...samples].sort((a,b)=>a-b)){
    const ref=runtime.sampleSurfaceAt(m);
    const lanes=roadRace?[-3.4,-1.75,0,1.75,3.4]:[-1.75,0,1.75];
    row.frames++;
    for(const lane of lanes){
      row.requests++;
      if(!surface.sample(ref,lane,c)) {row.pathMiss++;if(row.examples.length<20)row.examples.push({m,lane,ref,miss:'center'});continue;}
      if(Number.isFinite(c.laneAvailable))row.minEdgeReserve=Math.min(row.minEdgeReserve,c.laneAvailable);
      if(!Number.isFinite(surface.heightAt(c,c.x,c.z,c.y)))row.centerMiss++;
      const around=spread=>bicycleProbeStations(m,spread).map(station=>runtime.sampleSurfaceAt(station));
      const grounded=surface.fitBicycle(ref,lane,1,bike,around) || (finite && m>=end-1.6 && surface.fitBicycle(runtime.sampleSurfaceAt(end-1.6),lane,1,bike,around));
      if(grounded){
        const predicted=(base,axleZ)=>bike.y-BICYCLE_TIRE_RADIUS*(1-Math.cos(bike.pitch))+axleZ*Math.sin(bike.pitch)-base;
        const max=Math.max(Math.abs(predicted(bike.rearY,BICYCLE_REAR_AXLE_Z)),Math.abs(predicted(bike.frontY,BICYCLE_FRONT_AXLE_Z)));
        if(max>row.maxWheelOffset){row.maxWheelOffset=max;row.worstWheel={m,lane,ref,...bike};}
        if(bike.laneUsed!==lane)row.movedInward++;
      }else{row.wheelMiss++;if(row.examples.length<20)row.examples.push({m,lane,ref,miss:'wheel',x:c.x,y:c.y,z:c.z});}
    }
  }
  join=0;
  for(const leg of course.legs){
    join+=leg.routeLengthMeters??graphById.get(leg.edgeId).lengthMeters;
    if(finite&&join>=end-.01)break;
    const a=surface.sample(runtime.sampleSurfaceAt(join-.01),1.75,{}),b=surface.sample(runtime.sampleSurfaceAt(join+.01),1.75,{});
    if(a&&b)row.joins.push({at:join,before:a.id,after:b.id,jump:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)});
  }
  report.push(row);
  console.log(row.id,row.frames,'stations,',row.requests,'lane requests,',row.pathMiss,'path misses,',row.centerMiss,'uncovered centers,',row.wheelMiss,'wheel misses,',row.movedInward,'inward fits,',row.maxWheelOffset.toFixed(3),'max metres');
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2));
if(!report.length || report.some(row=>row.pathMiss||row.centerMiss||row.wheelMiss||row.maxWheelOffset>.055||row.joins.some(j=>j.jump>.12)))process.exitCode=1;
