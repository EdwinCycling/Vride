import {test} from 'node:test';
import assert from 'node:assert/strict';
import {raceMarkers,checkRaceSite} from '../assets/landscape-objects/race-placement.mjs';
test('exact stations on final lap and reverse',()=>{
  const plan=raceMarkers({length:4000,laps:2,reverse:true,distances:[500,500,1000,8000]});
  assert.deepEqual(plan.map(p=>[p.lap,p.source,p.station,p.kind]),
    [[2,1000,7000,'arch'],[2,500,7500,'distanceBoard'],[2,0,8000,'inflatable']]);
});
test('short laps keep separate passages and suppress the start',()=>{
  const p=raceMarkers({length:500,laps:3,distances:[1500,1000,500,100]});
  assert.deepEqual(p.map(x=>[x.lap,x.source]),[[2,0],[3,0],[3,400],[3,500]]);
  assert.throws(()=>raceMarkers({length:0}));
});
const good={freeWidth:3,relief:.04,clear:true,grounded:true,visible:true};
test('arches require two firm shoulders and clear space above',()=>{
  const m={1:good,'-1':good,overheadClear:true};
  assert.ok(checkRaceSite('inflatable',m).ok);
  for(const change of [{1:null},{overheadClear:false},{'-1':{...good,freeWidth:2}}])
    assert.equal(checkRaceSite('inflatable',{...m,...change}).ok,false);
});
test('one-sided fallback also requires positive evidence',()=>{
  const m={side:1,1:good};
  assert.ok(checkRaceSite('distanceBoard',m).ok);
  assert.equal(checkRaceSite('grandstand',m).ok,false);
  for(const change of [{visible:false},{grounded:false},{clear:false},{relief:.2},{freeWidth:NaN}])
    assert.equal(checkRaceSite('distanceBoard',{...m,1:{...good,...change}}).ok,false);
});
