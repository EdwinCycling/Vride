const WINDOW_MS = 3000;
const RECENT_MS = 1000;

function slope(samples) {
  if (samples.length < 2) return 0;
  const origin = samples[0].timeMs;
  let time = 0, distance = 0;
  for (const sample of samples) {
    time += (sample.timeMs - origin) / 1000;
    distance += Math.abs(sample.gap);
  }
  time /= samples.length;
  distance /= samples.length;
  let covariance = 0, variance = 0;
  for (const sample of samples) {
    const dt = (sample.timeMs - origin) / 1000 - time;
    covariance += dt * (Math.abs(sample.gap) - distance);
    variance += dt * dt;
  }
  return variance > 0 ? covariance / variance : 0;
}

export function updatePacerGapTrend(previous, { gap, timeMs, paused = false }) {
  const empty = { samples: [], direction: null };
  if (paused || !Number.isFinite(gap) || !Number.isFinite(timeMs)) return empty;
  const last = previous?.samples.at(-1);
  if (!last || timeMs < last.timeMs || timeMs - last.timeMs > 2000 ||
      last.gap * gap < 0 || Math.abs(gap - last.gap) > 5 + 35 * (timeMs - last.timeMs) / 1000) {
    return { samples: [{ gap, timeMs }], direction: null };
  }
  if (timeMs - last.timeMs < 100) return previous;

  const samples = [...previous.samples.filter(sample => timeMs - sample.timeMs <= WINDOW_MS), { gap, timeMs }];
  const recent = samples.filter(sample => timeMs - sample.timeMs <= RECENT_MS);
  const span = timeMs - samples[0].timeMs;
  const recentSpan = timeMs - recent[0].timeMs;
  const rate = slope(samples), recentRate = slope(recent);
  let direction = null;
  if (span >= 1500 && recentSpan >= 600 && Math.abs(rate) >= (previous.direction ? .35 : .85) &&
      Math.abs(rate) * span / 1000 >= 1.4 && Math.abs(recentRate) >= .25 && rate * recentRate > 0) {
    direction = rate > 0 ? 'away' : 'closer';
  }
  return { samples, direction };
}
