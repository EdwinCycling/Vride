import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { createWorldRouteStartApproach } from '../assets/world-route-geometry.js';
import { createSharedRoadCorridor } from '../assets/road-corridor.js';

const ride = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
const near = (a,b,epsilon=1e-6) => assert.ok(Math.abs(a-b) < epsilon, `${a} should be within ${epsilon} of ${b}`);
const curved = {
  nodes: [{ id:'a', x:0, y:0 }, { id:'b', x:30, y:24 }],
  segments: [{ id:'trail', from:'a', to:'b', kind:'trail', lengthMeters:54, mapPoints:[[0,0],[10,0],[10,12],[23,12],[23,24],[30,24]], elevationProfile:[[0,0],[17,5],[31,8],[54,2]] }]
};

test('world surface retraces the exact intended edge and inverts direction on a second U-turn without altering physics samples', () => {
  const runtime = createWorldRouteRuntime({graph:curved,startNodeId:'a'});
  runtime.advance(45);
  const original=runtime.sampleAt(33);
  runtime.turnAround(); runtime.advance(12);
  const ref=runtime.sampleSurfaceAt(57);
  assert.equal(ref.id,'trail'); assert.equal(ref.direction,-1); near(ref.ratio,33/54);
  assert.equal(runtime.sampleAt(57).segmentId.startsWith('turnaround-'),true);
  near(runtime.sampleSurfaceAt(33).ratio,33/54);
  assert.equal(runtime.sampleSurfaceAt(33).direction,1);
  assert.ok(Number.isFinite(original.elevationMeters));
  runtime.turnAround(); runtime.advance(7);
  const next=runtime.sampleSurfaceAt(64);
  assert.equal(next.id,'trail'); assert.equal(next.direction,1); near(next.ratio,40/54);
});

test('roll-in and chosen junction approach preview use the correct physical legs, not an unrendered connector', () => {
  const nodes=[{id:'a',x:0,y:0},{id:'j',x:100,y:0},{id:'l',x:200,y:0},{id:'r',x:100,y:90}];
  const segments=[{id:'in',from:'a',to:'j',lengthMeters:100,mapPoints:[[0,0],[100,0]]}, {id:'left',from:'j',to:'l',lengthMeters:100,mapPoints:[[100,0],[200,0]]}, {id:'right',from:'j',to:'r',lengthMeters:90,mapPoints:[[100,0],[100,90]]}];
  const graph={nodes,segments,junctions:[{id:'j',branches:[{edge:'left',side:'left'},{edge:'right',side:'right'}]}]};
  const approach=createWorldRouteStartApproach(graph,{startNodeId:'j',distanceMeters:20});
  const runtime=createWorldRouteRuntime({graph:{...graph,nodes:[...nodes,approach.node],segments:[...segments,approach.segment]},startNodeId:approach.node.id});
  const ref=runtime.sampleSurfaceAt(0);
  assert.equal(ref.id,'in'); near(ref.ratio,.8);
  assert.equal(runtime.sampleSurfaceAt(21).id,'left');
  assert.ok(runtime.selectNextBranch('right','j'));
  assert.equal(runtime.sampleSurfaceAt(21).id,'right');
  assert.equal(runtime.sampleAt(21).segmentId,'left', 'recorded profile/physics preview remains separate');
  runtime.advance(21);
  assert.equal(runtime.sampleSurfaceAt(21).id,'right');
});

test('a reused road stores the owned strip station and reverse orientation; a real bridge keeps its own station', () => {
  const points=[[0,0],[180,0],[210,25],[180,2],[0,2]];
  const shared=createSharedRoadCorridor(points,()=>0,{minRevisitDistance:80,minParallelRun:70});
  assert.ok(shared.ranges.length>0);
  const match=shared.pavementOwnerAt(.86);
  assert.ok(match.ratio<.30); assert.equal(match.direction,-1);
  const overpass=createSharedRoadCorridor(points,ratio=>ratio<.48?0:10,{minRevisitDistance:80,minParallelRun:70});
  assert.deepEqual(overpass.pavementOwnerAt(.86),{ratio:.86,direction:1});
});

