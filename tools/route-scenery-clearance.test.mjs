import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRoadRibbonClearance,roadsideCrownFactor} from '../assets/route-scenery-clearance.js';

test('wind-blown blades respect the opposite leg of a hairpin and the loop seam',()=>{
  const points=[{x:0,z:0},{x:0,z:80},{x:12,z:80},{x:12,z:0}];
  const guard=makeRoadRibbonClearance(points,{
    halfWidth:3.5,bladeRadius:.5+Math.hypot(.21,.126),margin:.05,closed:true
  });
  assert.equal(guard.blocks(7.75,40),true);
  assert.equal(guard.blocks(7.6,40),false);
  assert.equal(guard.blocks(6,1),true);
  assert.equal(guard.blocks(6,40),false);
});

test('only low overhanging crowns need narrowing, including the wind envelope',()=>{
  const road={d:6,y:100};
  const factor=roadsideCrownFactor(road,99,2,10,5,3.5);
  assert.ok(factor>0 && factor<1 && 5*factor<=road.d-3.5-.15);
  assert.equal(roadsideCrownFactor(road,99,5,10,5,3.5),1);
  assert.equal(roadsideCrownFactor(road,80,2,10,5,3.5),1);
  assert.equal(roadsideCrownFactor(null,99,2,10,5,3.5),1);
});
