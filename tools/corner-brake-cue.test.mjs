import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastCornerBraking, createCornerBrakeCue } from '../assets/corner-brake-cue.mjs';
import { previewRideCorner } from '../assets/ride-cornering.js';

test('straight roads and safe speeds do not trigger a warning', () => {
  const straight = previewRideCorner(s => ({ x: s, z: 0 }), 0, 15);
  assert.equal(forecastCornerBraking(straight.brakeConstraints, 0, 15), null);
  assert.equal(forecastCornerBraking([{ station: 50, targetSpeed: 10 }], 0, 8), null);
});

test('warning counts down toward the planned braking point', () => {
  const points = [{ station: 100, targetSpeed: 8 }];
  const first = forecastCornerBraking(points, 0, 12);
  const later = forecastCornerBraking(points, 12, 12);
  assert.ok(first.onset > later.onset && later.onset > 0);
  assert.ok(forecastCornerBraking(points, 75, 12).onset === 0);
  assert.equal(first.remaining, later.remaining);
});

test('cue warns, shows actual braking, announces completion and resets on pause', () => {
  const cue = createCornerBrakeCue();
  const forecast = { onset: 3.2, remaining: 2.4 };
  assert.equal(cue.step({ active: true, forecast, dt: .1 }).phase, 'warning');
  assert.equal(cue.step({ active: true, forecast, deceleration: 1, dt: .1 }).phase, 'braking');
  const held=cue.step({active:true,forecast:{...forecast,remaining:9},deceleration:1,dt:.1});
  assert.ok(held.seconds<forecast.remaining);
  assert.equal(cue.step({ active: true, forecast, dt: .1 }).phase, 'braking');
  assert.equal(cue.step({ active: true, forecast, dt: .2 }).phase, 'finished');
  assert.equal(cue.step({ active: false, dt: .1 }), null);
  assert.equal(cue.step({ active: true, forecast: { onset: 8 }, dt: .1 }), null);
});
