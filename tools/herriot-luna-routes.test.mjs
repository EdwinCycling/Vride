import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {HERRIOT_CIRCUITS,HERRIOT_TIME_TRIALS} from '../assets/james-herriot-itineraries.mjs';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,getWorldTimeTrialRecords} from '../assets/world-time-trials.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes,filterLibraryRoutes} from '../assets/route-library-data.mjs';
import {timeTrialRecordFor,isTimedWorldTrial} from '../assets/time-trial-support.mjs';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const expected=['swaledale','tan-hill','high-dales','wensleydale','wharfedale','grand-tour','snowridge'];
const changed=new Set(expected.slice(0,5).map(id=>'herriot-'+id));
const reversed=edges=>[...edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e);

test('all seven pairs have real connected roads of at least 15 km in both directions',()=>{
 const fingerprints=new Set();
 for(const name of expected){
  const id='herriot-'+name,f=HERRIOT_CIRCUITS.find(c=>c.id===id),r=HERRIOT_CIRCUITS.find(c=>c.id===id+'-reverse');
  assert.ok(f&&r,id);assert.deepEqual(r.edges,reversed(f.edges));
  const a=compileWorldCircuit(graph,f),b=compileWorldCircuit(graph,r);
  assert.ok(a.closed&&b.closed&&a.distanceMeters>=15000&&a.distanceMeters<=35000,id);
  assert.ok(Math.abs(a.distanceMeters-b.distanceMeters)<.001,id);
  for(const [spec,course] of [[f,a],[r,b]]){
   assert.match(course.courseRevision,/^herriot-dales-r2-[0-9a-f]{16}$/);
   assert.equal(course.recordKey,spec.id+'@'+course.courseRevision);
   assert.equal(compileWorldCircuit(WORLD_MAP_GRAPH,spec).recordKey,course.recordKey,'catalogue and runtime');
  }
  if(changed.has(id)){
   const fingerprint=f.edges.map(e=>e.replace(/^-/,'')).sort().join('|');
   assert.ok(!fingerprints.has(fingerprint),id+' duplicates another course');fingerprints.add(fingerprint);
   for(let i=0;i<f.edges.length;i++){
    const here=f.edges[i],next=f.edges[(i+1)%f.edges.length];
    assert.notEqual(next,here.startsWith('-')?here.slice(1):'-'+here,id+' immediate reversal');
   }
  }
  for(const [spec,course] of [[f,a],[r,b]]){
   const rt=createWorldRouteRuntime({graph,startNodeId:spec.start,itinerary:course.legs});
   const result=rt.advance(course.distanceMeters+50);
   assert.ok(Math.abs(result.state.progressMeters-course.distanceMeters-50)<.01,spec.id);
  }
 }
 assert.equal(fingerprints.size,5);
});

