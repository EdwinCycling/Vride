// Regression for both authored Azure ramps; other roads use the existing fan.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt} from '../assets/ride-surface.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {subtractPavementTriangle} from '../assets/road-corridor.js';
import {planAzureBridgeStructure,AZURE_BRIDGE,AZURE_LENGTH,azureEndPolygons} from '../assets/azure-bridge-approach.mjs';
import {scenicTerrainHeight} from '../assets/scenic-loop-world.mjs';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
const hubs=connectStreetFanLevels(graph,h),layouts=new Map();
for(const e of graph.segments.filter(e=>e.id.includes('azure'))){
 const f=24/routePolylineLength(e.mapPoints);
 layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));
}
const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);
const aprons=new Map([...hubs].filter(([id])=>id.includes('azure')));
const surface=createWorldRideSurface(layouts,{clippers,aprons});
const bridge=layouts.get(AZURE_BRIDGE).segment;
const area=p=>Math.abs(p.reduce((acc,a,i)=>{const b=p[(i+1)%p.length];return acc+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))/2;
const fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]);
const endTriangles=(l,node,limit)=>azureEndPolygons(l,node,clippers,limit).flatMap(fan);
test('Azure source circuit distance/profile agree, new slopes are continuous and exact registered axis anchors preserved',()=>{
 assert.equal(bridge.lengthMeters,AZURE_LENGTH);
 assert.deepEqual(bridge.mapPoints[0],[12608.007625797622,-20819.15724313433]);
 assert.deepEqual(bridge.mapPoints.at(-1),[4944.292254229441,-20980.84275686567]);
 assert.equal(bridge.mapPoints.length,3494);
 const raw=WORLD_MAP_GRAPH.segments.find(e=>e.id===AZURE_BRIDGE);
 assert.equal(JSON.stringify(bridge.elevationProfile),JSON.stringify(raw.elevationProfile));
 const H=createElevationProfileSampler(bridge.elevationProfile);let last;
 for(let m=0;m<AZURE_LENGTH-2;m+=2){const g=(H(m+2)-H(m))/2*100;assert.ok(Math.abs(g)<10.1);if(last!==undefined)assert.ok(Math.abs(g-last)<.5);last=g;}
 const circuit=WORLD_CIRCUITS.find(c=>c.id==='scenicpair-azure-bridge'),display=compileWorldCircuit(WORLD_MAP_GRAPH,circuit),engine=compileWorldCircuit(graph,circuit);
 assert.equal(display.distanceMeters,20344.259799347143);assert.equal(engine.distanceMeters,display.distanceMeters);
 assert.ok(Math.abs(display.ascentMeters-27.435446760311837)<1e-6);
 assert.ok(Math.abs(engine.ascentMeters-display.ascentMeters)<1e-6);
});
test('both Azure junctions emit no duplicate bridge pavement and 2484 full-lane F/R bicycle fits',()=>{
 let total=0,axles=0,error=0;
 for(const n of [0,2]){
  const node='scenicloop-azure-n'+n,incident=[...layouts.values()].filter(l=>l.segment.from===node||l.segment.to===node);
  const own=endTriangles(layouts.get(AZURE_BRIDGE),node,42),shore=incident.filter(l=>l.segment.id!==AZURE_BRIDGE).flatMap(l=>endTriangles(l,node,42));
  assert.equal(incident.length,3);
  for(const a of own)for(const b of shore)assert.ok(area(a)-subtractPavementTriangle(a,b,false).reduce((s,p)=>s+area(p),0)<.00001);
  const hub=hubs.get(node),center=[hub.x,hub.y,hub.z],apron=hub.patch.map((a,i)=>[center,a,hub.patch[(i+1)%hub.patch.length]]);
  for(const l of incident)for(let m=6;m<=40;m+=.5)for(const lane of [-1.75,0,1.75])for(const direction of [-1,1]){
   const e=l.segment,r=e.to===node?1-m/e.lengthMeters:m/e.lengthMeters,bike={};
   assert.ok(surface.fitBicycle({id:e.id,ratio:r,direction},lane,1,bike));
   assert.equal(bike.laneUsed,lane);total++;
   for(const a of ['front','rear']){
    const hs=[...own,...shore,...apron].map(t=>triangleHeightAt(...t,bike[a+'X'],bike[a+'Z'])).filter(Number.isFinite);
    assert.ok(hs.length);error=Math.max(error,Math.abs(Math.max(...hs)-bike[a+'Y']));axles++;
   }
  }
 }
 assert.equal(total,2484);assert.equal(axles,4968);assert.ok(error<.0001);
});
test('all Azure routes: no foreign bridge pavement up to 40m overhead, including former blind spot above 2.8m',()=>{
 const cell=10,hash=new Map(),key=(x,z)=>Math.floor(x/cell)+Math.floor(z/cell)*1048576;
 for(const [id,l] of layouts){
  if(!id.startsWith('scenicloop-azure-'))continue;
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
 for(const [id,l] of layouts){if(!id.startsWith('scenicloop-azure-'))continue;
  for(let m=0;m<l.segment.lengthMeters;m++)for(const lane of [-3.15,-1.75,0,1.75,3.15]){
   const p={};assert.ok(surface.sample({id,ratio:m/l.segment.lengthMeters,direction:1},lane,p));count++;
   for(const {id:other,v} of hash.get(key(p.x,p.z))??[]){
    if(id===other||id!==AZURE_BRIDGE&&other!==AZURE_BRIDGE)continue;const y=triangleHeightAt(...v,p.x,p.z);
    if(!Number.isFinite(y))continue;const delta=y-p.y;
    assert.ok(delta<.1||delta>40,`${id} vs ${other} at ${m}: ${delta}m`);
   }
  }
 }
 assert.ok(count>150000);
});
test('continuous structural underside, abutments and pier bottoms use final ground callback without terrain changes',()=>{
 // This is the authored source height model. Native QA separately checks
 // actual meshH and terrain rays after the final world terrain owner is mounted.
 const ground=(x,z)=>scenicTerrainHeight(x,z,0),plan=planAzureBridgeStructure(layouts,clippers,ground);
 assert.ok(plan.deck.every(Number.isFinite)&&plan.abutments.every(Number.isFinite));
 assert.ok(plan.stats.deckTriangles>40000&&plan.stats.deckTriangles<60000);assert.ok(plan.stats.abutmentTriangles>0);
 assert.equal(plan.stats.piers,194);
 for(const p of plan.piers){assert.ok(p.bottom<=ground(p.x,p.z)-.24&&p.top>p.bottom); assert.ok(p.top-p.bottom<40);}
});
