import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCENIC_LOOPS,SCENIC_LOOP_GRAPH,scenicLoopPoint,scenicTerrainHeight,scenicWaterAreas} from '../assets/scenic-loop-world.mjs';
import {WORLD_MAP_GRAPH,renderWorldAtlas} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {isSwiftUrban,planSwiftDistrict,SWIFT_FOOTPRINTS} from '../assets/swift-street-layout.mjs';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {planScenicPlacements,patchScenicLoopTerrain} from '../assets/scenic-loop-scenery.mjs';
import {worldRouteCountries} from '../assets/route-countries.mjs';
import {WORLD_ATLAS_OVERVIEW,worldAtlasRouteView,panWorldAtlas} from '../assets/world-atlas-picker.js';

const sceneIds=new Set(SCENIC_LOOP_GRAPH.segments.map(e=>e.id));
const geometry=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const byId=new Map(geometry.segments.map(e=>[e.id,e]));
test('eight independent, country-tagged loops are 20–40 km and connected',()=>{
 assert.equal(SCENIC_LOOPS.length,8);
 for(const s of SCENIC_LOOPS){
  const circuit=WORLD_CIRCUITS.find(c=>c.id==='scenicloop-'+s.id);
  const c=compileWorldCircuit(WORLD_MAP_GRAPH,circuit,{includeProfileLegs:true});
  assert(c.closed);assert(c.distanceMeters>=20000&&c.distanceMeters<=40000,circuit.id);
  assert.deepEqual(worldRouteCountries(c.profileLegs),[{snowridge:'CH',mirage:'US',redstone:'US',neon:'JP',crown:'GB',sakura:'JP',azure:'ID',arches:'US'}[s.id]]);
  assert.equal(c.legs.length,4);
 }
 for(const circuit of SCENIC_LOOP_GRAPH.circuits){
  const c=compileWorldCircuit(WORLD_MAP_GRAPH,circuit);
  assert(c.closed&&c.distanceMeters>=20000&&c.distanceMeters<=(circuit.extended?60000:40000),circuit.id);
 }
});
test('authored geometry has continuous endpoints, smooth bends and realistic grades',()=>{
 const nodes=new Map(geometry.nodes.map(n=>[n.id,n]));
 for(const id of sceneIds){
  const e=byId.get(id),a=nodes.get(e.from),b=nodes.get(e.to),p=e.mapPoints;
  assert(Math.hypot(p[0][0]-a.x,p[0][1]-a.y)<.01,id);
  assert(Math.hypot(p.at(-1)[0]-b.x,p.at(-1)[1]-b.y)<.01,id);
  assert(Math.abs(routePolylineLength(p)-e.lengthMeters)<10,id+' physical distance');
  for(let i=12;i<p.length-12;i+=12){
   const a=p[i-12],b=p[i],c=p[i+12],u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]];
   const turn=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]));
   assert(turn<.85,id+' sharp turn '+turn);
  }
  for(let i=1;i<e.elevationProfile.length;i++){
   const [m,h]=e.elevationProfile[i-1],[n,k]=e.elevationProfile[i];
   assert(Math.abs(k-h)/(n-m)<.18,id+' excessive grade');
  }
 }
});
test('all new circuits run through their real junctions and repeat cleanly',()=>{
 for(const def of SCENIC_LOOP_GRAPH.circuits){
  const c=compileWorldCircuit(geometry,def);
  const rt=createWorldRouteRuntime({graph:geometry,startNodeId:c.start,itinerary:c.legs});
  const a=rt.sampleAt(0),b=rt.sampleAt(c.distanceMeters);
  assert(Math.hypot(a.x-b.x,a.z-b.z)<.1,def.id+' seam');
 }
});
test('water and bridge levels, atlas focus and terrain shader are available',()=>{
 assert.equal(scenicWaterAreas().length,2);
 for(const e of geometry.segments.filter(e=>e.scenicBridge)){
  assert(e.elevationProfile.every(([,h])=>h>1),e.id);
 }
 const edge=SCENIC_LOOP_GRAPH.segments.find(e=>e.id==='scenicloop-snowridge-3');
 const view=worldAtlasRouteView(WORLD_MAP_GRAPH,[edge.id]);
 assert(view[1]<0&&view[1]>=WORLD_ATLAS_OVERVIEW[1]);
 assert.equal(panWorldAtlas(view,0,-1e9)[1],WORLD_ATLAS_OVERVIEW[1]);
 assert(renderWorldAtlas().includes('Snowridge Village'));
 const shader={fragmentShader:'void main(){ diffuseColor.rgb = mix(diffuseColor.rgb, uHazeCol, .1); }'};
 patchScenicLoopTerrain(shader);assert(shader.fragmentShader.includes('vTerrainWorld.xz'));
});
test('each landscape has grounded landmark placements clear of its road',()=>{
 for(const s of SCENIC_LOOPS){
  const ground=(x,z)=>scenicTerrainHeight(x,z,80);
  const near=(x,z,r=100)=>{let d=Infinity;for(let i=0;i<720;i++){
   const p=scenicLoopPoint(s,i*Math.PI*2/720);d=Math.min(d,Math.hypot(x-p[0],z-p[1]));
  }return d<r?{d}:null;};
  const placements=planScenicPlacements(s,ground,near);
  assert(placements.some(p=>p.hero),s.id+' landmark');
  if(isSwiftUrban(s.id))assert(placements.length===1&&placements[0].hero,s.id+' landmark owner only');
  else assert(placements.length>15,s.id+' scenery');
  assert(placements.every(p=>Number.isFinite(p.y)),s.id);
 }
});

