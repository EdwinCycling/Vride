import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { previewRideCorner, trimRideCornerSpeed } from '../assets/ride-cornering.js';

import { climbDetailY, makeClimbDetail } from '../assets/ride-climb-detail.js';

const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
const readRideFunction = name => {
  const block = html.match(new RegExp('^function ' + name + '\\([^]*?^}', 'm'))?.[0];
  return runInNewContext('(' + block + ')');
};

test('pacer accelerates from a crawl in a sharp bend and still coasts when appropriate', () => {
  const watts = readRideFunction('pacerTargetPower');
  const input = {baseWatts:225, gradeMultiplier:1, warmupFactor:.75, gradePct:5, speed:.5, safeSpeed:5, pedalCut:true, hold:false};
  assert.ok(watts(input) > 160);
  assert.equal(watts({...input, speed:6}), 0);
  assert.equal(watts({...input, speed:1, hold:true}), 0);
  assert.ok(watts({...input, gradePct:-10, gradeMultiplier:0}) > 0);
  assert.equal(watts({...input, gradePct:-10, speed:8, pedalCut:false}), 0);
});

test('named route totals are the full itinerary; open world and missing elevation stay unknown', () => {
  const totals = readRideFunction('rideOverviewTotals');
  assert.equal(totals({ distanceMeters:28800, ascentMeters:863 }, true, true, 27600, 300).distance, 28800);
  assert.equal(totals({ distanceMeters:28800, ascentMeters:863 }, true, true, 27600, 300).ascent, 863);
  assert.equal(totals(null, true, true, 27600, null).distance, null);
  assert.equal(totals(null, false, false, 1000, 0).ascent, null);
  assert.match(html, /class="profile-axis"><strong id="rideProfilePosition"/);
  assert.match(html, /class="profile-head">[^\n]*id="rideProfileAscent"/);
});

function lineIntoArc(s, radius) {
  if(s<30) return {x:s,z:0};
  const angle=(s-30)/radius;
  return {x:30+radius*Math.sin(angle),z:radius*(1-Math.cos(angle))};
}
test('entry aims outside, apex inside and steering stays bounded without pinching the road', () => {
  const point=s=>lineIntoArc(s,16);
  const approach = previewRideCorner(point,12,16), apex=previewRideCorner(point,42,7);
  assert.ok(approach.lateralMeters < 0);
  assert.ok(apex.lateralMeters > 0);
  assert.ok(Math.abs(apex.lateralMeters) <= .55);
  const mirrored=previewRideCorner(s=>({x:point(s).x,z:-point(s).z}),42,7);
  assert.ok(mirrored.lateralMeters < 0);
});
test('fast and tight bends brake more, while straight descents and slow riders are not clipped', () => {
  const tight=previewRideCorner(s=>lineIntoArc(s,14),15,17);
  const wide=previewRideCorner(s=>lineIntoArc(s,95),15,17);
  assert.ok(tight.maxSpeed < wide.maxSpeed);
  const after=trimRideCornerSpeed(17,tight.maxSpeed,.05);
  assert.ok(after < 17 && after >= 17-2.6*.05);
  assert.equal(trimRideCornerSpeed(3,tight.maxSpeed,.05),3);
  assert.equal(previewRideCorner(s=>({x:s,z:0}),40,30).maxSpeed,Infinity);
  assert.equal(trimRideCornerSpeed(30,Infinity,.05),30);
});

test('2% and 10% produce different visible pitches at the same fixed scale in both directions', () => {
  const delta = grade => makeClimbDetail({progress:100,elevationAt: meters => meters*grade/100}).points.at(-1).delta;
  const displacement = grade => climbDetailY(delta(grade),65) - climbDetailY(0,65);
  assert.ok(Math.abs(displacement(10) - displacement(2)*5) < 1e-8);
  assert.ok(Math.abs(displacement(-10) + displacement(10)) < 1e-8);
  assert.equal(climbDetailY(20,65),climbDetailY(15,65));
});
