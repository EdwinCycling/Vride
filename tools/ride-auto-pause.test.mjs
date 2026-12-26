import test from 'node:test';
import assert from 'node:assert/strict';
import { createRideAutoPause } from '../assets/ride-auto-pause.mjs';

function fixture() {
  const controller = createRideAutoPause();
  return { controller, step(now, overrides = {}) {
    return controller.update({ now, active: true, connected: true, visible: true,
      paused: false, speed: 0, power: 0, powerAt: now, cadence: null, cadenceAt: null, ...overrides });
  } };
}
test('pauses after ten seconds stopped and resumes on fresh pedaling', () => {
  const { step } = fixture();
  assert.equal(step(0, { power: 180, speed: 5 }), null);
  assert.equal(step(1000), null);
  assert.equal(step(10999), null);
  assert.equal(step(11000), 'pause');
  assert.equal(step(11100, { paused: true, reason: 'auto', power: 180, powerAt: 10900 }), null);
  assert.equal(step(12000, { paused: true, reason: 'auto', cadence: 75, cadenceAt: 12000 }), 'resume');
});
test('manual pause never resumes automatically', () => {
  const { step } = fixture();
  step(0, { power: 100 }); step(1000); step(11000);
  assert.equal(step(12000, { paused: true, reason: 'manual', power: 200 }), null);
});
test('movement, missing data and hidden tabs interrupt the stop timer', () => {
  const { step } = fixture();
  step(0, { power: 100 }); step(1000);
  step(9000, { speed: 2 }); step(10000);
  step(18000, { visible: false }); step(19000);
  step(26000, { powerAt: 0 }); step(27000);
  assert.equal(step(36999), null);
  assert.equal(step(37000), 'pause');
});
test('does not pause before riding or resume on disconnect', () => {
  const { step } = fixture();
  step(0); assert.equal(step(20000), null);
  step(21000, { cadence: 80, cadenceAt: 21000 }); step(22000);
  assert.equal(step(32000), 'pause');
  assert.equal(step(33000, { paused: true, reason: 'auto', connected: false, power: 200 }), null);
});
