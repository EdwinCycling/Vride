import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pineBridgeBanks} from '../assets/world-cut-banks.js';
import {WORLD_ROAD_LIFT,WOOD_DECK_LIFT,woodApproachWeight} from '../assets/ride-surface.js';

test('Pine bridge banks follow the same raised approach as the riding surface',()=>{
 const samples=Array.from({length:51},(_,i)=>({segmentId:'pine-hollow-mtb',segmentProgressMeters:i*2,
   x:i*2,z:0,y:20+(i*2-50)*.5,tx:1,tz:0}));
 const bridge={at:.5,x:50,z:0,tx:1,tz:0,roadY:20,deckLengthMeters:4.6,streamWidthMeters:28,waterDropMeters:.72};
 const {beds}=pineBridgeBanks(samples,()=>0,()=>null,[bridge]);
 const p=beds[0].position;
 let found=false;
 for(let i=0;i<p.length;i+=3){
  if(Math.abs(p[i]-46)>1e-5||Math.abs(p[i+2])>1e-5)continue;
  const base=18+WORLD_ROAD_LIFT,expected=base+(20+WOOD_DECK_LIFT-base)*woodApproachWeight(4-2.3)-.31;
  assert.ok(Math.abs(p[i+1]-expected)<1e-5);
  found=true;
 }
 assert.ok(found);
});
