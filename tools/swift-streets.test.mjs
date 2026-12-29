import test from 'node:test';
import assert from 'node:assert/strict';
import {isSwiftRoute,swiftRaceDefault,swiftStreetSection,swiftStreetBranches,swiftWalkOpen,swiftPedestrianHeight,planSwiftDistrict,createSwiftJunctionWalkGuard} from '../assets/swift-street-layout.mjs';
import {WORLD_CIRCUITS,resolveWorldRaceConfig} from '../assets/world-circuits.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels,pointOnStreetFan,createJunctionDeckClipper} from '../assets/world-junctions.js';
import {WORLD_ROAD_LIFT,createWorldRoadLayout} from '../assets/ride-surface.js';

test('all Swift rounds and combinations default to peloton, with explicit choices respected',()=>{
 const routes=WORLD_CIRCUITS.filter(r=>isSwiftRoute(r.id));
 assert.equal(routes.length,20);
 for(const circuit of routes){
  const config=opts=>resolveWorldRaceConfig({graph:WORLD_MAP_GRAPH,circuit,...opts});
  assert.equal(swiftRaceDefault(circuit.id),true,circuit.id);
  assert.equal(config({}).enabled,true,circuit.id);
  assert.equal(config({storedRace:{enabled:false}}).enabled,false,circuit.id);
  assert.equal(config({params:new URLSearchParams('race=0'),storedRace:{enabled:true}}).enabled,false);
  assert.equal(config({params:new URLSearchParams('race=1'),storedRace:{enabled:false}}).enabled,true);
 }
 assert.equal(swiftRaceDefault('some-other-circuit'),false);
});

test('pavements vary by block, open at side streets and place feet on the rendered surface',()=>{
 const id='scenicloop-crown-test',widths=new Set();
 for(let block=1;block<15;block++)for(const side of [-1,1]){
  const m=block*240+100,s=swiftStreetSection(id,m,side);widths.add(s.width);
  const [branch]=swiftStreetBranches(id,block,side);
  assert.equal(swiftWalkOpen(id,branch,side,5000),false);
  assert.equal(swiftWalkOpen(id,branch,side,100),true);
  const road={id,scenicArea:'crown',segmentProgressMeters:m,segmentLengthMeters:5000,y:12};
  assert.equal(swiftPedestrianHeight(road,side,s.inner+s.width/2),12.16);
  assert.equal(swiftPedestrianHeight(road,side,s.outer+1),null);
 }
 assert(widths.size>=4);
});

function district(area){
 const length=9000,edge={id:'scenicloop-'+area+'-test',scenicArea:area,lengthMeters:length};
 const surface=({ratio})=>({x:ratio*length,z:0,y:0,tx:1,tz:0});
 const ground=()=>0,near=(x,z,r)=>Math.abs(z)<r;
 return {edge,surface,ground,near};
}
test('urban districts contain varied front and rear parcels and connected side streets',()=>{
 for(const area of ['crown','neon']){
  const input=district(area),plan=planSwiftDistrict(input);
  assert.deepEqual(plan,planSwiftDistrict(input));
  assert(plan.streets.length>15,area);
  assert(plan.buildings.some(b=>b.key.includes(':back')),area);
  assert(plan.buildings.some(b=>b.key.includes(':side')),area);
  assert(new Set(plan.buildings.map(b=>b.kind)).size>=4,area);
  assert(plan.plants.length>15,area);
  assert(plan.fields.length>0&&plan.streams.length>0,area+' green belt');
  if(area==='crown')assert(plan.animals.length>0,'Crown pasture');
  assert(plan.buildings.every(b=>!input.near(b.x,b.z,5.5)));
  assert(plan.streets.every(s=>s.points.every(p=>Number.isFinite(p.y))));
 }
});
test('rural districts add fields, streams and animal groups without placing them on roads',()=>{
 for(const area of ['snowridge','redstone','sakura','azure']){
  const input=district(area),plan=planSwiftDistrict(input);
  assert(plan.fields.length>0,area);assert(plan.streams.length>0,area);assert(plan.animals.length>0,area);
  assert(plan.animals.every(p=>!input.near(p.x,p.z,9)),area);
  assert(plan.streams.every(s=>s.points.every(p=>!input.near(p.x,p.z,9))),area);
 }
});

test('Swift junctions share one level pavement on every connected arm',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
 const height=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);};
 const hubs=connectStreetFanLevels(graph,height);
 for(const area of ['snowridge','mirage','redstone','neon','crown','sakura','azure','arches'])for(let n=0;n<4;n++){
  const id='scenicloop-'+area+'-n'+n,hub=hubs.get(id);
  assert(hub,id);assert(pointOnStreetFan(hub,hub.x,hub.z),id);
  for(const segment of graph.segments.filter(s=>s.from===id||s.to===id)){
   const m=segment.from===id?0:segment.lengthMeters;
   assert(Math.abs(segment.surfaceElevation(m)+WORLD_ROAD_LIFT-hub.y)<1e-4,segment.id);
  }
  const clip=createJunctionDeckClipper(hub);
  const tri=[[hub.x-.2,hub.y,hub.z-.2],[hub.x+.2,hub.y,hub.z-.2],[hub.x,hub.y,hub.z+.2]];
  assert.equal(clip.clip(tri).length,0,id);
 }
});

test('urban sidewalks leave room for every connected carriageway',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
 const height=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);};
 connectStreetFanLevels(graph,height);
 const edges=graph.segments.filter(e=>e.scenicArea||e.id.startsWith('sceniclink-'));
 const layouts=new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,height)]));
 const surface=({id,ratio})=>{
  const l=layouts.get(id);if(!l)return null;
  const row=l.row(ratio),a=l.xyAt(Math.max(0,ratio-.00005)),b=l.xyAt(Math.min(1,ratio+.00005));
  const n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
  return {x:(row.a[0]+row.b[0])/2,z:(row.a[2]+row.b[2])/2,y:(row.a[1]+row.b[1])/2,tx:(b[0]-a[0])/n,tz:(b[1]-a[1])/n};
 };
 const open=createSwiftJunctionWalkGuard(graph,surface);
 let blocked=0,clear=0;
 for(const e of edges.filter(e=>['crown','neon'].includes(e.scenicArea))){
  for(const end of [0,1]){
   const node=end?e.to:e.from,others=edges.filter(b=>b!==e&&(b.from===node||b.to===node));
   const samples=others.flatMap(b=>Array.from({length:83},(_,i)=>surface({id:b.id,ratio:b.from===node?Math.min(1,i*2/b.lengthMeters):Math.max(0,1-i*2/b.lengthMeters)})));
   for(let d=26;d<=150;d+=2)for(const side of [-1,1]){
    const m=end?e.lengthMeters-d:d;
    if(!open(e.id,m,side)){blocked++;continue;}
    clear++;
    const p=surface({id:e.id,ratio:m/e.lengthMeters}),s=swiftStreetSection(e.id,m,side);
    for(let k=0;k<=4;k++){
     const lane=side*(s.inner+s.width*k/4),x=p.x-p.tz*lane,z=p.z+p.tx*lane;
     assert(!samples.some(q=>q&&Math.abs(q.y-p.y)<.8&&Math.hypot(q.x-x,q.z-z)<3.5),e.id+':'+m+':'+side);
    }
   }
  }
 }
 assert(blocked>0&&clear>0,'junctions must retain safe pavement');
});