test('urban scenery ownership: actual Neon and Crown districts populate streamed road chunks without duplicate or overlapping parcels',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),height=(profile,m)=>{if(!cache.has(profile))cache.set(profile,createElevationProfileSampler(profile));return cache.get(profile)(m);};connectStreetFanLevels(graph,height);
 const edges=graph.segments.filter(e=>isSwiftUrban(e.scenicArea)||e.id.startsWith('sceniclink-')),layouts=new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,height)]));
 const surface=({id,ratio})=>{const l=layouts.get(id),row=l.row(ratio),a=l.xyAt(Math.max(0,ratio-.00005)),b=l.xyAt(Math.min(1,ratio+.00005)),n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return {x:(row.a[0]+row.b[0])/2,z:(row.a[2]+row.b[2])/2,y:(row.a[1]+row.b[1])/2,tx:(b[0]-a[0])/n,tz:(b[1]-a[1])/n};};
 const points=[];for(const e of edges)for(let m=0;m<e.lengthMeters+4;m+=4)points.push({...surface({id:e.id,ratio:Math.min(1,m/e.lengthMeters)}),kind:e.kind,segmentId:e.id,segmentProgressMeters:Math.min(m,e.lengthMeters)});
 const near=makeRoadIndex(points).nearest,ground=(x,z)=>scenicTerrainHeight(x,z,80),waterAreas=scenicWaterAreas(),water=(x,z)=>waterAreas.some(w=>((x-w.x)/w.rx)**2+((z-w.z)/w.rz)**2<1.05&&ground(x,z)<w.level+.2);
 const axes=p=>[[Math.cos(p.yaw),-Math.sin(p.yaw)],[Math.sin(p.yaw),Math.cos(p.yaw)]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],extents=p=>SWIFT_FOOTPRINTS[p.kind].map(x=>x*p.scale),overlap=(a,b)=>{const [w,h]=extents(a),[u,v]=extents(b),[ax,az]=axes(a),[bx,bz]=axes(b),d=[b.x-a.x,b.z-a.z];return Math.min(...[ax,az,bx,bz].map(n=>w*Math.abs(dot(n,ax))+h*Math.abs(dot(n,az))+u*Math.abs(dot(n,bx))+v*Math.abs(dot(n,bz))-Math.abs(dot(n,d))));};
 for(const area of ['neon','crown']){const s=SCENIC_LOOPS.find(s=>s.id===area),heroes=planScenicPlacements(s,ground,near),buildings=[],keys=new Set(),chunks=[];let plants=0,streets=0;assert.equal(heroes.length,1,area+' landmark owner');assert(heroes[0].hero);
  for(const edge of edges.filter(e=>e.scenicArea===area&&!e.scenicBridge&&!e.scenicOverpass))for(let from=0;from<edge.lengthMeters;from+=480){const to=Math.min(edge.lengthMeters,from+480),p=surface({id:edge.id,ratio:(from+to)/2/edge.lengthMeters}),plan=planSwiftDistrict({edge,surface,ground,near,water,avoid:heroes.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<450),from,to});chunks.push(plan.buildings.length);buildings.push(...plan.buildings);plants+=plan.plants.length;streets+=plan.streets.length;}
  // Require a populated, varied urban district rather than the old planner's
  // unrelated count. Check actual production 480m chunk boundaries as well.
  assert(chunks.length>0&&chunks.filter(n=>n>0).length>=chunks.length*.9,area+' streamed coverage');assert(new Set(buildings.map(b=>b.kind)).size>=4,area+' parcel variety');assert(buildings.some(b=>b.key.includes(':back'))&&buildings.some(b=>b.key.includes(':side')),area+' depth');assert(plants>0&&streets>0,area+' living streets');
  for(let i=0;i<buildings.length;i++){const a=buildings[i];assert(!keys.has(a.key),a.key+' duplicate');keys.add(a.key);assert(Number.isFinite(a.y));const [w,h]=extents(a),co=Math.cos(a.yaw),si=Math.sin(a.yaw);for(const u of [-w,0,w])for(const v of [-h,0,h])assert(!near(a.x+co*u+si*v,a.z-si*u+co*v,3.5),a.key+' road clearance');for(let j=0;j<i;j++){const b=buildings[j];if(Math.hypot(a.x-b.x,a.z-b.z)>a.radius+b.radius)continue;assert(overlap(a,b)<=.05,a.key+' overlaps '+b.key);}}
 }
});

