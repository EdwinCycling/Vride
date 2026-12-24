import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedRoadCorridor, sharedRoadOptionsFor, makeRoadSeamClipper, subtractPavementTriangle } from '../assets/road-corridor.js';
import { buildWorldRouteGeometry, routePolylineLength } from '../assets/world-route-geometry.js';
import { WORLD_GPX_ROUTES } from '../assets/world-gpx-route-data.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { createElevationProfileSampler, createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { createWorldRoadLayout } from '../assets/ride-surface.js';

test('multi-lap Vlaanderen shares one physical road while keeping the route source and distance untouched', () => {
  const segments = buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.filter(s=>s.kind==='gpx-route');
  const removed = {};
  for (const segment of segments) {
    const source = JSON.stringify(segment.elevationProfile);
    const original = JSON.stringify(segment.mapPoints);
    const elevation = createElevationProfileSampler(segment.elevationProfile);
    const c = createSharedRoadCorridor(segment.mapPoints,ratio=>elevation(ratio*segment.lengthMeters),sharedRoadOptionsFor(segment));
    assert.equal(JSON.stringify(segment.elevationProfile),source);
    assert.equal(JSON.stringify(segment.mapPoints),original);
    assert.equal(c.ribbonScale(0),1);
    assert.ok(c.ribbonScale(1)>.999);
    removed[segment.id] = c.ranges.reduce((a,r)=>a+Math.max(0,(r.to-r.from)*c.length-48),0);
    let previous=c.sample(0);
    for(let meters=1;meters<c.length;meters++){
      const p=c.sample(meters/c.length);
      assert.ok([p.x,p.z,p.y].every(Number.isFinite));
      // GPS projection used to create 2.8 m camera jumps on a 1 m advance.
      const maxStep=segment.id==='tuesday-flanders-route' ? 1.10 : 1.45;
      assert.ok(Math.hypot(p.x-previous.x,p.z-previous.z)<maxStep,
        `${segment.id}: camera jumped at ${meters} metres`);
      previous=p;
    }
  }
  assert.ok(removed['tuesday-flanders-route']>10_500,JSON.stringify(removed));
  assert.ok(removed['tuesday-border-route']>3_000,JSON.stringify(removed));
  assert.equal(removed['pienza-route'],0,'new authored Pienza must not reuse overlapping pavement');
  assert.ok(removed['leuven-city-route']<310,JSON.stringify(removed));
});

test('second directions use the same road, not parallel lanes, bridges, or perpendicular crossings', () => {
  const U=[[0,0],[360,0],[410,40],[375,80],[350,2],[0,2]];
  const shared=createSharedRoadCorridor(U,()=>44);
  assert.ok(shared.ranges.length);
  const a=shared.sample(.17), b=shared.sample(.83);
  assert.equal(b.z,0);
  assert.equal(a.z,0);
  assert.equal(shared.ribbonScale(.83),0);
  const parallel=U.map(([x,z],i)=>[x,i>=4?z+3:z]);
  assert.equal(createSharedRoadCorridor(parallel,()=>44).ranges.length,0);
  assert.equal(createSharedRoadCorridor(U,ratio=>ratio<.5?44:54).ranges.length,0);
  const crossing=[[0,0],[400,0],[400,-100],[200,-140],[200,100]];
  assert.equal(createSharedRoadCorridor(crossing,()=>44).ranges.length,0);
});

