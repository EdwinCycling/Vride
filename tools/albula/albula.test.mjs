import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH,ALBULA_WORLD_CIRCUITS,ALBULA_WORLD_TRIALS,ALBULA_WORLD_OFFSET} from '../../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../../assets/world-time-trials.js';
import {worldLibraryRoutes,isSpecialRoute,ROUTE_COLLECTIONS} from '../../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../../assets/world-route-comparison.js';
import {createWorldRouteRuntime} from '../../assets/world-route-runtime.js';
import {ALBULA_RAIL_SECTIONS} from '../../assets/albula-runtime/rail-network.mjs';
import {makeRailStations,railPoseAt} from '../../assets/albula-runtime/railway.mjs';
test('Albula round trips and the world connection compile',()=>{
  assert.equal(ALBULA_WORLD_CIRCUITS.length,5);
  assert(ALBULA_WORLD_OFFSET.every(Number.isFinite));
  for(const r of ALBULA_WORLD_CIRCUITS){
    assert(WORLD_CIRCUITS.some(c=>c.id===r.id));
    const result=compileWorldCircuit(WORLD_MAP_GRAPH,r);
    assert(result.distanceMeters>18000);
    assert.equal(result.legs[0].from,result.legs.at(-1).to);
    assert.equal(r.defaultRoundGoal,1);
  }
  for(const t of ALBULA_WORLD_TRIALS){
    assert(WORLD_TIME_TRIALS.some(r=>r.id===t.id));
    assert(compileWorldTimeTrial(WORLD_MAP_GRAPH,t).distanceMeters>8000);
  }
});
test('Albula catalogue exposes climbs, descents and both train views as specials',()=>{
  const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_TRIALS,
    compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
  assert.equal(rows.length,14);
  assert(rows.every(isSpecialRoute));
  assert(rows.every(ROUTE_COLLECTIONS.find(c=>c.id==='albulapas').matches));
  assert.equal(rows.filter(r=>r.catalogueKind==='climb').length,5);
  assert.equal(rows.filter(r=>r.catalogueKind==='descent').length,5);
  assert.equal(rows.filter(r=>r.viewMode==='train').length,2);
});
test('both train directions follow the mapped rail and finish at the other station',()=>{
  const stations=makeRailStations(ALBULA_RAIL_SECTIONS),length=stations.at(-1).d;
  const edge=WORLD_MAP_GRAPH.segments.find(e=>e.id==='albula-rail');
  assert(Math.abs(edge.lengthMeters-length)<.01);
  for(const id of ['tt-albula-trein-heen','tt-albula-trein-terug']){
    const trial=compileWorldTimeTrial(WORLD_MAP_GRAPH,ALBULA_WORLD_TRIALS.find(t=>t.id===id));
    const reverse=trial.legs[0].reverse;
    const runtime=createWorldRouteRuntime({graph:WORLD_MAP_GRAPH,startNodeId:trial.start,
      direction:'forward',itinerary:trial.legs,finite:true});
    const position=runtime.sampleAt(1234),p=railPoseAt(stations,reverse?length-1234:1234);
    assert(Math.abs(position.y-p.y)<.01);
    assert(Number.isFinite(position.nativeGradePercent));
    assert(Math.hypot(position.x-p.x,position.z-p.z)>100);
    const end=runtime.advance(length+1).state;
    assert.equal(end.finished,true);
    assert.equal(end.finishNodeId,trial.finishNodeId);
  }
});
test('native road poses agree at shared nodes',()=>{
  const roads=WORLD_MAP_GRAPH.segments.filter(e=>e.id.startsWith('albula-road-'));
  assert.equal(roads.length,5);
  for(let i=0;i<roads.length;i++){
    const e=roads[i],a=e.nativePoseAt(0),b=e.nativePoseAt(e.lengthMeters);
    assert(Number.isFinite(e.nativeGradeAt(e.lengthMeters/2)));
    if(i){
      const prev=roads[i-1].nativePoseAt(roads[i-1].lengthMeters);
      assert(Math.hypot(a.x-prev.x,a.y-prev.y,a.z-prev.z)<.1);
    }
    assert(Math.hypot(b.x-a.x,b.z-a.z)>100);
  }
});
