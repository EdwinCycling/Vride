import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeRidePower, buildActivityProfile, renderActivityProfileSvg } from '../assets/activity-analysis-chart.js';

const samplesFor = (seconds, powerAt = () => 100) => Array.from({ length: seconds / 5 + 1 }, (_, index) => {
  const elapsed = index * 5;
  return { elapsed, distanceMeters: elapsed * 3, power: powerAt(elapsed), speed: 36, heartRate: 140 };
});

test('power analysis selects and locates a complete 20-minute best effort', () => {
  const summary = analyzeRidePower(samplesFor(1800, elapsed => elapsed >= 300 && elapsed <= 600 ? 240 : 100), 1800);
  assert.equal(summary.peak.watts, 240);
  assert.ok(Math.abs(summary.best20Minute.averageWatts - 135.5833333333) < 1e-6);
  assert.equal(summary.featured.durationSeconds, 1200);
  assert.deepEqual([summary.featured.startSeconds, summary.featured.endSeconds], [0, 1200]);
});

test('rides under 20 minutes use the best complete five-minute interval', () => {
  const summary = analyzeRidePower(samplesFor(900, elapsed => elapsed >= 180 && elapsed <= 480 ? 220 : 100), 900);
  assert.equal(summary.best20Minute, null);
  assert.equal(summary.featured.durationSeconds, 300);
  assert.deepEqual([summary.featured.startSeconds, summary.featured.endSeconds], [180, 480]);
});

test('short rides and telemetry gaps do not invent a sustained-power result', () => {
  assert.equal(analyzeRidePower(samplesFor(240), 240).featured, null);
  const interrupted = samplesFor(900).filter(sample => sample.elapsed < 240 || sample.elapsed > 600);
  assert.equal(analyzeRidePower(interrupted, 900).best5Minute, null);
});

test('profile axes switch units, project the power interval and render labeled axes', () => {
  const samples = samplesFor(900);
  const power = analyzeRidePower(samples, 900).featured;
  const profile = buildActivityProfile(samples, { xAxis: 'time', yAxis: 'speed', powerWindow: power });
  assert.equal(profile.xAxis, 'time');
  assert.equal(profile.yAxis, 'speed');
  assert.equal(profile.series.unit, 'km/h');
  assert.deepEqual(profile.interval, { start: 0, end: 300 });
  const svg = renderActivityProfileSvg(profile);
  assert.match(svg, /<svg id="activityChart"/);
  assert.match(svg, /Speed \(km\/h\)/);
  assert.match(svg, />Time</);
  assert.match(svg, /activity-peak-window/);
  const distance = buildActivityProfile(samples, { xAxis: 'distance', yAxis: 'heartRate', powerWindow: power });
  assert.equal(distance.series.unit, 'bpm');
  assert.deepEqual(distance.interval, { start: 0, end: 0.9 });
});
