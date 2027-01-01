import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt} from '../assets/ride-surface.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {azureEndPolygons} from '../assets/azure-bridge-approach.mjs';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
const hubs=connectStreetFanLevels(graph,h),fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]),distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z),deg=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))*180/Math.PI;
function route(area,reverse=false){const base=WORLD_CIRCUITS.find(c=>c.id==='scenicpair-'+area+'-bridge');return compileWorldCircuit(graph,reverse?{...base,edges:[...base.edges].reverse().map(e=>'-'+e)}:base);}
for(const area of ['azure','crown']){
 const node='scenicloop-'+area+'-n0',layouts=new Map();for(const e of graph.segments.filter(e=>e.id.includes(area))){const f=24/routePolylineLength(e.mapPoints);layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));}
 const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);
 const aprons=new Map([...hubs].filter(([id])=>id.includes(area))),surface=createWorldRideSurface(layouts,{clippers,aprons});
 const incident=[...layouts.values()].filter(l=>l.segment.from===node||l.segment.to===node),hub=hubs.get(node),center=[hub.x,hub.y,hub.z],apron=hub.patch.map((a,i)=>[center,a,hub.patch[(i+1)%hub.patch.length]]),triangles=[...incident.flatMap(l=>azureEndPolygons(l,node,clippers,42).flatMap(fan)),...apron];
 for(const reversed of [false,true])test(`${area} ${reversed?'reverse':'forward'} exact closure keeps timing point, actual clipped pavement and both axles`,()=>{
  const c=route(area,reversed),runtime=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs}),old=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs,swiftBridgeOptical:false}),L=c.distanceMeters;
  const baselinePoint=old.sampleAt(0),start=runtime.sampleAt(0);assert.ok(distance(baselinePoint,start)<1e-8);assert.equal(start.elevationMeters,baselinePoint.elevationMeters);
  for(const s of [0,L,L*2])assert.ok(distance(runtime.sampleAt(s),old.sampleAt(s))<1e-8);
  const curve=runtime.sampleSurfaceAt(0).expeditionTurn;assert.ok(curve?.swiftBridgeOptical);assert.equal(runtime.sampleSurfaceAt(100).expeditionTurn,undefined);
  let worst=0,oldTurn=0,axles=0,laneFits=0,maxY=0,maxDelta=0,maxHeading=0;const angles=[],sourceAngles=[];
  for(let m=-13;m<=13;m+=.25){const s=L+m,p=runtime.sampleAt(s),q=old.sampleAt(s);assert.equal(p.elevationMeters,q.elevationMeters);assert.equal(p.segmentProgressMeters,q.segmentProgressMeters);maxDelta=Math.max(maxDelta,distance(p,q));if(Math.abs(m)<=12)assert.ok(runtime.sampleSurfaceAt(s).expeditionTurn?.swiftBridgeOptical,`missing optical ${m} ${JSON.stringify(runtime.sampleSurfaceAt(s))}`);else assert.ok(!runtime.sampleSurfaceAt(s).expeditionTurn);
   angles.push(heading(runtime.sampleAt(s-.125),runtime.sampleAt(s+.125)));sourceAngles.push(heading(old.sampleAt(s-.125),old.sampleAt(s+.125)));
   for(const lane of [-1.75,0,1.75]){const ref=runtime.sampleSurfaceAt(s),p={};assert.ok(surface.sample(ref,lane,p));if(Math.abs(m)<=12)assert.ok(p.expeditionTurn?.swiftBridgeOptical,`no curve contact ${area}/${reversed}/${m}/${lane}`);
    const bike={};assert.ok(surface.fitBicycle(ref,lane,1,bike),`axle fit ${area}/${reversed}/${m}/${lane}`);assert.equal(bike.laneUsed,lane);laneFits++;
    for(const a of ['front','rear']){const hs=triangles.map(t=>triangleHeightAt(...t,bike[a+'X'],bike[a+'Z'])).filter(Number.isFinite);assert.ok(hs.length,`not on emitted pavement ${area}/${reversed}/${m}/${lane}/${a}`);const dy=Math.abs(Math.max(...hs)-bike[a+'Y']);maxY=Math.max(maxY,dy);assert.ok(dy<.015,`wrong axle owner ${area}/${reversed}/${m}/${lane}/${a}: ${dy}`);axles++;}
   }
  }
  for(let i=1;i<angles.length;i++){maxHeading=Math.max(maxHeading,deg(angles[i],angles[i-1]));oldTurn=Math.max(oldTurn,deg(sourceAngles[i],sourceAngles[i-1]));}
  assert.ok(maxHeading<3,`new turn step ${maxHeading}`);assert.ok(oldTurn>8,`expected source discontinuity ${oldTurn}`);assert.ok(maxDelta<.5);assert.equal(laneFits,315);assert.equal(axles,630);
  const turn5=rt=>deg(heading(rt.sampleAt(L-5),rt.sampleAt(L)),heading(rt.sampleAt(L),rt.sampleAt(L+5)));
  const old5=turn5(old),new5=turn5(runtime);assert.ok(new5<old5*.75);
  for(const delta of [L-13,13,13,L-26,26]){const a=runtime.advance(delta,{cadenceRpm:85,elapsedMs:1000}),b=old.advance(delta,{cadenceRpm:85,elapsedMs:1000});assert.deepEqual(a.events,b.events);assert.equal(a.state.progressMeters,b.state.progressMeters);assert.equal(a.state.segmentId,b.state.segmentId);assert.equal(a.state.routeDistanceMeters,b.state.routeDistanceMeters);}
  console.log({area,reversed,old5,new5,maxHeading,oldTurn,maxDelta,maxY,laneFits,axles});
  const race=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs,raceMode:true});assert.equal(race.sampleSurfaceAt(0).expeditionTurn,undefined);
  const free=createWorldRouteRuntime({graph,startNodeId:c.start});assert.equal(free.sampleSurfaceAt(0).expeditionTurn,undefined);
 });
}
