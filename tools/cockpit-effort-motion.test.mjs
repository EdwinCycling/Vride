import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCockpitEffortMotion, isCockpitTelemetryFresh } from '../assets/cockpit-effort-motion.mjs';

const zones = [110, 150, 174, 188, 210, 240];
test('slow frames allow bounded sensor callback delay without accepting old readings', () => {
  assert.equal(isCockpitTelemetryFresh(5000, 1000, 3.6), true);
  assert.equal(isCockpitTelemetryFresh(8000, 1000, 3.6), false);
  assert.equal(isCockpitTelemetryFresh(8000, 1000, 60), false);
  assert.equal(isCockpitTelemetryFresh(5000, -Infinity, 3.6), false);
  assert.equal(isCockpitTelemetryFresh(5000, 5100, 3.6), false);
});
function feed(controller, powerWatts, seconds, extra = {}) {
  let result;
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    result = controller.step({ powerWatts, powerZoneBounds: zones, dt: .05, cadence: 85, ...extra });
  }
  return result;
}

test('high configured power zones keep the standing cue visible on a steady effort', () => {
  const c = createCockpitEffortMotion();
  assert.equal(feed(c, 170, 15).standing, false);
  assert.equal(feed(c, 230, .3).standing, false);
  const high = feed(c, 230, 3);
  assert.equal(high.standing, true);
  assert.ok(high.amount > .85 && high.lift > .1 && high.closer > .07);
  const steady = feed(c, 230, 30);
  assert.equal(steady.standing, true);
  assert.ok(steady.lift > .1);
  const lower = feed(c, 165, 4);
  assert.equal(lower.standing, false);
  assert.ok(lower.amount < .1);
});

test('custom zone boundaries and hysteresis govern entry and exit', () => {
  const c = createCockpitEffortMotion();
  const custom = [165, 225, 261, 282, 315, 360];
  assert.equal(feed(c, 250, 5, { powerZoneBounds: custom }).standing, false);
  assert.equal(feed(c, 300, 4, { powerZoneBounds: custom }).standing, true);
  for (let i = 0; i < 10; i++) {
    assert.equal(feed(c, i % 2 ? 280 : 285, .5, { powerZoneBounds: custom }).standing, true);
  }
  assert.equal(feed(c, 250, 4, { powerZoneBounds: custom }).standing, false);
  assert.equal(feed(c, 400, 4, { powerZoneBounds: [1, 2, 3] }).standing, false);
});

test('bars lift, move closer and rock to both sides at cadence', () => {
  const c = createCockpitEffortMotion();
  feed(c, 250, 5, { cadence: 60 });
  const samples = Array.from({ length: 20 }, () => c.step({
    powerWatts: 250, powerZoneBounds: zones, cadence: 60, dt: .05
  }));
  assert.ok(samples.every(x => x.standing && x.lift > .11 && x.closer > .08));
  assert.ok(samples.some(x => x.positionX > .05 && x.roll > .08));
  assert.ok(samples.some(x => x.positionX < -.05 && x.roll < -.08));
  assert.ok(samples.every(x => Math.abs(x.positionX) <= .055 && Math.abs(x.roll) <= .09));
});

test('slow rendering still advances the cue using elapsed time', () => {
  const c = createCockpitEffortMotion();
  const result = c.step({ powerWatts: 250, powerZoneBounds: zones, cadence: 60, dt: 1.5 });
  assert.equal(result.standing, true);
  assert.ok(result.lift > .11);
});

test('missing cadence uses a visual cadence, zero cadence and stale power release the cue', () => {
  const c = createCockpitEffortMotion();
  assert.equal(feed(c, 240, 4, { cadence: null }).standing, true);
  assert.equal(feed(c, 240, 4, { cadence: 0 }).standing, false);
  assert.equal(feed(c, 240, 4).standing, true);
  const stale = feed(c, null, 2);
  assert.equal(stale.standing, false);
  assert.ok(stale.amount < .05);
});

