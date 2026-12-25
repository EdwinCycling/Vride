import test from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../assets/world-lap-plan.mjs';

test('an explicitly unbounded route ignores a stale goal and never stops',()=>{
  assert.equal(typeof plan.createLapPlanSelection,'function');
  assert.equal(typeof plan.resolveLapPlanSelection,'function');
  const stored=plan.createLapPlanSelection('track-one','stop',false);
  assert.deepEqual(stored,{routeId:'track-one',goalEnabled:false,mode:'continue'});
  const selected=plan.resolveLapPlanSelection('track-one',stored,7);
  assert.deepEqual(selected,{goalEnabled:false,goal:null,mode:'continue',matched:true});
  assert.equal(plan.establishLapStop({...selected,lapLength:1000}),null);
  assert.equal(plan.establishLapStop({goalEnabled:false,mode:'stop',goal:7,lapLength:1000}),null);
  assert.deepEqual(plan.limitLapAdvance(null,7000,100),{distance:100,reached:false});
});

test('a stale or malformed stored choice cannot disable the next route goal',()=>{
  const stored={routeId:'track-one',goalEnabled:false,mode:'stop'};
  assert.deepEqual(plan.resolveLapPlanSelection('pienza',stored,5),{goalEnabled:true,goal:5,mode:'continue',matched:false});
  for(const id of ['',null,undefined]) assert.deepEqual(plan.resolveLapPlanSelection(id,{routeId:id,goalEnabled:false,mode:'stop'},null),{goalEnabled:true,goal:2,mode:'continue',matched:false});
  assert.deepEqual(plan.resolveLapPlanSelection('track-one',null,'not-a-goal'),{goalEnabled:true,goal:2,mode:'continue',matched:false});
});

test('finite goals remain bounded and distinguish stop from continue including legacy storage',()=>{
  for(const mode of ['stop','continue']){
    const records=[plan.createLapPlanSelection('pienza-reverse',mode,true),{routeId:'pienza-reverse',mode}];
    for(const record of records){
      const selected=plan.resolveLapPlanSelection('pienza-reverse',record,3);
      assert.deepEqual(selected,{goalEnabled:true,goal:3,mode,matched:true});
      const stop=plan.establishLapStop({...selected,lapLength:1000});
      assert.equal(stop?.finishProgress??null,mode==='stop'?3000:null);
    }
  }
  const record=plan.createLapPlanSelection('track-one','invalid-mode',true);
  assert.equal(plan.resolveLapPlanSelection('track-one',record,500).goal,99);
  assert.equal(plan.resolveLapPlanSelection('track-one',record,0).goal,1);
  assert.equal(plan.resolveLapPlanSelection('track-one',record,3).mode,'continue');
});
