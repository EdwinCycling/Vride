const SERIES = Object.freeze({
  power: { label: 'Power', unit: 'W', color: '#e94f32', step: 50 },
  speed: { label: 'Speed', unit: 'km/h', color: '#568b26', step: 5 },
  heartRate: { label: 'Heart rate', unit: 'bpm', color: '#3477b8', step: 10 }
});

const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const number = value => finite(value) ? Number(value) : null;
const escapeText = value => String(value).replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[character]);

function powerSegments(samples) {
  const rows = (Array.isArray(samples) ? samples : [])
    .map(sample => ({ time: number(sample?.elapsed), power: number(sample?.power) }))
    .filter(sample => sample.time !== null)
    .sort((left, right) => left.time - right.time);
  const segments = [];
  let segment = [];
  const finishSegment = () => {
    if (segment.length) segments.push(segment);
    segment = [];
  };
  for (const row of rows) {
    if (row.power === null || row.power < 0) {
      finishSegment();
      continue;
    }
    const previous = segment.at(-1);
    if (previous && row.time - previous.time > 15) finishSegment();
    const sameTime = segment.at(-1);
    if (sameTime?.time === row.time) segment[segment.length - 1] = row;
    else segment.push(row);
  }
  finishSegment();
  return segments;
}

function bestAverage(segments, durationSeconds) {
  let best = null;
  for (const segment of segments) {
    for (let index = 0; index < segment.length - 1; index++) {
      const start = segment[index].time;
      const end = start + durationSeconds;
      if (end > segment.at(-1).time + 1e-6) break;

      let cursor = start;
      let cursorPower = segment[index].power;
      let sampleIndex = index;
      let area = 0;
      while (cursor < end - 1e-6) {
        const next = segment[sampleIndex + 1];
        if (!next) { area = NaN; break; }
        const nextTime = Math.min(end, next.time);
        const fraction = (nextTime - segment[sampleIndex].time) / (next.time - segment[sampleIndex].time);
        const nextPower = segment[sampleIndex].power + (next.power - segment[sampleIndex].power) * fraction;
        area += (cursorPower + nextPower) * 0.5 * (nextTime - cursor);
        cursor = nextTime;
        cursorPower = nextPower;
        if (cursor >= next.time - 1e-6) sampleIndex++;
      }
      if (!Number.isFinite(area)) continue;
      const averageWatts = area / durationSeconds;
      if (!best || averageWatts > best.averageWatts) best = { averageWatts, startSeconds: start, endSeconds: end, durationSeconds };
    }
  }
  return best;
}

export function analyzeRidePower(samples, durationSeconds = 0, effortDurations = []) {
  const segments = powerSegments(samples);
  const rows = segments.flat();
  const peak = rows.reduce((best, sample) => !best || sample.power > best.watts
    ? { watts: sample.power, elapsed: sample.time }
    : best, null);
  if (effortDurations.length) return { bestEfforts: effortDurations.map(d => bestAverage(segments, d)) };
  const best5Minute = bestAverage(segments, 300);
  const best20Minute = bestAverage(segments, 1200);
  const duration = Math.max(number(durationSeconds) || 0, rows.at(-1)?.time || 0);
  const featured = best20Minute || best5Minute;
  return {
    peak,
    best5Minute,
    best20Minute,
    featured,
    featuredDurationSeconds: featured?.durationSeconds || null,
    durationSeconds: duration
  };
}

function axisValue(sample, xAxis) {
  const value = xAxis === 'time' ? number(sample?.elapsed) : number(sample?.distanceMeters);
  return value == null ? null : xAxis === 'distance' ? value / 1000 : value;
}

function interpolateAxisAtTime(samples, seconds, xAxis) {
  const rows = (Array.isArray(samples) ? samples : []).filter(sample => number(sample?.elapsed) !== null);
  if (!rows.length) return null;
  if (seconds <= Number(rows[0].elapsed)) return axisValue(rows[0], xAxis);
  for (let index = 1; index < rows.length; index++) {
    const before = rows[index - 1], after = rows[index];
    const start = Number(before.elapsed), end = Number(after.elapsed);
    if (seconds > end) continue;
    const left = axisValue(before, xAxis), right = axisValue(after, xAxis);
    if (left == null || right == null) return null;
    const ratio = end > start ? (seconds - start) / (end - start) : 0;
    return left + (right - left) * ratio;
  }
  return axisValue(rows.at(-1), xAxis);
}