test('pause and other cameras disable the cue', () => {
  for (const options of [{ active: false }, { cockpit: false }, { powerWatts: null }]) {
    const c = createCockpitEffortMotion();
    feed(c, 240, 4);
    const result = feed(c, 240, 2, options);
    assert.equal(result.standing, false);
    assert.ok(result.amount < .05);
  }
  const c = createCockpitEffortMotion();
  feed(c, 240, 4);
  const reduced = c.step({ powerWatts: 240, powerZoneBounds: zones, dt: .05, reducedMotion: true, curvature: .1, cornerTrimDecel: 2 });
  assert.ok(reduced.lift > 0);
  assert.equal(reduced.positionX, 0);
  assert.equal(reduced.roll, 0);
  assert.equal(reduced.yaw, 0);
  assert.equal(reduced.brakeLever, 0);
});

test('reduced motion follows the device by default and can be overridden or disabled', () => {
  const c = createCockpitEffortMotion();
  const still = feed(c, 250, 4, { reducedMotion: true });
  assert.equal(still.standing, true);
  assert.ok(still.lift > .11);
  assert.equal(still.positionX, 0);
  assert.equal(still.roll, 0);
  const moving = Array.from({ length: 20 }, () => c.step({
    powerWatts: 250, powerZoneBounds: zones, cadence: 60, dt: .05, reducedMotion: true, standingMode: 'on'
  }));
  assert.ok(moving.some(x => x.positionX > .05) && moving.some(x => x.positionX < -.05));
  const off = feed(c, 250, 4, { standingMode: 'off' });
  assert.equal(off.standing, false);
  assert.equal(off.lift, 0);
});

test('left and right steering stays bounded and returns to neutral', () => {
  const c = createCockpitEffortMotion();
  let result = feed(c, 150, 1, { curvature: .06, aheadCurvature: -.08 });
  assert.ok(result.yaw < -.1 && result.yaw >= -.145);
  result = feed(c, 150, 1, { curvature: -.06, aheadCurvature: .08 });
  assert.ok(result.yaw > .1 && result.yaw <= .145);
  assert.ok(Math.abs(feed(c, 150, 2).yaw) < .001);
});

test('brake only responds to actual positive corner trim', () => {
  const c = createCockpitEffortMotion();
  assert.equal(feed(c, 150, 2, { cornerTrimDecel: 0 }).brakeLever, 0);
  const light = feed(c, 150, .8, { cornerTrimDecel: .65 }).brakeLever;
  const hard = feed(c, 150, .8, { cornerTrimDecel: 2.6 }).brakeLever;
  assert.ok(light > .2 && light < .3 && hard > .95 && hard <= 1);
  assert.ok(feed(c, 150, 1.5, { cornerTrimDecel: 0 }).brakeLever < .01);
});

test('brake HUD uses actual speed trim and holds briefly', () => {
  const c = createCockpitEffortMotion();
  assert.equal(feed(c, 150, 1, { speedBeforeTrim: 10, speedAfterTrim: 9 }).brakeHud, null);
  c.step({ dt: .05, cornerTrimDecel: 2, speedBeforeTrim: 20, speedAfterTrim: 19.9 });
  const result = c.step({ dt: .05, cornerTrimDecel: 2, speedBeforeTrim: 18, speedAfterTrim: 17 });
  assert.ok(Math.abs(result.brakeHud.deltaKmh - 10.8) < 1e-8);
  assert.ok(Math.abs(result.brakeHud.percent - 15) < 1e-8);
  assert.ok(feed(c, 150, 1.2).brakeHud);
  assert.equal(feed(c, 150, 1).brakeHud, null);
  assert.equal(c.step({ dt: .05, cornerTrimDecel: 2, speedBeforeTrim: 0, speedAfterTrim: 0 }).brakeHud, null);
});
