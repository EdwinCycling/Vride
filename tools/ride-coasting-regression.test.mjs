import {test} from 'node:test';
import assert from 'node:assert/strict';
import { rideSpeedStep } from '../assets/cycling-physics.js';
import { sharedRoadOptionsFor, createSharedRoadCorridor } from '../assets/road-corridor.js';
const go=(options)=>rideSpeedStep({mass:83,rollingResistance:.004,dt:.05,moving:true,...options});
test('standing, paused and climb coasting drop to true zero without fake sensor motion',()=>{
  let speed=2.4/3.6;
  for(let i=0;i<100;i++)speed=go({speed,power:0,gradePercent:5});
  assert.equal(speed,0);
  assert.equal(go({speed:9,power:180,gradePercent:-10,moving:false}),0);
});
test('gravity varies with the actual descent; -10% rolls well past 29 km/h without pedaling',()=>{
  const terminal=(gradePercent,windAlong=0)=>{let speed=0;for(let i=0;i<2400;i++)speed=go({speed,power:0,gradePercent,windAlong});return speed*3.6;};
  assert.ok(terminal(-10)>60);
  assert.ok(terminal(-10,5)>45);
  assert.ok(terminal(-1)<25);
  assert.equal(terminal(1),0);
});
test('Pienza rejoin clips without welding to unrelated heights only in the measured interval',()=>{
  const p=sharedRoadOptionsFor({id:'pienza-route',lengthMeters:27563});
  const c=createSharedRoadCorridor([[0,0],[1000,0]],()=>100,p);
  assert.equal(c.weldAt(8278/27563),false);assert.equal(c.weldAt(0),true);assert.equal(c.weldAt(.7),true);
  assert.equal(createSharedRoadCorridor([[0,0],[1000,0]],()=>100).weldAt(.3),true);
});
