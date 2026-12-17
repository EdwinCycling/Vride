import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLanePreference } from '../assets/ride-race-steer-ui.js';
test('race steering starts from actual lane, moves in small steps and stays in safe range',()=>{
  const choice=makeLanePreference({step:.6,halfWidth:2.45});
  assert.equal(choice.activeTarget(),null);
  assert.equal(choice.nudge(-1,.8),.2);
  assert.equal(choice.nudge(1,-2),.8);
  for(let i=0;i<30;i++)choice.nudge(1,-2);
  assert.equal(choice.activeTarget(),2.45);
  for(let i=0;i<30;i++)choice.nudge(-1,2);
  assert.equal(choice.activeTarget(),-2.45);
  choice.reset();
  assert.equal(choice.activeTarget(),null);
  assert.equal(choice.nudge(-1,NaN),-.6);
});
