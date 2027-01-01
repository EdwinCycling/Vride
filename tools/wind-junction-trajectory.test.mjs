import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const f=compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id==='windy-ride'));
const b=compileWorldCircuit(graph,{id:'reverse-qa',name:'QA',start:'coast-start',edges:['-bay-to-coast-start','-windy-canyon']});
const runtime=c=>createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});
const forward=runtime(f),reverse=runtime(b);
const norm=p=>Math.hypot(p.tx,p.tz);
test('fixed two-leg Windkloof retains its 11m each side rounded optical trajectory, exact distance and profile',()=>{
 assert.equal(f.distanceMeters,14100);
 const fr=forward.sampleSurfaceAt(10000),rr=reverse.sampleSurfaceAt(4100);
 assert.ok(fr.windTurn);assert.ok(rr.windTurn);
 assert.ok(Math.hypot(fr.windTurn.x-rr.windTurn.x,fr.windTurn.z-rr.windTurn.z)<1e-8);
 assert.ok(Math.hypot(fr.windTurn.tx+rr.windTurn.tx,fr.windTurn.tz+rr.windTurn.tz)<1e-8);
 assert.equal(forward.sampleSurfaceAt(9988).windTurn,undefined);
 assert.equal(forward.sampleSurfaceAt(10012).windTurn,undefined);
 const free=createWorldRouteRuntime({graph,startNodeId:'coast-start'});
 assert.equal(free.sampleSurfaceAt(10000).windTurn,undefined);
 const other=runtime(compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id==='windy-greenfell')));
 assert.equal(other.sampleSurfaceAt(10000).windTurn,undefined);
 for(let m=-11;m<=11;m+=.25){const p=forward.sampleSurfaceAt(10000+m).windTurn,q=reverse.sampleSurfaceAt(4100-m).windTurn;assert.ok(p&&q);assert.ok(norm(p)>.999);assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-8);assert.ok(Math.hypot(p.tx+q.tx,p.tz+q.tz)<1e-8);assert.ok(Math.abs(forward.sampleAt(10000+m).elevationMeters-reverse.sampleAt(4100-m).elevationMeters)<1e-8);}
 forward.advance(14100); assert.equal(forward.getState().progressMeters,14100);
});
test('existing rendered strips and junction fan support rounded optical trajectory and both bicycle tyres',()=>{
 const samplers=new WeakMap();const height=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m)};
 const hubs=connectStreetFanLevels(graph,height);
 const layouts=new Map(graph.segments.filter(s=>s.id==='windy-canyon'||s.id==='bay-to-coast-start').map(e=>[e.id,createWorldRoadLayout(e,height)]));
 const surface=createWorldRideSurface(layouts,{aprons:hubs});
 for(const [r,join] of [[forward,10000],[reverse,4100]])for(let m=-11;m<=11;m+=.5){const ref=r.sampleSurfaceAt(join+m);for(const lane of [-1,0,1]){const p=surface.sample(ref,lane,{});assert.ok(p&&p.windTurn,join+m);assert.ok(Number.isFinite(surface.heightAt(p,p.x,p.z,p.y)));const bike={};const fitted=surface.fitBicycle(ref,lane,1,bike);assert.ok(fitted,JSON.stringify({m,lane,bike}));}}
});
import {previewRideCorner,trimRideCornerSpeed,CORNER_LATERAL_ACCEL,CORNER_PLANNING_DECEL} from '../assets/ride-cornering.js';
test('rounded approach uses existing speed envelope before the tight turn, not an instant steering snap',()=>{
 const frame=m=>forward.sampleAt(Math.max(0,m));
 const curve=previewRideCorner(frame,9995,25/3.6),approach=previewRideCorner(frame,9988,25/3.6),early=previewRideCorner(frame,9970,25/3.6);
 // At this measured radius the apex limit follows v²κ <= lateral acceleration.
 assert.ok(Math.abs(curve.curvature)>.25,curve.curvature);
 assert.ok(curve.maxSpeed**2*Math.abs(curve.curvature)<=CORNER_LATERAL_ACCEL+1e-8,curve);
 // The approach is constrained by the distance available for deceleration.
 const envelope=Math.min(...approach.brakeConstraints.map(p=>Math.sqrt(p.targetSpeed**2+2*CORNER_PLANNING_DECEL*(p.station-9988))));
 assert.ok(Math.abs(approach.maxSpeed-envelope)<1e-8);
 assert.ok(early.maxSpeed>25/3.6&&approach.maxSpeed<25/3.6&&approach.maxSpeed>curve.maxSpeed);
 const slowed=trimRideCornerSpeed(25/3.6,approach.maxSpeed,.1);
 assert.ok(slowed<25/3.6&&slowed>approach.maxSpeed,'braking is gradual');
 assert.equal(trimRideCornerSpeed(25/3.6,early.maxSpeed,.1),25/3.6,'no premature braking');
 const points=Array.from({length:89},(_,i)=>forward.sampleSurfaceAt(9989+i*.25).windTurn);
 let minRadius=Infinity,maxAngle=0;
 for(let i=1;i<points.length-1;i++){const a=points[i-1],p=points[i],b=points[i+1];
  const d1=Math.hypot(p.x-a.x,p.z-a.z),d2=Math.hypot(b.x-p.x,b.z-p.z),d3=Math.hypot(b.x-a.x,b.z-a.z);
  const cross=Math.abs((p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x));
  if(cross>1e-8)minRadius=Math.min(minRadius,d1*d2*d3/(2*cross));
  maxAngle=Math.max(maxAngle,Math.abs(Math.atan2(a.tx*p.tz-a.tz*p.tx,a.tx*p.tx+a.tz*p.tz))*180/Math.PI);
 }
 assert.ok(minRadius>3,minRadius);assert.ok(maxAngle<8,maxAngle);
});
const checkedNames=['windy-ride','coral-passage-windy','coral-passage-windy-greenfell','emerald-canopy-windy','emerald-canopy-windy-greenfell','fjord-frost-windy-greenfell'];
const reverseEdges=edges=>[...edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e);
const joinOf=plan=>{let s=0;for(let i=0;i<plan.legs.length-1;i++){const a=plan.legs[i],b=plan.legs[i+1];s+=graph.segments.find(e=>e.id===a.edgeId).lengthMeters;if(a.edgeId==='windy-canyon'&&b.edgeId==='bay-to-coast-start'||a.edgeId==='bay-to-coast-start'&&b.edgeId==='windy-canyon')return s;}throw Error(plan.id);};

