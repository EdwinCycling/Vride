import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH,ALBULA_WORLD_CIRCUITS,ALBULA_WORLD_TRIALS,ALBULA_WORLD_OFFSET} from '../../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,generatePersonalWorldTimeTrial} from '../../assets/world-time-trials.js';
import {worldLibraryRoutes,isSpecialRoute,ROUTE_COLLECTIONS,isTimeTrialRoute} from '../../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../../assets/world-route-comparison.js';
import {createWorldRouteRuntime} from '../../assets/world-route-runtime.js';
import {ALBULA_RAIL_SECTIONS} from '../../assets/albula-runtime/rail-network.mjs';
import {makeRailStations,railPoseAt} from '../../assets/albula-runtime/railway.mjs';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import {worldMountainTrials,WORLD_GENERATED_ROUTE_LIMIT} from '../../assets/world-mountain-catalogue.mjs';
import {buildWorldCatalogue} from '../../assets/route-catalogue-worker.mjs';
import {routeCountries} from '../../assets/route-countries.mjs';
import {HELD_ALBULA_A,HELD_ALBULA_GRAPH} from './held-connector-fixture.mjs';
test('Albula round trips and the world connection compile',()=>{
  assert.equal(ALBULA_WORLD_CIRCUITS.length,4);
  assert.equal(HELD_ALBULA_A.circuits.length,5);const held=HELD_ALBULA_A.circuits.find(c=>c.id==='albula-world-connection');assert(compileWorldCircuit(HELD_ALBULA_GRAPH,held).distanceMeters>100000);assert(!WORLD_CIRCUITS.some(c=>c.id===held.id));assert(!WORLD_MAP_GRAPH.segments.some(e=>e.id==='albula-world-approach'));
  assert(ALBULA_WORLD_OFFSET.every(Number.isFinite));
  for(const r of ALBULA_WORLD_CIRCUITS){
    assert(WORLD_CIRCUITS.some(c=>c.id===r.id));
    const result=compileWorldCircuit(WORLD_MAP_GRAPH,r);
    assert(result.distanceMeters>18000);
    assert.equal(result.legs[0].fromNodeId,result.legs.at(-1).toNodeId);
    assert.equal(r.defaultRoundGoal,1);
  }
  for(const t of ALBULA_WORLD_TRIALS){
    assert(WORLD_TIME_TRIALS.some(r=>r.id===t.id));
    assert(compileWorldTimeTrial(WORLD_MAP_GRAPH,t).distanceMeters>8000);
  }
});
test('Albula catalogue exposes road climbs and descents; both incomplete cabin views stay private',()=>{
  const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_TRIALS,
    compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
  assert.equal(rows.length,12);
  assert(rows.every(isSpecialRoute));
  assert(rows.every(ROUTE_COLLECTIONS.find(c=>c.id==='albulapas').matches));
  assert.equal(rows.filter(r=>r.catalogueKind==='climb').length,5);
  assert.equal(rows.filter(r=>r.catalogueKind==='descent').length,5);
  assert.equal(rows.filter(r=>r.viewMode==='train').length,0);assert(!WORLD_MAP_GRAPH.segments.some(e=>e.id==='albula-rail'));assert.equal(HELD_ALBULA_A.trials.filter(r=>r.viewMode==='train').length,2);
});
test('both train directions follow the mapped rail and finish at the other station',()=>{
  const stations=makeRailStations(ALBULA_RAIL_SECTIONS),length=stations.at(-1).d;
  const edge=HELD_ALBULA_GRAPH.segments.find(e=>e.id==='albula-rail');
  assert(Math.abs(edge.lengthMeters-length)<.01);
  for(const id of ['tt-albula-trein-heen','tt-albula-trein-terug']){
    const trial=compileWorldTimeTrial(HELD_ALBULA_GRAPH,HELD_ALBULA_A.trials.find(t=>t.id===id));
    const reverse=trial.legs[0].reverse;
    const runtime=createWorldRouteRuntime({graph:HELD_ALBULA_GRAPH,startNodeId:trial.start,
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

test('all curated Albula cards occur exactly once, with Swiss flags and no train race',()=>{
  const circuits=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
  const trials=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_TRIALS,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
  const rows=[...circuits,...trials];assert.equal(rows.length,16);assert.equal(new Set(rows.map(r=>r.id)).size,16);
  assert(rows.every(r=>routeCountries(r).includes('CH')&&isSpecialRoute(r)&&r.map.length>1&&r.distanceMeters>8000));
  assert(circuits.every(r=>r.defaultRoundGoal===1));
  assert(trials.filter(r=>r.viewMode==='train').every(r=>!isTimeTrialRoute(r)));
  const derive=worldMountainTrials(WORLD_MAP_GRAPH,WORLD_CIRCUITS);
  assert(derive.length<=WORLD_GENERATED_ROUTE_LIMIT);
  assert(!derive.some(r=>r.mountainSlice?.edgeId.startsWith('albula')||r.edges.some(t=>t.replace(/^-/,'').startsWith('albula'))));
});
test('designed connector has continuous endpoints and grade and native rail geometry',()=>{
  const graph=buildWorldRouteGeometry(HELD_ALBULA_GRAPH),connector=graph.segments.find(e=>e.id==='albula-world-approach'),road=graph.segments.find(e=>e.id==='albula-road-1');
  const start=connector.nativePoseAt(0),finish=connector.nativePoseAt(connector.lengthMeters),next=road.nativePoseAt(0);
  const gate=graph.nodes.find(n=>n.id==='stelvio-gate');
  assert(Math.hypot(start.x-gate.x,start.z-gate.y,start.y-gate.elevationMeters)<.01);
  assert(Math.hypot(finish.x-next.x,finish.y-next.y,finish.z-next.z)<.01);
  assert(finish.tx*next.tx+finish.tz*next.tz>.9999);
  assert(Math.abs(connector.nativeGradeAt(connector.lengthMeters)-road.nativeGradeAt(0))<.05);
  assert(connector.lengthMeters>9500&&connector.lengthMeters<9800);
  for(let m=5;m<connector.lengthMeters-5;m+=5){const a=connector.nativePoseAt(m-5),b=connector.nativePoseAt(m+5);assert(a.tx*b.tx+a.tz*b.tz>.96,'No abrupt corner at '+m+' m');}
  for(let m=0;m<connector.lengthMeters;m+=10)assert(Math.abs(connector.nativeGradeAt(m))<10);
  const rail=graph.segments.find(e=>e.id==='albula-rail'),native=rail.nativePoseAt(0),middle=rail.nativePoseAt(rail.lengthMeters/2);
  assert(Math.hypot(rail.mapPoints[0][0]-native.x,rail.mapPoints[0][1]-native.z)<.01);
  assert(rail.mapPoints.some(([x,z])=>Math.hypot(x-middle.x,z-middle.z)<50));
});
test('held A QA fixture can choose Albula from both Stelvio arrivals and return',()=>{
  const graph=buildWorldRouteGeometry(HELD_ALBULA_GRAPH);
  const connector='albula-world-approach';
  for(const [edgeId,start,direction] of [['alpine-junction-to-stelvio-gate','track-alpine-junction','forward'],['stelvio-gate-to-hill','hill-gate','reverse']]){
    const testGraph={...graph,startSegments:{...graph.startSegments,[start]:edgeId}};
    const route=createWorldRouteRuntime({graph:testGraph,startNodeId:start,direction});
    const first=route.getState();assert.equal(first.segmentId,edgeId);
    route.advance(first.segmentLengthMeters-40);
    assert(route.getState().junction.choices.some(c=>c.edgeId===connector));
    assert(route.selectNextBranch('albula-world-approach:forward','stelvio-gate'));
    let next=route.advance(41).state;assert.equal(next.segmentId,connector);assert.equal(next.fromNodeId,'stelvio-gate');
    route.advance(next.segmentLengthMeters-40-next.segmentProgressMeters);
    const option=route.getState().junction.choices.find(c=>c.edgeId==='albula-road-1');assert(option);
    assert(route.selectNextBranch(option.choiceId,'albula-node-surava'));
    next=route.advance(41).state;assert.equal(next.segmentId,'albula-road-1');
  }
  const back=createWorldRouteRuntime({graph,startNodeId:'albula-node-surava',direction:'reverse'});
  let first=back.getState();assert.equal(first.segmentId,connector);
  back.advance(first.segmentLengthMeters-40);
  assert(back.getState().junction.choices.some(c=>c.edgeId==='alpine-junction-to-stelvio-gate'));
  assert(back.selectNextBranch('left','stelvio-gate'));assert.equal(back.advance(41).state.segmentId,'alpine-junction-to-stelvio-gate');
});
test('actual route catalogue worker exposes 16 standalone Albula roads, not held rail or connection',async()=>{
  const rows=[];await buildWorldCatalogue((_,items)=>rows.push(...items),{hillGateQA:false});
  const albula=rows.filter(r=>/^(?:tt-)?albula-/.test(r.id));assert.equal(albula.length,16);assert(!albula.some(r=>r.id==='albula-world-connection'||r.viewMode==='train'));
  assert(albula.every(r=>routeCountries(r).includes('CH')));
});

test('personal time trial generator ignores even a long otherwise eligible native rail edge',()=>{
 const railOnly={nodes:[{id:'a',name:'A',elevationMeters:100},{id:'b',name:'B',elevationMeters:100}],segments:[{id:'rail',name:'Rail',kind:'rail-route',from:'a',to:'b',lengthMeters:20000,elevationProfile:[[0,100],[20000,100]]}]};
 assert.equal(generatePersonalWorldTimeTrial(railOnly,6000,0),null);
});

test('adding Albula does not alter any existing road geometry',()=>{
 const base={...WORLD_MAP_GRAPH,nodes:WORLD_MAP_GRAPH.nodes.filter(n=>!n.id.startsWith('albula-')),segments:WORLD_MAP_GRAPH.segments.filter(e=>!e.id.startsWith('albula-')),junctions:WORLD_MAP_GRAPH.junctions.filter(j=>!j.id.startsWith('albula-')).map(j=>({...j,...(j.branches?{branches:j.branches.filter(b=>!b.edge.startsWith('albula-'))}:{}),...(j.reverseBranches?{reverseBranches:j.reverseBranches.filter(b=>!b.edge.startsWith('albula-'))}:{})}))};
 const before=buildWorldRouteGeometry(base),after=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
 for(const edge of before.segments)assert.deepEqual(after.segments.find(e=>e.id===edge.id).mapPoints,edge.mapPoints,edge.id);
});

test('standalone public graph exposes no connector branch, either direction',()=>{const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),connector='albula-world-approach';assert(!graph.segments.some(e=>e.id===connector));for(const [edgeId,start,direction] of [['alpine-junction-to-stelvio-gate','track-alpine-junction','forward'],['stelvio-gate-to-hill','hill-gate','reverse']]){const r=createWorldRouteRuntime({graph:{...graph,startSegments:{...graph.startSegments,[start]:edgeId}},startNodeId:start,direction});r.advance(r.getState().segmentLengthMeters-40);assert(!r.getState().junction.choices.some(c=>c.edgeId===connector));assert(!r.selectNextBranch('albula-world-approach:forward','stelvio-gate'));}const native=createWorldRouteRuntime({graph,startNodeId:'albula-node-surava',direction:'forward'});assert.equal(native.getState().segmentId,'albula-road-1');});
