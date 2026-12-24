import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {getPienzaClimbs,createClimbTracker,rankPersonalClimbAttempts} from '../assets/ride-climb-records.js';
test('authored Pienza exposes exactly two forward climbs across its two segments',()=>{
 const main=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-route'),close=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-close');
 const forward=[...getPienzaClimbs(close),...getPienzaClimbs(main)];
 assert.deepEqual(forward.map(p=>[p.id,p.name,p.segmentId,p.startMeters,p.summitMeters,p.ascentMeters]),[
  ['pienza-1','La Balza della Val d’Orcia','pienza-close',350,3120,160],
  ['pienza-2','La Rampa dei Cipressi','pienza-route',3500,4864,79.1]
 ]);
 assert.equal(forward.filter(c=>c.direction==='forward').length,2);
});
test('Pienza reverse has exactly two independent measured-profile climb attempts; closure does not duplicate them',()=>{
 const main=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-route'),close=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-close');
 const reverse=[...getPienzaClimbs(main,'reverse'),...getPienzaClimbs(close,'reverse')];
 assert.deepEqual(reverse.map(p=>[p.id,p.segmentId,p.direction]),[
  ['pienza-rv-1','pienza-route','reverse'],['pienza-rv-2','pienza-route','reverse']
 ]);
 assert.ok(reverse.every(c=>c.summitMeters>c.startMeters&&c.ascentMeters>0));
 assert.notEqual(reverse[0].profileKey, getPienzaClimbs(main)[0].profileKey);
});
test('new authored Pienza climb fingerprint isolates historical records',()=>{
 const main=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-route'),climb=getPienzaClimbs(main)[0];
 assert.match(climb.profileKey,/^pienza-authored-v2:/);
 const historical={id:'old-ride',climbResults:[{id:climb.id,climbId:climb.id,complete:true,direction:'forward',lap:1,elapsedSeconds:600,profileKey:'pienza-2:forward:3500:4864:old-profile'}]};
 const newResult={id:'new-ride',climbResults:[{...climb,climbId:climb.id,complete:true,lap:1,elapsedSeconds:610}]};
 assert.deepEqual(rankPersonalClimbAttempts([historical],climb.profileKey),[]);
 assert.equal(rankPersonalClimbAttempts([newResult],climb.profileKey).length,1);
});
test('single climb tracker completes Balza then Rampa across the Pienza edge boundary',()=>{
 const main=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-route'),close=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pienza-close');
 const tracker=createClimbTracker([ ...getPienzaClimbs(close), ...getPienzaClimbs(main), ...getPienzaClimbs(main,'reverse'), ...getPienzaClimbs(close,'reverse') ]);
 const finished=[];let t=0;
 const walk=(segment,from,to,direction='forward')=>{for(let d=from;d<=to;d+=10){const r=tracker.tick({segmentId:segment.id,direction,lap:1,progressMeters:d,elapsedSeconds:t+=1,sampleElapsedSeconds:t});if(r.finished)finished.push(r.finished)}};
 walk(close,0,close.lengthMeters);walk(main,0,main.lengthMeters);
 assert.deepEqual(finished.map(c=>[c.id,c.segmentId,c.direction]),[['pienza-1','pienza-close','forward'],['pienza-2','pienza-route','forward']]);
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
 assert.ok(Math.abs(circuit.distanceMeters-22539.6913)<1);
 assert.deepEqual(circuit.legs.map(l=>[l.edgeId,l.reverse]),[['pienza-route',true],['pienza-close',true]]);
 const rt=createWorldRouteRuntime({graph,startNodeId:circuit.start,itinerary:circuit.legs});
 for(const d of [circuit.distanceMeters,2*circuit.distanceMeters]){
  const a=rt.sampleAt(0),b=rt.sampleAt(d);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.01,'same start/finish every lap');
 }
 assert.equal(rt.turnAround().type,'turnaround-unavailable');
 const seg=graph.segments.find(s=>s.id==='pienza-route');
 const rev=getPienzaClimbs(seg,'reverse'),fwd=getPienzaClimbs(seg);
 assert.equal(rev.length,2);
 assert.deepEqual(rev.map(c=>c.id),['pienza-rv-1','pienza-rv-2']);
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
 assert.equal(complete.length,4);
 for(const c of rev){
  assert.ok(h(seg.lengthMeters-c.summitMeters)>h(seg.lengthMeters-c.startMeters));
  assert.equal(rankPersonalClimbAttempts([{id:'test',climbResults:complete}],c.profileKey).length,2);
 }
 assert.equal(rankPersonalClimbAttempts([{id:'test',climbResults:complete}],fwd[0].profileKey).length,0);
});

// Manual category metadata only; existing exact timed intervals, IDs and profileKeys are retained.
test('all four authored Pienza climbs have provisional Cat. 4 without changing timing identity',()=>{
 const by=Object.fromEntries(WORLD_MAP_GRAPH.segments.filter(s=>['pienza-route','pienza-close'].includes(s.id)).map(s=>[s.id,s]));
 const cs=[...getPienzaClimbs(by['pienza-close']),...getPienzaClimbs(by['pienza-route']),...getPienzaClimbs(by['pienza-route'],'reverse')];
 assert.deepEqual(cs.map(c=>[c.id,c.category,c.categoryStatus,c.profileKey]),[
 ['pienza-1',4,'provisional','pienza-authored-v2:pienza-1:forward:350:3120:c6e5913d'],
 ['pienza-2',4,'provisional','pienza-authored-v2:pienza-2:forward:3500:4864:668916d0'],
 ['pienza-rv-1',4,'provisional','pienza-authored-v2:pienza-rv-1:reverse:20:5347.828522546517:336065b7'],
 ['pienza-rv-2',4,'provisional','pienza-authored-v2:pienza-rv-2:reverse:6711.828522546517:10151.828522546517:33d8e45e']]);
});
