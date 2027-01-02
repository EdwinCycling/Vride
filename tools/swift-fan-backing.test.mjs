import test from 'node:test';import assert from 'node:assert/strict';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';import {createElevationProfileSampler} from '../assets/world-route-runtime.js';import {connectStreetFanLevels} from '../assets/world-junctions.js';import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';import {planSwiftFanBacking,swiftFanAreaForCircuit} from '../assets/swift-fan-backing.mjs';import {scenicTerrainHeight} from '../assets/scenic-loop-world.mjs';import {triangleHeightAt} from '../assets/ride-surface.js';import {roadsideCandidates} from '../assets/world-roadside.js';import {subtractPavementTriangle} from '../assets/road-corridor.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();harmonizeWorldRouteElevations(graph);const h=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m)};const hubs=connectStreetFanLevels(graph,h);
const tri=s=>Array.from({length:s.indices.length/3},(_,i)=>Array.from({length:3},(_,j)=>{const k=s.indices[i*3+j]*3;return [...s.positions.slice(k,k+3)];}));
const a=(p,q,r)=>Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]));const box=t=>[Math.min(...t.map(p=>p[0])),Math.min(...t.map(p=>p[2])),Math.max(...t.map(p=>p[0])),Math.max(...t.map(p=>p[2]))];const intersects=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
for(const area of ['azure','crown'])test(`${area}: exact fan gets one backing owner and narrow earth toe, original roads and other supports unchanged`,()=>{
 const samples=makeRoadSamples(graph.segments.filter(s=>s.id.includes(area)),h),index=makeRoadIndex(samples),ground=(x,z)=>scenicTerrainHeight(x,z,0)-.85,supports=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:()=>true}),hub=hubs.get('scenicloop-'+area+'-n0');const unchanged=JSON.stringify(hub.patch),rejected=[];
 const result=planSwiftFanBacking({area,graph,hubs,supports,index,groundHeight:ground,onReject:e=>rejected.push(e)});assert.ok(result,JSON.stringify(rejected));assert.equal(JSON.stringify(hub.patch),unchanged);assert.ok(result.stats.scopeRadius<18&&result.stats.maxReach<=3.6&&result.stats.maxRaise<2.4&&result.stats.maxSlope<=1.45);assert.ok(result.stats.clipped>0);assert.ok(result.supports.some(s=>supports.includes(s)));assert.equal(result.stats.roadChanged,false);assert.equal(result.stats.terrainChanged,false);
 const fan=hub.patch.map((p,i)=>[[hub.x,hub.y,hub.z],p,hub.patch[(i+1)%hub.patch.length]]),newTri=tri(result.patch);let count=0,minGap=Infinity,maxGap=0;
 for(let x=hub.x-14;x<=hub.x+14;x+=.5)for(let z=hub.z-14;z<=hub.z+14;z+=.5){const road=fan.map(t=>triangleHeightAt(...t,x,z)).filter(Number.isFinite);if(!road.length)continue;const support=newTri.map(t=>triangleHeightAt(...t,x,z)).filter(Number.isFinite);assert.ok(support.length,'missing fan backing');const gap=Math.max(...road)-Math.max(...support);minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);assert.ok(gap>=.104&&gap<=.106,`gap ${gap}`);count++;}
 assert.ok(count>400);
 const source=WORLD_CIRCUITS.find(c=>c.id==='scenicpair-'+area+'-bridge'),direct=compileWorldCircuit(graph,source),reverse=compileWorldCircuit(graph,{...source,edges:[...source.edges].reverse().map(e=>'-'+e)});
 assert.equal(swiftFanAreaForCircuit(direct,graph),area);assert.equal(swiftFanAreaForCircuit(reverse,graph),area);
 assert.equal(swiftFanAreaForCircuit(direct,graph,{race:true}),null);assert.equal(swiftFanAreaForCircuit(direct,graph,{trial:true}),null);assert.equal(swiftFanAreaForCircuit(null,graph),null);assert.equal(swiftFanAreaForCircuit({...direct,distanceMeters:undefined},graph),null);
 assert.equal(swiftFanAreaForCircuit({...direct,legs:direct.legs.slice(1)},graph),null);assert.equal(swiftFanAreaForCircuit({...direct,legs:direct.legs.map((l,i)=>i===1?{...l,routeLengthMeters:1}:l)},graph),null);
 const changed={...graph,segments:graph.segments.map(e=>e.id===direct.legs[1].edgeId?{...e,lengthMeters:e.lengthMeters+.01}:e)};assert.equal(swiftFanAreaForCircuit(direct,changed),null);
 const changedHub={...hub,patch:hub.patch.map((p,i)=>i===0?[p[0]+.02,p[1],p[2]]:p)};assert.equal(planSwiftFanBacking({area,graph,hubs:new Map(hubs).set(hub.id,changedHub),supports,index,groundHeight:ground}),null);
 const cap=result.heightAt(hub.x,hub.z),vertical=dy=>[[hub.x-.2,cap+dy,hub.z-.2,0,0,.61,.55,.44],[hub.x+.2,cap+dy,hub.z-.2,1,0,.44,.53,.32],[hub.x,cap+dy,hub.z+.2,.5,1,.54,.54,.39]];
 const high=vertical(.08),low=vertical(-.08),mixed=vertical(0);mixed[0][1]-=.12;mixed[1][1]+=.12;
 assert.equal(result.clipVergeTriangle(high)[0],high);assert.equal(result.clipVergeTriangle(low).length,0);
 const fragments=result.clipVergeTriangle(mixed),survives=fragments.reduce((sum,p)=>sum+p.slice(1,-1).reduce((n,v,i)=>n+a(p[0],v,p[i+2]),0),0);
 assert.ok(survives>0&&survives<a(...mixed));assert.ok(fragments.flat().every(p=>p.length===8&&p.every(Number.isFinite)&&p[1]>=cap-.004));
 assert.ok(result.vergeProfile.length===result.patch.positions.length/3*4&&result.vergeProfile.every(Number.isFinite));
 const strip=Array.from([...mixed,...high]),pos=strip.flatMap(p=>p.slice(0,3)),uv=strip.flatMap(p=>p.slice(3,5)),colors=strip.flatMap(p=>p.slice(5,8)),indices=[0,1,2,3,4,5],id='scenicloop-'+area+'-0';
 assert.equal(result.clipVergeGeometry('foreign',pos,uv,colors,indices),null);assert.equal(pos.length,18);
 const clipped=result.clipVergeGeometry(id,pos,uv,colors,indices);assert.ok(clipped&&clipped.changed===1&&clipped.removed===0);assert.deepEqual(clipped.indices.slice(-3),[3,4,5]);assert.ok(pos.length>18&&pos.every(Number.isFinite)&&uv.every(Number.isFinite)&&colors.every(Number.isFinite));
 // The physical generic roadside candidates at these exact junctions were
 // rooted in the old ground; retain their source location only off pavement.
 let adjusted=0,unsafe=0;
 for(const road of roadsideCandidates(samples,hub.x,hub.z,380))for(const side of [-1,1]){
  const x=road.x-road.tz*side*5.1,z=road.z+road.tx*side*5.1,back=result.heightAt(x,z);if(!Number.isFinite(back))continue;
  const contact=result.roadsideContact(x,z,-road.tz*side,road.tx*side);if(contact===null){unsafe++;continue;}
  assert.ok(contact&&Math.abs(contact.y-result.heightAt(contact.x,contact.z))<.18&&contact.y>=ground(contact.x,contact.z)-.02);assert.ok(contact.clearance>=.25&&contact.shift<=2);adjusted++;
 }
 assert.ok(adjusted>=2);assert.equal(result.vergeContact(hub.x,hub.z,.13,.22),null);assert.equal(result.vergeContact(hub.x+100,hub.z,.13,.22),undefined);
 assert.ok(result.stats.seamShadeVertices>0&&result.patch.renderNormals.some(Number.isFinite));assert.ok([...result.patch.stoneWeights].every(x=>Number.isFinite(x)&&x>=0&&x<=1));for(let i=0;i<result.patch.renderNormals.length;i+=3){const n=result.patch.renderNormals.slice(i,i+3);if(Number.isFinite(n[0]))assert.ok(Math.abs(Math.hypot(...n)-1)<1e-6&&n[1]>=0);}for(const q of result.supports.filter(s=>s.renderNormals&&s!==result.patch))assert.equal(q.renderNormals.length,q.positions.length);
 const outer=result.footprint,foot=outer.map((p,i)=>[[hub.x,hub.y,hub.z],p,outer[(i+1)%outer.length]]),boxes=foot.map(box),scope=box(outer);let maxOverlap=0,checked=0;
 for(const support of result.supports){if(support===result.patch)continue;for(const t of tri(support)){const b=box(t);if(!intersects(b,scope))continue;let pieces=[t];for(let j=0;j<foot.length;j++)if(intersects(b,boxes[j]))pieces=pieces.flatMap(p=>subtractPavementTriangle(p,foot[j],false));const remainder=pieces.reduce((v,p)=>v+p.slice(1,-1).reduce((q,r,k)=>q+a(p[0],r,p[k+2]),0),0);maxOverlap=Math.max(maxOverlap,(a(...t)-remainder)/2);checked++;}}
 // Vertex quantization at 12km can shift the cut edge by about 1mm; this
 // tolerance bans meaningful projected overlap while accepting float32 seams.
 assert.ok(maxOverlap<.005,`overlap ${maxOverlap}`);assert.ok(checked>0);
 const reject=planSwiftFanBacking({area,graph,hubs,supports,index,groundHeight:()=>hub.y-10});assert.equal(reject,null);
 const foreign={...result.patch,segmentId:'foreign'};assert.equal(planSwiftFanBacking({area,graph,hubs,supports:[...supports,foreign],index,groundHeight:ground}),null);
 console.log({area,count,minGap,maxGap,checked,maxOverlap,...result.stats});
});

