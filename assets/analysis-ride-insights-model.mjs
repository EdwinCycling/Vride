/** Local, summary-only ride exploration. All input dimensions use canonical SI
 * units. Missing sensor values never become zero, and no data is fetched. */
export const RIDE_INSIGHT_METRICS = Object.freeze({
  distanceMeters: { label: 'distance', metric: 'km', us: 'mi', scale: 1 / 1000, usScale: 1 / 1609.344 },
  movingSeconds: { label: 'time', metric: 'min', us: 'min', scale: 1 / 60, usScale: 1 / 60 },
  ascentMeters: { label: 'ascent', metric: 'm', us: 'ft', scale: 1, usScale: 1 / 0.3048 },
  averageSpeedKmh: { label: 'speed', metric: 'km/h', us: 'mph', scale: 1, usScale: 1 / 1.609344 },
  averagePower: { label: 'power', metric: 'W', us: 'W', scale: 1, usScale: 1 },
  averageHeartRate: { label: 'heart', metric: 'bpm', us: 'bpm', scale: 1, usScale: 1 },
  averageCadence: { label: 'cadence', metric: 'rpm', us: 'rpm', scale: 1, usScale: 1 }
});

export function rideInsightMetric(key, units = 'metric') {
  const definition = RIDE_INSIGHT_METRICS[key];
  if (!definition) throw RangeError('Unknown ride insight metric.');
  const us = units === 'us';
  return { key, label: definition.label, unit: us ? definition.us : definition.metric,
    scale: us ? definition.usScale : definition.scale };
}

function measured(value, key) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 &&
    !(key === 'averageHeartRate' && value === 0);
}

/** Counts are for the provided scope. A point requires both measurements. */
export function buildRideInsightPairs(rows, { xKey = 'distanceMeters', yKey = 'averageSpeedKmh', units = 'metric' } = {}) {
  if (!Array.isArray(rows)) throw TypeError('An array of ride summaries is required.');
  if (xKey === yKey) throw RangeError('Choose two different metrics.');
  const x = rideInsightMetric(xKey, units), y = rideInsightMetric(yKey, units);
  const points = [];
  let missingX = 0, missingY = 0;
  for (const row of rows) {
    const hasX = measured(row?.[xKey], xKey), hasY = measured(row?.[yKey], yKey);
    if (!hasX) missingX++;
    if (!hasY) missingY++;
    if (!hasX || !hasY) continue;
    points.push({ id: row.id, name: row.routeName || '', day: row.day || '',
      type: ['vride', 'indoor', 'outdoor'].includes(row.type) ? row.type : 'unknown',
      x: row[xKey] * x.scale, y: row[yKey] * y.scale });
  }
  return { points, x, y, total: rows.length, missingX, missingY, missingEither: rows.length - points.length };
}

/** Equal-width bins are [lower, upper), with the final upper bound included.
 * Constant values get a single, closed bin. */
export function rideInsightHistogram(points, binCount = 8) {
  if (!Number.isInteger(binCount) || binCount < 1 || binCount > 30) throw RangeError('Invalid bin count.');
  const valid = points.filter(p => Number.isFinite(p.y));
  if (!valid.length) return [];
  const min = Math.min(...valid.map(p => p.y)), max = Math.max(...valid.map(p => p.y));
  if (min === max) return [{ lower: min, upper: max, last: true, points: valid.slice() }];
  const width = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, i) => ({
    lower: min + i * width, upper: i === binCount - 1 ? max : min + (i + 1) * width,
    last: i === binCount - 1, points: []
  }));
  for (const p of valid) {
    const index = Math.min(binCount - 1, Math.max(0, Math.floor((p.y - min) / width)));
    bins[index].points.push(p);
  }
  return bins;
}

/** Rounded, nonnegative chart bounds. Padding makes a constant series visible. */
export function rideInsightAxis(values, targetTicks = 5) {
  const valid = values.filter(v => Number.isFinite(v) && v >= 0);
  if (!valid.length) return { min: 0, max: 1, step: 0.25, ticks: [0, 0.25, 0.5, 0.75, 1] };
  let min = Math.min(...valid), max = Math.max(...valid);
  if (min === max) {
    const padding = Math.max(1, max * 0.05);
    min = Math.max(0, min - padding);
    max += padding;
  } else {
    const padding = (max - min) * 0.05;
    min = Math.max(0, min - padding);
    max += padding;
  }
  const rough = (max - min) / Math.max(2, targetTicks - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / magnitude;
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
  const low = Math.max(0, Math.floor(min / step) * step), high = Math.ceil(max / step) * step;
  const n = Math.round((high - low) / step);
  return { min: low, max: high, step, ticks: Array.from({ length: n + 1 }, (_, i) => +(low + i * step).toPrecision(12)) };
}

export function rideInsightMedian(points) {
  if (!points.length) return null;
  const sorted = points.map(p => p.y).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