test('runtime follows one physical pavement in both directions and keeps actual elevation on the route profile', () => {
  const full = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const road = full.segments.find(edge=>edge.id==='tuesday-flanders-route');
  const graph = {...full,segments:[road],nodes:full.nodes.filter(node=>[road.from,road.to].includes(node.id)),junctions:[]};
  const forward = createWorldRouteRuntime({graph,startNodeId:road.from});
  const elevation = createElevationProfileSampler(road.elevationProfile);
  road.sharedRoad = createSharedRoadCorridor(road.mapPoints,r=>elevation(r*road.lengthMeters));
  assert.equal(road.sharedRoad.ranges.length,1);
  const corridorRun = road.sharedRoad.ranges[0], ratio = corridorRun.from*.35+corridorRun.to*.65;
  const before = forward.sampleAt(ratio*road.lengthMeters);
  const shared = road.sharedRoad.sample(ratio);
  const rider = createWorldRouteRuntime({graph,startNodeId:road.from});
  const current = rider.sampleAt(ratio*road.lengthMeters);
  assert.ok(Math.hypot(current.x-shared.x,current.z-shared.z)<1e-8);
  assert.equal(current.y,shared.y);
  assert.equal(current.elevationMeters,before.elevationMeters);
  const reverse = createWorldRouteRuntime({graph,startNodeId:road.to,direction:'reverse'});
  const backward = reverse.sampleAt((1-ratio)*road.lengthMeters);
  assert.ok(Math.hypot(current.x-backward.x,current.z-backward.z)<1e-8);
  assert.ok(Math.abs(current.elevationMeters-backward.elevationMeters)<1e-8);
  const step = 37;
  rider.advance(ratio*road.lengthMeters);
  rider.turnAround();
  assert.ok(Math.hypot(rider.getState().position.x-current.x,rider.getState().position.z-current.z)<1e-8);
  rider.advance(step);
  const retraced = rider.getState().position;
  const expected = beforeReverse(ratio*road.lengthMeters-step);
  assert.ok(Math.hypot(retraced.x-expected.x,retraced.z-expected.z)<1e-8);
  assert.ok(Math.abs(retraced.elevationMeters-expected.elevationMeters)<1e-8);
  function beforeReverse(at) { return reverse.sampleAt(road.lengthMeters-at); }
});

test('secondary pavement is physically cut and welded to the unique asphalt footprint', () => {
  const section = x => [[x,72,-3.5],[x,72,3.5]];
  const first = {from:0,to:.1,steps:5};
  const clipper = makeRoadSeamClipper({length:1000,isSeam:r=>r>.4},[first],r=>section(100*r));
  const triangle = [[4,74,0,0,0],[4,74,5,0,1],[6,74,4,1,1]];
  const result = clipper.clip(.45,triangle);
  assert.notEqual(result[0],triangle);
  assert.ok(result.length >= 1);
  assert.ok(result.flat().every(v=>v[2]>=3.5-1e-8), 'no secondary geometry on or under the existing pavement');
  assert.ok(result.flat().filter(v=>Math.abs(v[2]-3.5)<1e-8).every(v=>Math.abs(v[1]-72)<1e-8), 'the pavement seam is welded');
  assert.deepEqual(clipper.clip(.38,triangle), [triangle], 'away from the merge the road stays whole');
  assert.equal(clipper.surfaceHeight(4,0,74),72,'camera samples the emitted pavement rather than the GPX altitude');
  assert.equal(clipper.surfaceHeight(4,0,83),undefined,'a bridge at a different height is not snapped to the lower deck');
  const upper=triangle.map(v=>[v[0],v[1]+6,...v.slice(2)]);
  assert.deepEqual(clipper.clip(.45,upper),[upper], 'different-height road can cross above the junction');
  assert.deepEqual(subtractPavementTriangle([[2,0,1],[3,0,1],[2,0,2]],[[0,0,0],[8,0,0],[0,0,8]]),[]);
});

