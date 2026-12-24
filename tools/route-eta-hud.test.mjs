import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const locale=JSON.parse(readFileSync(new URL('../locales.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
test('real cockpit registers optional ETA metrics without replacing existing defaults',()=>{
  const keys=['etaMinutes','routeDistancePct','routeAscentPct','routeEtaPct'];
  const defaults=html.match(/externalConsent: true, elevationCard: true, metrics: \[([^\]]+)\]/)[1];
  for (const key of keys) {
    assert.ok(html.includes("['"+key+"',"));
    assert.ok(!defaults.includes(key));
  }
  for(const name of ['ETA (estimated minutes remaining)','Distance progress','Elevation gain progress','Estimated time progress'])assert.ok(locale.nl[name]);
});
test('HUD attaches the pure ETA model to the normal finish and paused flows',()=>{
  assert.match(html,/from '.\/assets\/route-eta.mjs\?v=1'/);
  assert.match(html,/etaHudStartStation = st.s/);
  assert.match(html,/span.stationAt\(distance\)/);
  assert.match(html,/finished:\s*activity\.openCourseFinished/);
  assert.match(html,/paused:\s*activity\.paused/);
  assert.match(html,/selectedWorldItinerary\(\)/);
  assert.match(html,/liveMeasuredPower\([^)]*\)\s*!==\s*null/);
});
