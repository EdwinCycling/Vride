import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {getPienzaClimbs,createClimbTracker,rankPersonalClimbAttempts} from '../assets/ride-climb-records.js';
test('the real local GPX includes two marked climbs; synthetic closure is separate',()=>{
 const peaks=getPienzaClimbs(WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-route'));
 assert.deepEqual(peaks.map(p=>[p.startMeters,p.summitMeters,p.ascentMeters]),[[5618,8388,160],[13846,15210,79.1]]);
 assert.deepEqual(getPienzaClimbs(WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-close')),[]);
});
test('warn, time through stop, finish, and rearm; starts halfway and reversals do not rank',()=>{
 const c={id:'a',segmentId:'r',profileKey:'a:v1',startMeters:10,summitMeters:90};
 const tr=createClimbTracker([c]);
 const tick=(progressMeters,elapsedSeconds,lap=1,direction='forward')=>tr.tick({progressMeters,elapsedSeconds,lap,direction,segmentId:'r'});
 assert.equal(tick(0,0).upcoming.distanceMeters,10);
 assert.equal(tick(20,20).active.elapsedSeconds,10);
 tick(20,80);
 const first=tick(100,160).finished;
 assert.equal(first.elapsedSeconds,140);
 assert.equal(tick(50,165,2).active,null);
 assert.equal(tick(100,190,2).finished,null);
 assert.equal(tick(0,195,2).finished,null);
 tick(20,215,2);
 const second=tick(100,255,2).finished;
 assert.equal(second.elapsedSeconds,45);
 tick(0,260,3);tick(20,270,3);tick(40,290,3,'reverse');
 assert.equal(tick(100,300,3).finished,null);
 const r={id:'r',startedAt:'2026-12-19',climbResults:[first,second,{...first,lap:3,elapsedSeconds:4,complete:false}]};
 assert.deepEqual(rankPersonalClimbAttempts([r,r],'a:v1').map(x=>x.elapsedSeconds),[45,140]);
 assert.deepEqual(rankPersonalClimbAttempts([r],'a:v2'),[]);
});

import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
test('reverse Pienza is a named selectable closed itinerary and ranks only reverse-climb efforts',()=>{
 const graph=WORLD_MAP_GRAPH;
 const circuit=compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id==='pienza-reverse'));
 assert.equal(circuit.distanceMeters,17899);
 assert.deepEqual(circuit.legs.map(l=>[l.edgeId,l.reverse]),[['pienza-close',true],['pienza-route',true]]);
 const rt=createWorldRouteRuntime({graph,startNodeId:circuit.start,itinerary:circuit.legs});
 for(const d of [circuit.distanceMeters,2*circuit.distanceMeters]){
  const a=rt.sampleAt(0),b=rt.sampleAt(d);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.01,'same start/finish every lap');
 }
 assert.equal(rt.turnAround().type,'turnaround-unavailable');
 const seg=graph.segments.find(s=>s.id==='pienza-route');
 const rev=getPienzaClimbs(seg,'reverse'),fwd=getPienzaClimbs(seg);
 assert.equal(rev.length,3);
 const h=createElevationProfileSampler(seg.elevationProfile);
 const pace=createClimbTracker([...rev,...fwd]);
 const complete=[];
 for(let lap=1;lap<=2;lap++){
  for(let d=0;d<seg.lengthMeters;d+=10){
    const t=pace.tick({segmentId:seg.id,direction:'reverse',lap,progressMeters:d,elapsedSeconds:lap*20000+d});
    if(t.finished)complete.push(t.finished);
    if(d===0)assert.equal(t.upcoming.name,rev[0].name);
  }
 }
 assert.equal(complete.length,6);
 for(const c of rev){
  assert.ok(h(seg.lengthMeters-c.summitMeters)>h(seg.lengthMeters-c.startMeters));
  assert.equal(rankPersonalClimbAttempts([{id:'test',climbResults:complete}],c.profileKey).length,2);
 }
 assert.equal(rankPersonalClimbAttempts([{id:'test',climbResults:complete}],fwd[0].profileKey).length,0);
});
