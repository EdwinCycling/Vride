(() => {
  'use strict';

  const registry = [];
  const number = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const language = () => window.ICSA_I18N?.language || document.documentElement.lang || 'en';
  const translate = (key, values = {}) => {
    let result = window.ICSA_I18N?.t?.(key, values) || key;
    for (const [name, value] of Object.entries(values)) result = result.replaceAll('{' + name + '}', String(value));
    return result;
  };
  const numeric = (value, digits = 0) => {
    const parsed = number(value);
    return parsed == null ? '—' : new Intl.NumberFormat(language(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(parsed);
  };
  const duration = seconds => {
    const value = number(seconds);
    if (value == null || value < 0) return '—';
    const total = Math.round(value);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const rest = total % 60;
    return hours
      ? [hours, String(minutes).padStart(2, '0'), String(rest).padStart(2, '0')].join(':')
      : [minutes, String(rest).padStart(2, '0')].join(':');
  };
  const lapDuration = seconds => {
    const value = number(seconds);
    if (value == null || value < 0) return '—';
    const tenths = Math.floor(value * 10 + 1e-7);
    const minutes = Math.floor(tenths / 600);
    return minutes + ':' + String(Math.floor((tenths % 600) / 10)).padStart(2, '0') + '.' + (tenths % 10);
  };
  const distanceLabel = metres => number(metres) == null ? '—' : numeric(metres / 1000, 1) + ' km';
  const samplesFor = activity => (Array.isArray(activity?.samples) ? activity.samples : [])
    .map(sample => {
      const result = {
        elapsed: number(sample?.elapsed),
        distanceMeters: number(sample?.distanceMeters)
      };
      for (const key of ['power', 'speed', 'cadence', 'heartRate', 'grade', 'elevation']) result[key] = number(sample?.[key]);
      return result;
    })
    .filter(sample => sample.elapsed != null && sample.distanceMeters != null)
    .sort((left, right) => left.elapsed - right.elapsed);

  function weightedAverage(samples, key) {
    let sum = 0, weight = 0;
    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1], after = samples[index];
      const start = number(before[key]), end = number(after[key]);
      const seconds = Math.max(0, (after.elapsed ?? 0) - (before.elapsed ?? 0));
      if (start == null || end == null || seconds <= 0) continue;
      sum += ((start + end) / 2) * seconds;
      weight += seconds;
    }
    if (weight > 0) return sum / weight;
    const values = samples.map(sample => number(sample[key])).filter(value => value != null);
    return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
  }

  function makeContext(activity, options) {
    const samples = samplesFor(activity);
    const dataKeys = [
      ['power', 'Power'], ['speed', 'Speed'], ['cadence', 'Cadence'],
      ['heartRate', 'Heart rate'], ['grade', 'Gradient'], ['elevation', 'Elevation']
    ];
    const available = dataKeys.filter(([key]) => samples.some(sample => sample[key] != null));
    const lastSample = samples.at(-1);
    const sampleDistance = number(lastSample?.distanceMeters);
    const distanceMeters = number(activity?.distanceMeters) ?? sampleDistance;
    const gpxRoutePoints = Array.isArray(activity?.gpxRoutePoints)
      ? activity.gpxRoutePoints.filter(point => point?.lat != null && point?.lon != null &&
        Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lon)) &&
        Math.abs(Number(point.lat)) <= 90 && Math.abs(Number(point.lon)) <= 180)
      : [];
    const average = key => weightedAverage(samples, key);
    const metrics = {
      distance: distanceLabel(distanceMeters),
      duration: duration(activity?.durationSeconds),
      work: number(activity?.workKj) == null ? '—' : numeric(activity.workKj, 1) + ' kJ',
      power: average('power') == null ? '—' : numeric(average('power')) + ' W'
    };
    return {
      activity, samples, options, available, distanceMeters, sampleDistance,
      gpxRoutePoints, metrics, average, hasSamples: samples.length >= 2,
      hasGradient: samples.filter(sample => sample.grade != null).length >= 2,
      hasElevation: samples.filter(sample => sample.elevation != null).length >= 2
    };
  }

  /**
   * Register one independent analysis section.
   * Descriptor contract: { id: stable lowercase slug, order: finite number,
   * heading: translation key, isVisible(context): boolean,
   * render(context): HTML string, mount?(panel, context): cleanup function }.
   * Context exposes the selected activity (read-only), normalized finite samples,
   * recorded-data coverage, GPX points only when actually saved, metrics, and
   * average(key). Renderers must escape activity/user values with escapeHtml.
   * A mount hook may attach behavior to its panel; return cleanup to run when the
   * user changes sections or closes the result dialog. Registration returns an
   * unregister function. Add a descriptor and renderer to extend this workspace.
   */
  function registerModule(module) {
    if (!module || typeof module.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(module.id) ||
        !Number.isFinite(module.order) || typeof module.heading !== 'string' ||
        typeof module.render !== 'function' || typeof module.isVisible !== 'function') {
      throw new TypeError('Analysis modules require a stable id, finite order, heading, isVisible(context), and render(context).');
    }
    if (registry.some(entry => entry.id === module.id)) throw new TypeError('Duplicate ride analysis module: ' + module.id);
    registry.push(module);
    registry.sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
    return () => {
      const index = registry.findIndex(entry => entry.id === module.id);
      if (index >= 0) registry.splice(index, 1);
    };
  }

  function metricCard(label, value, detail, className) {
    return '<div class="analysis-kpi ' + (className || '') + '"><span>' + escapeHtml(label) +
      '</span><strong>' + escapeHtml(value) + '</strong><small>' + escapeHtml(detail || '') + '</small></div>';
  }

  function overviewModule(context) {
    const maxima = [
      ['Peak power', 'power', ' W', 0, 'analysis-peak-power'],
      ['Fastest speed', 'speed', ' km/h', 1, 'analysis-peak-speed'],
      ['Highest grade', 'grade', '%', 1, 'analysis-peak-grade'],
      ['Peak heart rate', 'heartRate', ' bpm', 0, 'analysis-peak-heart']
    ].map(([label, key, unit, digits, className]) => {
      const values = context.samples.map(sample => number(sample[key])).filter(value => value != null);
      const peak = values.length ? Math.max(...values) : null;
      return peak == null ? '' : '<div class="analysis-peak ' + className + '"><span>' +
        escapeHtml(translate(label)) + '</span><strong>' + escapeHtml(numeric(peak, digits) + unit) + '</strong></div>';
    }).join('');
    return '<div class="analysis-module analysis-overview-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('RIDE SIGNATURE')) +
      '</span><h3>' + escapeHtml(translate('What stood out')) + '</h3><p>' +
      escapeHtml(translate('Highlights come directly from the sensors and route data saved with this ride.')) +
      '</p></div></div>' +
      (maxima ? '<div class="analysis-peak-grid">' + maxima + '</div>' : '') +
      '<div class="analysis-overview-note"><span class="analysis-note-mark" aria-hidden="true">↗</span><p>' +
      escapeHtml(context.samples.length >= 2
        ? translate('Vride links the terrain to the effort your trainer actually recorded.')
        : translate('This older ride has no telemetry samples. Its saved distance and duration remain available.')) +
      '</p></div></div>';
  }

  function xForIndex(index, count, width = 770, left = 170) {
    return count <= 1 ? left : left + (width * index) / (count - 1);
  }

  function xForSampleDistance(sample, index, samples, width = 770, left = 170) {
    const totalDistance = number(samples.at(-1)?.distanceMeters);
    const distance = number(sample?.distanceMeters);
    return totalDistance > 0 && distance != null
      ? left + width * clamp(distance / totalDistance, 0, 1)
      : xForIndex(index, samples.length, width, left);
  }

  function scaleY(value, min, max, top, height) {
    if (value == null) return null;
    const span = max - min || Math.max(Math.abs(max) * 0.12, 1);
    return top + height - ((value - min) / span) * height;
  }

  function seriesDomain(samples, key) {
    const values = samples.map(sample => number(sample[key])).filter(value => value != null);
    if (!values.length) return null;
    let min = Math.min(...values), max = Math.max(...values);
    if (min === max) {
      const pad = Math.max(Math.abs(min) * 0.1, key === 'grade' ? 1 : 5);
      min -= pad; max += pad;
    } else {
      const pad = (max - min) * 0.12;
      min -= pad; max += pad;
    }
    return { min, max };
  }

  function seriesPath(samples, key, region) {
    const domain = seriesDomain(samples, key);
    if (!domain) return { path: '', points: [] };
    const points = [], pathParts = [];
    let continuing = false;
    samples.forEach((sample, index) => {
      const y = scaleY(number(sample[key]), domain.min, domain.max, region.top, region.height);
      if (y == null) {
        continuing = false;
        return;
      }
      const point = { index, x: xForSampleDistance(sample, index, samples, region.width, region.left), y };
      points.push(point);
      pathParts.push((continuing ? 'L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1));
      continuing = true;
    });
    return { path: pathParts.join(' '), points, domain };
  }

  function gpxProjection(points) {
    if (points.length < 2) return null;
    const coordinates = points.map(point => ({ lat: Number(point.lat), lon: Number(point.lon), elevation: number(point.ele) }));
    const bounds = coordinates.reduce((result, point) => ({
      latMin: Math.min(result.latMin, point.lat), latMax: Math.max(result.latMax, point.lat),
      lonMin: Math.min(result.lonMin, point.lon), lonMax: Math.max(result.lonMax, point.lon)
    }), { latMin: Infinity, latMax: -Infinity, lonMin: Infinity, lonMax: -Infinity });
    const { latMin, latMax, lonMin, lonMax } = bounds;
    const latSpan = latMax - latMin || 0.00001, lonSpan = lonMax - lonMin || 0.00001;
    const padding = 18, width = 360, height = 178;
    const scale = Math.min((width - padding * 2) / lonSpan, (height - padding * 2) / latSpan);
    const drawnWidth = lonSpan * scale, drawnHeight = latSpan * scale;
    const offsetX = (width - drawnWidth) / 2, offsetY = (height - drawnHeight) / 2;
    const projected = coordinates.map(point => ({
      x: offsetX + (point.lon - lonMin) * scale,
      y: height - offsetY - (point.lat - latMin) * scale
    }));
    const distances = [0];
    const radians = degrees => degrees * Math.PI / 180;
    for (let index = 1; index < coordinates.length; index++) {
      const before = coordinates[index - 1], after = coordinates[index];
      const dLat = radians(after.lat - before.lat), dLon = radians(after.lon - before.lon);
      const half = Math.sin(dLat / 2) ** 2 + Math.cos(radians(before.lat)) * Math.cos(radians(after.lat)) * Math.sin(dLon / 2) ** 2;
      distances.push(distances[index - 1] + 6371000 * 2 * Math.atan2(Math.sqrt(half), Math.sqrt(1 - half)));
    }
    return { points: projected, distances, total: distances.at(-1) || 0 };
  }

  function projectAtDistance(projection, distance) {
    if (!projection || !projection.points.length) return { x: 0, y: 0 };
    const target = clamp(number(distance) || 0, 0, projection.total || 0);
    let index = 1;
    while (index < projection.distances.length - 1 && projection.distances[index] < target) index++;
    const beforeDistance = projection.distances[index - 1], afterDistance = projection.distances[index];
    const ratio = afterDistance === beforeDistance ? 0 : clamp((target - beforeDistance) / (afterDistance - beforeDistance), 0, 1);
    const before = projection.points[index - 1], after = projection.points[index];
    return { x: before.x + (after.x - before.x) * ratio, y: before.y + (after.y - before.y) * ratio };
  }

  const TRACE_FIELDS = [
    { key: 'grade', label: 'Gradient', unit: '%', digits: 1 },
    { key: 'elevation', label: 'Elevation', unit: 'm', digits: 0 },
    { key: 'power', label: 'Power', unit: 'W', digits: 0 },
    { key: 'speed', label: 'Speed', unit: 'km/h', digits: 1 },
    { key: 'heartRate', label: 'Heart rate', unit: 'bpm', digits: 0 },
    { key: 'cadence', label: 'Cadence', unit: 'rpm', digits: 0 }
  ];
  function traceDataSeries(context) {
    return TRACE_FIELDS.filter(field => context.samples.filter(sample => number(sample[field.key]) != null).length >= 2);
  }

  function traceChart(context, fields) {
    const left = 170, width = 770, laneHeight = 54, laneStep = 78, firstTop = 48;
    const height = fields.length ? firstTop + fields.length * laneStep + 30 : 150;
    const lanes = fields.map((field, index) => {
      const top = firstTop + index * laneStep;
      const series = seriesPath(context.samples, field.key, { top, height: laneHeight, left, width });
      if (!series.domain || !series.points.length) return '';
      const maxLabel = numeric(series.domain.max, field.digits) + ' ' + field.unit;
      const minLabel = numeric(series.domain.min, field.digits) + ' ' + field.unit;
      const first = series.points[0];
      return '<g class="analysis-series analysis-series-' + field.key + '">' +
        '<text class="analysis-chart-label" x="12" y="' + (top + 19) + '">' + escapeHtml(translate(field.label)) + '</text>' +
        '<text class="analysis-chart-unit" x="12" y="' + (top + 39) + '">' + escapeHtml(field.unit) + '</text>' +
        '<text class="analysis-chart-scale" text-anchor="end" x="985" y="' + (top + 9) + '">' + escapeHtml(maxLabel) + '</text>' +
        '<text class="analysis-chart-scale" text-anchor="end" x="985" y="' + (top + laneHeight) + '">' + escapeHtml(minLabel) + '</text>' +
        '<line class="analysis-gridline" x1="' + left + '" y1="' + top + '" x2="' + (left + width) + '" y2="' + top + '"/>' +
        '<line class="analysis-gridline" x1="' + left + '" y1="' + (top + laneHeight / 2) + '" x2="' + (left + width) + '" y2="' + (top + laneHeight / 2) + '"/>' +
        '<line class="analysis-gridline" x1="' + left + '" y1="' + (top + laneHeight) + '" x2="' + (left + width) + '" y2="' + (top + laneHeight) + '"/>' +
        '<path class="analysis-series-line" d="' + series.path + '"/>' +
        '<circle class="analysis-series-dot" cx="' + first.x.toFixed(1) + '" cy="' + first.y.toFixed(1) + '" r="5" data-series-dot="' + field.key + '"/>' +
        '</g>';
    }).join('');
    const axisY = height - 12;
    const noSignals = '<text class="analysis-chart-empty" text-anchor="middle" x="555" y="86">' +
      escapeHtml(translate('No recorded route or sensor measurements to plot.')) + '</text>';
    const svg = '<svg class="analysis-trace-svg" viewBox="0 0 1000 ' + height + '" role="img" aria-label="' +
      escapeHtml(translate('Distance-based route and recorded sensor signals')) + '">' +
      (lanes || noSignals) +
      '<line class="analysis-trace-cursor" x1="' + left + '" y1="32" x2="' + left + '" y2="' + (height - 25) + '" data-trace-cursor/>' +
      '<text class="analysis-axis-label" x="' + left + '" y="' + axisY + '">0 km</text>' +
      '<text class="analysis-axis-label" text-anchor="end" x="' + (left + width) + '" y="' + axisY + '">' +
      escapeHtml(distanceLabel(context.sampleDistance)) + '</text></svg>';
    return svg;
  }

  function traceModule(context) {
    const samples = context.samples;
    const fields = traceDataSeries(context);
    const chart = traceChart(context, fields);
    const projection = gpxProjection(context.gpxRoutePoints);
    const routePath = projection
      ? projection.points.filter((_, index) => index % Math.max(1, Math.ceil(projection.points.length / 500)) === 0 || index === projection.points.length - 1)
        .map((point, index) => (index ? 'L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1)).join(' ')
      : '';
    const legend = fields.map(field => '<span><i class="trace-swatch trace-swatch-' + field.key + '"></i>' +
      escapeHtml(translate(field.label)) + ' · ' + escapeHtml(field.unit) + '</span>').join('');
    const routePanel = projection && projection.total > 0
      ? '<section class="analysis-gpx-panel"><div class="analysis-section-heading"><div><span>' +
        escapeHtml(translate('LOCAL GPS TRACE')) + '</span><h4>' + escapeHtml(translate('Imported route')) +
        '</h4></div><span class="analysis-gpx-legend"><i aria-hidden="true"></i>' + escapeHtml(translate('Ride position')) +
        '</span></div><svg class="analysis-gpx-svg" viewBox="0 0 360 178" role="img" aria-label="' +
        escapeHtml(translate('Recorded imported GPX route trace')) + '"><path class="analysis-gpx-line" d="' + routePath +
        '"/><circle class="analysis-gpx-start" cx="' + projection.points[0].x.toFixed(1) + '" cy="' +
        projection.points[0].y.toFixed(1) + '" r="4"/><circle class="analysis-gpx-marker" cx="' +
        projection.points[0].x.toFixed(1) + '" cy="' + projection.points[0].y.toFixed(1) + '" r="6" data-gpx-marker/></svg></section>'
      : '<p class="analysis-route-note">' + escapeHtml(translate('No GPS trace was saved for this route. The profile uses recorded ride telemetry only.')) + '</p>';
    const firstDistance = Math.max(0, number(samples[0]?.distanceMeters) || 0);
    const lastDistance = Math.max(firstDistance, number(context.sampleDistance) || 0);
    const distanceScrubber = lastDistance > firstDistance;
    const sliderMin = distanceScrubber ? 0 : 0;
    const sliderMax = distanceScrubber ? Math.ceil(lastDistance) : Math.max(0, samples.length - 1);
    const sliderStep = distanceScrubber ? Math.max(1, Math.round(sliderMax / 1200)) : 1;
    const sliderValue = distanceScrubber ? firstDistance : 0;
    const initialIndex = distanceScrubber ? nearestSampleIndex(samples, firstDistance) : 0;
    const initialSample = samples[initialIndex] || samples[0];
    return '<div class="analysis-module analysis-trace-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('TERRAIN TO EFFORT')) +
      '</span><h3>' + escapeHtml(translate('Route & effort trace')) + '</h3><p>' +
      escapeHtml(translate('Browse recorded samples to compare route gradient and trainer response.')) + '</p></div>' +
      (legend ? '<div class="analysis-trace-legend">' + legend + '</div>' : '') + '</div>' +
      '<div class="analysis-trace-viewport"><div class="analysis-trace-canvas">' + chart +
      '<label class="analysis-range-label" for="analysisTraceRange"><span>' + escapeHtml(translate(distanceScrubber ? 'Scrub by distance' : 'Step through ride samples')) +
      '</span><output data-trace-distance>' + escapeHtml(distanceLabel(initialSample?.distanceMeters)) + '</output></label>' +
      '<input class="analysis-trace-range" id="analysisTraceRange" type="range" min="' + sliderMin + '" max="' +
      sliderMax + '" value="' + sliderValue + '" step="' + sliderStep + '" aria-label="' +
      escapeHtml(translate(distanceScrubber ? 'Scrub by distance' : 'Step through ride samples')) + '" data-scrub-mode="' +
      (distanceScrubber ? 'distance' : 'sample') + '" data-trace-scrubber></div></div>' +
      '<div class="analysis-readouts" aria-live="polite">' +
      '<div><span>' + escapeHtml(translate('Gradient')) + '</span><strong data-trace-grade>—</strong></div>' +
      '<div><span>' + escapeHtml(translate('Power')) + '</span><strong data-trace-power>—</strong></div>' +
      '<div><span>' + escapeHtml(translate('Speed')) + '</span><strong data-trace-speed>—</strong></div>' +
      '<div><span>' + escapeHtml(translate('Heart rate')) + '</span><strong data-trace-heart>—</strong></div>' +
      '<div><span>' + escapeHtml(translate('Cadence')) + '</span><strong data-trace-cadence>—</strong></div>' +
      (context.hasElevation ? '<div><span>' + escapeHtml(translate('Elevation')) + '</span><strong data-trace-elevation>—</strong></div>' : '') +
      '</div>' + routePanel + '</div>';
  }

  function nearestSampleIndex(samples, distance) {
    if (!samples.length) return 0;
    let low = 0, high = samples.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (samples[middle].distanceMeters < distance) low = middle + 1;
      else high = middle;
    }
    if (low > 0 && Math.abs(samples[low - 1].distanceMeters - distance) <= Math.abs(samples[low].distanceMeters - distance)) return low - 1;
    return low;
  }

  function mountTrace(panel, context) {
    const slider = panel.querySelector('[data-trace-scrubber]');
    const cursor = panel.querySelector('[data-trace-cursor]');
    const gpxMarker = panel.querySelector('[data-gpx-marker]');
    const series = new Map(traceDataSeries(context).map((field, index) => [field.key,
      seriesPath(context.samples, field.key, { top: 48 + index * 78, height: 54, left: 170, width: 770 })]));
    const projection = gpxProjection(context.gpxRoutePoints);
    if (!slider) return undefined;
    const put = (selector, value) => {
      const element = panel.querySelector(selector);
      if (element) element.textContent = value;
    };
    const update = () => {
      const distanceMode = slider.dataset.scrubMode === 'distance';
      const targetDistance = Number(slider.value) || 0;
      const index = distanceMode
        ? nearestSampleIndex(context.samples, targetDistance)
        : clamp(Number(slider.value) || 0, 0, context.samples.length - 1);
      const sample = context.samples[index];
      if (!sample) return;
      const x = xForSampleDistance(sample, index, context.samples);
      if (cursor) { cursor.setAttribute('x1', String(x)); cursor.setAttribute('x2', String(x)); }
      panel.querySelectorAll('[data-series-dot]').forEach(dot => {
        const points = series.get(dot.dataset.seriesDot)?.points || [];
        const point = points.find(candidate => candidate.index === index);
        dot.style.display = point ? '' : 'none';
        if (point) { dot.setAttribute('cx', String(point.x)); dot.setAttribute('cy', String(point.y)); }
      });
      put('[data-trace-distance]', distanceLabel(sample.distanceMeters));
      put('[data-trace-grade]', sample.grade == null ? translate('Not recorded') : numeric(sample.grade, 1) + '%');
      put('[data-trace-power]', sample.power == null ? translate('Not recorded') : numeric(sample.power) + ' W');
      put('[data-trace-speed]', sample.speed == null ? translate('Not recorded') : numeric(sample.speed, 1) + ' km/h');
      put('[data-trace-heart]', sample.heartRate == null ? translate('Not recorded') : numeric(sample.heartRate) + ' bpm');
      put('[data-trace-cadence]', sample.cadence == null ? translate('Not recorded') : numeric(sample.cadence) + ' rpm');
      put('[data-trace-elevation]', sample.elevation == null ? translate('Not recorded') : numeric(sample.elevation) + ' m');
      if (gpxMarker && projection) {
        const markerDistance = context.activity?.gpxLoop && projection.total > 0
          ? (sample.distanceMeters || 0) % projection.total
          : sample.distanceMeters;
        const point = projectAtDistance(projection, markerDistance);
        gpxMarker.setAttribute('cx', String(point.x));
        gpxMarker.setAttribute('cy', String(point.y));
      }
    };
    slider.addEventListener('input', update);
    update();
    return () => slider.removeEventListener('input', update);
  }

  function terrainBands(context) {
    const groups = [
      { id: 'downhill', heading: 'Descending', test: grade => grade < -1 },
      { id: 'rolling', heading: 'Rolling', test: grade => grade >= -1 && grade <= 1 },
      { id: 'climbing', heading: 'Climbing', test: grade => grade > 1 }
    ].map(group => ({ ...group, seconds: 0, metres: 0, powerTotal: 0, powerWeight: 0, heartTotal: 0, heartWeight: 0, cadenceTotal: 0, cadenceWeight: 0 }));
    for (let index = 1; index < context.samples.length; index++) {
      const before = context.samples[index - 1], after = context.samples[index];
      const grade = before.grade ?? after.grade;
      if (grade == null) continue;
      const seconds = Math.max(0, after.elapsed - before.elapsed);
      const metres = Math.max(0, after.distanceMeters - before.distanceMeters);
      const group = groups.find(item => item.test(grade));
      if (!group) continue;
      group.seconds += seconds;
      group.metres += metres;
      for (const [key, totalName, weightName] of [
        ['power', 'powerTotal', 'powerWeight'],
        ['heartRate', 'heartTotal', 'heartWeight'],
        ['cadence', 'cadenceTotal', 'cadenceWeight']
      ]) {
        const start = number(before[key]), end = number(after[key]);
        if (start == null || end == null || seconds <= 0) continue;
        group[totalName] += ((start + end) / 2) * seconds;
        group[weightName] += seconds;
      }
    }
    return groups;
  }

  function terrainModule(context) {
    const groups = terrainBands(context);
    const totalSeconds = groups.reduce((sum, group) => sum + group.seconds, 0);
    const totalMetres = groups.reduce((sum, group) => sum + group.metres, 0);
    const useTime = totalSeconds > 0;
    const total = useTime ? totalSeconds : totalMetres;
    const rows = groups.filter(group => useTime ? group.seconds > 0 : group.metres > 0).map(group => {
      const share = total ? (useTime ? group.seconds : group.metres) / total * 100 : 0;
      const power = group.powerWeight ? numeric(group.powerTotal / group.powerWeight) + ' W' : '—';
      const heart = group.heartWeight ? numeric(group.heartTotal / group.heartWeight) + ' bpm' : '—';
      const cadence = group.cadenceWeight ? numeric(group.cadenceTotal / group.cadenceWeight) + ' rpm' : '—';
      return '<tr><th scope="row"><span class="terrain-key terrain-' + group.id + '"></span>' +
        escapeHtml(translate(group.heading)) + '</th><td>' +
        escapeHtml(useTime ? duration(group.seconds) : distanceLabel(group.metres)) +
        '</td><td><div class="analysis-share-bar" role="img" aria-label="' +
        escapeHtml(translate('Share of ride: {percent}%', { percent: numeric(share, 0) })) +
        '"><span class="terrain-bar terrain-' + group.id + '" style="width:' + clamp(share, 0, 100).toFixed(1) +
        '%"></span></div><small>' + escapeHtml(numeric(share, 0)) + '%</small></td>' +
        '<td>' + escapeHtml(power) + '</td><td>' + escapeHtml(heart) + '</td><td>' + escapeHtml(cadence) + '</td></tr>';
    }).join('');
    return '<div class="analysis-module analysis-terrain-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('RIDE CHARACTER')) +
      '</span><h3>' + escapeHtml(translate('Terrain response')) + '</h3><p>' +
      escapeHtml(translate('See how effort changes across the grade bands in this ride.')) + '</p></div>' +
      '<span class="analysis-terrain-summary">' + escapeHtml(translate(useTime ? 'TIME DISTRIBUTION' : 'DISTANCE DISTRIBUTION')) +
      '</span></div>' +
      (rows ? '<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr><th>' +
        escapeHtml(translate('Terrain')) + '</th><th>' + escapeHtml(translate(useTime ? 'Time' : 'Distance')) +
        '</th><th>' + escapeHtml(translate('Share of ride')) + '</th><th>' + escapeHtml(translate('Power')) +
        '</th><th>' + escapeHtml(translate('Heart rate')) + '</th><th>' + escapeHtml(translate('Cadence')) +
        '</th></tr></thead><tbody>' + rows + '</tbody></table></div>' :
        '<p class="analysis-empty-state">' + escapeHtml(translate('No usable grade intervals were recorded.')) + '</p>') +
      '<p class="analysis-footnote">' + escapeHtml(translate('Bands use recorded route grade: below −1%, −1% to 1%, and above 1%.')) + '</p></div>';
  }

  function valueAtDistance(samples, distance, key) {
    if (!samples.length) return null;
    if (distance <= samples[0].distanceMeters) return number(samples[0][key]);
    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1], after = samples[index];
      if (distance > after.distanceMeters) continue;
      const span = after.distanceMeters - before.distanceMeters;
      const ratio = span <= 0 ? 0 : clamp((distance - before.distanceMeters) / span, 0, 1);
      const start = number(before[key]), end = number(after[key]);
      if (start == null || end == null) return start ?? end;
      return start + (end - start) * ratio;
    }
    return number(samples.at(-1)[key]);
  }

  function averageInRange(samples, key, startDistance, endDistance) {
    let sum = 0, seconds = 0;
    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1], after = samples[index];
      const segmentStart = before.distanceMeters, segmentEnd = after.distanceMeters;
      if (segmentEnd <= segmentStart || segmentEnd <= startDistance || segmentStart >= endDistance) continue;
      const clippedStart = Math.max(startDistance, segmentStart), clippedEnd = Math.min(endDistance, segmentEnd);
      const ratioStart = (clippedStart - segmentStart) / (segmentEnd - segmentStart);
      const ratioEnd = (clippedEnd - segmentStart) / (segmentEnd - segmentStart);
      const timeStart = before.elapsed + (after.elapsed - before.elapsed) * ratioStart;
      const timeEnd = before.elapsed + (after.elapsed - before.elapsed) * ratioEnd;
      const span = Math.max(0, timeEnd - timeStart);
      const valueStart = number(before[key]), valueEnd = number(after[key]);
      if (span <= 0 || valueStart == null || valueEnd == null) continue;
      const clippedValueStart = valueStart + (valueEnd - valueStart) * ratioStart;
      const clippedValueEnd = valueStart + (valueEnd - valueStart) * ratioEnd;
      sum += ((clippedValueStart + clippedValueEnd) / 2) * span;
      seconds += span;
    }
    return seconds > 0 ? sum / seconds : null;
  }

  function distanceSplits(context) {
    const samples = context.samples;
    const total = Math.max(0, samples.at(-1)?.distanceMeters || 0);
    if (samples.length < 2 || total <= 0) return [];
    const steps = [1000, 2000, 5000, 10000, 20000, 50000];
    const step = steps.find(candidate => Math.ceil(total / candidate) <= 12) || Math.ceil(total / 12 / 1000) * 1000;
    const rows = [];
    for (let start = 0; start < total && rows.length < 12; start += step) {
      const end = Math.min(total, start + step);
      const startTime = valueAtDistance(samples, start, 'elapsed');
      const endTime = valueAtDistance(samples, end, 'elapsed');
      rows.push({
        start, end, elapsed: startTime == null || endTime == null ? null : endTime - startTime,
        power: averageInRange(samples, 'power', start, end),
        speed: averageInRange(samples, 'speed', start, end),
        heartRate: averageInRange(samples, 'heartRate', start, end)
      });
    }
    return rows;
  }

  function splitsModule(context) {
    const rows = distanceSplits(context).map((split, index) =>
      '<tr><th scope="row"><span class="split-index">' + String(index + 1).padStart(2, '0') + '</span>' +
      '<span>' + escapeHtml(distanceLabel(split.start)) + ' – ' + escapeHtml(distanceLabel(split.end)) + '</span></th>' +
      '<td class="split-duration">' + escapeHtml(duration(split.elapsed)) + '</td>' +
      '<td>' + escapeHtml(split.power == null ? '—' : numeric(split.power) + ' W') + '</td>' +
      '<td>' + escapeHtml(split.speed == null ? '—' : numeric(split.speed, 1) + ' km/h') + '</td>' +
      '<td>' + escapeHtml(split.heartRate == null ? '—' : numeric(split.heartRate) + ' bpm') + '</td></tr>'
    ).join('');
    return '<div class="analysis-module analysis-splits-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('DISTANCE BREAKDOWN')) +
      '</span><h3>' + escapeHtml(translate('Distance splits')) + '</h3><p>' +
      escapeHtml(translate('Compare time and effort over equal sections of the ride.')) + '</p></div>' +
      '<span class="analysis-terrain-summary">' + escapeHtml(translate('BASED ON RECORDED SAMPLES')) + '</span></div>' +
      (rows ? '<div class="analysis-table-wrap"><table class="analysis-table analysis-splits-table"><thead><tr><th>' +
        escapeHtml(translate('Split')) + '</th><th>' + escapeHtml(translate('Duration')) + '</th><th>' +
        escapeHtml(translate('Average power')) + '</th><th>' + escapeHtml(translate('Average speed')) +
        '</th><th>' + escapeHtml(translate('Heart rate')) + '</th></tr></thead><tbody>' + rows +
        '</tbody></table></div>' :
        '<p class="analysis-empty-state">' + escapeHtml(translate('Not enough distance samples to calculate splits.')) + '</p>') +
      '<p class="analysis-footnote">' + escapeHtml(translate('Split size adjusts to ride distance; the final split may be shorter.')) + '</p></div>';
  }

  const INTERVAL_SHEETS = [
    { id: 'kilometre', label: '1 km', axis: 'distance', step: 1000 },
    { id: 'minute', label: '1 min', axis: 'time', step: 60 },
    { id: 'ten-minutes', label: '10 min', axis: 'time', step: 600 },
    { id: 'twenty-minutes', label: '20 min', axis: 'time', step: 1200 }
  ];

  function intervalLabel(row, sheet) {
    return sheet.axis === 'distance'
      ? numeric(row.start / 1000, 1) + '–' + numeric(row.end / 1000, 1) + ' km'
      : duration(row.start) + '–' + duration(row.end);
  }

  function intervalRows(context, sheet) {
    const samples = context.samples;
    if (samples.length < 2) return [];
    const last = samples.at(-1);
    const sampleTotal = sheet.axis === 'distance'
      ? Math.max(0, number(last.distanceMeters) || 0)
      : Math.max(0, number(last.elapsed) || 0);
    const savedTotal = sheet.axis === 'distance'
      ? number(context.activity?.distanceMeters)
      : number(context.activity?.durationSeconds);
    const total = Math.max(sampleTotal, Math.max(0, savedTotal || 0));
    const count = Math.min(2500, Math.ceil(total / sheet.step));
    if (!count) return [];

    const rows = Array.from({ length: count }, (_, index) => ({
      start: index * sheet.step,
      end: Math.min(total, (index + 1) * sheet.step),
      distance: 0,
      elapsed: 0,
      powerWork: 0,
      powerSeconds: 0,
      gradeArea: 0,
      gradeDistance: 0,
      heartRateArea: 0,
      heartRateSeconds: 0,
      cadenceArea: 0,
      cadenceSeconds: 0,
      elevationChange: 0,
      elevationPieces: 0,
      elevationMissing: false,
      coverageStart: null,
      coverageEnd: null
    }));

    const addPiece = (row, before, after, from, to) => {
      const fraction = to - from;
      const seconds = Math.max(0, after.elapsed - before.elapsed) * fraction;
      const metres = Math.max(0, after.distanceMeters - before.distanceMeters) * fraction;
      const axisStart = sheet.axis === 'distance' ? before.distanceMeters : before.elapsed;
      const axisEnd = sheet.axis === 'distance' ? after.distanceMeters : after.elapsed;
      const pieceStart = axisStart + (axisEnd - axisStart) * from;
      const pieceEnd = axisStart + (axisEnd - axisStart) * to;
      row.coverageStart = row.coverageStart == null ? pieceStart : Math.min(row.coverageStart, pieceStart);
      row.coverageEnd = row.coverageEnd == null ? pieceEnd : Math.max(row.coverageEnd, pieceEnd);
      row.elapsed += seconds;
      row.distance += metres;
      const interpolate = key => {
        const start = number(before[key]), end = number(after[key]);
        return start == null || end == null ? null : start + (end - start) * ((from + to) / 2);
      };
      const power = interpolate('power');
      if (power != null && seconds > 0) {
        row.powerWork += power * seconds;
        row.powerSeconds += seconds;
      }
      const grade = interpolate('grade');
      if (grade != null && metres > 0) {
        row.gradeArea += grade * metres;
        row.gradeDistance += metres;
      }
      const heartRate = interpolate('heartRate');
      if (heartRate != null && seconds > 0) {
        row.heartRateArea += heartRate * seconds;
        row.heartRateSeconds += seconds;
      }
      const cadence = interpolate('cadence');
      if (cadence != null && seconds > 0) {
        row.cadenceArea += cadence * seconds;
        row.cadenceSeconds += seconds;
      }
      if (seconds > 0 || metres > 0) {
        const startElevation = number(before.elevation), endElevation = number(after.elevation);
        if (startElevation == null || endElevation == null) row.elevationMissing = true;
        else {
          const start = startElevation + (endElevation - startElevation) * from;
          const end = startElevation + (endElevation - startElevation) * to;
          row.elevationChange += end - start;
          row.elevationPieces++;
        }
      }
    };

    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1], after = samples[index];
      const deltaTime = after.elapsed - before.elapsed;
      const deltaDistance = after.distanceMeters - before.distanceMeters;
      if (deltaTime < 0 || deltaDistance < 0) continue;

      if (sheet.axis === 'distance' && deltaDistance === 0) {
        const rawIndex = Math.floor(before.distanceMeters / sheet.step);
        const row = rows[clamp(rawIndex, 0, rows.length - 1)];
        if (row && deltaTime > 0) addPiece(row, before, after, 0, 1);
        continue;
      }

      const axisStart = sheet.axis === 'distance' ? before.distanceMeters : before.elapsed;
      const axisEnd = sheet.axis === 'distance' ? after.distanceMeters : after.elapsed;
      const span = axisEnd - axisStart;
      if (span <= 0) continue;
      const firstRow = Math.max(0, Math.floor(axisStart / sheet.step));
      const afterLastRow = Math.min(rows.length, Math.ceil(axisEnd / sheet.step));
      for (let rowIndex = firstRow; rowIndex < afterLastRow; rowIndex++) {
        const row = rows[rowIndex];
        const overlapStart = Math.max(axisStart, row.start);
        const overlapEnd = Math.min(axisEnd, row.end);
        if (overlapEnd <= overlapStart) continue;
        addPiece(row, before, after,
          (overlapStart - axisStart) / span,
          (overlapEnd - axisStart) / span);
      }
    }

    const fullCoverage = (covered, total) => total > 0 && covered >= total - Math.max(1e-6, total * 1e-6);
    return rows.map(row => {
      const expectedSpan = row.end - row.start;
      const coveredSpan = sheet.axis === 'distance' ? row.distance : row.elapsed;
      const tolerance = Math.max(1e-6, expectedSpan * 1e-6);
      const intervalCovered = expectedSpan > 0 && row.coverageStart != null && row.coverageEnd != null &&
        row.coverageStart <= row.start + tolerance && row.coverageEnd >= row.end - tolerance &&
        fullCoverage(coveredSpan, expectedSpan);
      return {
        ...row,
        intervalCovered,
        speed: row.elapsed > 0 ? row.distance / row.elapsed * 3.6 : null,
        paceSecondsPerKm: row.distance > 0 && row.elapsed > 0 ? row.elapsed * 1000 / row.distance : null,
        averagePower: intervalCovered && fullCoverage(row.powerSeconds, row.elapsed) ? row.powerWork / row.powerSeconds : null,
        workKj: intervalCovered && fullCoverage(row.powerSeconds, row.elapsed) ? row.powerWork / 1000 : null,
        averageGrade: intervalCovered && fullCoverage(row.gradeDistance, row.distance) ? row.gradeArea / row.gradeDistance : null,
        averageHeartRate: intervalCovered && fullCoverage(row.heartRateSeconds, row.elapsed) ? row.heartRateArea / row.heartRateSeconds : null,
        averageCadence: intervalCovered && fullCoverage(row.cadenceSeconds, row.elapsed) ? row.cadenceArea / row.cadenceSeconds : null,
        elevation: intervalCovered && row.elevationPieces > 0 && !row.elevationMissing ? row.elevationChange : null
      };
    });
  }

  function intervalCoverageLabel(row, sheet) {
    if (row.coverageStart == null || row.coverageEnd == null) return translate('No coverage');
    const range = sheet.axis === 'distance'
      ? numeric(row.coverageStart / 1000, 1) + '–' + numeric(row.coverageEnd / 1000, 1) + ' km'
      : duration(row.coverageStart) + '–' + duration(row.coverageEnd);
    return translate(row.intervalCovered ? 'Complete' : 'Partial') + ' · ' + range;
  }

  function intervalTable(rows, sheet) {
    if (!rows.length) return '<p class="analysis-empty-state">' +
      escapeHtml(translate('No interval samples are available for this ride.')) + '</p>';
    const cell = value => '<td>' + escapeHtml(value == null ? '—' : value) + '</td>';
    return '<div class="analysis-table-wrap analysis-interval-table-wrap"><table class="analysis-table analysis-interval-table" aria-label="' +
      escapeHtml(translate('Interval analysis')) + '"><thead><tr>' +
      ['Interval', 'Coverage range', 'Distance (km)', 'Time', 'Avg speed (km/h)', 'Pace / km', 'Avg power (W)', 'Work (kJ)', 'Avg grade (%)', 'Elevation change (m)', 'Avg HR (bpm)', 'Avg cadence (rpm)']
        .map(label => '<th scope="col">' + escapeHtml(translate(label)) + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(row => '<tr>' +
        '<th scope="row">' + escapeHtml(intervalLabel(row, sheet)) + '</th>' +
        '<td>' + escapeHtml(intervalCoverageLabel(row, sheet)) + '</td>' +
        cell(row.coverageStart == null ? null : numeric(row.distance / 1000, 2)) +
        cell(row.elapsed > 0 ? duration(row.elapsed) : null) +
        cell(row.speed == null ? null : numeric(row.speed, 1)) +
        cell(row.paceSecondsPerKm == null ? null : duration(row.paceSecondsPerKm)) +
        cell(row.averagePower == null ? null : numeric(row.averagePower)) +
        cell(row.workKj == null ? null : numeric(row.workKj, 2)) +
        cell(row.averageGrade == null ? null : numeric(row.averageGrade, 2)) +
        cell(row.elevation == null ? null : numeric(row.elevation, 1)) +
        cell(row.averageHeartRate == null ? null : numeric(row.averageHeartRate)) +
        cell(row.averageCadence == null ? null : numeric(row.averageCadence)) + '</tr>').join('') +
      '</tbody></table></div>';
  }

  function intervalSheetsModule() {
    return '<div class="analysis-module analysis-intervals-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('INTERVAL BREAKDOWN')) +
      '</span><h3>' + escapeHtml(translate('Interval analysis')) + '</h3><p>' +
      escapeHtml(translate('Choose a distance or time interval and export the selected sheet.')) +
      '</p></div></div><div class="analysis-interval-controls"><div class="analysis-interval-tabs" role="tablist" aria-label="' +
      escapeHtml(translate('Interval analysis')) + '">' + INTERVAL_SHEETS.map((sheet, index) =>
        '<button class="analysis-tab analysis-interval-tab" type="button" role="tab" id="analysis-interval-tab-' + sheet.id +
        '" aria-controls="analysis-interval-grid" aria-selected="' + String(index === 0) + '" tabindex="' +
        (index === 0 ? '0' : '-1') + '" data-interval-tab="' + sheet.id + '">' +
        escapeHtml(translate(sheet.label)) + '</button>').join('') +
      '</div><button class="analysis-interval-export" type="button" data-interval-export>' +
      escapeHtml(translate('Export CSV')) + '</button></div><div class="analysis-interval-grid" id="analysis-interval-grid" role="tabpanel" tabindex="0" aria-labelledby="analysis-interval-tab-kilometre" data-interval-grid></div>' +
      '<p class="analysis-footnote">' + escapeHtml(translate('Distance, time, speed and pace show the actual coverage range; average speed is distance divided by recorded time.')) + '</p>' +
      '<p class="analysis-footnote">' + escapeHtml(translate('Sensor averages and work appear only when connected recorded samples cover the full interval; blank values mean coverage is incomplete or unavailable. Elevation change is shown only when the interval is fully covered by recorded elevation samples.')) + '</p>' +
      '<p class="analysis-interval-status" role="status" aria-live="polite" data-interval-status></p></div>';
  }

  function csvCell(value, delimiter) {
    const text = String(value ?? '');
    return /["\r\n]/.test(text) || text.includes(delimiter)
      ? '"' + text.replace(/"/g, '""') + '"'
      : text;
  }

  function mountIntervalSheets(panel, context) {
    const buttons = [...panel.querySelectorAll('[data-interval-tab]')];
    const grid = panel.querySelector('[data-interval-grid]');
    const status = panel.querySelector('[data-interval-status]');
    const exportButton = panel.querySelector('[data-interval-export]');
    if (!buttons.length || !grid || !exportButton) return undefined;
    let selectedSheet = INTERVAL_SHEETS[0];
    let rows = [];
    const activate = (id, focus = false) => {
      selectedSheet = INTERVAL_SHEETS.find(sheet => sheet.id === id) || INTERVAL_SHEETS[0];
      buttons.forEach(button => {
        const selected = button.dataset.intervalTab === selectedSheet.id;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        if (selected && focus) button.focus();
      });
      grid.setAttribute('aria-labelledby', 'analysis-interval-tab-' + selectedSheet.id);
      rows = intervalRows(context, selectedSheet);
      grid.innerHTML = intervalTable(rows, selectedSheet);
      if (status) status.textContent = '';
    };
    const onClick = event => {
      const button = event.target.closest('[data-interval-tab]');
      if (button && buttons.includes(button)) activate(button.dataset.intervalTab);
    };
    const onKeydown = event => {
      const current = buttons.indexOf(document.activeElement);
      if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      activate(buttons[next].dataset.intervalTab, true);
    };
    const onExport = () => {
      try {
        const delimiter = ['nl', 'de'].includes(language().split('-')[0]) ? ';' : ',';
        const headings = ['Interval', 'Coverage range', 'Distance (km)', 'Time', 'Avg speed (km/h)', 'Pace / km', 'Avg power (W)', 'Work (kJ)', 'Avg grade (%)', 'Elevation change (m)', 'Avg HR (bpm)', 'Avg cadence (rpm)'];
        const records = [headings.map(label => translate(label)), ...rows.map(row => [
          intervalLabel(row, selectedSheet),
          intervalCoverageLabel(row, selectedSheet),
          row.coverageStart == null ? '' : numeric(row.distance / 1000, 2),
          row.elapsed > 0 ? duration(row.elapsed) : '',
          row.speed == null ? '' : numeric(row.speed, 1),
          row.paceSecondsPerKm == null ? '' : duration(row.paceSecondsPerKm),
          row.averagePower == null ? '' : numeric(row.averagePower),
          row.workKj == null ? '' : numeric(row.workKj, 2),
          row.averageGrade == null ? '' : numeric(row.averageGrade, 2),
          row.elevation == null ? '' : numeric(row.elevation, 1),
          row.averageHeartRate == null ? '' : numeric(row.averageHeartRate),
          row.averageCadence == null ? '' : numeric(row.averageCadence)
        ])];
        const csv = '\uFEFF' + records.map(record => record.map(value => csvCell(value, delimiter)).join(delimiter)).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const route = String(context.activity?.routeName || 'ride').normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 70) || 'ride';
        link.href = url;
        link.download = route + '-' + selectedSheet.id + '-intervals.csv';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (status) status.textContent = translate('CSV export started.');
      } catch {
        if (status) status.textContent = translate('Could not create the CSV file.');
      }
    };
    buttons[0].parentElement.addEventListener('click', onClick);
    buttons[0].parentElement.addEventListener('keydown', onKeydown);
    exportButton.addEventListener('click', onExport);
    activate(selectedSheet.id);
    return () => {
      buttons[0].parentElement.removeEventListener('click', onClick);
      buttons[0].parentElement.removeEventListener('keydown', onKeydown);
      exportButton.removeEventListener('click', onExport);
    };
  }

  const PACING_FIELDS = [
    { key: 'power', label: 'Power', unit: 'W', digits: 0 },
    { key: 'speed', label: 'Speed', unit: 'km/h', digits: 1 },
    { key: 'heartRate', label: 'Heart rate', unit: 'bpm', digits: 0 },
    { key: 'cadence', label: 'Cadence', unit: 'rpm', digits: 0 }
  ];

  function sensorsPacingModule(context) {
    const halfway = Math.max(0, context.sampleDistance || 0) / 2;
    const metrics = PACING_FIELDS.map(field => {
      const values = context.samples.filter(sample => number(sample[field.key]) != null);
      if (!values.length) return null;
      const firstCount = values.filter(sample => sample.distanceMeters < halfway).length;
      const secondCount = values.length - firstCount;
      const enoughSamples = context.sampleDistance > 0 && firstCount >= 2 && secondCount >= 2;
      const first = enoughSamples ? averageInRange(context.samples, field.key, 0, halfway) : null;
      const second = enoughSamples ? averageInRange(context.samples, field.key, halfway, context.sampleDistance) : null;
      return {
        ...field,
        ride: context.average(field.key),
        first: first == null ? null : first,
        second: second == null ? null : second,
        change: first == null || second == null ? null : second - first
      };
    }).filter(Boolean);
    const value = (numberValue, unit, digits) => numberValue == null ? '—' : numeric(numberValue, digits) + ' ' + unit;
    const rows = metrics.map(metric =>
      '<tr><th scope="row"><span class="analysis-sensor-key analysis-sensor-' + metric.key + '"></span>' +
      escapeHtml(translate(metric.label)) + '</th><td>' + escapeHtml(value(metric.ride, metric.unit, metric.digits)) +
      '</td><td>' + escapeHtml(value(metric.first, metric.unit, metric.digits)) +
      '</td><td>' + escapeHtml(value(metric.second, metric.unit, metric.digits)) +
      '</td><td>' + escapeHtml(value(metric.change, metric.unit, metric.digits)) + '</td></tr>'
    ).join('');
    const comparisons = metrics.some(metric => metric.change != null);
    return '<div class="analysis-module analysis-pacing-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('RECORDED RESPONSE')) +
      '</span><h3>' + escapeHtml(translate('Sensors & pacing')) + '</h3><p>' +
      escapeHtml(translate('Compare recorded sensor averages across the first and second distance halves.')) +
      '</p></div><span class="analysis-terrain-summary">' + escapeHtml(translate('MEASURED VALUES')) + '</span></div>' +
      '<div class="analysis-table-wrap"><table class="analysis-table analysis-pacing-table"><thead><tr><th>' +
      escapeHtml(translate('Metric')) + '</th><th>' + escapeHtml(translate('Ride average')) + '</th><th>' +
      escapeHtml(translate('First half')) + '</th><th>' + escapeHtml(translate('Second half')) + '</th><th>' +
      escapeHtml(translate('Change')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="analysis-footnote">' + escapeHtml(translate(comparisons
        ? 'Dashes mean missing data or too few samples in that half. Halves use recorded route distance; change is second half minus first half.'
        : 'Both halves need at least two recorded samples before a comparison is shown.')) + '</p></div>';
  }

  function climbsLapsModule(context) {
    const activity = context.activity || {};
    const climbs = Array.isArray(activity.climbResults)
      ? activity.climbResults.filter(climb => climb && typeof climb === 'object')
      : [];
    const lapTimes = Array.isArray(activity.lapTimesSeconds)
      ? activity.lapTimesSeconds.map(number).filter(value => value != null && value >= 0)
      : [];
    const isTrack = activity.routeName === '1 km Athletics Track';
    const climbCards = climbs.map((climb, index) => {
      const details = [
        ['Elapsed', number(climb.elapsedSeconds) == null ? null : lapDuration(climb.elapsedSeconds)],
        ['Lap', number(climb.lap) == null ? null : numeric(climb.lap)],
        ['Distance', number(climb.totalDistanceMeters ?? climb.distanceMeters) == null ? null : distanceLabel(climb.totalDistanceMeters ?? climb.distanceMeters)],
        ['Elevation gain', number(climb.gainMeters ?? climb.expectedAscentMeters) == null ? null : numeric(climb.gainMeters ?? climb.expectedAscentMeters) + ' m'],
        ['Average power', number(climb.averagePower) == null ? null : numeric(climb.averagePower) + ' W'],
        ['Peak power', number(climb.maximumPower) == null ? null : numeric(climb.maximumPower) + ' W'],
        ['Average heart rate', number(climb.averageHeartRate) == null ? null : numeric(climb.averageHeartRate) + ' bpm'],
        ['Average cadence', number(climb.averageCadence) == null ? null : numeric(climb.averageCadence) + ' rpm']
      ].filter(([, value]) => value != null).map(([label, value]) =>
        '<div><dt>' + escapeHtml(translate(label)) + '</dt><dd>' + escapeHtml(value) + '</dd></div>'
      ).join('');
      const category = typeof climb.category === 'string' && climb.category ? climb.category : '';
      return '<article class="analysis-climb-card"><div class="analysis-climb-title"><span>' +
        escapeHtml(translate('Climb {number}', { number: index + 1 })) + '</span><h4>' +
        escapeHtml(climb.name || translate('Climb results')) + '</h4>' +
        (category ? '<p>' + escapeHtml(category) + '</p>' : '') + '</div>' +
        (details ? '<dl class="analysis-climb-stats">' + details + '</dl>' :
          '<p class="analysis-footnote">' + escapeHtml(translate('No additional climb metrics were recorded.')) + '</p>') +
        '</article>';
    }).join('');
    const lapSection = isTrack || lapTimes.length
      ? '<section class="analysis-lap-section"><div class="analysis-section-heading"><div><span>' +
        escapeHtml(translate('TRACK TIMING')) + '</span><h4>' +
        escapeHtml(translate(isTrack ? '1 km lap times' : 'Lap times')) + '</h4></div>' +
        (lapTimes.length ? '<div class="analysis-best-lap"><span>' + escapeHtml(translate('Best lap')) +
          '</span><strong>' + escapeHtml(lapDuration(Math.min(...lapTimes))) + '</strong></div>' : '') +
        '</div>' + (lapTimes.length
          ? '<ol class="analysis-lap-list">' + lapTimes.map((seconds, index) =>
            '<li><span>' + escapeHtml(translate('Lap {number}', { number: index + 1 })) + '</span><strong>' +
            escapeHtml(lapDuration(seconds)) + '</strong></li>').join('') + '</ol>'
          : '<p class="analysis-empty-state">' + escapeHtml(translate('No completed laps in this ride.')) + '</p>') +
        '</section>'
      : '';
    return '<div class="analysis-module analysis-climbs-laps-module">' +
      '<div class="analysis-module-heading"><div><span>' + escapeHtml(translate('CLIMB & TRACK RECORDS')) +
      '</span><h3>' + escapeHtml(translate('Climbs & laps')) + '</h3><p>' +
      escapeHtml(translate('Recorded climb efforts and timed track laps from this ride.')) + '</p></div></div>' +
      (climbCards ? '<div class="analysis-climb-list">' + climbCards + '</div>' : '') + lapSection + '</div>';
  }

  registerModule({
    id: 'overview', order: 20, heading: 'Overview',
    isVisible: () => true, render: overviewModule
  });
  registerModule({
    id: 'trace', order: 10, heading: 'Route & effort trace',
    isVisible: context => context.samples.length >= 2, render: traceModule, mount: mountTrace
  });
  registerModule({
    id: 'terrain', order: 30, heading: 'Terrain response',
    isVisible: context => context.samples.filter(sample => sample.grade != null).length >= 3,
    render: terrainModule
  });
  registerModule({
    id: 'splits', order: 40, heading: 'Distance splits',
    isVisible: context => context.samples.length >= 2 && context.sampleDistance > 0,
    render: splitsModule
  });
  registerModule({
    id: 'climbs-laps', order: 50, heading: 'Climbs & laps',
    isVisible: context => {
      const activity = context.activity || {};
      return (Array.isArray(activity.climbResults) && activity.climbResults.some(climb => climb && typeof climb === 'object')) ||
        (Array.isArray(activity.lapTimesSeconds) && activity.lapTimesSeconds.some(seconds => number(seconds) != null && number(seconds) >= 0)) ||
        activity.routeName === '1 km Athletics Track';
    },
    render: climbsLapsModule
  });
  registerModule({
    id: 'sensors-pacing', order: 60, heading: 'Sensors & pacing',
    isVisible: context => context.samples.length >= 2 &&
      PACING_FIELDS.some(field => context.samples.some(sample => number(sample[field.key]) != null)),
    render: sensorsPacingModule
  });
  registerModule({
    id: 'intervals', order: 70, heading: 'Interval analysis',
    isVisible: context => context.samples.length >= 2 &&
      ((number(context.samples.at(-1)?.distanceMeters) || 0) > 0 || (number(context.samples.at(-1)?.elapsed) || 0) > 0),
    render: intervalSheetsModule,
    mount: mountIntervalSheets
  });

  function render(activity, root, options = {}) {
    if (!(root instanceof Element)) throw new TypeError('Ride analysis needs a root element.');
    const context = makeContext(activity || {}, options);
    const visibleModules = registry.filter(module => {
      try { return module.isVisible(context); } catch { return false; }
    });
    const tabs = visibleModules.map((module, index) =>
      '<button class="analysis-tab" type="button" role="tab" id="analysis-tab-' + escapeHtml(module.id) +
      '" aria-controls="analysis-panel" aria-selected="' + String(index === 0) + '" tabindex="' +
      (index === 0 ? '0' : '-1') + '" data-analysis-tab="' + escapeHtml(module.id) + '">' +
      escapeHtml(translate(module.heading)) + '<span aria-hidden="true">↗</span></button>'
    ).join('');
    root.innerHTML = '<div class="ride-analysis">' +
      '<header class="ride-analysis-banner"><div class="analysis-banner-title"><span class="analysis-eyebrow">' +
      escapeHtml(translate('POST-RIDE DEBRIEF')) + '</span><h3>' +
      escapeHtml(activity?.routeName || translate('Indoor ride')) + '</h3><p>' +
      escapeHtml(activity?.startedAt ? new Intl.DateTimeFormat(language(), { dateStyle: 'full', timeStyle: 'short' }).format(new Date(activity.startedAt)) : translate('Date not recorded')) +
      ' <span aria-hidden="true">·</span> ' + escapeHtml(options.saved === false ? translate('Not saved') : translate('Saved ride')) +
      '</p></div><div class="analysis-banner-data"><span class="analysis-signal"><i aria-hidden="true"></i>' +
      escapeHtml(translate('Recorded samples: {count}', { count: context.samples.length })) +
      '</span><span class="analysis-data-label">' + escapeHtml(translate('DATA CAPTURED')) +
      '</span><div class="analysis-coverage">' + (context.available.length
        ? context.available.map(([, label]) => '<span class="analysis-coverage-chip">' + escapeHtml(translate(label)) + '</span>').join('')
        : '<span class="analysis-coverage-empty">' + escapeHtml(translate('No sensor samples were recorded')) + '</span>') +
      '</div></div></header><div class="analysis-kpis">' +
      metricCard(translate('Distance'), context.metrics.distance, translate('Recorded route distance'), 'analysis-kpi-distance') +
      metricCard(translate('Duration'), context.metrics.duration, translate('Moving and paused time'), 'analysis-kpi-time') +
      metricCard(translate('Work'), context.metrics.work, translate('Trainer work'), 'analysis-kpi-work') +
      metricCard(translate('Average power'), context.metrics.power, translate('From recorded power samples'), 'analysis-kpi-power') +
      '</div><nav class="analysis-tabs" role="tablist" aria-label="' + escapeHtml(translate('Ride analysis sections')) +
      '" data-analysis-tabs>' + tabs + '</nav><section class="analysis-panel" id="analysis-panel" role="tabpanel" tabindex="0" aria-labelledby="analysis-tab-' +
      escapeHtml(visibleModules[0]?.id || 'overview') + '" data-analysis-panel></section></div>';

    const tablist = root.querySelector('[data-analysis-tabs]');
    const panel = root.querySelector('[data-analysis-panel]');
    let activeCleanup = null;
    const activate = (id, focus = false) => {
      const module = visibleModules.find(entry => entry.id === id) || visibleModules[0];
      if (!module) return;
      if (activeCleanup) { activeCleanup(); activeCleanup = null; }
      tablist.querySelectorAll('[data-analysis-tab]').forEach(button => {
        const selected = button.dataset.analysisTab === module.id;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        if (selected && focus) button.focus();
      });
      panel.setAttribute('aria-labelledby', 'analysis-tab-' + module.id);
      panel.innerHTML = module.render(context);
      if (typeof module.mount === 'function') {
        const cleanup = module.mount(panel, context);
        if (typeof cleanup === 'function') activeCleanup = cleanup;
      }
    };
    const onClick = event => {
      const button = event.target.closest('[data-analysis-tab]');
      if (button && tablist.contains(button)) activate(button.dataset.analysisTab);
    };
    const onKeydown = event => {
      const tabs = [...tablist.querySelectorAll('[data-analysis-tab]')];
      const current = tabs.indexOf(document.activeElement);
      if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      activate(tabs[next].dataset.analysisTab, true);
    };
    tablist.addEventListener('click', onClick);
    tablist.addEventListener('keydown', onKeydown);
    activate(visibleModules[0]?.id);
    return () => {
      if (activeCleanup) activeCleanup();
      tablist.removeEventListener('click', onClick);
      tablist.removeEventListener('keydown', onKeydown);
      root.replaceChildren();
    };
  }

  window.VrideRideAnalysis = Object.freeze({
    registerModule,
    render,
    get modules() { return registry.map(({ id, order, heading }) => ({ id, order, heading })); }
  });
})();
