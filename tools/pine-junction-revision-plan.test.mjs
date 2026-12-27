import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js';
import {planPineJunctionRevision} from './pine-junction-revision-plan.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),before=JSON.stringify(graph.segments.map(e=>[e.id,e.mapPoints,e.elevationProfile])),plan=planPineJunctionRevision(graph);
test('design-only candidate leaves live graph, route labels, and standalone 15 km Pine route intact',()=>{
 assert.equal(plan.status,'HOLD');assert.equal(plan.runtimeEnabled,false);assert.equal(JSON.stringify(graph.segments.map(e=>[e.id,e.mapPoints,e.elevationProfile])),before);
 assert.equal(plan.circuits.length,WORLD_CIRCUITS.length);assert.equal(plan.timeTrials.length,WORLD_TIME_TRIALS.length);
 const pine=plan.circuits.find(x=>x.id==='pine-mtb');assert.equal(pine.newDistanceM,15000);assert.ok(Math.abs(pine.newAscentM-640)<.1);assert.equal(pine.newStart,'pine-trailhead');
 assert.ok(plan.circuits.every(x=>x.oldName===x.newName&&x.closed));assert.ok(plan.timeTrials.every(x=>x.oldName===x.newName&&!x.closed));
});
test('new 60m-anchor turning lanes have real lengths, 25m+ curvature, matched headings and bounded grade',()=>{
 assert.equal(plan.connectors.length,2);
 for(const a of plan.connectors){assert.ok(a.arcLengthM>65&&a.arcLengthM<80);assert.ok(a.minRadiusM>25);assert.ok(a.entryTurnDeg<.25&&a.exitTurnDeg<.25);assert.ok(a.maxGradePercent<15);assert.ok(a.gradeEntryErrorPP<.5&&a.gradeExitErrorPP<.5);assert.ok(a.distanceDeltaM<-40&&a.distanceDeltaM>-55);assert.ok(a.clearance.foreignM==null||a.clearance.foreignM>=8.5);assert.ok(a.clearance.unapprovedIntersections===0);assert.ok(a.clearance.mergeEntryM<a.arcLengthM*.35&&a.clearance.mergeExitM<a.arcLengthM*.35);assert.ok(a.clearance.centralIndependentM>25&&a.clearance.centralMarginM>=0);}
 assert.ok(plan.connectorSeparationM>8.5);
});
test('migration lists explicit new distances/ascents, unchanged direct paved paths, and no broken F/R itineraries',()=>{
 const changed=plan.circuits.filter(x=>x.replacements.length);assert.equal(changed.length,8);assert.ok(changed.every(x=>Number.isFinite(x.oldEtaDefaultSeconds)&&Number.isFinite(x.newEtaDefaultSeconds)&&x.newEtaDefaultSeconds>0));assert.equal(changed.find(x=>x.id==='forest-mountains').newStart,'pine-revision-trail-in');
 assert.ok(changed.every(x=>x.newDistanceM<x.oldDistanceM&&x.distanceDeltaM<-40&&x.distanceDeltaM>-105));
 assert.ok(plan.circuits.filter(x=>!x.replacements.length).every(x=>Math.abs(x.newDistanceM-x.oldDistanceM)<1e-6&&Math.abs(x.newAscentM-x.oldAscentM)<.25));
 assert.ok(plan.timeTrials.every(x=>Math.abs(x.newDistanceM-x.oldDistanceM)<1e-6&&Math.abs(x.newAscentM-x.oldAscentM)<.25));
 const f=changed.find(x=>x.id==='scenic-pine-valley'),r=changed.find(x=>x.id==='scenic-pine-valley-return');assert.ok(Math.abs(f.newDistanceM-r.newDistanceM)<1e-6);assert.ok(f.replacements.some(x=>x.includes('west'))&&r.replacements.some(x=>x.includes('west')));
});
// Use real candidate runtime graph, not merely circuit compiler. Original
// physical owners survive all logical splits; leave production disabled.
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
test('hidden draft route runtime preserves physical ownership and exposes each rounded turn as a free-ride choice',()=>{
 const p=planPineJunctionRevision(graph,{includeRuntimeDraft:true}),draft=p.runtimeDraft.graph,owners=new Set(p.runtimeDraft.physicalGraph.segments.map(e=>e.id));
 for(const c of p.circuits.filter(x=>x.replacements.length)){const co=compileWorldCircuit(draft,{id:c.id,start:c.newStart,edges:c.edges}), r=createWorldRouteRuntime({graph:draft,startNodeId:c.newStart,itinerary:co.legs});for(let m=0;m<co.distanceMeters;m+=20){const ref=r.sampleSurfaceAt(m);assert.ok(owners.has(ref.id));assert.ok(ref.ratio>=0&&ref.ratio<=1)}}
 const east=draft.segments.find(e=>e.id.endsWith('east-bay-to-pine-trailhead-main'));
 const west=draft.segments.find(e=>e.id.endsWith('pine-trailhead-to-hill-main'));
 for(const [edge,direction,turn] of [[east,'forward','pine-revision-east-turn'],[west,'reverse','pine-revision-west-turn']]){
  const start=direction==='forward'?edge.from:edge.to,configured={...draft,startSegments:{...draft.startSegments,[start]:edge.id}},r=createWorldRouteRuntime({graph:configured,startNodeId:start,direction});assert.equal(r.getState().segmentId,edge.id);r.advance(edge.lengthMeters-1);const j=r.getState().junction,b=j.choices.find(x=>x.edgeId===turn);assert.ok(b);assert.ok(r.selectNextBranch(b.direction,j.id));r.advance(2);assert.equal(r.getState().segmentId,turn);
 }
});