test('production scope is the exact authored Azure/Crown closed physical circuit and central renderer',async()=>{const {readFile}=await import('node:fs/promises');const page=await readFile(new URL('../ride.html',import.meta.url),'utf8');assert.doesNotMatch(page,/qaSwiftFanBacking/);assert.match(page,/\(snowridgeCandidate\?snowridgeFanAreaForCircuit:swiftFanAreaForCircuit\)\(worldSelectedCircuit,worldRouteGraph/);assert.doesNotMatch(page,/qaSnowridgeFanBacking/);assert.match(page,/worldRuntimeInitOptions\.swiftBridgeOptical=false/);assert.match(page,/supports=lipCandidate\?\.supports\?\?candidate\.supports/);assert.match(page,/for\(const support of supports\)/);assert.match(page,/backingMesh\.material=worldVergeMaterial/);assert.match(page,/swiftFanVergeClip\?\.\(segment\.id,p,u,c,inds\)/);});

 test('only the two exact published physical bridge circuits among the catalogue are eligible',()=>{
  const potential=WORLD_CIRCUITS.filter(r=>r.edges?.length===3&&/^scenicloop-(azure|crown)-n0$/.test(r.start));
  assert.deepEqual(potential.map(r=>[r.id,swiftFanAreaForCircuit(compileWorldCircuit(graph,r),graph)]).sort(),[['scenicpair-azure-bridge','azure'],['scenicpair-crown-bridge','crown']]);
 });