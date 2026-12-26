import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSharedCornerLimit, trimRideCornerSpeed } from '../assets/ride-cornering.js';
import { createRaceSimulation, stepRaceSimulation } from '../assets/race-simulation.js';

const bend = s => s < 100 ? { x: s, z: 0 } : {
  x: 100 + 12 * Math.sin((s - 100) / 12),
  z: 12 * (1 - Math.cos((s - 100) / 12))
};

test('shared limit anticipates a bend and releases on a straight', () => {
  const limit = createSharedCornerLimit(bend);
  assert.ok(limit(90) < 15);
  assert.ok(limit(40) > limit(90));
  assert.equal(createSharedCornerLimit(s => ({ x: s, z: 0 }))(0), Infinity);
  const next = trimRideCornerSpeed(15, limit(90), .05, 0);
  assert.ok(next < 15 && next >= 15 - 2.6 * .05);
});

test('race AI brakes for the corner while the external player stays authoritative', () => {
  const sim = createRaceSimulation({ aiCount: 2, courseLengthMeters: 1000, finishDistanceMeters: 1000 });
  for (const rider of sim.riders) rider.speedMps = 15;
  stepRaceSimulation(sim, {
    dtSeconds: .05,
    playerState: { distanceMeters: 20, speedMps: 15, powerWatts: 200 },
    cornerSpeedAt: () => 6
  });
  assert.equal(sim.riders.find(r => r.isPlayer).speedMps, 15);
  for (const rider of sim.riders.filter(r => !r.isPlayer)) {
    assert.ok(rider.cornerBraking);
    assert.ok(rider.speedMps < 15 && rider.speedMps > 14.5);
  }
});