test('Pienza reverse replay cannot cover its own road with a ghost ribbon 7 metres higher', () => {
  // Keep the original reverse-replay regression against the underlying recording.
  const source=WORLD_GPX_ROUTES.find(route=>route.id==='pienza');
  const originalGraph={...WORLD_MAP_GRAPH,segments:WORLD_MAP_GRAPH.segments.map(segment=>segment.id!=='pienza-route'?segment:{
    ...segment,lengthMeters:source.lengthMeters,elevationProfile:source.elevationProfile,
    geometryPoints:source.geometryPoints,mapPoints:source.mapPoints,forwardAlignment:undefined
  })};
  const edge=buildWorldRouteGeometry(originalGraph).segments.find(r=>r.id==='pienza-route');
  const profile=JSON.stringify(edge.elevationProfile), elevation=createElevationProfileSampler(edge.elevationProfile);
  const height=r=>elevation(r*edge.lengthMeters);
  const c=createSharedRoadCorridor(edge.mapPoints,height,sharedRoadOptionsFor(edge));
  assert.ok(c.ranges.some(({from,to})=>(to-from)*edge.lengthMeters>8000),'one continuous reverse replay');
  for(let m=19655;m<=19720;m++){
    const ratio=m/edge.lengthMeters;
    assert.equal(c.pavementRanges(ratio-.00001,ratio+.00001).length,0);
    assert.ok(Math.abs(c.sample(ratio).y-height(ratio))>5,'this is a genuinely separate optical Y');
  }
  assert.ok(Math.abs(c.sample(13558/edge.lengthMeters).y-c.sample(19702/edge.lengthMeters).y)<.12);
  assert.equal(JSON.stringify(edge.elevationProfile),profile);
  const ordinary=createSharedRoadCorridor(edge.mapPoints,height);
  assert.equal(ordinary.ribbonScale(19702/edge.lengthMeters),1,'do not silently relax the bridge rule on other routes');
  assert.equal(c.pavementRanges(26915/edge.lengthMeters,27000/edge.lengthMeters).length,0,'fourth pass uses the already certified surface');
  assert.equal(c.pavementRanges(10695/edge.lengthMeters,11631/edge.lengthMeters).length,0,'second pass has the same physical road throughout');
});

test('Borderlands certifies a whole forward replay and rejects a vertically separate road', () => {
  const edge=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(r=>r.id==='tuesday-border-route');
  const elevation=createElevationProfileSampler(edge.elevationProfile);
  const c=createSharedRoadCorridor(edge.mapPoints,r=>elevation(r*edge.lengthMeters),sharedRoadOptionsFor(edge));
  assert.equal(c.ranges.length,1);
  assert.ok(c.ranges[0].from*edge.lengthMeters<17630);
  assert.ok((c.ranges[0].to-c.ranges[0].from)*edge.lengthMeters>12600);
  assert.equal(c.pavementRanges(17800/edge.lengthMeters,18070/edge.lengthMeters).length,0);
  assert.ok(Math.abs(c.sample(17915/edge.lengthMeters).y-c.sample(346/edge.lengthMeters).y)<.12);
  assert.ok(Math.abs(c.sample(17915/edge.lengthMeters).y-elevation(17915))>6);

  const bridge=[[0,0],[1500,0],[1550,20],[1450,45],[0,45],[0,1],[1400,1]];
  // A deliberately wide confidence envelope alone is insufficient to erase
  // a consistently higher viaduct, even when the planar paths nearly match.
  const sourceLength=routePolylineLength(bridge), phase=(sourceLength-1400)/sourceLength;
  const replay={calibratedReplays:[
    {from:phase+.007,to:1,phase,tolerance:.004,direction:1,height:14,gap:5,confidence:4.7}
  ]};
  const stacked=createSharedRoadCorridor(bridge,r=>r<phase?100:109,replay);
  assert.equal(stacked.ranges.length,0);
  const signedDrift=createSharedRoadCorridor(bridge,r=>r<phase?100:r<(1+phase)/2?92:108,replay);
  assert.ok(signedDrift.ranges.length>0,'same alignment is allowed only with road-like signed drift evidence');
});

test('Borderlands shared-pavement entrance has no metre-scale vertical wall after the overpass',()=>{
  const edge=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(r=>r.id==='tuesday-border-route');
  const elevation=createElevationProfileSampler(edge.elevationProfile);
  const c=createSharedRoadCorridor(edge.mapPoints,r=>elevation(r*edge.lengthMeters),sharedRoadOptionsFor(edge));
  const prior=c.sample(17578/edge.lengthMeters),next=c.sample(17648/edge.lengthMeters);
  assert.ok(Math.abs(prior.y-elevation(17578))<.03,'preserve underpass approach clearance');
  assert.ok(Math.abs(next.y-c.sample(c.pavementOwnerAt(17648/edge.lengthMeters).ratio).y)<.12);
  for(let m=17579;m<=17648;m++){
    const a=c.sample((m-1)/edge.lengthMeters),b=c.sample(m/edge.lengthMeters);
    assert.ok(Math.abs(b.y-a.y)<.22,`vertical step at ${m}: ${b.y-a.y} m`);
  }
});


