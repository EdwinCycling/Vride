import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { KPI_FAMILY_ORDER, compactKpiLabel, kpiIcon } from '../assets/ride-kpi-labels.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('common live metrics and averages fit and remain distinct in Dutch',()=>{
  assert.equal(compactKpiLabel('power','','nl'),'Nu W');
  assert.equal(compactKpiLabel('avgPower','','nl'),'Gem. W');
  assert.equal(compactKpiLabel('maxPower','','nl'),'Max. W');
  assert.equal(compactKpiLabel('roll:heartRate:300','','nl'),'Gem. 5m bpm');
  assert.equal(compactKpiLabel('avgCadence','','nl'),'Gem. rpm');
  assert.notEqual(kpiIcon('heart'),kpiIcon('cadence'));
  assert.ok(kpiIcon('heart').includes('aria-hidden="true"'));
});
test('live markup keeps selected metrics together, with full labels available',()=>{
  const html=read('ride.html'), root={classList:{toggle(){}}}, noop=()=>{};
  const scope={
    $:()=>root, settings:{metrics:['maxHeartRate','avgCadence','avgPower','cadence'], metricsSidebar:false},
    document:{body:root}, window:{ICSA_I18N:{language:'nl',t:v=>v}}, landing:{classList:{contains:()=>true}},
    KPI_FAMILY_ORDER, compactKpiLabel,kpiIcon,
    ALL_METRIC_GROUPS:[['Heart rate',new Set(['maxHeartRate'])],['Cadence',new Set(['avgCadence','cadence'])],['Power & training',new Set(['avgPower'])]],
    metricDefinitions:[], availableMetrics:()=>scope.settings.metrics.map(key=>[key]),
    allMetricLabel:key=>'Full '+key+' & unit', metricValue:()=>123, formatMetric:(key,v)=>v,
    renderZoneHud:noop, renderAllMetrics:noop,
  };
  runInNewContext(html.match(/^function renderMetrics\(\) \{[^]*?^\}/m)[0]+';renderMetrics()',scope);
  assert.match(root.innerHTML,/data-metric-group="power"[^]*Gem\. W/);
  assert.match(root.innerHTML,/data-metric-group="heart"[^]*Max\. bpm/);
  assert.match(root.innerHTML,/data-metric-group="cadence"[^]*Gem\. rpm[^]*Nu rpm/);
  assert.match(root.innerHTML,/Full maxHeartRate &amp; unit/);
});
test('groups expand only when the dock body has sufficient room',()=>{
  const css=read('assets/ride-hud-layout.css');
  assert.match(css,/\.ride-dock-body \{ container: ride-kpi-space \/ size;/);
  assert.match(css,/@container ride-kpi-space \(min-height: 430px\) and \(min-width: 760px\)/);
  assert.match(css,/\.metric-group \{ display: contents; \}/);
  const imported=read('ride.html').match(/from '\.([\/]assets\/ride-kpi-labels\.js\?v=\d+)'/)?.[1];
  assert.ok(imported,'vRide imports versioned KPI labels');
  assert.ok(read('sw.js').includes(imported),'service worker precaches the exact imported label URL');
});
