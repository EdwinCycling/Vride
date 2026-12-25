// Find foreign pavement close enough to intersect a rider on an intended route.
// Ray-test reported clusters in WebGL before treating them as defects; distant
// flyovers, gravel berms and texture markings are not evaluated as pavement.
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
const cell=10, hash=new Map();
const key=(x,z)=>x+z*1048576;
let triangleCount=0;
function addGeo(id,a,b,c,station){
  const minX=Math.min(a[0],b[0],c[0]),maxX=Math.max(a[0],b[0],c[0]),minZ=Math.min(a[2],b[2],c[2]),maxZ=Math.max(a[2],b[2],c[2]);
  const record={id,a,b,c,minX,maxX,minZ,maxZ,station};
  triangleCount++;
  for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++)for(let z=Math.floor(minZ/cell);z<=Math.floor(maxZ/cell);z++){
    const k=key(x,z);if(!hash.has(k))hash.set(k,[]);hash.get(k).push(record);
  }
}
for(const [id,layout] of layouts){
  if(layout.kind==='sand'||layout.segment.logicalOnly)continue;
  const clip=clippers.get(id);
  for(const run of layout.chunks.flatMap(c=>c.runs)){
    let a=layout.row(run.from);
    for(let i=1;i<=run.steps;i++){
      const ratio=run.from+(run.to-run.from)*i/run.steps,b=layout.row(ratio);
      for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]])for(const p of clip?.clip(ratio,tri)??[tri])for(let j=1;j+1<p.length;j++)addGeo(id,p[0],p[j],p[j+1],ratio*layout.segment.lengthMeters);
      a=b;
    }
  }
  for(const d of layout.decks){
    const c=(s,v)=>[d.x+s*d.tx-v*d.tz,d.y,d.z+s*d.tz+v*d.tx];
    const a=c(-d.deckLengthMeters/2,-d.deckWidthMeters/2),b=c(-d.deckLengthMeters/2,d.deckWidthMeters/2);
    const e=c(d.deckLengthMeters/2,-d.deckWidthMeters/2),f=c(d.deckLengthMeters/2,d.deckWidthMeters/2);
    addGeo(id,a,b,e);addGeo(id,b,f,e);
  }
}
console.log('physical triangles',triangleCount,'cells',hash.size);
const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
const refPairs=new Map(), samples=new Map();
const lanes=[0,-1.75,1.75,-3.15,3.15], STEP=1, EPS=.00001;
for(const [id,layout] of layouts){
  if(layout.segment.logicalOnly)continue;
  const {segment}=layout, center={};
  let sampled=0;
  for(let m=0;m<segment.lengthMeters+.01;m+=STEP){
    // Ignore unsupported procedural dunes here. At the two exact sandy
    // plateau intervals the underlying seabed is irrelevant; all tires
    // contact the authored ramp's triangles, as shown by WebGL elevation.
    if(layout.kind==='sand'&&m>5&&m<segment.lengthMeters-26)continue;
    const ratio=Math.min(1,m/segment.lengthMeters);
    for(const lane of lanes){
      if(['trail','sand'].includes(layout.kind)&&Math.abs(lane)>1.75) continue;
      if(!surface.sample({id,ratio,direction:1},lane,center))continue;
      sampled++;
      const bucket=hash.get(key(Math.floor(center.x/cell),Math.floor(center.z/cell)))??[];
      const seen=new Map();
      for(const t of bucket) {
        if(id===t.id||center.x<t.minX-EPS||center.x>t.maxX+EPS||center.z<t.minZ-EPS||center.z>t.maxZ+EPS) continue;
        const y=triangleHeightAt(t.a,t.b,t.c,center.x,center.z),delta=y-center.y;
        // Include the rider's head and bars, not only the wheel contact plane.
        if(!Number.isFinite(y)||delta<.1||delta>2.8)continue;
        if(delta>=(seen.get(t.id)?.delta??-Infinity))seen.set(t.id,{delta,otherM:t.station,otherY:y});
      }
      for(const [foreign,{delta,otherM,otherY}] of seen){
        const other=graphById.get(foreign);
        const common=[segment.from,segment.to].filter(n=>other.from===n||other.to===n);
        const nearJoint=common.some(n=>Math.hypot(center.x-nodes.get(n).x,center.z-nodes.get(n).y)<18);
        if(nearJoint&&delta<.24)continue;
        const list=refPairs.get(id+':'+foreign)??[];
        list.push({m,lane,x:center.x,y:center.y,z:center.z,delta,otherM,otherY,join:nearJoint});
        refPairs.set(id+':'+foreign,list);
      }
    }
  }
  samples.set(id,sampled);
}
console.log('contacts', [...samples.values()].reduce((a,b)=>a+b,0));
const groups=[];
for(const [key,all] of refPairs){
  let group=[];
  function save(){
    if(!group.length)return;
    const max=group.reduce((a,b)=>a.delta>=b.delta?a:b), mid=group.reduce((a,b)=>Math.abs(a.lane)<=Math.abs(b.lane)?a:b);
    const minM=group[0].m,maxM=group.at(-1).m, lanes=[...new Set(group.map(x=>x.lane))];
    groups.push({pair:key,minM,maxM,n:group.length,lanes,max,mid});
    group=[];
  }
  for(const s of all){
    if(group.length&&s.m-group.at(-1).m>6)save();
    group.push(s);
  }save();
}
const ordered=groups.sort((a,b)=>(b.lanes.includes(0)-a.lanes.includes(0))||b.max.delta-a.max.delta);
for(const c of ordered)console.log(JSON.stringify(c));
console.log('foreign pavement clusters',ordered.length);
if(process.argv.includes('--assert')&&ordered.length)process.exitCode=1;