test('Borderlands replay seam triangles and the tyre support both remain gradual after clipping',()=>{
 const edge=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(r=>r.id==='tuesday-border-route');
 const elevation=createElevationProfileSampler(edge.elevationProfile);const heightAt=(_profile,m)=>elevation(m);
 edge.sharedRoad=createSharedRoadCorridor(edge.mapPoints,r=>elevation(r*edge.lengthMeters),sharedRoadOptionsFor(edge));
 const layout=createWorldRoadLayout(edge,heightAt), pieces=layout.chunks.flatMap(c=>c.runs);
 const row=r=>{const p=layout.row(r);return[p.a,p.b]},clip=makeRoadSeamClipper(edge.sharedRoad,pieces,row);
 for(const piece of pieces){
  if(piece.to*edge.lengthMeters<17578||piece.from*edge.lengthMeters>17650)continue;
  let a=row(piece.from);
  for(let i=1;i<=piece.steps;i++){
   const r=piece.from+(piece.to-piece.from)*i/piece.steps,b=row(r),m=r*edge.lengthMeters;
   if(m>=17578&&m<=17650)for(const tri of [[a[0],a[1],b[0]],[a[1],b[1],b[0]]])for(const poly of clip.clip(r,tri)){
    for(let k=0;k<poly.length;k++){
     const p=poly[k],q=poly[(k+1)%poly.length],gap=Math.hypot(p[0]-q[0],p[2]-q[2]);
     assert.ok(Math.abs(p[1]-q[1])<=.23*gap+.006,`steep clipped triangle at ${m}`);
    }
   }
   a=b;
  }
 }
 let prev;
 for(let m=17578;m<=17650;m++){
  const [a,b]=row(m/edge.lengthMeters),x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,y=(a[1]+b[1])/2;
  const ground=clip.surfaceHeight(x,z,y);
  assert.ok(Number.isFinite(ground),`missing tyre surface at ${m}`);
  assert.ok(Math.abs(ground-y)<.15,`wrong road ownership at ${m}`);
  if(prev!==undefined)assert.ok(Math.abs(ground-prev)<.23,`step at ${m}`);
  prev=ground;
 }
});


test('Borderlands approach stays physically separated until the two road heights agree',()=>{
 const edge=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(r=>r.id==='tuesday-border-route');
 const elevation=createElevationProfileSampler(edge.elevationProfile);const length=edge.lengthMeters;
 const c=createSharedRoadCorridor(edge.mapPoints,r=>elevation(r*length),sharedRoadOptionsFor(edge));
 const owner=Array.from({length:401},(_,i)=>c.sample((i*.25)/length));
 for(let m=17578;m<=17648;m+=.5){
  const p=c.sample(m/length);let d=Infinity,y;
  for(let i=1;i<owner.length;i++){const a=owner[i-1],b=owner[i],x=b.x-a.x,z=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z)));const gap=Math.hypot(p.x-a.x-x*t,p.z-a.z-z*t);if(gap<d){d=gap;y=a.y+t*(b.y-a.y);}}
  if(d<7.5)assert.ok(Math.abs(y-p.y)<.045,`overlapping asphalt at ${m}: ${d}m horizontal / ${y-p.y}m vertical`);
 }
 assert.ok(c.pavementOwnerAt(17650/length).ratio<.01,'fully joined the earlier road');
});


