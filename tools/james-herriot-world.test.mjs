import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {HERRIOT_NODES,HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {herriotRelief,shapeHerriotRegion,HERRIOT_BOUNDS,HERRIOT_OFFSET_X,herriotRoadSupportSamples} from '../assets/james-herriot-terrain.mjs';
import {makeRoadSamples} from '../assets/world-roadbed.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {roadDressing} from '../assets/world-road-materials.js';
import {herriotCrossingFrames,beckSection,shapeBeckHeight,herriotWaterProtection,herriotTerrainRegions,buildHerriotWaterTerrain,mountHerriotCrossings} from '../assets/james-herriot-water.mjs';
import {estimateRideEta} from '../assets/route-eta.mjs';
import {classifyWorldRouteSurface} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes,filterLibraryRoutes,ROUTE_COLLECTIONS} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
const geometry=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const byId=new Map(geometry.segments.map(e=>[e.id,e]));

test('coarse-cell overlap preserves both a beck and a neighbouring foundation',()=>{
 const frame={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
 const pad={anchor:'test',group:'test',x:30,z:0,y:110,yaw:0,width:8,depth:8,feather:2};
 const regions=herriotTerrainRegions([frame],[pad],{x0:-200,z0:-200,step:40,nx:10,nz:10});
 assert.equal(regions.length,1);assert.deepEqual(regions[0].frames,[frame]);assert.deepEqual(regions[0].pads,[pad]);
});

test('Herriot earthworks retain whole nearby segments and leave other itineraries unchanged',()=>{
 const samples=[{segmentId:'near',x:-16000,z:-14000},{segmentId:'near',x:0,z:0},
  {segmentId:'far',x:100000,z:100000},{segmentId:'herriot-dales-road',x:-15000,z:-14000},
  {segmentId:'connected',x:90000,z:90000}];
 assert.equal(herriotRoadSupportSamples(samples,{legs:[{edgeId:'other'}]}),samples);
 assert.equal(herriotRoadSupportSamples(samples,null),samples);
 assert.deepEqual(herriotRoadSupportSamples(samples,{legs:[{edgeId:'herriot-dales-road'}]}),[samples[0],samples[1],samples[3]]);
 assert.deepEqual(herriotRoadSupportSamples(samples,{legs:[{edgeId:'herriot-dales-road'},{edgeId:'connected'}]}),[samples[0],samples[1],samples[3],samples[4]]);
});
test('Herriot terrain is bounded, continuous and has a valley and uplands',()=>{
 const b=HERRIOT_BOUNDS;
 assert.equal(shapeHerriotRegion(b.minX,-14300,45),45);
 assert.ok(Math.abs(shapeHerriotRegion(b.minX+1,-14300,45)-45)<.01);
 assert.ok(herriotRelief(-14300+HERRIOT_OFFSET_X,-13700)>herriotRelief(-14300+HERRIOT_OFFSET_X,-14300)+25);
});
test('every edge joins its physical nodes and has a finite, continuous elevation profile',()=>{
 const nodes=new Map(geometry.nodes.map(n=>[n.id,n]));
 for(const source of HERRIOT_EDGES){
  const e=byId.get(source.id),a=nodes.get(e.from),b=nodes.get(e.to);
  assert.ok(Math.hypot(e.mapPoints[0][0]-a.x,e.mapPoints[0][1]-a.y)<.01,e.id);
  assert.ok(Math.hypot(e.mapPoints.at(-1)[0]-b.x,e.mapPoints.at(-1)[1]-b.y)<.01,e.id);
  assert.ok(Math.abs(e.elevationProfile[0][1]-a.elevationMeters)<.001,e.id);
  assert.ok(Math.abs(e.elevationProfile.at(-1)[1]-b.elevationMeters)<.001,e.id);
  assert.ok(Math.abs(routePolylineLength(e.mapPoints)-e.lengthMeters)/e.lengthMeters<.015,e.id);
  assert.ok(e.mapPoints.every(p=>p.every(Number.isFinite)),e.id);
 }
 assert.equal(HERRIOT_NODES.length,10);
});
test('all circuits compile, including reverse and repeated physical edges',()=>{
 for(const spec of HERRIOT_CIRCUITS){
  assert.ok(WORLD_CIRCUITS.some(c=>c.id===spec.id));
  const r=compileWorldCircuit(geometry,spec);
  assert.ok(r.closed&&r.distanceMeters>1000&&r.ascentMeters>0,spec.id);
 }
});

test('Herriot routes appear in the country and collection filters',()=>{
 const rows=worldLibraryRoutes({graph:geometry,definitions:HERRIOT_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 assert.equal(rows.length,HERRIOT_CIRCUITS.length);
 const collection=ROUTE_COLLECTIONS.find(c=>c.id==='herriot-country');
 assert.ok(rows.every(r=>collection.matches(r)&&r.region.startsWith('Yorkshire')&&r.countryCodes.includes('GB')));
 assert.equal(filterLibraryRoutes(rows,{country:'GB',collection:'herriot-country'}).length,rows.length);
});

test('reversed circuits and repeated laps return to the same physical road',()=>{
 for(const spec of HERRIOT_CIRCUITS.filter(c=>!c.id.endsWith('-reverse'))){
  const forward=compileWorldCircuit(geometry,spec),reverse=compileWorldCircuit(geometry,HERRIOT_CIRCUITS.find(c=>c.id===spec.id+'-reverse'));
  const a=createWorldRouteRuntime({graph:geometry,startNodeId:spec.start,itinerary:forward.legs});
  const b=createWorldRouteRuntime({graph:geometry,startNodeId:spec.start,itinerary:reverse.legs});
  const point=a.sampleAt(30);a.advance(forward.distanceMeters+30);
  const lap=a.getState().position,back=b.sampleAt(reverse.distanceMeters-30);
  for(const p of [lap,back])assert.ok(Math.hypot(p.x-point.x,p.y-point.y,p.z-point.z)<.02,spec.id);
 }
});
test('world runtime accepts the connected network',()=>{
 const runtime=createWorldRouteRuntime({graph:geometry,startNodeId:'herriot-darrowby'});
 assert.ok(runtime.sampleAt(100));
 runtime.advance(10000);
 assert.ok(runtime.getState().position);
});
test('designed grades stay within the intended limits',()=>{
 for(const e of HERRIOT_EDGES){
  const p=e.elevationProfile;
  for(let i=1;i<p.length;i++){
   const grade=Math.abs(p[i][1]-p[i-1][1])/(p[i][0]-p[i-1][0]);
   assert.ok(grade<=(e.id==='herriot-park-rash-road'?.180001:.150001),e.id+': '+grade);
  }
 }
});
test('named passes stand above their adjacent valley junctions',()=>{
 const h=id=>HERRIOT_NODES.find(n=>n.id==='herriot-'+id).elevationMeters;
 for(const [pass,approaches] of [
  ['buttertubs',['muker','hawes']],['tan-hill',['muker','reeth']],
  ['fleet-moss',['hawes','buckden']],['park-rash',['buckden','darrowby']]
 ])for(const valley of approaches)assert.ok(h(pass)>h(valley),pass+' / '+valley);
});
test('new physical road axes have no unplanned crossings',()=>{
 const roads=geometry.segments.filter(e=>e.id.startsWith('herriot-'));
 const grid=new Map(),cell=50,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
 for(const e of roads)for(let i=1;i<e.mapPoints.length;i++){
  const a=e.mapPoints[i-1],b=e.mapPoints[i],k=key((a[0]+b[0])/2,(a[1]+b[1])/2);
  if(!grid.has(k))grid.set(k,[]);grid.get(k).push({e,a,b,i});
 }
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(const e of geometry.segments)for(let i=1;i<e.mapPoints.length;i++){
  const a=e.mapPoints[i-1],b=e.mapPoints[i],gx=Math.floor((a[0]+b[0])/2/cell),gz=Math.floor((a[1]+b[1])/2/cell);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const t of grid.get((gx+dx)+','+(gz+dz))||[]){
   if(t.e.id===e.id&&Math.abs(t.i-i)<10)continue;
   assert.ok(!(cross(a,b,t.a)*cross(a,b,t.b)<0&&cross(t.a,t.b,a)*cross(t.a,t.b,b)<0),e.id+' crosses '+t.e.id);
  }
 }
});

const profileSamplers=new Map();
const heightAt=(profile,m)=>{if(!profileSamplers.has(profile))profileSamplers.set(profile,createElevationProfileSampler(profile));return profileSamplers.get(profile)(m);};
const samples=makeRoadSamples(geometry.segments.filter(e=>e.id.startsWith('herriot-')),heightAt);
const crossings=herriotCrossingFrames(samples);

test('road widths and finishes reach the physical layout, terrain and riding surface',()=>{
 const gravel=byId.get('herriot-moor-return'),paved=byId.get('herriot-swaledale');
 assert.equal(gravel.surfaceKind,'limestone-gravel');assert.equal(roadDressing(gravel),1);
 assert.equal(paved.surfaceKind,'asphalt');assert.equal(roadDressing(paved),3);
 for(const edge of [gravel,paved]){
  const layout=createWorldRoadLayout(edge,heightAt);
  assert.equal(layout.width,edge.roadWidthMeters);
  assert.ok(samples.filter(s=>s.segmentId===edge.id).every(s=>s.roadWidthMeters===layout.width));
 }
 const runtime=createWorldRouteRuntime({graph:geometry,startNodeId:'herriot-tan-hill',
   itinerary:[{edgeId:'herriot-moor-return',fromNodeId:'herriot-tan-hill'},
    {edgeId:'herriot-moor-return',fromNodeId:'herriot-reeth'}]});
 assert.equal(runtime.sampleAt(100).surfaceKind,'limestone-gravel');
 const profile=[[0,0],[1000,0]];
 assert.ok(estimateRideEta({profile,distanceMeters:1000,surface:'limestone-gravel'}).estimatedSeconds>
   estimateRideEta({profile,distanceMeters:1000,surface:'asphalt'}).estimatedSeconds);
 const circuit=id=>compileWorldCircuit(geometry,HERRIOT_CIRCUITS.find(c=>c.id===id));
 assert.equal(classifyWorldRouteSurface(circuit('herriot-swaledale'),geometry),'mixed');
 assert.equal(classifyWorldRouteSurface(circuit('herriot-tan-hill'),geometry),'mixed');
});

test('all designed bends have a rideable radius at three metre sampling',()=>{
 for(const edge of HERRIOT_EDGES){
  const points=byId.get(edge.id).mapPoints;
  for(let i=1;i<points.length-1;i++){
   const [a,b,c]=[points[i-1],points[i],points[i+1]],ab=Math.hypot(b[0]-a[0],b[1]-a[1]),
    bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ac=Math.hypot(c[0]-a[0],c[1]-a[1]);
   const twiceArea=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
   if(twiceArea>1e-8)assert.ok(ab*bc*ac/(2*twiceArea)>=15,edge.id+' bend '+i);
  }
 }
});

test('beck channels have clear water, banks, protected bridge approaches and no nearby road crossing',()=>{
 assert.equal(crossings.length,2);
 for(const f of crossings){
  const world=(u,v)=>[f.x+f.tx*u+f.nx*v,f.z+f.tz*u+f.nz*v];
  const water=beckSection(f,0);
  assert.ok(shapeBeckHeight(f,...world(0,0),f.y-.5)<water.waterY-.7);
  assert.ok(Math.abs(shapeBeckHeight(f,...world(water.width,0),f.y-.5)-water.waterY)<1e-7);
  assert.equal(shapeBeckHeight(f,...world(8,0),f.y-.5),f.y-.5);
  assert.equal(herriotWaterProtection(crossings,f.x,f.z),1);
  assert.equal(shapeBeckHeight(f,...world(0,90),42),42);
  for(const s of samples){
   if(s.segmentId===f.segmentId)continue;
   const dx=s.x-f.x,dz=s.z-f.z,u=dx*f.tx+dz*f.tz,v=dx*f.nx+dz*f.nz;
   assert.ok(Math.abs(u)>16||Math.abs(v)>86,'other road in '+f.id);
  }
 }
});

test('fine beck terrain joins the coarse mesh and bridge geometry is finite',()=>{
 const grid={x0:-240,z0:-240,step:40,nx:12,nz:12},n=13*13,coarse=new THREE.BufferGeometry();
 coarse.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
 coarse.setAttribute('aMix',new THREE.BufferAttribute(new Float32Array(n*2),2));
 coarse.setAttribute('aShade',new THREE.BufferAttribute(new Float32Array(n).fill(1),1));
 const f={id:'test',segmentId:'test',x:0,z:0,y:100,tx:1,tz:0,nx:0,nz:1,roadWidth:5.5,
   grade:.03,gradient:.02,deckLengthMeters:15};
 const terrain=buildHerriotWaterTerrain({THREE,frames:[f],coarseGrid:grid,coarseHeightAt:()=>99.5,coarseGeometry:coarse});
 assert.equal(terrain.audit.patches,1);assert.ok(terrain.heightAt(0,0)<97);
 assert.equal(terrain.heightAt(-240,0),null);
 const scene=new THREE.Scene();terrain.mount(scene,new THREE.MeshBasicMaterial());mountHerriotCrossings(THREE,scene,[f]);
 const positions=scene.children[0].geometry.attributes.position;
 for(const i of [0,positions.count-1])assert.equal(terrain.heightAt(positions.getX(i),positions.getZ(i)),99.5);
 scene.traverse(object=>{if(object.geometry){const p=object.geometry.attributes.position;assert.ok(p&&p.array.every(Number.isFinite));}});
 assert.ok(scene.children.length>=2);
});
