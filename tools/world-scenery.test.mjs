import test from 'node:test';
import assert from 'node:assert/strict';
import { createPolylineSampler, worldRoadStep, worldAltitudeScenery } from '../assets/world-scenery.js';

test('world road meshes use a denser road sampling than the original four metres', () => {
  assert.ok(worldRoadStep('connector') <= 2);
  assert.ok(worldRoadStep('trail') <= 1.25);
});
test('polyline sampler follows actual distance and handles degenerate points and endpoints', () => {
  const sample=createPolylineSampler([[0,0],[0,0],[3,0],[3,4]]);
  assert.deepEqual(sample(0),[0,0]); assert.deepEqual(sample(3/7),[3,0]); assert.deepEqual(sample(1),[3,4]);
  const middle=sample(.5); assert.ok(Math.abs(middle[0]-3)<1e-9 && Math.abs(middle[1]-.5)<1e-9);
});
test('world altitude creates a gradual transition from woodland to rock and snow', () => {
  const low=worldAltitudeScenery(100), middle=worldAltitudeScenery(650), high=worldAltitudeScenery(1250);
  assert.ok(low.treeDensity > middle.treeDensity && middle.treeDensity > high.treeDensity);
  assert.ok(high.snow > middle.snow && middle.snow >= low.snow);
  assert.ok(high.rock > low.rock);
});
