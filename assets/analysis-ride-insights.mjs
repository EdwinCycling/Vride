import { RIDE_INSIGHT_METRICS, buildRideInsightPairs, rideInsightAxis,
  rideInsightHistogram, rideInsightMedian } from './analysis-ride-insights-model.mjs';

const WORDS = {
  en: {
    title: 'Ride explorer', hero: 'Compare your rides', kicker: 'Ride measurements', intro: 'Compare two measurements across individual rides in the selected period.',
    x: 'Horizontal axis', y: 'Vertical axis', distance: 'Distance', time: 'Moving time', ascent: 'Elevation gain',
    speed: 'Average speed', power: 'Average power', heart: 'Average heart rate', cadence: 'Average cadence',
    vride: 'vRide', indoor: 'Other indoor', outdoor: 'Outdoor', unknown: 'Other',
    help: 'About this chart', helpBody: 'Each dot is one ride with both measurements. Select a dot or a ride in the list to inspect it. The chart compares ride summaries, not moment-by-moment measurements.',
    pair: 'Rides with both values', missing: 'Missing one or both', median: 'Median vertical value',
    plot: 'Scatter plot of ride measurements', xAxis: 'Horizontal', yAxis: 'Vertical',
    empty: 'No rides have both measurements in this selection. Change the metrics or the period and ride types above.',
    distribution: 'Value distribution', distributionHelp: 'Select a range to narrow the chart and ride list. Ranges include their lower bound. The final range includes its upper bound.',
    allRanges: 'Clear range', range: 'Range', rides: 'rides', results: 'Matching rides', sort: 'Sort by',
    high: 'Highest vertical value', low: 'Lowest vertical value', recent: 'Most recent',
    selected: 'Selected ride', open: 'Open ride details', choose: 'Select ride', unnamed: 'Unnamed ride',
    previous: 'Previous', next: 'Next', page: 'Page', of: 'of', noMatches: 'No rides in this range.',
    reset: 'Reset chart settings', exact: 'Ride values', select: 'Select', all: 'All ranges'
  },
  nl: {
    title: 'Ritverkenner', hero: 'Vergelijk je ritten', kicker: 'Ritmetingen', intro: 'Vergelijk twee metingen van afzonderlijke ritten binnen de gekozen periode.',
    x: 'Horizontale as', y: 'Verticale as', distance: 'Afstand', time: 'Beweegtijd', ascent: 'Stijging',
    speed: 'Gemiddelde snelheid', power: 'Gemiddeld vermogen', heart: 'Gemiddelde hartslag', cadence: 'Gemiddelde cadans',
    vride: 'vRide', indoor: 'Overig indoor', outdoor: 'Buiten', unknown: 'Overig',
    help: 'Uitleg van deze grafiek', helpBody: 'Elke stip is één rit met beide metingen. Selecteer een stip of een rit in de lijst om deze te bekijken. De grafiek vergelijkt ritsamenvattingen en toont geen metingen per moment.',
    pair: 'Ritten met beide waarden', missing: 'Eén of beide ontbreken', median: 'Mediaan verticale waarde',
    plot: 'Spreidingsgrafiek van ritmetingen', xAxis: 'Horizontaal', yAxis: 'Verticaal',
    empty: 'Geen ritten met beide metingen in deze selectie. Kies andere metingen, een andere periode of andere rittypen.',
    distribution: 'Verdeling van waarden', distributionHelp: 'Selecteer een bereik om de grafiek en ritlijst te beperken. De ondergrens telt mee. Het laatste bereik omvat ook de bovengrens.',
    allRanges: 'Bereik wissen', range: 'Bereik', rides: 'ritten', results: 'Gevonden ritten', sort: 'Sorteer op',
    high: 'Hoogste verticale waarde', low: 'Laagste verticale waarde', recent: 'Recentste',
    selected: 'Geselecteerde rit', open: 'Open ritdetails', choose: 'Selecteer rit', unnamed: 'Naamloze rit',
    previous: 'Vorige', next: 'Volgende', page: 'Pagina', of: 'van', noMatches: 'Geen ritten in dit bereik.',
    reset: 'Grafiekinstellingen wissen', exact: 'Ritwaarden', select: 'Selecteer', all: 'Alle bereiken'
  },
  de: {
    title: 'Fahrt-Explorer', hero: 'Vergleiche deine Fahrten', kicker: 'Fahrtmesswerte', intro: 'Vergleiche zwei Messwerte einzelner Fahrten im ausgewählten Zeitraum.',
    x: 'Horizontale Achse', y: 'Vertikale Achse', distance: 'Distanz', time: 'Fahrzeit', ascent: 'Höhenmeter',
    speed: 'Durchschnittsgeschwindigkeit', power: 'Durchschnittsleistung', heart: 'Durchschnittspuls', cadence: 'Durchschnittskadenz',
    vride: 'vRide', indoor: 'Sonstige Indoor-Fahrten', outdoor: 'Draußen', unknown: 'Sonstige',
    help: 'Hilfe zum Diagramm', helpBody: 'Jeder Punkt steht für eine Fahrt mit beiden Messwerten. Wähle einen Punkt oder eine Fahrt in der Liste. Das Diagramm vergleicht Fahrtzusammenfassungen und keine Einzelmessungen.',
    pair: 'Fahrten mit beiden Werten', missing: 'Mindestens ein Wert fehlt', median: 'Median des vertikalen Werts',
    plot: 'Streudiagramm der Fahrtmesswerte', xAxis: 'Horizontal', yAxis: 'Vertikal',
    empty: 'Keine Fahrt enthält beide Messwerte in dieser Auswahl. Ändere die Messwerte, den Zeitraum oder die Fahrtarten.',
    distribution: 'Werteverteilung', distributionHelp: 'Wähle einen Bereich, um Diagramm und Liste einzugrenzen. Die Untergrenze zählt mit. Der letzte Bereich enthält auch die Obergrenze.',
    allRanges: 'Bereich löschen', range: 'Bereich', rides: 'Fahrten', results: 'Passende Fahrten', sort: 'Sortieren nach',
    high: 'Höchster vertikaler Wert', low: 'Niedrigster vertikaler Wert', recent: 'Neueste',
    selected: 'Ausgewählte Fahrt', open: 'Fahrtdetails öffnen', choose: 'Fahrt auswählen', unnamed: 'Fahrt ohne Namen',
    previous: 'Zurück', next: 'Weiter', page: 'Seite', of: 'von', noMatches: 'Keine Fahrten in diesem Bereich.',
    reset: 'Diagrammeinstellungen zurücksetzen', exact: 'Fahrtwerte', select: 'Auswählen', all: 'Alle Bereiche'
  }
};
const NS = 'http://www.w3.org/2000/svg';
const PAGE_SIZE = 10;

