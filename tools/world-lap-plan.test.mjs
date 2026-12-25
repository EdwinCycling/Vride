import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {circuitContinuationIds,establishLapStop,limitLapAdvance} from '../assets/world-lap-plan.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const options=id=>circuitContinuationIds(graph,WORLD_CIRCUITS,compileWorldCircuit,id);
const compile=id=>compileWorldCircuit(graph,WORLD_CIRCUITS.find(item=>item.id===id));
const runtime=route=>createWorldRouteRuntime({graph,startNodeId:route.start,itinerary:route.legs});
test('only same-direction graph-proven existing continuations',()=>{
  assert.deepEqual(options('leuven-city'),['lowlands-duo','total-all','scenic-leuven-border']);
  assert.ok(options('tuesday-group-ride-flanders').includes('coast-gpx-grand-tour'));
  assert.ok(options('tuesday-group-ride-border').includes('borderlands-pienza-duo'));
  for(const id of ['hoek-f1','bourg-d211','pordoi','tt-coast-sprint','unknown','pienza-reverse']) assert.deepEqual(options(id),[]);
  for(const {id} of WORLD_CIRCUITS){
    const base=compile(id);
    for(const extended of options(id)){
      const route=compile(extended),ride=runtime(route);ride.advance(base.distanceMeters+0.5);
      assert.notEqual(ride.getState().segmentId, base.legs[0].edgeId);
      assert.equal(ride.getState().segmentId,route.legs[base.legs.length].edgeId);
      assert.equal(ride.getState().fromNodeId,base.finishNodeId);
      assert.equal(route.finishNodeId,base.start);
    }
  }
});
test('overshooting tick stops at measured circuit boundary; one event only',()=>{
  for(const id of ['track-one','leuven-city','lowlands-duo','pienza-reverse']){
    const route=compile(id), ride=runtime(route), plan=establishLapStop({mode:'stop',goal:2,lapLength:route.distanceMeters});
    const exact=plan.finishProgress, almost=exact-0.7;
    ride.advance(almost);
    const step=limitLapAdvance(plan,ride.getState().progressMeters,20);
    assert.ok(step.reached);ride.advance(step.distance);
    assert.ok(Math.abs(ride.getState().progressMeters-exact)<1e-8);
    assert.equal(ride.getState().fromNodeId,route.start);
    plan.stopped=true;assert.deepEqual(limitLapAdvance(plan,exact,20),{distance:0,reached:false});
  }
});
test('default continues and lap goals normalize; incomplete approaches are not counted',()=>{
  assert.equal(establishLapStop({mode:'continue',goal:2,lapLength:1000}),null);
  assert.equal(establishLapStop({mode:'stop',goal:2,lapLength:null}),null);
  assert.deepEqual(limitLapAdvance(null,2000,5),{distance:5,reached:false});
  assert.equal(establishLapStop({mode:'stop',goal:500,lapLength:1000}).finishProgress,99000);
  assert.equal(establishLapStop({mode:'stop',goal:0,lapLength:1000}).finishProgress,1000);
  assert.equal(establishLapStop({mode:'stop',lapLength:1000}).finishProgress,2000);
  assert.equal(establishLapStop({mode:'stop',lapLength:1000,goal:1,progress:210}).finishProgress,2000);
  assert.equal(establishLapStop({mode:'stop',lapLength:1000,goal:1,progress:2000}).finishProgress,3000);
});
