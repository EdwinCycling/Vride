import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH as graph} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit,isWorldRoadCircuit} from '../assets/world-circuits.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {FLANDERS_NETWORK_CIRCUITS} from '../assets/flanders-network.mjs';
import {flandersSurface,flandersRoadWidth} from '../assets/flanders-climbs.mjs';
import {roadDressing,roadDressingAttribute} from '../assets/world-road-materials.js';
import {worldMountainTrials,withWorldMountainSlice} from '../assets/world-mountain-catalogue.mjs';
import {worldLibraryRoutes,routeCollectionRows,filterLibraryRoutes} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {routeCountries} from '../assets/route-countries.mjs';
const geometry=buildWorldRouteGeometry(graph);
const network=geometry.segments.filter(e=>e.flandersNetwork);
const climbs=network.filter(e=>e.climb);
const expected=['Molenberg','Taaienberg','Koppenberg','Berendries','Valkenberg','Steenbeekdries','Berg Ten Houte','Kanarieberg','Kruisberg / Hotond'];
test('designed physical hills and connected forward/reverse circuits',()=>{
 assert.deepEqual(climbs.map(e=>e.climb.name).sort(),[...expected].sort());
 assert.equal(FLANDERS_NETWORK_CIRCUITS.length,18);
 for(const route of FLANDERS_NETWORK_CIRCUITS){
  const c=compileWorldCircuit(graph,route),other=FLANDERS_NETWORK_CIRCUITS.find(r=>r.id===(
   route.id.endsWith('-reverse')?route.id.slice(0,-8):route.id+'-reverse'));
  assert.ok(c.closed&&c.distanceMeters>5000&&c.ascentMeters>100,route.id);
  assert.ok(isWorldRoadCircuit(graph,route));
  assert.ok(other);
  assert.deepEqual(other.edges,[...route.edges].reverse().map(t=>t.startsWith('-')?t.slice(1):'-'+t));
  assert.deepEqual(routeCountries(route),['BE']);
 }
 for(const edge of network){
  const a=geometry.nodes.find(n=>n.id===edge.from),b=geometry.nodes.find(n=>n.id===edge.to);
  assert.ok(Math.hypot(edge.mapPoints[0][0]-a.x,edge.mapPoints[0][1]-a.y)<.001,edge.id);
  assert.ok(Math.hypot(edge.mapPoints.at(-1)[0]-b.x,edge.mapPoints.at(-1)[1]-b.y)<.001,edge.id);
  assert.equal(edge.elevationProfile[0][1],a.elevationMeters);
  assert.equal(edge.elevationProfile.at(-1)[1],b.elevationMeters);
  if(edge.climb)assert.ok(b.elevationMeters>a.elevationMeters);
 }
});
test('nonadjacent designed roads do not cross or occupy the same surface',()=>{
 for(let i=0;i<network.length;i++)for(let j=i+1;j<network.length;j++){
  const a=network[i],b=network[j];
  if([a.from,a.to].some(n=>n===b.from||n===b.to))continue;
  let min=Infinity;
  for(let u=0;u<a.mapPoints.length;u+=4)for(let v=0;v<b.mapPoints.length;v+=4){
   const p=a.mapPoints[u],q=b.mapPoints[v];min=Math.min(min,Math.hypot(p[0]-q[0],p[1]-q[1]));
  }
  assert.ok(min>12,a.id+' / '+b.id+' '+min);
 }
});

