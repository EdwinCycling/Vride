// Regression for both authored Crown ramps; other roads use the existing fan.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {sampleRideGrade} from '../assets/ride-load-transition.js';
import {CROWN_TERRAIN_WITNESS} from '../assets/snowridge-east-crown-terrain-witness.mjs';
import {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt} from '../assets/ride-surface.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {subtractPavementTriangle} from '../assets/road-corridor.js';
import {planCrownBridgeStructure,CROWN_BRIDGE,CROWN_LENGTH,azureEndPolygons} from '../assets/azure-bridge-approach.mjs';
import {scenicTerrainHeight} from '../assets/scenic-loop-world.mjs';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const originalProfile=JSON.stringify(graph.segments.find(e=>e.id==='sceniclink-snowridge-crown-east').elevationProfile);
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
const hubs=connectStreetFanLevels(graph,h),layouts=new Map();
for(const e of graph.segments.filter(e=>e.id.includes('crown'))){
 const f=24/routePolylineLength(e.mapPoints);
 layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));
}
const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);
const aprons=new Map([...hubs].filter(([id])=>id.includes('crown')));
const surface=createWorldRideSurface(layouts,{clippers,aprons});
const bridge=layouts.get(CROWN_BRIDGE).segment;
import {SNOWRIDGE_EAST,SNOWRIDGE_EAST_LENGTH} from '../assets/snowridge-east-crown.mjs';
const subject=layouts.get(SNOWRIDGE_EAST).segment;
const area=p=>Math.abs(p.reduce((acc,a,i)=>{const b=p[(i+1)%p.length];return acc+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))/2;
const fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]);
const endTriangles=(l,node,limit)=>azureEndPolygons(l,node,clippers,limit).flatMap(fan);
test('Snowridge east preserves logical station, middle overpass and correct tapered catalogue profile',()=>{
 assert.equal(subject.lengthMeters,SNOWRIDGE_EAST_LENGTH);assert.equal(subject.mapPoints.length,2838);
 assert.ok(Math.abs(routePolylineLength(subject.mapPoints)-7828.958306713321)<1e-6);
 assert.deepEqual(subject.mapPoints.at(-1),[-5406.804833913164,-20838.08915930496]);
 assert.deepEqual(subject.mapPoints[0],[-4937.505934874057,-13329.902212111028]);
 assert.equal(subject.scenicOverpass.from,2450);assert.equal(subject.scenicOverpass.to,3700);
 const raw=WORLD_MAP_GRAPH.segments.find(e=>e.id===SNOWRIDGE_EAST);
 assert.equal(originalProfile,JSON.stringify(raw.elevationProfile));
 assert.equal(subject.elevationProfile.length,raw.elevationProfile.length);
 for(const [i,p] of subject.elevationProfile.entries()){assert.equal(p[0],raw.elevationProfile[i][0]);assert.ok(Math.abs(p[1]-raw.elevationProfile[i][1])<1e-10);}
 const c=WORLD_CIRCUITS.find(c=>c.id==='scenicpair-snowridge-crown'),display=compileWorldCircuit(WORLD_MAP_GRAPH,c),engine=compileWorldCircuit(graph,c);
 assert.equal(display.distanceMeters,38092.980185536115);assert.equal(engine.distanceMeters,display.distanceMeters);
 assert.ok(Math.abs(display.ascentMeters-741.838477873642)<1e-6);
 const old=raw.snowridgeEastCrownOriginalProfile,L=raw.lengthMeters,H=createElevationProfileSampler(raw.elevationProfile),prior=createElevationProfileSampler(old);
 assert.ok(raw.snowridgeEastCrownProfileTaper);assert.ok(old.length<raw.elevationProfile.length);
 const originalBefore=old.filter(q=>q[0]<L-2800);assert.ok(originalBefore.every(q=>raw.elevationProfile.some(p=>p[0]===q[0]&&p[1]===q[1])));
 for(let m=2450;m<=3700;m+=2.78)assert.equal(H(m),prior(m));
 const path=createPolylineSampler([...subject.mapPoints].reverse());let oldGroundError=0,newGroundError=0,maxGrade=0,maxStep=0,last=null;
 for(let d=0;d<=2800;d+=2.78){const m=L-d,y=H(m),oldY=prior(m),g=-sampleRideGrade(H,m,{endMeters:L});maxGrade=Math.max(maxGrade,Math.abs(g));if(last!==null)maxStep=Math.max(maxStep,Math.abs(g-last));last=g;
  if(d<=1060){const [x,z]=path(d/L),terrain=scenicTerrainHeight(x,z,0);newGroundError=Math.max(newGroundError,Math.abs(y-terrain));oldGroundError=Math.max(oldGroundError,Math.abs(oldY-terrain));}
 }
 assert.ok(oldGroundError>16&&newGroundError<.27);assert.ok(maxGrade<8.41&&maxStep<.04);
 for(const [i,[x,z]] of CROWN_TERRAIN_WITNESS.entries()){const q=path(i*10/L);assert.ok(Math.hypot(q[0]-x,q[1]-z)<.002);}
 for(let m=0;m<L-3000;m+=10)assert.equal(H(m),prior(m));
 assert.ok(Math.abs(engine.ascentMeters-display.ascentMeters)<1e-6);
});
test('corrected Crown n0 four-arm owner has no duplicate pavement and 1656 full-lane F/R bicycle fits',()=>{
 let total=0,axles=0,error=0,knownOther=0;
 for(const n of [0]){
  const node='scenicloop-crown-n'+n,incident=[...layouts.values()].filter(l=>l.segment.from===node||l.segment.to===node);
  const own=endTriangles(layouts.get(SNOWRIDGE_EAST),node,42),shore=incident.filter(l=>l.segment.id!==SNOWRIDGE_EAST).flatMap(l=>endTriangles(l,node,42));
  assert.equal(incident.length,4);
  for(const a of own)for(const b of shore)assert.ok(area(a)-subtractPavementTriangle(a,b,false).reduce((s,p)=>s+area(p),0)<.00001);
  const hub=hubs.get(node),center=[hub.x,hub.y,hub.z],apron=hub.patch.map((a,i)=>[center,a,hub.patch[(i+1)%hub.patch.length]]);
  for(const l of incident)for(let m=6;m<=40;m+=.5)for(const lane of [-1.75,0,1.75])for(const direction of [-1,1]){
   const e=l.segment,r=e.to===node?1-m/e.lengthMeters:m/e.lengthMeters,bike={};
   assert.ok(surface.fitBicycle({id:e.id,ratio:r,direction},lane,1,bike));
   assert.equal(bike.laneUsed,lane);total++;
   for(const a of ['front','rear']){
    const hs=[...own,...shore,...apron].map(t=>triangleHeightAt(...t,bike[a+'X'],bike[a+'Z'])).filter(Number.isFinite);
    assert.ok(hs.length);const delta=Math.abs(Math.max(...hs)-bike[a+'Y']);error=Math.max(error,delta);axles++;
   }
  }
 }
 assert.equal(total,1656);assert.equal(axles,3312);assert.ok(error<.0001);
});
test('all Crown network routes: no foreign Snowridge-east pavement up to 40m overhead, including 16m source defect',()=>{
 const cell=10,hash=new Map(),key=(x,z)=>Math.floor(x/cell)+Math.floor(z/cell)*1048576;
 for(const [id,l] of layouts){
  
  for(const run of l.chunks.flatMap(c=>c.runs)){
   let a=l.row(run.from);
   for(let i=1;i<=run.steps;i++){
    const r=run.from+(run.to-run.from)*i/run.steps,b=l.row(r);
    for(const t of [[a.a,a.b,b.a],[a.b,b.b,b.a]])for(const p of clippers.get(id)?.clip(r,t)??[t])for(const v of fan(p)){
     const minX=Math.min(...v.map(q=>q[0])),maxX=Math.max(...v.map(q=>q[0])),minZ=Math.min(...v.map(q=>q[2])),maxZ=Math.max(...v.map(q=>q[2]));
     for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++)for(let z=Math.floor(minZ/cell);z<=Math.floor(maxZ/cell);z++){
      const k=x+z*1048576;if(!hash.has(k))hash.set(k,[]);hash.get(k).push({id,v});
     }
    } a=b;
   }
  }
 }
 let count=0;
 for(const [id,l] of layouts){
  for(let m=0;m<l.segment.lengthMeters;m++)for(const lane of [-3.15,-1.75,0,1.75,3.15]){
   const p={};assert.ok(surface.sample({id,ratio:m/l.segment.lengthMeters,direction:1},lane,p));count++;
   for(const {id:other,v} of hash.get(key(p.x,p.z))??[]){
    if(id===other||id!==SNOWRIDGE_EAST&&other!==SNOWRIDGE_EAST)continue;const y=triangleHeightAt(...v,p.x,p.z);
    if(!Number.isFinite(y))continue;const delta=y-p.y;
    assert.ok(delta<.1||delta>40,`${id} vs ${other} at ${m}: ${delta}m`);
   }
  }
 }
 assert.equal(count,323450);
});
