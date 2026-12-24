import { scoreSkc } from './analytics-summary.mjs';

const periods = new Set(['year', 'month', 'weekday']);

function periodKey(day, period) {
  if (period === 'year') return day.slice(0, 4);
  if (period === 'month') return day.slice(0, 7);
  return String((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7);
}

function emptyTotals(key) {
  return { ...(key === undefined ? {} : { key }), scope: 0, eligible: 0,
    steviePoints: 0, onParPoints: 0, ratioSum: 0 };
}

function addRide(totals, score) {
  totals.scope++;
  if (!score.eligible) return;
  totals.eligible++;
  totals.steviePoints += score.steviePoints;
  totals.onParPoints += score.onParPoints;
  totals.ratioSum += score.pauseRatioPercent;
}

function finish({ ratioSum, ...totals }) {
  return { ...totals, excluded: totals.scope - totals.eligible,
    steviePoints: totals.eligible ? totals.steviePoints : null,
    onParPoints: totals.eligible ? totals.onParPoints : null,
    averagePauseRatioPercent: totals.eligible ? ratioSum / totals.eligible : null };
}

const newest = (a, b) => b.startedAt.localeCompare(a.startedAt) || a.id.localeCompare(b.id);

function leaders(rides, field) {
  const sorted = rides.filter(r => r.score.eligible && r.score[field] > 0)
    .sort((a, b) => b.score[field] - a.score[field] || newest(a, b))
    .slice(0, 100);
  let rank = 0;
  return sorted.map((ride, index) => {
    if (!index || ride.score[field] !== sorted[index - 1].score[field]) rank = index + 1;
    return { ...ride, rank };
  });
}

/**
 * OrangeStats SKC overviews over the already authorized, filtered ride index.
 * The two point lists and the recent list follow the sheet's 100-ride limit.
 * Unmeasured outdoor rides remain in the detail list and never contribute points.
 */
export function skcOverview(rows, { period = 'year' } = {}) {
  if (!Array.isArray(rows) || !periods.has(period)) throw RangeError('Invalid SKC overview');
  const total = emptyTotals(), buckets = new Map();
  const rides = rows.filter(r => r.type === 'outdoor')
    .map(r => ({ ...r, score: scoreSkc(r) })).sort(newest);
  for (const ride of rides) {
    const key = periodKey(ride.day, period);
    if (!buckets.has(key)) buckets.set(key, emptyTotals(key));
    addRide(total, ride.score);
    addRide(buckets.get(key), ride.score);
  }
  return {
    ...finish(total),
    groups: [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key)).map(finish),
    topStevie: leaders(rides, 'steviePoints'),
    topOnPar: leaders(rides, 'onParPoints'),
    recent: rides.filter(r => r.score.eligible && r.score.totalPoints > 0).slice(0, 100),
    rides
  };
}
