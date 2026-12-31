import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {HERRIOT_CIRCUITS,HERRIOT_SHORT_CIRCUITS,HERRIOT_TIME_TRIALS} from '../assets/james-herriot-itineraries.mjs';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes,filterLibraryRoutes,routeCollectionRows,isRideSelectionOption} from '../assets/route-library-data.mjs';
import {estimateRideEta} from '../assets/route-eta.mjs';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),reversed=edges=>[...edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e);
const definitions=[...HERRIOT_SHORT_CIRCUITS,...HERRIOT_CIRCUITS];
const rows=worldLibraryRoutes({graph,definitions,compile:compileWorldCircuit,summarize:summarizeWorldCircuit}).map(r=>({...r,...estimateRideEta({...r,targetPowerW:160,riderMassKg:75})}));
const short=rows.filter(r=>r.id.startsWith('herriot-short-'));

test('eight new genuine short routes form four different closed loops in both directions',()=>{
 assert.equal(HERRIOT_SHORT_CIRCUITS.length,8);assert.equal(HERRIOT_CIRCUITS.length,14);assert.equal(HERRIOT_TIME_TRIALS.length,1);
 const fingerprints=new Set(),keys=new Set();
 for(const c of HERRIOT_SHORT_CIRCUITS){
  assert.equal(WORLD_CIRCUITS.filter(r=>r.id===c.id).length,1);assert.equal(c.start,'herriot-darrowby');assert.deepEqual(c.countryCodes,['GB']);
  const ids=c.edges.map(e=>e.replace(/^-/,'')).sort();assert.equal(new Set(ids).size,c.edges.length,`${c.id} repeats a road`);
  const route=compileWorldCircuit(graph,c),reverse=HERRIOT_SHORT_CIRCUITS.find(q=>q.id===c.id+'-reverse');
  assert.ok(route.closed&&route.distanceMeters>=10000&&route.distanceMeters<=(c.id.includes('tan-buttertubs')?17200:16500),c.id);
  assert.match(route.courseRevision,/^herriot-dales-r2-[0-9a-f]{16}$/);assert.equal(route.recordKey,c.id+'@'+route.courseRevision);assert.ok(!keys.has(route.recordKey));keys.add(route.recordKey);
  assert.equal(compileWorldCircuit(WORLD_MAP_GRAPH,c).recordKey,route.recordKey);
  if(reverse){const key=ids.join('|');assert.ok(!fingerprints.has(key));fingerprints.add(key);assert.deepEqual(reverse.edges,reversed(c.edges));assert.ok(Math.abs(compileWorldCircuit(graph,reverse).distanceMeters-route.distanceMeters)<.001);}
  const runtime=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:route.legs});assert.ok(Math.abs(runtime.advance(route.distanceMeters+50).state.progressMeters-route.distanceMeters-50)<.01);
 }
 assert.equal(fingerprints.size,4);assert.equal(keys.size,8);
 for(const c of HERRIOT_CIRCUITS)assert.ok(compileWorldCircuit(graph,c).distanceMeters>=15000);
 assert.ok(compileWorldTimeTrial(graph,HERRIOT_TIME_TRIALS[0]).distanceMeters>=15000);
});

test('one Herriot collection includes short routes and keeps personalized duration filters',()=>{
 assert.equal(short.length,8);assert.equal(rows.length,22);assert.ok(short.every(r=>isRideSelectionOption(r)&&r.map.length>1&&r.profile.length>1&&r.distanceMeters>0));
 for(const r of short){const defaultEta=estimateRideEta(r).estimatedSeconds;assert.ok(Math.abs(r.estimatedSeconds-defaultEta)<.001);assert.ok(r.estimatedSeconds>=44*60&&r.estimatedSeconds<=(r.id.includes('tan-buttertubs')?70.2:70)*60,r.id);assert.ok(estimateRideEta({...r,targetPowerW:200,riderMassKg:75}).estimatedSeconds<r.estimatedSeconds);}
 assert.equal(filterLibraryRoutes(rows,{collection:'herriot-country',country:'GB'}).length,22);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'herriot-country',country:'GB'}),rows);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'herriot-short',country:'GB'}),rows);
 assert.equal(filterLibraryRoutes(rows,{collection:'herriot-short',country:'NL'}).length,0);
 const middle=filterLibraryRoutes(short,{duration:'middle'}),long=filterLibraryRoutes(short,{duration:'long'});
 assert.equal(middle.length,6);assert.ok(middle.every(r=>r.estimatedSeconds>=1800&&r.estimatedSeconds<=3600));assert.equal(long.length,2);assert.ok(long.every(r=>r.estimatedSeconds>3600));
 const facets=routeCollectionRows(rows,{country:'GB'}).filter(r=>r.id.startsWith('herriot-'));
 assert.deepEqual(facets.map(r=>[r.id,r.total,r.startableCount]),[['herriot-country',22,22]]);
});
