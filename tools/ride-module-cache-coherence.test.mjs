import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH, VENTOUX_WORLD_CIRCUITS, VENTOUX_WORLD_TRIALS} from '../assets/world-map-graph.js?v=53';
import {WORLD_CIRCUITS} from '../assets/world-circuits.js?v=56';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js?v=29';

test('ride and catalogue load the same versioned graph and its Ventoux exports', async () => {
  assert.ok(WORLD_MAP_GRAPH.segments.length && WORLD_CIRCUITS.length && WORLD_TIME_TRIALS.length);
  assert.ok(Array.isArray(VENTOUX_WORLD_CIRCUITS) && Array.isArray(VENTOUX_WORLD_TRIALS));
  const [ride, circuits, trials, worker, loader, sw] = await Promise.all([
    'ride.html','assets/world-circuits.js','assets/world-time-trials.js',
    'assets/route-catalogue-worker.mjs','assets/route-catalogue-loader.mjs','sw.js'
  ].map(path => readFile(new URL('../'+path, import.meta.url), 'utf8')));
  for (const [file, pin] of [['world-map-graph.js',53],['world-circuits.js',56],['world-time-trials.js',29]]) {
    const key=file+'?v='+pin;
    assert.ok(ride.includes(key) && worker.includes(key) && sw.includes('/assets/'+key), key);
  }
  assert.ok(circuits.includes('world-map-graph.js?v=53'));
  assert.ok(trials.includes('world-map-graph.js?v=53') && trials.includes('world-circuits.js?v=56'));
  assert.ok(ride.includes('route-catalogue-loader.mjs?v=5') && loader.includes('route-catalogue-worker.mjs?v=5'));
});

test('Leck/Snowridge and Emerald consumers load coherent pinned geometry and scenery', async () => {
  const edges = {
    'world-map-graph.js?v=53':['ride.html','world-map-preview.html','assets/world-circuits.js','assets/world-time-trials.js','assets/route-catalogue-worker.mjs'],
    'world-route-geometry.js?v=26':['ride.html','assets/expedition-routes.mjs','assets/world-connector-detours.js'],
    'world-junctions.js?v=9':['ride.html','assets/world-route-geometry.js','assets/ride-surface.js','assets/pienza-fan-support.mjs'],
    'world-circuits.js?v=56':['ride.html','assets/world-time-trials.js','assets/route-catalogue-worker.mjs'],
    'world-time-trials.js?v=29':['ride.html','assets/route-catalogue-worker.mjs'],
    'expedition-routes.mjs?v=4':['assets/world-map-graph.js','assets/world-circuits.js'],
    'world-connector-detours.js?v=5':['ride.html'],
    'ride-surface.js?v=21':['ride.html','assets/world-cut-banks.js','assets/pienza-fan-support.mjs'],
    'pienza-fan-support.mjs?v=4':['ride.html'],
    'world-cut-banks.js?v=11':['ride.html'],
    'route-catalogue-worker.mjs?v=5':['assets/route-catalogue-loader.mjs'],
    'route-catalogue-loader.mjs?v=5':['ride.html'],
    'expedition-scene.mjs?v=7':['ride.html'],
    'jungle-scene.mjs?v=5':['assets/expedition-scene.mjs'],
    'world-route-runtime.js?v=38':['ride.html','assets/world-circuits.js','assets/ride-climb-records.js','assets/leck-snowridge-fork.mjs'],
    'ride-climb-records.js?v=15':['ride.html'],
    'route-library-data.mjs?v=19':['ride.html','assets/route-catalogue-worker.mjs','assets/route-library.mjs'],
    'world-mountain-catalogue.mjs?v=3':['assets/world-time-trials.js'],
    'leck-snowridge-fork.mjs?v=1':['assets/world-map-graph.js']
  };
  const sw = await readFile(new URL('../sw.js',import.meta.url),'utf8');
  for (const [pin, consumers] of Object.entries(edges)) {
    assert.ok(sw.includes('/assets/'+pin),pin+' service worker');
    for (const file of consumers) assert.ok((await readFile(new URL('../'+file,import.meta.url),'utf8')).includes(pin),file+' '+pin);
  }
});