import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import crypto from 'node:crypto';
test('short certified level Leuven replay owns one carriageway without changing source distance, elevation or route selection',()=>{
 const full=buildWorldRouteGeometry(WORLD_MAP_GRAPH),road=full.segments.find(e=>e.id==='leuven-city-route'),L=road.lengthMeters,source=crypto.createHash('sha256').update(JSON.stringify([road.mapPoints,road.elevationProfile])).digest('hex');assert.equal(source,'8daaed1fe91bac932f1d715adc32e12d32afa880ed5ddc0b129ed26c1e1ca325');assert.equal(L,15409);
 const routes=WORLD_CIRCUITS.filter(r=>['leuven-city','lowlands-duo','four-gpx-grand-tour','total-all'].includes(r.id)),fingerprint=()=>routes.map(r=>{const c=compileWorldCircuit(full,r);return {distance:c.distanceMeters,ascent:c.ascentMeters,legs:c.legs,finish:c.finishNodeId,closed:c.closed};});const before=fingerprint(),climbs=JSON.stringify(road.climbs??[]);
 const graph={...full,segments:[road],nodes:full.nodes.filter(n=>[road.from,road.to].includes(n.id)),junctions:[]};let old=createWorldRouteRuntime({graph,startNodeId:road.from});const heights=Array.from({length:Math.ceil(L)+1},(_,m)=>old.sampleAt(Math.min(L-.0001,m)).elevationMeters);
 const h=createElevationProfileSampler(road.elevationProfile),c=createSharedRoadCorridor(road.mapPoints,r=>h(r*L),sharedRoadOptionsFor(road));assert.equal(c.ranges.length,1);const band=c.ranges[0];assert.ok(band.from*L>=15250&&band.from*L<=15264);assert.ok(band.to*L>=15408);assert.equal(c.pavementRanges(15290/L,15380/L).length,0);assert.ok(c.ribbonScale(0)>.999&&c.ribbonScale(1)>.999);
 for(let m=15290;m<=15380;m+=5){const r=m/L,o=c.pavementOwnerAt(r),p=c.sample(r),q=c.sample(o.ratio);assert.ok(Math.abs((m-o.ratio*L)-15258.25)<1);assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-8);assert.ok(Math.abs(p.y-q.y)<1e-8);}
 // The certificate is invalid if the supposed same-level passage has different altitude; ordinary bridge guard still applies.
 const raised=createSharedRoadCorridor(road.mapPoints,r=>h(r*L)+(r*L>15240?1:0),sharedRoadOptionsFor(road));assert.equal(raised.ranges.length,0);
 road.sharedRoad=c;assert.deepEqual(fingerprint(),before);assert.equal(JSON.stringify(road.climbs??[]),climbs);assert.equal(crypto.createHash('sha256').update(JSON.stringify([road.mapPoints,road.elevationProfile])).digest('hex'),source);
 const f=createWorldRouteRuntime({graph,startNodeId:road.from}),r=createWorldRouteRuntime({graph,startNodeId:road.to,direction:'reverse'});for(let m=0;m<L;m++){const p=f.sampleAt(m);assert.equal(p.elevationMeters,heights[m],`recorded elevation ${m}`);if(m>=15245){const q=r.sampleAt(L-m);assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-6);assert.ok(Math.abs(p.elevationMeters-q.elevationMeters)<1e-8);}}
 // Ground surface is a full 7m carriageway at both seams and through deduplicated centre/edges.
 const layout=createWorldRoadLayout(road,(p,d)=>h(d)),ranges=c.pavementRanges(0,1).map(r=>({...r,steps:Math.ceil((r.to-r.from)*L/2.5)})),row=r=>{const x=layout.row(r);return [x.a,x.b];},clip=makeRoadSeamClipper(c,ranges,row);
 for(let m=15245;m<=15404;m+=2){const [a,b]=row(m/L);for(let t of [.01,.25,.5,.75,.99]){const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t,ground=clip.surfaceHeight(x,z,y);assert.ok(Number.isFinite(ground),`missing tyre surface ${m}/${t}`);assert.ok(Math.abs(ground-y)<.15,`wrong road ownership ${m}/${t}`);}}
});