/** Mount a local, summary-only deep dive. The caller supplies owner- and
 * period/type-filtered rows; the state object contains UI preferences only. */
export function mountRideInsights({ host, rows, period, format, language = 'en', units = 'metric', openRide, state = {} }) {
  const doc = host.ownerDocument;
  const lang = String(language).toLowerCase().split('-')[0];
  const w = WORDS[lang] || WORDS.en;
  const number = (v, digits = 1) => new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(v);
  const date = day => {
    const d = new Date(day + 'T12:00:00Z');
    return Number.isFinite(+d) ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(d) : day;
  };
  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svgEl = (tag, attrs = {}, text) => {
    const node = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const btn = (label, cls, handler) => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', handler);
    return b;
  };
  const validKey = key => Object.hasOwn(RIDE_INSIGHT_METRICS, key);
  if (!validKey(state.xKey)) state.xKey = 'distanceMeters';
  if (!validKey(state.yKey) || state.yKey === state.xKey) state.yKey = 'averageSpeedKmh';
  if (state.yKey === state.xKey) state.yKey = 'averagePower';
  const metricLabel = key => {
    const spec = RIDE_INSIGHT_METRICS[key];
    return w[spec.label] + ' (' + (units === 'us' ? spec.us : spec.metric) + ')';
  };
  const typeLabel = type => w[type] || w.unknown;
  const name = p => p.name || w.unnamed;
  const value = (n, spec) => number(n, 2) + ' ' + spec.unit;
  const scopeHash = (() => {
    let h = 2166136261;
    for (const row of rows) for (const c of String(row.id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return [period?.start, period?.end, rows.length, h >>> 0, units].join('|');
  })();
  if (state.scope !== scopeHash) {
    state.scope = scopeHash;
    state.bin = null;
    state.selected = null;
    state.page = 1;
  }
  if (!['high', 'low', 'recent'].includes(state.sort)) state.sort = 'high';

  const root = el('section', 'ari');
  const heading = el('div', 'ari-heading');
  const title = el('div', 'ari-heading-copy');
  title.append(el('span', 'ari-kicker', w.kicker), el('h3', '', w.hero), el('p', '', w.intro));
  const help = el('details', 'ari-help');
  const helpButton = el('summary', '', '?');
  helpButton.setAttribute('aria-label', w.help);
  help.append(helpButton, el('p', '', w.helpBody));
  heading.append(title, help);
  root.append(heading);

  const controls = el('div', 'ari-controls');
  const makeSelect = (label, key) => {
    const wrap = el('label', 'ari-field');
    wrap.append(el('span', '', label));
    const select = el('select', '');
    for (const metric of Object.keys(RIDE_INSIGHT_METRICS)) {
      const option = el('option', '', metricLabel(metric));
      option.value = metric;
      select.append(option);
    }
    select.value = state[key];
    wrap.append(select);
    controls.append(wrap);
    return select;
  };
  const xSelect = makeSelect(w.x, 'xKey');
  const ySelect = makeSelect(w.y, 'yKey');
  const reset = btn(w.reset, 'ari-button ari-secondary', () => {
    state.xKey = 'distanceMeters';
    state.yKey = 'averageSpeedKmh';
    state.bin = state.selected = null;
    state.page = 1;
    state.sort = 'high';
    sortSelect.value = state.sort;
    syncControls();
    paint();
  });
  controls.append(reset);
  root.append(controls);
  const stats = el('div', 'ari-stats');
  const plot = el('div', 'ari-plot');
  plot.addEventListener('click', event => {
    const dot = event.target.closest?.('[data-ride-index]');
    if (dot && data) choose(data.points[Number(dot.getAttribute('data-ride-index'))]?.id);
  });
  const legend = el('div', 'ari-legend');
  const bottom = el('div', 'ari-bottom');
  const distribution = el('section', 'ari-card');
  const listSection = el('section', 'ari-card');
  bottom.append(distribution, listSection);
  const selectedPanel = el('div', 'ari-selected');
  root.append(stats, plot, legend, selectedPanel, bottom);
  host.append(root);
  let data, bins, matching;

  function syncControls() {
    xSelect.value = state.xKey;
    ySelect.value = state.yKey;
    for (const option of xSelect.options) option.disabled = option.value === state.yKey;
    for (const option of ySelect.options) option.disabled = option.value === state.xKey;
  }
  function changeMetric() {
    state.xKey = xSelect.value;
    state.yKey = ySelect.value;
    state.bin = state.selected = null;
    state.page = 1;
    syncControls();
    paint();
  }
  xSelect.addEventListener('change', changeMetric);
  ySelect.addEventListener('change', changeMetric);

  const listHeading = el('div', 'ari-list-heading');
  const listTitle = el('h4', '', w.results);
  const sortLabel = el('label', 'ari-field');
  sortLabel.append(el('span', '', w.sort));
  const sortSelect = el('select', '');
  for (const key of ['high', 'low', 'recent']) {
    const o = el('option', '', w[key]);
    o.value = key;
    sortSelect.append(o);
  }
  sortSelect.value = state.sort;
  sortLabel.append(sortSelect);
  listHeading.append(listTitle, sortLabel);
  const listBody = el('div', 'ari-list');
  const pagination = el('div', 'ari-pagination');
  listSection.append(listHeading, listBody, pagination);
  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    state.page = 1;
    drawList();
  });

  function drawStats() {
    stats.replaceChildren();
    for (const [label, val] of [
      [w.pair, number(data.points.length, 0) + ' / ' + number(data.total, 0)],
      [w.missing, number(data.missingEither, 0)],
      [w.median, data.points.length ? value(rideInsightMedian(data.points), data.y) : '—']
    ]) {
      const card = el('div', 'ari-stat');
      card.append(el('span', '', label), el('strong', '', val));
      stats.append(card);
    }
  }
  function choose(id) {
    if (!data.points.some(p => p.id === id)) return;
    state.selected = id;
    if (state.bin !== null && !bins[state.bin]?.points.some(p => p.id === id)) state.bin = null;
    const sorted = sortedPoints();
    const at = sorted.findIndex(p => p.id === id);
    if (at >= 0) state.page = Math.floor(at / PAGE_SIZE) + 1;
    syncPlotSelection();
    drawSelected();
    drawDistribution();
    drawList();
  }
  function drawPlot(width, height, cls) {
    const left = width < 400 ? 48 : 65, right = width - 18, top = 14, bottom = height - 38;
    const xAxis = rideInsightAxis(data.points.map(p => p.x), width < 400 ? 4 : 5);
    const yAxis = rideInsightAxis(data.points.map(p => p.y), width < 400 ? 4 : 5);
    const x = n => left + (n - xAxis.min) / (xAxis.max - xAxis.min) * (right - left);
    const y = n => bottom - (n - yAxis.min) / (yAxis.max - yAxis.min) * (bottom - top);
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: cls, role: 'img',
      'aria-label': `${w.plot}: ${metricLabel(state.xKey)} × ${metricLabel(state.yKey)}` });
    svg.append(svgEl('rect', { x: left, y: top, width: right - left, height: bottom - top, rx: 5, class: 'ari-plot-bg' }));
    const tickText = (n, step) => number(n, Math.min(4, Math.max(0, -Math.floor(Math.log10(step)) + 1)));
    for (const n of yAxis.ticks) {
      svg.append(svgEl('line', { x1: left, x2: right, y1: y(n), y2: y(n), class: 'ari-gridline' }),
        svgEl('text', { x: left - 7, y: y(n) + 4, 'text-anchor': 'end', class: 'ari-tick' }, tickText(n, yAxis.step)));
    }
    for (const n of xAxis.ticks) {
      svg.append(svgEl('line', { x1: x(n), x2: x(n), y1: top, y2: bottom, class: 'ari-gridline' }),
        svgEl('text', { x: x(n), y: bottom + 19, 'text-anchor': 'middle', class: 'ari-tick' }, tickText(n, xAxis.step)));
    }
    const inRange = state.bin === null ? null : new Set(bins[state.bin]?.points.map(p => p.id) || []);
    for (const [i, p] of data.points.entries()) {
      const dot = svgEl('circle', { cx: x(p.x), cy: y(p.y), r: p.id === state.selected ? 6 : 3.8,
        'data-ride-index': i,
        class: 'ari-dot ari-dot-' + p.type + (p.id === state.selected ? ' ari-dot-selected' : '') +
          (inRange && !inRange.has(p.id) ? ' ari-dot-muted' : '') });
      dot.append(svgEl('title', {}, `${name(p)} · ${date(p.day)} · ${value(p.x, data.x)} · ${value(p.y, data.y)}`));
      svg.append(dot);
    }
    return svg;
  }
  function syncPlotSelection() {
    const inRange = state.bin === null ? null : new Set(bins[state.bin]?.points.map(p => p.id) || []);
    for (const dot of plot.querySelectorAll('[data-ride-index]')) {
      const p = data.points[Number(dot.getAttribute('data-ride-index'))];
      const selected = p.id === state.selected;
      dot.classList.toggle('ari-dot-selected', selected);
      dot.classList.toggle('ari-dot-muted', !!inRange && !inRange.has(p.id));
      dot.setAttribute('r', selected ? '6' : '3.8');
    }
  }
  function drawPlots() {
    plot.replaceChildren();
    if (!data.points.length) {
      plot.append(el('p', 'ari-empty', w.empty));
      legend.replaceChildren();
      return;
    }
    const axisHeader = el('div', 'ari-axis-header');
    axisHeader.append(el('span', '', w.yAxis + ' · ' + metricLabel(state.yKey)),
      el('span', '', w.xAxis + ' · ' + metricLabel(state.xKey)));
    plot.append(axisHeader, drawPlot(740, 330, 'ari-plot-wide'), drawPlot(340, 280, 'ari-plot-compact'));
    legend.replaceChildren();
    for (const type of ['vride', 'indoor', 'outdoor', ...(data.points.some(p => p.type === 'unknown') ? ['unknown'] : [])]) {
      const item = el('span', 'ari-legend-item');
      item.append(el('i', 'ari-key ari-dot-' + type), doc.createTextNode(typeLabel(type)));
      legend.append(item);
    }
  }
  function drawSelected() {
    selectedPanel.replaceChildren();
    const p = data.points.find(x => x.id === state.selected);
    selectedPanel.hidden = !p;
    if (!p) return;
    const copy = el('div', 'ari-selected-copy');
    copy.append(el('span', 'ari-kicker', w.selected), el('strong', '', name(p)),
      el('span', '', date(p.day) + ' · ' + value(p.x, data.x) + ' · ' + value(p.y, data.y)));
    selectedPanel.append(copy, btn(w.open, 'ari-button', () => openRide?.(p.id)));
  }
  function binLabel(bin) {
    if (bin.lower === bin.upper) return value(bin.lower, data.y);
    return number(bin.lower, 3) + ' – ' + (bin.last ? '' : '< ') + number(bin.upper, 3) + ' ' + data.y.unit;
  }
  function drawDistribution() {
    distribution.replaceChildren(el('h4', '', w.distribution), el('p', 'ari-muted', w.distributionHelp));
    if (!bins.length) {
      distribution.append(el('p', 'ari-empty', w.empty));
      return;
    }
    const max = Math.max(...bins.map(b => b.points.length), 1);
    const ranges = el('div', 'ari-ranges');
    bins.forEach((bin, i) => {
      const b = btn('', 'ari-range', () => {
        state.bin = state.bin === i ? null : i;
        state.page = 1;
        state.selected = null;
        syncPlotSelection(); drawSelected(); drawDistribution(); drawList();
        distribution.querySelectorAll('.ari-range')[i]?.focus({ preventScroll: true });
      });
      b.setAttribute('aria-pressed', String(state.bin === i));
      b.append(el('span', 'ari-range-label', binLabel(bin)));
      const track = el('span', 'ari-track');
      const fill = el('i', 'ari-fill');
      fill.style.width = (100 * bin.points.length / max) + '%';
      track.append(fill);
      b.append(track, el('strong', '', number(bin.points.length, 0)));
      ranges.append(b);
    });
    distribution.append(ranges);
    if (state.bin !== null) distribution.append(btn(w.allRanges, 'ari-button ari-secondary', () => {
      state.bin = null; state.page = 1; state.selected = null;
      syncPlotSelection(); drawSelected(); drawDistribution(); drawList();
      distribution.querySelector('.ari-range')?.focus({ preventScroll: true });
    }));
  }
  function sortedPoints() {
    const source = state.bin === null ? data.points : (bins[state.bin]?.points || []);
    return source.slice().sort((a, b) => {
      const order = state.sort === 'recent' ? b.day.localeCompare(a.day) :
        state.sort === 'low' ? a.y - b.y : b.y - a.y;
      return order || b.day.localeCompare(a.day) || String(a.id).localeCompare(String(b.id));
    });
  }
  function drawList() {
    matching = sortedPoints();
    const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
    state.page = Math.min(pages, Math.max(1, Number.isInteger(state.page) ? state.page : 1));
    listTitle.textContent = w.results + ' · ' + number(matching.length, 0);
    listBody.replaceChildren();
    pagination.replaceChildren();
    if (!matching.length) {
      listBody.append(el('p', 'ari-empty', data.points.length ? w.noMatches : w.empty));
      return;
    }
    const start = (state.page - 1) * PAGE_SIZE;
    for (const p of matching.slice(start, start + PAGE_SIZE)) {
      const row = el('div', 'ari-list-row');
      const select = btn('', 'ari-list-select', () => {
        choose(p.id);
        [...listBody.querySelectorAll('.ari-list-select')].find(b => b.dataset.id === String(p.id))?.focus({ preventScroll: true });
      });
      select.dataset.id = p.id;
      select.setAttribute('aria-pressed', String(state.selected === p.id));
      select.setAttribute('aria-label', w.choose + ': ' + name(p) + ' · ' + date(p.day) + ' · ' + value(p.x, data.x) + ' · ' + value(p.y, data.y));
      const dot = el('i', 'ari-key ari-dot-' + p.type);
      const desc = el('span', 'ari-row-desc');
      desc.append(el('strong', '', name(p)), el('small', '', date(p.day) + ' · ' + typeLabel(p.type)));
      select.append(dot, desc, el('span', 'ari-row-values', value(p.x, data.x) + ' / ' + value(p.y, data.y)));
      const open = btn('↗', 'ari-open-inline', () => openRide?.(p.id));
      open.setAttribute('aria-label', w.open + ': ' + name(p));
      open.title = w.open;
      row.append(select, open);
      listBody.append(row);
    }
    const changePage = step => {
      state.page += step;
      drawList();
      const buttons = pagination.querySelectorAll('button');
      (buttons[step > 0 ? 1 : 0]?.disabled ? buttons[step > 0 ? 0 : 1] : buttons[step > 0 ? 1 : 0])?.focus({ preventScroll: true });
    };
    const prev = btn(w.previous, 'ari-button ari-secondary', () => changePage(-1));
    const next = btn(w.next, 'ari-button ari-secondary', () => changePage(1));
    prev.disabled = state.page <= 1;
    next.disabled = state.page >= pages;
    pagination.append(prev, el('span', '', `${w.page} ${state.page} ${w.of} ${pages}`), next);
  }
  function paint() {
    data = buildRideInsightPairs(rows, { xKey: state.xKey, yKey: state.yKey, units });
    bins = rideInsightHistogram(data.points);
    if (!Number.isInteger(state.bin) || !bins[state.bin]) state.bin = null;
    if (!data.points.some(p => p.id === state.selected)) state.selected = null;
    drawStats(); drawPlots(); drawSelected(); drawDistribution(); drawList();
  }
  syncControls();
  paint();
  return () => root.remove();
}