export function buildActivityProfile(samples, { xAxis = 'distance', yAxis = 'power', powerWindow = null } = {}) {
  const x = xAxis === 'time' ? 'time' : 'distance';
  const y = Object.hasOwn(SERIES, yAxis) ? yAxis : 'power';
  const rows = (Array.isArray(samples) ? samples : []).map(sample => ({
    x: axisValue(sample, x),
    y: number(sample?.[y]),
    elapsed: number(sample?.elapsed)
  }));
  const valid = rows.filter(point => point.x !== null && point.y !== null);
  const xMax = Math.max(1, ...rows.map(point => point.x ?? 0));
  const values = valid.map(point => point.y);
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const span = Math.max(1, rawMax - rawMin);
  const step = SERIES[y].step;
  const yMin = y === 'heartRate' ? Math.max(0, Math.floor((rawMin - span * 0.12) / step) * step) : 0;
  const yMax = Math.max(yMin + step, Math.ceil((rawMax + Math.max(span * 0.12, step)) / step) * step);
  const intervalStart = powerWindow?.startSeconds == null ? null : interpolateAxisAtTime(samples, powerWindow.startSeconds, x);
  const intervalEnd = powerWindow?.endSeconds == null ? null : interpolateAxisAtTime(samples, powerWindow.endSeconds, x);
  const peakPoint = valid.reduce((best, point, index) => !best || point.y > best.y
    ? { ...point, index }
    : best, null);
  return {
    xAxis: x,
    yAxis: y,
    series: SERIES[y],
    rows,
    xMin: 0,
    xMax,
    yMin,
    yMax,
    peakPoint,
    interval: intervalStart == null || intervalEnd == null ? null : {
      start: Math.max(0, Math.min(intervalStart, intervalEnd)),
      end: Math.min(xMax, Math.max(intervalStart, intervalEnd))
    }
  };
}

const formatTime = seconds => {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    : `${minutes}:${String(rest).padStart(2, '0')}`;
};

export function renderActivityProfileSvg(profile, ariaLabel = 'Ride profile', labels = {}) {
  const { rows, xAxis, yAxis, series, xMin, xMax, yMin, yMax, peakPoint, interval } = profile;
  const width = 1000, height = 360, left = 82, right = 28, top = 24, bottom = 64;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const px = value => left + ((value - xMin) / (xMax - xMin || 1)) * plotWidth;
  const py = value => top + plotHeight - ((value - yMin) / (yMax - yMin || 1)) * plotHeight;
  const yLabel = value => yAxis === 'speed' ? Number(value).toFixed(0) : Math.round(value).toString();
  const xLabel = value => xAxis === 'time' ? formatTime(value) : `${Number(value).toFixed(xMax < 10 ? 1 : 0)} ${labels.km || 'km'}`;
  const grids = Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4;
    const yValue = yMax - (yMax - yMin) * ratio;
    const y = top + plotHeight * ratio;
    const xValue = xMin + (xMax - xMin) * ratio;
    const x = left + plotWidth * ratio;
    return `<line class="activity-gridline" x1="${left}" y1="${y.toFixed(1)}" x2="${(left + plotWidth).toFixed(1)}" y2="${y.toFixed(1)}"/><text class="activity-axis-tick" x="${left - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end">${yLabel(yValue)}</text><line class="activity-gridline activity-gridline-x" x1="${x.toFixed(1)}" y1="${top}" x2="${x.toFixed(1)}" y2="${(top + plotHeight).toFixed(1)}"/><text class="activity-axis-tick" x="${x.toFixed(1)}" y="${height - 32}" text-anchor="middle">${xLabel(xValue)}</text>`;
  }).join('');
  let line = '', connected = false;
  for (const point of rows) {
    if (point.x == null || point.y == null) { connected = false; continue; }
    const command = `${connected ? 'L' : 'M'}${px(point.x).toFixed(1)} ${py(point.y).toFixed(1)}`;
    line += `${line ? ' ' : ''}${command}`;
    connected = true;
  }
  const intervalRect = interval && interval.end > interval.start
    ? `<rect class="activity-peak-window" x="${px(interval.start).toFixed(1)}" y="${top}" width="${Math.max(1, px(interval.end) - px(interval.start)).toFixed(1)}" height="${plotHeight}" rx="4"/>`
    : '';
  const peakMarker = peakPoint
    ? `<circle class="activity-peak-marker" cx="${px(peakPoint.x).toFixed(1)}" cy="${py(peakPoint.y).toFixed(1)}" r="6"><title>${Math.round(peakPoint.y)} ${series.unit}</title></circle>`
    : '';
  const empty = rows.length < 2 || !peakPoint
    ? `<text class="activity-chart-empty" x="500" y="180" text-anchor="middle">${escapeText(labels.empty || 'Not enough recorded samples for this metric')}</text>`
    : '';
  return `<svg id="activityChart" class="activity-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escapeText(ariaLabel)}">${intervalRect}${grids}<line class="activity-axis-line" x1="${left}" y1="${top + plotHeight}" x2="${left + plotWidth}" y2="${top + plotHeight}"/><line class="activity-axis-line" x1="${left}" y1="${top}" x2="${left}" y2="${top + plotHeight}"/><path class="activity-series-line" d="${line}" stroke="${series.color}"/>${peakMarker}${empty}<text class="activity-axis-title activity-y-axis-title" x="20" y="${top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 20 ${top + plotHeight / 2})">${escapeText(labels[series.label] || series.label)} (${series.unit})</text><text class="activity-axis-title" x="${left + plotWidth / 2}" y="${height - 8}" text-anchor="middle">${escapeText(labels[xAxis === 'time' ? 'Time' : 'Distance'] || (xAxis === 'time' ? 'Time' : 'Distance'))}</text></svg>`;
}