test('free riding can choose an erfweg and return along the same physical road',()=>{
 const ride=createWorldRouteRuntime({graph:geometry,startNodeId:'flanders-net-s3'});
 const berendries=network.find(e=>e.id==='flanders-net-berendries');
 const link=network.find(e=>e.id==='flanders-net-link-3');
 ride.advance(berendries.lengthMeters+link.lengthMeters-10);
 const junction=ride.getState().junction;
 assert.equal(junction.id,'flanders-net-s4');
 const choice=junction.choices.find(c=>c.edgeId==='flanders-net-farm-c-lane');
 assert.ok(choice);
 assert.ok(ride.selectNextBranch(choice.choiceId,junction.id));
 assert.equal(ride.sampleAt(ride.getState().progressMeters+20).segmentId,choice.edgeId);
 assert.equal(ride.advance(20).state.segmentId,choice.edgeId);
 const lane=network.find(e=>e.id===choice.edgeId);
 const returning=ride.advance(lane.lengthMeters).state;
 assert.equal(returning.segmentId,choice.edgeId);
 assert.equal(returning.fromNodeId,lane.to);
});
test('each hill has a separate ascent and descent with consistent paving',()=>{
 const trials=worldMountainTrials(graph,[]).filter(r=>r.id.startsWith('tt-mountain-flanders-net-')&&r.catalogueKind!=='combination');
 assert.equal(trials.length,18);
 for(const edge of climbs){
  const trial=trials.find(t=>t.mountainSlice?.edgeId===edge.id&&t.catalogueKind==='climb');
  assert.ok(trial,edge.id);
  const slice=withWorldMountainSlice(geometry,trial).segments.at(-1);
  assert.equal(slice.flandersNetwork,true);
  assert.equal(roadDressing(edge),2);
  assert.equal(roadDressing(slice),2);
  const d=edge.lengthMeters*(edge.flandersRoad.stoneFrom+edge.flandersRoad.stoneTo)/2;
  assert.ok(flandersSurface(edge,d).stone>.9);
  assert.ok(flandersRoadWidth(edge,edge.lengthMeters/2)<7);
  const attr=roadDressingAttribute(edge,new Float32Array([0,d/10,1,d/10]),7,edge.lengthMeters);
  assert.ok(attr[2]>.9);
 }
});
test('category contains both directions, recorded loop and separate named climbs',()=>{
 const defs=[...FLANDERS_NETWORK_CIRCUITS,WORLD_CIRCUITS.find(r=>r.id==='tuesday-group-ride-flanders'),
  WORLD_CIRCUITS.find(r=>r.id==='tuesday-group-ride-flanders-reverse')];
 const rows=worldLibraryRoutes({graph,definitions:defs,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 assert.equal(rows.length,20);
 const selection=filterLibraryRoutes(rows,{collection:'flanders'});
 assert.equal(selection.length,20);
 assert.equal(routeCollectionRows(rows).find(c=>c.id==='flanders').total,20);
 assert.ok(rows.find(r=>r.id==='flanders-network-grand').climbs.some(c=>c.name==='Paterberg'));
 assert.ok(rows.find(r=>r.id==='flanders-network-all').climbs.some(c=>c.name==='Koppenberg'));
});

import {makeRoadSamples} from '../assets/world-roadbed.js';
import {buildFlandersNetworkTerrain} from '../assets/flanders-network-terrain.mjs';
import {planFlandersSigns} from '../assets/landscape-objects/flanders-signs.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';

test('Flemish climb boards and fenced spectators fit outside the walking clearance',()=>{
 const edge=climbs.find(e=>e.id==='flanders-net-koppenberg');
 const samples=Array.from({length:Math.ceil(edge.lengthMeters/2)+1},(_,i)=>({
  x:i*2,z:0,y:0,tx:1,tz:0,segmentId:edge.id,segmentProgressMeters:i*2}));
 const env={index:new ObjectIndex(),ground:()=>0,roadDistance:(x,z)=>Math.abs(z)-flandersRoadWidth(edge,x)/2,
  water:()=>false,obstacleAt:()=>false,walkMargin:1.5};
 const plan=planFlandersSigns({samples,edges:[edge],env,routeId:'test'});
 assert.ok(plan.items.some(i=>i.kind==='climbBoard'));
 assert.ok(plan.items.filter(i=>i.kind==='barrier').length>=4);
});
test('the designed terrain meets the road and matches the coarse boundary',()=>{
 class Geometry{setAttribute(){}setIndex(){}computeVertexNormals(){}}
 class Attribute{}
 const T={BufferGeometry:Geometry,BufferAttribute:Attribute};
 const height=(p,d)=>{let l=0,h=p.length-1;while(h-l>1){let m=(h+l)>>1;if(p[m][0]<d)l=m;else h=m;}
  const [a,y]=p[l],[b,z]=p[h];return y+(z-y)*Math.max(0,Math.min(1,(d-a)/(b-a||1)));};
 const samples=makeRoadSamples(network,height,6),base=(x,z)=>15+x*.001+z*.002;
 const options={THREE:T,noise:{fbm:()=>.5},coarseHeightAt:base,coarseGrid:{x0:-16000,z0:-16000,step:40,nx:800,nz:800},worldSamples:samples};
 assert.equal(buildFlandersNetworkTerrain({...options,protectedAt:()=>true}),null);
 const field=buildFlandersNetworkTerrain(options);
 assert.ok(field.audit.vertices>1000&&field.audit.changed>0);
 const b=field.hole;
 for(let i=0;i<=10;i++)for(const [x,z] of [[b.x0,b.z0+(b.z1-b.z0)*i/10],[b.x1,b.z0+(b.z1-b.z0)*i/10],
  [b.x0+(b.x1-b.x0)*i/10,b.z0],[b.x0+(b.x1-b.x0)*i/10,b.z1]])
  assert.ok(Math.abs(field.heightAt(x,z)-base(x,z))<.0001);
 let checked=0;
 for(let i=0;i<samples.length;i+=23){const p=samples[i];if(p.x<b.x0+100||p.x>b.x1-100||p.z<b.z0+100||p.z>b.z1-100)continue;
  const y=field.heightAt(p.x,p.z);assert.ok(y<=p.y+.15,p.segmentId+' '+(y-p.y));checked++;}
 assert.ok(checked>100);
});
