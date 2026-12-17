import test from 'node:test';import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';import{WORLD_CIRCUITS,compileWorldCircuit}from '../assets/world-circuits.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
for(const id of ['windy-ride','pine-mtb','sahara'])test(`${id}: complete circuit is continuous, finite and returns to start`,()=>{const route=compileWorldCircuit(graph,WORLD_CIRCUITS.find(r=>r.id===id)),ride=createWorldRouteRuntime({graph,startNodeId:route.start,itinerary:route.legs});let last=ride.sampleAt(0);for(let d=10;d<route.distanceMeters;d+=10){let p=ride.sampleAt(d);assert.ok([p.x,p.y,p.z].every(Number.isFinite));assert.ok(Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)<18,`${id} discontinuity at ${d}`);last=p;}ride.advance(route.distanceMeters+.01,{cadenceRpm:80,elapsedMs:1e7});assert.equal(ride.getState().circuitLeg,0);assert.ok(ride.getState().segmentProgressMeters<.1);});
test('Sahara has short dunes no higher than 50 metres and steepness at most 15%',()=>{const e=graph.segments.find(s=>s.id==='sahara-dunes');let h=e.elevationProfile;assert.ok(Math.max(...h.map(p=>p[1]))<=50);for(let i=1;i<h.length;i++)assert.ok(Math.abs((h[i][1]-h[i-1][1])/(h[i][0]-h[i-1][0]))<=.15);});

// The production ride, its camera profile and trainer receive the interpolated
// course, not just the straight-line slopes between the authored landmarks.
import {sampleRideGrade} from '../assets/ride-load-transition.js';
test('Sahara keeps its advertised 15% between landmarks, on both sides of every dune',()=>{
 const c=compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id==='sahara'),{includeProfileLegs:true});
 assert.equal(c.distanceMeters,10000); assert.equal(c.closed,true);
 const expected=[[700,30],[1800,36],[2900,45],[4000,30],[5100,36],[6200,45],[7300,30],[8400,36],[9500,30]];
 for(const sign of [1,-1]){
  const runtime=createWorldRouteRuntime({graph,startNodeId:c.start,direction:sign===1?'forward':'reverse',itinerary:c.legs});
  const y=d=>runtime.sampleAt(d).elevationMeters;
  for(const [m,h] of expected){assert.equal(y(sign===1?m:c.distanceMeters-m),h);assert.equal(c.profileLegs[0].sampleElevation(m),h);}
  for(let m=1;m<c.distanceMeters;m+=1){
   const grade=sampleRideGrade(y,m,{endMeters:c.distanceMeters});
   const local=100*(y(m+.125)-y(m-.125))/.25;
   assert.ok(Math.max(Math.abs(grade),Math.abs(local))<=15.001,`Sahara ${sign>0?'out':'back'} ${m} m: window ${grade}% / surface profile ${local}%`);
  }
 }
});
