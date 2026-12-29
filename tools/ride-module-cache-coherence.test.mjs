import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH, VENTOUX_WORLD_CIRCUITS, VENTOUX_WORLD_TRIALS} from '../assets/world-map-graph.js?v=52';
import {WORLD_CIRCUITS} from '../assets/world-circuits.js?v=54';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js?v=27';

test('ride and catalogue load the same versioned graph and its Ventoux exports', async () => {
  assert.ok(WORLD_MAP_GRAPH.segments.length && WORLD_CIRCUITS.length && WORLD_TIME_TRIALS.length);
  assert.ok(Array.isArray(VENTOUX_WORLD_CIRCUITS) && Array.isArray(VENTOUX_WORLD_TRIALS));
  const [ride, circuits, trials, worker, loader, sw] = await Promise.all([
    'ride.html','assets/world-circuits.js','assets/world-time-trials.js',
    'assets/route-catalogue-worker.mjs','assets/route-catalogue-loader.mjs','sw.js'
  ].map(path => readFile(new URL('../'+path, import.meta.url), 'utf8')));
  for (const [file, pin] of [['world-map-graph.js',52],['world-circuits.js',54],['world-time-trials.js',27]]) {
    const key=file+'?v='+pin;
    assert.ok(ride.includes(key) && worker.includes(key) && sw.includes('/assets/'+key), key);
  }
  assert.ok(circuits.includes('world-map-graph.js?v=52'));
  assert.ok(trials.includes('world-map-graph.js?v=52') && trials.includes('world-circuits.js?v=54'));
  assert.ok(ride.includes('route-catalogue-loader.mjs?v=2') && loader.includes('route-catalogue-worker.mjs?v=2'));
});
