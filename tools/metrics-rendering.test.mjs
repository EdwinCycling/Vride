import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { KPI_FAMILY_ORDER, compactKpiLabel, kpiIcon } from '../assets/ride-kpi-labels.js';
const ALL_METRIC_GROUPS = [['Power & training', new Set(['power'])]];

test('rolling metric selections render without a static metric definition', async () => {
  const source = (await readFile(new URL('../ride.html', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const match = source.match(/function renderMetrics\(\) \{([\s\S]*?)\n\}\nfunction updateMetricValues\(\)/);
  assert.ok(match, 'renderMetrics function is available for this regression test');

  const elements = {
    metrics: { classList: { toggle() {} }, innerHTML: '' },
    landing: { classList: { contains: () => true } },
  };
  const renderMetrics = new Function(
    '$', 'settings', 'availableMetrics', 'metricDefinitions', 'window', 'document',
    'allMetricLabel', 'formatMetric', 'metricValue', 'zoneDistributionMarkup',
    'renderZoneHud', 'renderAllMetrics', 'KPI_FAMILY_ORDER', 'compactKpiLabel', 'kpiIcon', 'ALL_METRIC_GROUPS',
    `return function renderMetrics() {${match[1]}\n}`,
  )(
    id => elements[id],
    { metricsSidebar: false, metrics: ['roll:power:20'] },
    () => [],
    [],
    { ICSA_I18N: { t: value => value } },
    { body: { classList: { toggle() {} } } },
    () => 'Power · 20 s',
    () => '245 W',
    () => 245,
    () => '',
    () => {},
    () => {},
    KPI_FAMILY_ORDER, compactKpiLabel, kpiIcon, ALL_METRIC_GROUPS,
  );

  assert.doesNotThrow(() => renderMetrics());
  assert.match(elements.metrics.innerHTML, /data-metric="roll:power:20"/);
  assert.match(elements.metrics.innerHTML, /Power · 20 s/);
  assert.match(elements.metrics.innerHTML, /245 W/);
});

test('an unknown saved metric cannot stop route page initialization', async () => {
  const source = (await readFile(new URL('../ride.html', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const match = source.match(/function renderMetrics\(\) \{([\s\S]*?)\n\}\nfunction updateMetricValues\(\)/);
  assert.ok(match, 'renderMetrics function is available for this regression test');

  const elements = {
    metrics: { classList: { toggle() {} }, innerHTML: '' },
    landing: { classList: { contains: () => true } },
  };
  const renderMetrics = new Function(
    '$', 'settings', 'availableMetrics', 'metricDefinitions', 'window', 'document',
    'allMetricLabel', 'formatMetric', 'metricValue', 'zoneDistributionMarkup',
    'renderZoneHud', 'renderAllMetrics', 'KPI_FAMILY_ORDER', 'compactKpiLabel', 'kpiIcon', 'ALL_METRIC_GROUPS',
    `return function renderMetrics() {${match[1]}\n}`,
  )(
    id => elements[id],
    { metricsSidebar: false, metrics: ['futureMetric'] },
    () => [['futureMetric', 'Future metric', '']],
    [],
    { ICSA_I18N: { t: value => value } },
    { body: { classList: { toggle() {} } } },
    () => 'Metric',
    () => '—',
    () => null,
    () => '',
    () => {},
    () => {},
    KPI_FAMILY_ORDER, compactKpiLabel, kpiIcon, ALL_METRIC_GROUPS,
  );

  assert.doesNotThrow(() => renderMetrics());
  assert.match(elements.metrics.innerHTML, /data-metric="futureMetric"/);
});
