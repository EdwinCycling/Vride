import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ride = await readFile(new URL('../ride.html', import.meta.url), 'utf8');
const atlasStyles = await readFile(new URL('../world-atlas.css', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('World Map keeps the heading visible and styles route controls as application controls', () => {
  assert.match(ride, /\.world-map-head\s*\{[^}]*position:sticky/);
  assert.match(ride, /\.world-route-category-filters button\s*\{/);
  assert.match(ride, /\.world-route-card\s*\{/);
  assert.match(ride, /\.world-route-browser input\[type="search"\],\.world-route-browser select,\.world-compare-filters select/);
  assert.match(ride, /id="worldRouteCategoryFilters" class="world-route-category-filters"/);
  assert.match(ride, /id="worldCompareCards" class="world-compare-cards"/);
});

test('personal time-trial form generates finite courses and can reopen them from the ride URL', () => {
  assert.match(ride, /id="personalTrialDistance" type="number" min="5" max="120"/);
  assert.match(ride, /id="personalTrialAscent" type="number" min="0" max="4000"/);
  assert.match(ride, /generatePersonalWorldTimeTrial\(worldTimeTrialGraph, requestedDistanceMeters, requestedAscentMeters\)/);
  assert.match(ride, /const personalTrialParams = \/\^tt-personal-\(\\d\+\)-\(\\d\+\)-\[a-z0-9\]\+\$\//);
  const runtimeVersion=ride.match(/world-route-runtime\.js\?v=(\d+)/)?.[1];
  assert.ok(runtimeVersion && serviceWorker.includes(`/assets/world-route-runtime.js?v=${runtimeVersion}`),'runtime import is in current offline shell');
  const trialsImport = ride.match(/assets\/world-time-trials\.js\?v=\d+/)?.[0];
  assert.ok(trialsImport && serviceWorker.includes(trialsImport));
});

test('time-trial header is inset and the World Map race legend clears the scroll edge', () => {
  assert.match(atlasStyles, /\.time-trial-dialog > \.world-map-head\s*\{[^}]*padding:/s);
  assert.match(atlasStyles, /\.world-map-dialog \.world-race-config\s*\{[^}]*padding-top:20px/s);
  assert.match(atlasStyles, /\.world-map-dialog \.world-race-config legend\s*\{[^}]*top:9px/s);
});

test('World Map stylesheet cache-bust matches the active service-worker shell', () => {
  const stylesheetVersion = ride.match(/href="\/world-atlas\.css\?v=(\d+)"/)?.[1];
  assert.ok(stylesheetVersion, 'ride page has a versioned World Map stylesheet');
  assert.match(serviceWorker, /const CACHE = 'icsa-shell-v\d+';/);
  assert.ok(serviceWorker.includes(`/world-atlas.css?v=${stylesheetVersion}`), 'service worker caches the current stylesheet version');
});

test('current World ride modules are in the offline shell with the same cache keys',()=>{
 for(const mod of ['world-route-runtime','road-corridor','ride-load-transition','world-roadbed','standalone-roadbed','world-landscape-art','world-habitat-relief','stelvio-road-support']){
  const key=ride.match(new RegExp(`/assets/${mod}\\.js\\?v=\\d+`))?.[0];assert.ok(key&&serviceWorker.includes(`'${key}'`),mod);
 }
});
