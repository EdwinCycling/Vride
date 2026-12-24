import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skcOverview } from '../assets/analysis-skc-model.mjs';

const ride = (id, day, moving, paused, type = 'outdoor') => ({
  id, routeName: id, day, startedAt: day + 'T10:00:00Z', type,
  movingSeconds: moving, elapsedSeconds: paused === null ? null : moving + paused
});

test('SKC overview uses outdoor rides and distinguishes missing times from zero points', () => {
  const rows = [
    ride('stevie', '2025-01-06', 10800, 0),
    ride('on-par', '2025-01-07', 10800, 540),
    ride('boundary', '2025-01-08', 10800, 1080),
    ride('missing', '2026-01-05', 3600, null),
    ride('indoor', '2026-01-06', 10800, 0, 'indoor')
  ];
  const original = JSON.stringify(rows);
  const result = skcOverview(rows);
  assert.equal(result.scope, 4);
  assert.equal(result.eligible, 3);
  assert.equal(result.excluded, 1);
  assert.equal(result.steviePoints, 3);
  assert.equal(result.onParPoints, 2);
  assert.equal(result.averagePauseRatioPercent, 5);
  assert.deepEqual(result.groups.map(g => [g.key, g.eligible, g.steviePoints, g.onParPoints]), [
    ['2025', 3, 3, 2], ['2026', 0, null, null]
  ]);
  assert.deepEqual(result.topStevie.map(r => [r.id, r.rank]), [['stevie', 1]]);
  assert.deepEqual(result.topOnPar.map(r => [r.id, r.rank]), [['on-par', 1]]);
  assert.deepEqual(result.recent.map(r => r.id), ['on-par', 'stevie']);
  assert.equal(result.rides[0].id, 'missing');
  assert.equal(JSON.stringify(rows), original);
});

test('SKC groups by month and Monday-based weekday and handles empty data', () => {
  const rows = [ride('a', '2025-01-06', 3600, 0), ride('b', '2025-02-02', 3600, 0)];
  assert.deepEqual(skcOverview(rows, {period:'month'}).groups.map(g => g.key), ['2025-01', '2025-02']);
  assert.deepEqual(skcOverview(rows, {period:'weekday'}).groups.map(g => g.key), ['0', '6']);
  const empty = skcOverview([]);
  assert.equal(empty.steviePoints, null);
  assert.equal(empty.averagePauseRatioPercent, null);
  assert.deepEqual(empty.groups, []);
  assert.throws(() => skcOverview(rows, {period:'quarter'}), RangeError);
});

test('SKC top and recent lists are limited to 100 and tied scores have shared ranks', () => {
  const rows = Array.from({length:105}, (_, i) => ({
    ...ride(String(i), '2025-01-06', 10800, 0),
    startedAt: new Date(Date.UTC(2025, 0, 6, 0, i)).toISOString()
  }));
  const result = skcOverview(rows);
  assert.equal(result.topStevie.length, 100);
  assert.equal(result.topStevie[0].rank, 1);
  assert.equal(result.topStevie[99].rank, 1);
  assert.equal(result.recent.length, 100);
  assert.equal(result.rides.length, 105);
});

test('SKC reproduces OrangeStats sample scores from moving and elapsed times', () => {
  const rows = [
    ride('stevie-example', '2025-01-01', 247 * 60, 12.8 * 60),
    ride('on-par-example', '2025-01-02', 276 * 60, 18.8 * 60),
    { ...ride('invalid', '2025-01-03', 3600, 0), elapsedSeconds: 3599 }
  ];
  const result = skcOverview(rows);
  assert.deepEqual(result.topStevie.map(r => [r.id, r.score.steviePoints]), [['stevie-example', 5]]);
  assert.deepEqual(result.topOnPar.map(r => [r.id, r.score.onParPoints]), [['on-par-example', 3]]);
  assert.equal(result.excluded, 1);
});
