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

import {raceBrands,raceTeams,summitBrands,raceCampaign} from '../assets/landscape-objects/race-sponsors.mjs';
test('2026 fields, identities and bike assignments',()=>{
 assert.equal(new Set(raceBrands.map(b=>b.text)).size,18);
 assert.deepEqual([...raceTeams,...summitBrands].map(t=>t.id),Array.from({length:33},(_,i)=>i));
 for(const [division,count] of [['M',18],['W',14]]){
   const teams=raceTeams.filter(t=>t.division.includes(division));
   assert.equal(teams.length,count);
   for(const [index,team] of teams.entries()){
     const right=raceCampaign({division,index}),left=raceCampaign({division,index:index+count,side:-1});
     assert.deepEqual(right.brands,[team,team,null,team.bike]);
     assert.deepEqual(left.brands,[team,null,team.bike,team.bike]);
     assert.equal(left.flag,team.bike);
   }
 }
 assert.deepEqual(raceTeams.map(t=>raceBrands.indexOf(t.bike)),[0,2,4,5,6,7,1,8,0,9,3,3,10,11,12,13,14,15,3,0,5,3,0,16,17,3,13]);
});
test('one summit partner per climb and alcohol-free option',()=>{
 for(let index=0;index<10;index++){
   const opts={zone:'summit',index};
   assert.equal(raceCampaign(opts).flag.text,'Red Bull');
   assert.equal(raceCampaign({...opts,side:-1}).flag,summitBrands[1+index%5]);
   assert.equal(raceCampaign({...opts,side:-1,alcohol:false}).flag.text,'Heineken 0.0');
 }
 for(const bad of [{side:0},{division:'X'},{index:-1},{zone:'other'}])
   assert.throws(()=>raceCampaign(bad),RangeError);
});