test('catalogue contains the seven pairs and the full timed course with correct country and revision',()=>{
 const rows=worldLibraryRoutes({graph,definitions:HERRIOT_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 assert.equal(rows.length,14);
 assert.ok(rows.every(r=>r.distanceMeters>=15000&&r.countryCodes.includes('GB')));
 const trial=HERRIOT_TIME_TRIALS[0],compiled=compileWorldTimeTrial(graph,trial);
 assert.ok(isTimedWorldTrial(compiled));assert.equal(compiled.start,'herriot-buttertubs');
 assert.equal(compiled.finishNodeId,'herriot-reeth');assert.ok(compiled.distanceMeters>=15000);
 const sum=compiled.legs.reduce((s,l)=>s+graph.segments.find(e=>e.id===l.edgeId).lengthMeters,0);
 assert.ok(Math.abs(sum-compiled.distanceMeters)<1e-6);
 const rt=createWorldRouteRuntime({graph,startNodeId:compiled.start,itinerary:compiled.legs,finite:true});
 const finish=rt.advance(compiled.distanceMeters+500);
 assert.equal(finish.state.finished,true);assert.equal(finish.state.progressMeters,compiled.distanceMeters);
 assert.equal(finish.events.filter(e=>e.type==='route-finished').length,1);
 const trialRows=worldLibraryRoutes({graph,definitions:[trial],compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
 assert.equal(trialRows[0].type,'time-trial');assert.equal(trialRows[0].courseRevision,compiled.courseRevision);
 assert.match(compiled.courseRevision,/^herriot-dales-classic-r1-[0-9a-f]{16}$/);
 assert.equal(compileWorldTimeTrial(WORLD_MAP_GRAPH,trial).recordKey,compiled.recordKey);
 assert.equal(filterLibraryRoutes([...rows,...trialRows],{country:'GB',collection:'herriot-country'}).length,15);
});

test('physical road changes automatically update affected distances and record keys',()=>{
 const id='herriot-park-rash-road';
 const modified={...graph,segments:graph.segments.map(e=>e.id!==id?e:{...e,lengthMeters:e.lengthMeters+100,
  geometryPoints:e.geometryPoints.map((p,i)=>i===1?[p[0]+5,p[1]]:p),
  elevationProfile:e.elevationProfile.map(([m,h])=>[m*(e.lengthMeters+100)/e.lengthMeters,h])})};
 for(const spec of [...HERRIOT_CIRCUITS,HERRIOT_TIME_TRIALS[0]]){
  const compile=spec.id.startsWith('tt-')?compileWorldTimeTrial:compileWorldCircuit;
  const a=compile(graph,spec),b=compile(modified,spec);
  const count=spec.edges.filter(e=>e.replace(/^-/,'')===id).length;
  assert.ok(Math.abs(b.distanceMeters-a.distanceMeters-count*100)<1e-6,spec.id);
  assert.equal(a.recordKey===b.recordKey,count===0,spec.id);
 }
});

test('a profile-only or alignment-only change also invalidates the physical course record',()=>{
 const spec=HERRIOT_CIRCUITS.find(r=>r.id==='herriot-wharfedale'),id='herriot-park-rash-road';
 const original=compileWorldCircuit(graph,spec);
 for(const change of [
  e=>({...e,elevationProfile:e.elevationProfile.map(([m,h],i)=>[m,h+(i===1?1:0)])}),
  e=>({...e,geometryPoints:e.geometryPoints.map((p,i)=>i===1?[p[0]+1,p[1]]:p)})
 ]){
  const updated={...graph,segments:graph.segments.map(e=>e.id===id?change(e):e)};
  const result=compileWorldCircuit(updated,spec);
  assert.equal(result.distanceMeters,original.distanceMeters);
  assert.notEqual(result.recordKey,original.recordKey);
 }
});

test('legacy Moorland windows stay resolvable but hidden and revised records cannot leak across courses',()=>{
 const legacy=['up','down'].map(d=>WORLD_TIME_TRIALS.find(t=>t.id==='tt-mountain-herriot-moor-return-profile-1-'+d));
 for(const t of legacy){
  assert.ok(t.catalogHidden);assert.equal(t.region,'Yorkshire Dales');assert.deepEqual(t.countryCodes,['GB']);
  const course=compileWorldTimeTrial(graph,t),parent=graph.segments.find(e=>e.id==='herriot-moor-return');
  assert.ok(Math.abs(t.legacyDistanceMeters-1855.6509156381267)<.01);
  assert.ok(Math.abs(course.distanceMeters-(parent.lengthMeters-1350))<.01);
  assert.match(course.courseRevision,/^herriot-moor-legacy-r2-/);
  assert.equal(course.recordKey,t.id+'@'+course.courseRevision);
  assert.equal(getWorldTimeTrialRecords([{id:'old',saved:true,timeTrial:{routeId:t.id,distanceMeters:t.legacyDistanceMeters,status:'finished',finishTimeSeconds:123}}],course).size,0);
  assert.equal(worldLibraryRoutes({graph,definitions:[t],compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit}).length,0);
 }
 const course=compileWorldTimeTrial(graph,HERRIOT_TIME_TRIALS[0]);
 const activity=(revision,time)=>({id:revision||'old',saved:true,distanceMeters:course.distanceMeters,
  timeTrial:{routeId:course.id,courseRevision:revision,distanceMeters:course.distanceMeters,status:'finished',finishTimeSeconds:time}});
 const records=getWorldTimeTrialRecords([activity(null,10),activity(course.courseRevision,20)]);
 assert.equal(timeTrialRecordFor(course,records).timeSeconds,20);
 assert.equal(getWorldTimeTrialRecords([activity(null,10)],course).size,0);
});

// A server-build and browser can evaluate transcendental contour math a few ULPs
// differently. Record identity must reflect physical change, not machine noise.
test('physical fingerprints are stable for cross-engine noise but change at one centimetre',()=>{
 const noise=n=>n+1e-12;
 const noisy={...graph,nodes:graph.nodes.map(n=>!n.id.startsWith('herriot-')?n:{...n,worldPosition:n.worldPosition?.map(noise),elevationMeters:noise(n.elevationMeters)}),segments:graph.segments.map(e=>!e.id.startsWith('herriot-')?e:{...e,lengthMeters:noise(e.lengthMeters),geometryPoints:e.geometryPoints?.map(p=>p.map(noise)),elevationProfile:e.elevationProfile?.map(p=>p.map(noise))})};
 for(const spec of [...HERRIOT_CIRCUITS,...HERRIOT_TIME_TRIALS]){
  const compile=spec.id.startsWith('tt-')?compileWorldTimeTrial:compileWorldCircuit;
  assert.equal(compile(noisy,spec).recordKey,compile(graph,spec).recordKey,spec.id);
 }
 const spec=HERRIOT_CIRCUITS.find(r=>r.id==='herriot-wharfedale'),id='herriot-park-rash-road';
 const original=compileWorldCircuit(graph,spec).recordKey;
 for(const change of [e=>({...e,geometryPoints:e.geometryPoints.map((p,i)=>i===1?[p[0]+.01,p[1]]:p)}),e=>({...e,elevationProfile:e.elevationProfile.map(([m,h],i)=>[m,h+(i===1?.01:0)])}),e=>({...e,lengthMeters:e.lengthMeters+.01})]){
  const altered={...graph,segments:graph.segments.map(e=>e.id===id?change(e):e)};
  assert.notEqual(compileWorldCircuit(altered,spec).recordKey,original);
 }
});