test('only the six checked named full circuits and exact reverse itineraries reuse the identical proven Windkloof/Bay turn',()=>{
 const samplers=new WeakMap();const height=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m)};
 const hubs=connectStreetFanLevels(graph,height);
 const layouts=new Map(graph.segments.filter(s=>s.id==='windy-canyon'||s.id==='bay-to-coast-start').map(e=>[e.id,createWorldRoadLayout(e,height)]));
 const surface=createWorldRideSurface(layouts,{aprons:hubs});
 let contacts=0;const referenceRun=runtime(f);
 for(const c of WORLD_CIRCUITS){const plan=compileWorldCircuit(graph,c),r=runtime(plan);
   if(!checkedNames.includes(c.id)){for(let i=0;i<=100;i++)assert.equal(r.sampleSurfaceAt(plan.distanceMeters*i/100).windTurn,undefined,c.id);continue;}
   const reversePlan=compileWorldCircuit(graph,{...c,id:c.id+'-reverse-proof',edges:reverseEdges(c.edges)}),rr=runtime(reversePlan),join=joinOf(plan),rJoin=joinOf(reversePlan);
   assert.ok(Math.abs(join+rJoin-plan.distanceMeters)<.001);assert.ok(Math.abs(plan.distanceMeters-reversePlan.distanceMeters)<.001);
   for(let d=-11;d<=11;d+=.5){const x=r.sampleSurfaceAt(join+d),y=rr.sampleSurfaceAt(rJoin-d);const t=x.windTurn,u=y.windTurn,reference=referenceRun.sampleSurfaceAt(10000+d).windTurn;
    assert(t&&u&&reference,c.id+' '+d);assert(Math.hypot(t.x-reference.x,t.z-reference.z)<1e-8);assert(Math.hypot(t.x-u.x,t.z-u.z)<1e-8);assert(Math.hypot(t.tx+u.tx,t.tz+u.tz)<1e-8);
    assert.ok(Math.abs(r.sampleAt(join+d).elevationMeters-referenceRun.sampleAt(10000+d).elevationMeters)<1e-8,JSON.stringify({id:c.id,d,actual:r.sampleAt(join+d).elevationMeters,ref:referenceRun.sampleAt(10000+d).elevationMeters}));
    for(const ref of [x,y])for(const lane of [-1,0,1]){const p=surface.sample(ref,lane,{});assert(p?.windTurn,c.id+' '+d+' '+lane);assert(Number.isFinite(surface.heightAt(p,p.x,p.z,p.y)));const fitted=surface.fitBicycle(ref,lane,1,{});assert(fitted,c.id+' '+d+' '+lane);contacts++;}
   }
   for(const o of [-11.01,11.01])assert.equal(r.sampleSurfaceAt(join+o).windTurn,undefined,c.id);
   for(let s=0;s<plan.distanceMeters;s+=79)if(Math.abs(s-join)>11.00001)assert.equal(r.sampleSurfaceAt(s).windTurn,undefined,c.id);
   r.advance(plan.distanceMeters);assert.ok(Math.abs(r.getState().progressMeters-plan.distanceMeters)<.001);
 }
 assert.equal(contacts,checkedNames.length*45*2*3);
});

test('free ride, unrelated closed plans, finite trials, extension races and changed approach guards remain excluded',()=>{
 const free=createWorldRouteRuntime({graph,startNodeId:'coast-start'});assert.equal(free.sampleSurfaceAt(10000).windTurn,undefined);
 const custom=compileWorldCircuit(graph,{id:'arbitrary',name:'Custom',start:'coast-start',edges:['windy-canyon','bay-to-coast-start','windy-canyon','bay-to-coast-start']});assert.equal(runtime(custom).sampleSurfaceAt(10000).windTurn,undefined);
 const finite=compileWorldCircuit(graph,{id:'finite',name:'Time trial',start:'coast-start',edges:['windy-canyon','bay-to-coast-start','coast-west']},{allowOpen:true});assert.equal(createWorldRouteRuntime({graph,startNodeId:finite.start,itinerary:finite.legs,finite:true}).sampleSurfaceAt(10000).windTurn,undefined);
 for(const c of WORLD_CIRCUITS.filter(r=>checkedNames.includes(r.id)&&r.id!=='windy-ride')){const plan=compileWorldCircuit(graph,c),race=createWorldRouteRuntime({graph,startNodeId:plan.start,itinerary:plan.legs,raceMode:true});assert.equal(race.sampleSurfaceAt(joinOf(plan)).windTurn,undefined,c.id);}
 assert.ok(createWorldRouteRuntime({graph,startNodeId:f.start,itinerary:f.legs,raceMode:true}).sampleSurfaceAt(10000).windTurn,'preserve prior two-leg race behavior');
});
