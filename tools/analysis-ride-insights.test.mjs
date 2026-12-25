import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRideInsightPairs, rideInsightAxis, rideInsightHistogram,
  rideInsightMedian, rideInsightMetric } from '../assets/analysis-ride-insights-model.mjs';

const ride = (id, fields = {}) => ({ id, routeName: 'Ride ' + id, day: '2026-01-01',
  type: 'outdoor', ...fields });

test('only paired valid measurements produce points; zero power is retained', () => {
  const rows = [
    ride('a', { distanceMeters: 10000, averagePower: 0 }),
    ride('b', { distanceMeters: 0, averagePower: 120 }),
    ride('c', { distanceMeters: 2000, averagePower: null }),
    ride('d', { distanceMeters: undefined, averagePower: 50 }),
    ride('e', { distanceMeters: -1, averagePower: Infinity })
  ];
  const result = buildRideInsightPairs(rows, { xKey: 'distanceMeters', yKey: 'averagePower' });
  assert.equal(result.total, 5);
  assert.equal(result.missingX, 2);
  assert.equal(result.missingY, 2);
  assert.equal(result.missingEither, 3);
  assert.deepEqual(result.points.map(p => [p.id, p.x, p.y]), [['a', 10, 0], ['b', 0, 120]]);
  assert.equal(rows[0].distanceMeters, 10000, 'input remains unchanged');
});

test('heart-rate zero is unavailable and unknown metrics are rejected', () => {
  const result = buildRideInsightPairs([ride('a', { distanceMeters: 1000, averageHeartRate: 0 })],
    { xKey: 'distanceMeters', yKey: 'averageHeartRate' });
  assert.equal(result.points.length, 0);
  assert.equal(result.missingY, 1);
  assert.throws(() => buildRideInsightPairs([], { xKey: 'bogus' }), RangeError);
  assert.throws(() => buildRideInsightPairs([], { xKey: 'distanceMeters', yKey: 'distanceMeters' }), RangeError);
});

test('metric and US conversions preserve canonical dimensions', () => {
  const result = buildRideInsightPairs([
    ride('a', { distanceMeters: 1609.344, averageSpeedKmh: 1.609344 })
  ], { xKey: 'distanceMeters', yKey: 'averageSpeedKmh', units: 'us' });
  assert.ok(Math.abs(result.points[0].x - 1) < 1e-10);
  assert.ok(Math.abs(result.points[0].y - 1) < 1e-10);
  assert.equal(result.x.unit, 'mi');
  assert.equal(result.y.unit, 'mph');
  assert.equal(rideInsightMetric('ascentMeters', 'us').scale, 1 / 0.3048);
  assert.equal(rideInsightMetric('movingSeconds').scale, 1 / 60);
});

test('histogram assigns every boundary exactly once, including maximum', () => {
  const points = [0, 1, 2, 3, 4].map(y => ({ y }));
  const bins = rideInsightHistogram(points, 4);
  assert.deepEqual(bins.map(b => b.points.map(p => p.y)), [[0], [1], [2], [3, 4]]);
  assert.deepEqual(bins.map(b => b.last), [false, false, false, true]);
  assert.equal(bins.at(-1).upper, 4);
  assert.deepEqual(rideInsightHistogram([], 4), []);
  assert.throws(() => rideInsightHistogram(points, 0), RangeError);
});

test('constant series, median and axes remain valid', () => {
  const points = [{ y: 120 }, { y: 120 }, { y: 120 }];
  const bins = rideInsightHistogram(points);
  assert.equal(bins.length, 1);
  assert.equal(bins[0].points.length, 3);
  assert.equal(rideInsightMedian(points), 120);
  assert.equal(rideInsightMedian([{ y: 0 }, { y: 10 }]), 5);
  assert.equal(rideInsightMedian([]), null);
  for (const values of [[], [0], [120, 120], [0, 0.2, 0.4], [100, 180, 230]]) {
    const axis = rideInsightAxis(values);
    assert.ok(axis.max > axis.min);
    assert.ok(axis.ticks.every(Number.isFinite));
    assert.ok(values.every(v => v >= axis.min && v <= axis.max));
  }
});