// The new district is attached at one junction and cannot create a path between
// two existing named mountains. Searching its internal cycles would be exponential.
test('scenic loops leave named mountain discovery unchanged',async()=>{
 const {worldMountainTrials}=await import('../assets/world-mountain-catalogue.mjs');
 const base={...WORLD_MAP_GRAPH,segments:WORLD_MAP_GRAPH.segments.filter(e=>!e.scenicLoop)};
 const actual=worldMountainTrials(WORLD_MAP_GRAPH,WORLD_CIRCUITS);
 const expected=worldMountainTrials(base,WORLD_CIRCUITS);
 assert.deepEqual(actual.map(t=>[t.id,t.edges]),expected.map(t=>[t.id,t.edges]));
});

test('landscape profiles have distinct, meaningful climbing demands',()=>{
 const ascent=id=>compileWorldCircuit(WORLD_MAP_GRAPH,WORLD_CIRCUITS.find(c=>c.id==='scenicloop-'+id)).ascentMeters;
 assert(ascent('snowridge')>450);
 assert(ascent('redstone')>220&&ascent('sakura')>130);
 assert(ascent('neon')<60&&ascent('crown')<60);
 assert(ascent('snowridge')>ascent('redstone')&&ascent('redstone')>ascent('sakura'));
});

test('original landmark assets are valid binary glTF files',()=>{
 for(const id of ['snowridge','mirage','redstone','neon','crown','sakura','azure','arches','pine','leaf','cherry','palm','rock','cityblock','cityfront','stonefront','cactus','stoneblock','village','basalt','sandrock','torii']){
  const data=readFileSync(new URL('../assets/scenic-loops/'+id+'.glb',import.meta.url));
  assert.equal(data.toString('ascii',0,4),'glTF',id);
  assert.equal(data.readUInt32LE(4),2,id);
  assert.equal(data.readUInt32LE(8),data.length,id);
 }
});
