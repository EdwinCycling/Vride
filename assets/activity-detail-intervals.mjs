// Summarize only the portion of a selected interval covered by recorded samples.
// Linear interpolation at the boundaries never crosses a gap or a recording segment.
export function summarizeDetailInterval(rows, start, end) {
  const keys = ['power', 'speed', 'heartRate', 'cadence'];
  const totals = Object.fromEntries(keys.map(key => [key, {sum: 0, seconds: 0}]));
  let distance = 0, distanceSeconds = 0;
  const valid = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  if (!Array.isArray(rows) || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return {duration: 0, distance: null, averages: Object.fromEntries(keys.map(key => [key, null])), partial: true};
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i], dt = b.elapsed - a.elapsed;
    if (!(dt > 0 && dt <= 15) || (a.segment ?? null) !== (b.segment ?? null)) continue;
    const from = Math.max(start, a.elapsed), to = Math.min(end, b.elapsed);
    if (to <= from) continue;
    const seconds = to - from, left = (from - a.elapsed) / dt, right = (to - a.elapsed) / dt;
    for (const key of keys) {
      const x = a[key], y = b[key];
      if (!valid(x) || !valid(y) || (key === 'heartRate' && (x <= 0 || y <= 0))) continue;
      const average = x + (y - x) * (left + right) / 2;
      totals[key].sum += average * seconds;
      totals[key].seconds += seconds;
    }
    const x = a.distanceMeters, y = b.distanceMeters;
    if (valid(x) && valid(y) && y >= x && y - x <= dt * 55) {
      distance += (y - x) * (right - left);
      distanceSeconds += seconds;
    }
  }
  const duration = end - start, complete = seconds => seconds >= duration - 0.001;
  const averages = Object.fromEntries(keys.map(key => [key, totals[key].seconds ? totals[key].sum / totals[key].seconds : null]));
  return {
    duration,
    distance: complete(distanceSeconds) ? distance : null,
    averages,
    partial: keys.some(key => totals[key].seconds > 0 && !complete(totals[key].seconds))
  };
}

export function renderIntervalButtons(kind, records, content, t, esc) {
  const id = 'detail-interval-' + kind;
  const buttons = records.map((record, index) =>
    '<button type="button" data-effort="' + kind + ':' + index + '" aria-pressed="false" aria-controls="' + id + '">' +
    content(record) + '</button>').join('');
  return '<div class="detail-efforts">' + buttons + '</div>' +
    '<p class="detail-interval-hint">' + esc(t('Select a card to inspect the interval.')) + '</p>' +
    '<div class="detail-interval-inspector" id="' + id + '" role="region" aria-label="' +
    esc(t('Selected interval')) + '" hidden></div>';
}

export function connectDetailIntervals(root, {groups, rows, range, update, end, t, esc, number, seconds}) {
  const buttons = [...root.querySelectorAll('button[data-effort]')];
  const inspectors = [...root.querySelectorAll('.detail-interval-inspector')];
  const bands = [...root.querySelectorAll('[data-detail-band]')];
  let selected = null;
  const clear = () => {
    selected = null;
    for (const button of buttons) button.setAttribute('aria-pressed', 'false');
    for (const inspector of inspectors) { inspector.hidden = true; inspector.replaceChildren(); }
    for (const band of bands) band.setAttribute('visibility', 'hidden');
  };
  const labels = {power: 'Selected power effort', distance: 'Selected interval', climb: 'Selected climb'};
  const metrics = [['power','Average power','W',0], ['speed','Average speed','km/h',1],
    ['heartRate','Average heart rate','bpm',0], ['cadence','Average cadence','rpm',0]];
  const display = (value, unit, digits) => !Number.isFinite(value) ? '–' : number(value, digits) + ' ' + unit;
  for (const button of buttons) button.addEventListener('click', () => {
    const key = button.dataset.effort;
    const [kind, index] = key.split(':');
    const record = groups[kind]?.[Number(index)];
    if (!record || !Number.isFinite(record.start) || !Number.isFinite(record.end) || record.end <= record.start) return;
    if (selected === key) { clear(); return; }
    clear();
    selected = key;
    button.setAttribute('aria-pressed', 'true');
    const inspector = root.querySelector('#detail-interval-' + kind);
    if (!inspector) return;
    const stats = summarizeDetailInterval(rows, record.start, record.end);
    const distance = record.distance ?? stats.distance;
    const facts = [['Duration', seconds(stats.duration)], ['Distance', distance === null ? '–' : display(distance / 1000, 'km', 3)]];
    if (kind === 'climb') {
      facts.push(['Elevation gain', display(record.gain, 'm', 0)], ['Gradient', display(record.grade, '%', 1)]);
    }
    if (kind === 'distance' && distance !== null) stats.averages.speed = distance / stats.duration * 3.6;
    facts.push(...metrics.map(([field, label, unit, digits]) => [label, display(stats.averages[field], unit, digits)]));
    inspector.innerHTML =
      '<h5>' + esc(t(labels[kind])) + '</h5><p class="detail-interval-time">' +
      seconds(record.start) + ' – ' + seconds(record.end) + '</p><dl>' +
      facts.map(([label, value]) => '<div><dt>' + esc(t(label)) + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
      '</dl><p class="detail-interval-hint">' + esc(t('The highlighted area marks this interval in the charts.')) + '</p>' +
      (stats.partial ? '<p class="detail-muted">' + esc(t('Averages use available recorded samples.')) + '</p>' : '') +
      '<div class="detail-interval-actions"><button type="button" data-interval-show-chart>' + esc(t('Show in charts')) +
      '</button><button type="button" data-interval-clear>' + esc(t('Clear selection')) + '</button></div>';
    inspector.hidden = false;
    inspector.querySelector('[data-interval-clear]').addEventListener('click', () => { clear(); button.focus(); });
    inspector.querySelector('[data-interval-show-chart]').addEventListener('click', () => {
      const scrub = root.querySelector('.detail-scrub');
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      scrub?.scrollIntoView({block: 'start', behavior: reduced ? 'auto' : 'smooth'});
      range.focus({preventScroll: true});
    });
    const x = time => 55 + Math.max(0, Math.min(1, time / Math.max(1, end))) * 525;
    for (const band of bands) {
      band.setAttribute('x', x(record.start));
      band.setAttribute('width', Math.max(1, x(record.end) - x(record.start)));
      band.setAttribute('visibility', 'visible');
    }
    range.value = String(Math.round(record.start));
    update();
  });
}