test('road cross section, narrow trail and two tyres use the very same triangulated surface', async () => {
  const { createRibbonRideSurface, placeBicycleOnRoad } = await import('../assets/ride-surface.js');
  const row=ratio=>({ a:[ratio*10, ratio*3, .42+ratio*.25], b:[ratio*10, ratio*3, -.7], aLane:.42+ratio*.25,bLane:-.7 });
  const surface=createRibbonRideSurface([{from:0,to:1,steps:5}],row);
  const center=surface.sample(.4,1.75,.22,{});
  assert.ok(center.lane < .43 && center.lane > .28);
  near(center.y,1.2);
  near(surface.heightAt(.4,center.x,center.z,center.y),1.2);
  assert.equal(surface.heightAt(.4,4,1.75,1.2),undefined);
  const bike=placeBicycleOnRoad(center,(x,z,y)=>surface.heightAt(.4,x,z,y),1,{});
  assert.ok(bike.grounded); near(bike.pitch,Math.atan(.3),.007);
  near(bike.y,center.y+.008+.355*(1-Math.cos(Math.atan(.3))),.002);
});

test('every renderer calls the shared surface for tyres or POV without replacing measured grades', () => {
  assert.match(ride,/placeRiderOnRoad\(actor\.model,\s*worldRaceOriginMeters\s*\+\s*rider\.distanceMeters,\s*rider\.lateralMeters/);
  assert.match(ride,/placeRiderOnRoad\(actor,\s*rider\.routeS,\s*rider\.lane/);
  assert.match(ride,/sampleRoadContact\(st\.s,\s*laneOffset/);
  assert.match(ride,/sampleRideGrade\(worldElevationAtRideProgress, st\.s/);
});

test('bike straddles the chosen adjacent section without taking the overhead crossing', async () => {
  const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
  const ways=[{id:'a',from:'start',to:'joint',kind:'road',mapPoints:[[0,0],[0,20]],lengthMeters:20,elevationProfile:[[0,0]]},
    {id:'b',from:'joint',to:'end',kind:'road',mapPoints:[[0,20],[0,40]],lengthMeters:20,elevationProfile:[[0,0]]},
    {id:'bridge',from:'above',to:'exit',kind:'road',mapPoints:[[0,10],[0,30]],lengthMeters:20,elevationProfile:[[0,9]]}];
  const layouts=new Map(ways.map(leg=>[leg.id,createWorldRoadLayout(leg,profile=>profile[0][1])]));
  const deck=createWorldRideSurface(layouts), output={};
  const last={id:'a',ratio:.985,direction:1}, chosen={id:'b',ratio:.13,direction:1};
  assert.ok(deck.fitBicycle(last,3.4,1,output,()=>[chosen]));
  near(output.frontY,.12);near(output.rearY,.12);
  assert.ok(deck.fitBicycle({id:'bridge',ratio:.5,direction:-1},-1.75,1,output));
  near(output.frontY,9.12);near(output.rearY,9.12);
});

test('old reverse station and canonical remote station select one physical route, not a nearby flyover', async () => {
  const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
  const data={id:'segment',from:'a',to:'b',mapPoints:[[0,0],[0,50]],lengthMeters:50,elevationProfile:[[0,7]]};
  const deck=createWorldRideSurface(new Map([[data.id,createWorldRoadLayout(data,()=>7)]]));
  const packet={road:data.id,position:40,length:50,x:0,y:7.12,z:10,heading:Math.PI};
  const {ratio,direction}=deck.remoteReference(packet);
  near(ratio,.2);assert.equal(direction,-1);
  assert.equal(deck.remoteReference({...packet,y:30}),null);
  near(deck.remoteReference({...packet,position:10}).ratio,.2);
});

test('Pienza authored roads preserve their two exact joins, profile and pavement tangents',async()=>{
  const {WORLD_MAP_GRAPH}=await import('../assets/world-map-graph.js');
  const {buildWorldRouteGeometry}=await import('../assets/world-route-geometry.js');
  const {connectPienzaRoadSurface,createWorldRoadLayout}=await import('../assets/ride-surface.js');
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const route=graph.segments.find(s=>s.id==='pienza-route'), close=graph.segments.find(s=>s.id==='pienza-close');
  const linear=(p,m)=> {const k=p.findIndex(v=>v[0]>=m);if(k<=0)return p[Math.max(0,k)][1];const [s,h]=p[k-1],[t,y]=p[k];return h+(y-h)*(m-s)/(t-s);};
  connectPienzaRoadSurface(graph.segments,linear);
  for(const [a,b] of [[route,close],[close,route]]){
    const seed=WORLD_MAP_GRAPH.segments.find(s=>s.id===a.id);
    assert.equal(a.lengthMeters,seed.lengthMeters);assert.deepEqual(a.elevationProfile,seed.elevationProfile);
    assert.deepEqual(a.mapPoints.at(-1),b.mapPoints[0]);
    const tip=a.mapPoints.at(-1),before=a.mapPoints.at(-2),after=b.mapPoints[1];
    const v=[tip[0]-before[0],tip[1]-before[1]],w=[after[0]-tip[0],after[1]-tip[1]];
    assert.ok((v[0]*w[0]+v[1]*w[1])/(Math.hypot(...v)*Math.hypot(...w))>.9,a.id+' to '+b.id+' tangent');
    const layout=createWorldRoadLayout(a,linear);
    assert.ok(layout.xyAt(.8).every(Number.isFinite));
    near(linear(a.elevationProfile,a.lengthMeters),linear(b.elevationProfile,0));
  }
  assert.equal(close.pienzaAuthoredLoop,true);
});

test('rendered road modules are included in the offline shell',()=>{
  const cache=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  const assets=ride+readFileSync(new URL('../assets/world-route-geometry.js',import.meta.url),'utf8');
  for(const name of ['ride-surface.js?v=35','pine-stream.js?v=4','world-cut-banks.js?v=21','world-coast.js?v=7','world-windy.js?v=6','world-connector-detours.js?v=15','world-crossing-heights.js?v=4','world-crossing-bridge.js?v=2','world-route-runtime.js?v=45','world-route-geometry.js?v=36','world-junctions.js?v=19','world-connector-curves.js?v=3','road-corridor.js?v=7','world-roadbed.js?v=11']){
    assert.ok(assets.includes(name)&&cache.includes(name),name);
  }
});

test('Sahara returns to coast at the level of crossing asphalt without lifting tyres along the rest of the dune loop', async()=>{
  const {WORLD_MAP_GRAPH}=await import('../assets/world-map-graph.js');
  const {buildWorldRouteGeometry}=await import('../assets/world-route-geometry.js');
  const {createWorldRoadLayout,createWorldRideSurface,createCoastSandApproach}=await import('../assets/ride-surface.js');
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), desert=graph.segments.find(s=>s.id==='sahara-dunes');
  const groundHeight=()=>-.71, layout=createWorldRoadLayout(desert,()=>0);
  const shore=createCoastSandApproach(layout,groundHeight,.108);
  const surface=createWorldRideSurface(new Map([[desert.id,layout]]),{groundHeight,sandApproaches:new Map([[desert.id,shore]])});
  for(const [m,lane] of [[9982,0],[9982,1.75],[9984,-1.75],[1,1.75]]){
    const ref={id:desert.id,ratio:m/desert.lengthMeters,direction:1},out={};
    assert.ok(surface.fitBicycle(ref,lane,1,out));
    near(out.frontY,.108,.015);near(out.rearY,.108,.015);
  }
  near(surface.sample({id:desert.id,ratio:.55,direction:1},1.75,{}).y,-.71);
  assert.ok(shore.meshes.every(patch=>patch.positions.every(Number.isFinite)));

});

test('at-grade opt-in joins adjust rendering only and cannot pull a true higher bridge into a bike lane', async()=>{
  const {connectWorldCrossingHeights}=await import('../assets/world-crossing-heights.js');
  const lower={id:'link',from:'j',to:'x',lengthMeters:100,mapPoints:[[0,0],[0,100]],elevationProfile:[[0,12],[100,12]]};
  const upper={id:'road',from:'j',to:'y',lengthMeters:100,mapPoints:[[1,0],[1,100]],elevationProfile:[[0,13],[100,13]]};
  const rule={id:'link',pair:'road',side:'start',span:[0,40],plateau:[10,25],maxDelta:1.9};
  connectWorldCrossingHeights([lower,upper],p=>p[0][1],[rule]);
  near(lower.surfaceElevation(.16),13,.05);
  near(lower.surfaceElevation(.75),12);
  assert.deepEqual(lower.elevationProfile,[[0,12],[100,12]]);
  const far={...lower,surfaceElevation:undefined,surfaceVertexElevation:undefined};
  const overpass={...upper,elevationProfile:[[0,20],[100,20]]};
  connectWorldCrossingHeights([far,overpass],p=>p[0][1],[rule]);
  near(far.surfaceElevation(.16),12);
});

test('wooden deck meets both approaches at equal ride height without touching grade data',async()=>{
 const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
 const m=240;const s={id:'trail-bridge',kind:'trail',from:'a',to:'b',mapPoints:[[0,0],[0,m]],lengthMeters:m,elevationProfile:[[0,30],[m,54]]};
 const bridge={at:.55,x:0,z:m*.55,tx:0,tz:1,deckWidthMeters:2.55,deckLengthMeters:4.6};
 const profile=JSON.stringify(s.elevationProfile), road=createWorldRoadLayout(s,(_,d)=>30+d*.1,{bridges:[bridge]});
 const [d]=road.decks, surface=createWorldRideSurface(new Map([[s.id,road]]));
 for (const point of [d.from,d.to]) for (const side of [-1,0,1]) {
  const x = t=>surface.sample({id:s.id,ratio:t,direction:1},side,{}).y;
  assert.ok(Math.abs(x(point-.05/m)-x(point+.05/m))<.035);
  near(road.row(point).a[1],d.y,.00002);near(road.row(point).b[1],d.y,.00002);
 }
 near(road.row(.3).a[1],30+.3*m*.1+.12,.00002);
 assert.equal(JSON.stringify(s.elevationProfile),profile);
});

test('curved trail joins a straight deck without a lateral step or lost tyre in either direction',async()=>{
  const {createWorldRoadLayout,createWorldRideSurface}=await import('../assets/ride-surface.js');
  const leg={id:'bend',kind:'trail',from:'a',to:'b',lengthMeters:100,mapPoints:[[-6,0],[0,50],[-6,100]]};
  const bridge={at:.5,x:0,z:50,tx:0,tz:1,deckWidthMeters:2.55,deckLengthMeters:6};
  const layout=createWorldRoadLayout(leg,()=>50,{bridges:[bridge]});
  const surface=createWorldRideSurface(new Map([[leg.id,layout]]));
  const [deck]=layout.decks;
  for(const ratio of [deck.from,deck.to])for(const direction of [1,-1])for(const lane of [-1.75,0,1.75]){
    let prior;
    for(let i=-35;i<=35;i++){
      const ref={id:leg.id,ratio:ratio+direction*i*.025/layout.mapLength,direction};
      const p=surface.sample(ref,lane,{});
      assert.ok(surface.fitBicycle(ref,lane,1,{}));
      if(prior)assert.ok(Math.hypot(p.x-prior.x,p.y-prior.y,p.z-prior.z)<.06);
      prior=p;
    }
  }
});

test('dense road samples still support both axles without filling a missing surface',async()=>{
  const {createRibbonRideSurface,tyreHeightOnRibbon,placeBicycleOnRoad}=await import('../assets/ride-surface.js');
  const road=createRibbonRideSurface([{from:0,to:1,steps:400}],ratio=>({
    a:[-2,ratio,ratio*10],b:[2,ratio,ratio*10],aLane:-2,bLane:2
  }));
  const center=road.sample(.5,0,.3,{});
  const height=(x,z,y)=>tyreHeightOnRibbon(road,.5,5,s=>s/10,x,z,y);
  assert.equal(road.heightAt(.5,0,5.63,.5),undefined);
  assert.ok(placeBicycleOnRoad(center,height,1,{}).grounded);
  assert.equal(height(3,5,.5),undefined);
  assert.equal(height(0,8,.5),undefined);
});
