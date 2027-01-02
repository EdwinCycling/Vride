import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH, VENTOUX_WORLD_CIRCUITS, VENTOUX_WORLD_TRIALS} from '../assets/world-map-graph.js?v=66';
import {WORLD_CIRCUITS} from '../assets/world-circuits.js?v=71';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js?v=47';

test('ride and catalogue load the same versioned graph and its Ventoux exports', async () => {
  assert.ok(WORLD_MAP_GRAPH.segments.length && WORLD_CIRCUITS.length && WORLD_TIME_TRIALS.length);
  assert.ok(Array.isArray(VENTOUX_WORLD_CIRCUITS) && Array.isArray(VENTOUX_WORLD_TRIALS));
  const [ride, circuits, trials, worker, loader, sw] = await Promise.all([
    'ride.html','assets/world-circuits.js','assets/world-time-trials.js',
    'assets/route-catalogue-worker.mjs','assets/route-catalogue-loader.mjs','sw.js'
  ].map(path => readFile(new URL('../'+path, import.meta.url), 'utf8')));
  for (const [file, pin] of [['world-map-graph.js',66],['world-circuits.js',71],['world-time-trials.js',47]]) {
    const key=file+'?v='+pin;
    assert.ok(ride.includes(key) && worker.includes(key) && sw.includes('/assets/'+key), key);
  }
  assert.ok(circuits.includes('world-map-graph.js?v=66'));
  assert.ok(trials.includes('world-map-graph.js?v=66') && trials.includes('world-circuits.js?v=71'));
  assert.ok(ride.includes('route-catalogue-loader.mjs?v=26') && loader.includes('route-catalogue-worker.mjs?v=25'));
});

test('Leck/Snowridge, Emerald, Azure and Crown consumers load coherent pinned geometry and scenery', async () => {
  const edges = {
    'world-map-graph.js?v=66':['ride.html','world-map-preview.html','assets/world-circuits.js','assets/world-time-trials.js','assets/route-catalogue-worker.mjs'],
    'world-route-geometry.js?v=36':['ride.html','assets/expedition-routes.mjs','assets/world-connector-detours.js'],
    'world-junctions.js?v=19':['ride.html','assets/world-route-geometry.js','assets/ride-surface.js','assets/pienza-fan-support.mjs','assets/scenic-foreground.mjs'],
    'world-circuits.js?v=71':['ride.html','assets/world-time-trials.js','assets/route-catalogue-worker.mjs'],
    'world-time-trials.js?v=47':['ride.html','assets/route-catalogue-worker.mjs'],
    'expedition-routes.mjs?v=14':['assets/world-map-graph.js','assets/world-circuits.js'],
    'world-connector-detours.js?v=15':['ride.html'],
    'ride-surface.js?v=35':['ride.html','assets/world-cut-banks.js','assets/pienza-fan-support.mjs'],
    'pienza-fan-support.mjs?v=13':['ride.html'],
    'world-cut-banks.js?v=21':['ride.html'],
    'route-catalogue-worker.mjs?v=25':['assets/route-catalogue-loader.mjs'],
    'route-catalogue-loader.mjs?v=26':['ride.html'],
    'expedition-scene.mjs?v=12':['ride.html'],
    'reef-scene.mjs?v=4':['assets/expedition-scene.mjs'],
    'coral-bathymetry.mjs?v=4':['ride.html'],
    'world-detail-visibility.mjs?v=1':['ride.html'],
    'fjord-scene.mjs?v=9':['assets/expedition-scene.mjs'],
    'jungle-scene.mjs?v=5':['assets/expedition-scene.mjs'],
    'swift-fan-backing.mjs?v=8':['ride.html','assets/snowridge-scene-owner.mjs'],
    'snowridge-scene-owner.mjs?v=1':['ride.html'],
    'world-roadside.js?v=5':['ride.html'],
    'feed-edge.mjs?v=5':['ride.html'],
    'swift-bridge-trajectory.mjs?v=1':['assets/world-route-runtime.js'],
    'world-route-runtime.js?v=45':['ride.html','assets/world-circuits.js','assets/ride-climb-records.js','assets/leck-snowridge-fork.mjs'],
    'ride-climb-records.js?v=19':['ride.html'],
    'route-library-data.mjs?v=26':['ride.html','assets/route-catalogue-worker.mjs','assets/route-library.mjs'],
    'world-mountain-catalogue.mjs?v=8':['assets/world-time-trials.js'],
    'pine-trailhead-roundabout.mjs?v=2':['ride.html','assets/world-circuits.js','assets/route-catalogue-worker.mjs','assets/world-course-revisions.mjs'],
    'world-course-revisions.mjs?v=5':['assets/prepared-route-catalogue.mjs'],
    'hill-gate-ground.mjs?v=3':['ride.html'],
    'hill-gate-roundabout.mjs?v=3':['assets/hill-gate-graph-provider.mjs','assets/pine-trailhead-roundabout.mjs','assets/world-circuits.js','assets/world-time-trials.js'],
    'hill-gate-graph-provider.mjs?v=3':['ride.html','assets/route-catalogue-worker.mjs','assets/world-course-revisions.mjs'],
    'leck-snowridge-fork.mjs?v=5':['assets/world-map-graph.js'],
    'azure-bridge-approach.mjs?v=6':['assets/scenic-loop-world.mjs','assets/world-route-geometry.js','assets/world-junctions.js','ride.html'],
    'scenic-loop-world.mjs?v=9':['assets/world-map-graph.js','assets/world-circuits.js','assets/scenic-landforms.mjs','assets/scenic-loop-scenery.mjs','assets/swift-district-render.mjs','ride.html'],
    'scenic-loop-scenery.mjs?v=19':['ride.html'],
    'scenic-landforms.mjs?v=10':['assets/scenic-loop-scenery.mjs','assets/scenic-road-details.mjs','assets/swift-district-render.mjs'],
    'scenic-road-details.mjs?v=14':['assets/scenic-loop-scenery.mjs'],
    'scenic-foreground.mjs?v=6':['ride.html','assets/scenic-loop-scenery.mjs'],
    'scenery-density.mjs?v=2':['ride.html'],
    'flora-library.mjs?v=2':['assets/scenic-loop-scenery.mjs','assets/scenic-foreground.mjs'],
    'village-entry-signs.mjs?v=1':['ride.html'],
    'ride-road-puddles.mjs?v=2':['ride.html'],
    'ride-time-scene.js?v=14':['ride.html'],
    'ride-cloud-layers.js?v=7':['ride.html'],
    'ride-shooting-stars.js?v=2':['assets/ride-time-scene.js'],
    'ride-weather-effects.mjs?v=2':['ride.html'],
    'shared-scene-weather.mjs?v=3':['ride.html'],
    'shared-scene-surface-weather.mjs?v=1':['assets/ventoux-runtime/ride-scene.mjs'],
    'landscape-sky.js?v=7':['ride.html'],
    'ride-hud-layout.css?v=17':['ride.html'],
    'ride-hud-layout.js?v=10':['ride.html'],
    'ride-hud-pagination.mjs?v=1':['assets/ride-hud-layout.js'],
    'cockpit-effort-motion.mjs?v=3':['ride.html'],
    'warmup-cockpit.mjs?v=6':['ride.html'],
    'ride-cornering.js?v=7':['ride.html'],
    'corner-brake-cue.mjs?v=3':['ride.html'],
    'pacer-hud.mjs?v=2':['ride.html'],
    'pacer-buddy.mjs?v=1':['ride.html'],
    'pacer-gap-trend.mjs?v=1':['assets/pacer-hud.mjs'],
    'race-pedaling.mjs?v=1':['ride.html'],
    'race-simulation.js?v=9':['ride.html'],
    'race-hud.js?v=4':['ride.html'],
    'race-hud.css?v=3':['assets/race-hud.js'],
    'world-lap-plan.mjs?v=5':['ride.html'],
    'world-circuit-lap-hud.js?v=3':['ride.html','assets/world-lap-plan.mjs'],
    'ride-weather.mjs?v=4':['ride.html'],
    'ride-weather-selection.mjs?v=2':['ride.html'],
    'route-library.mjs?v=48':['ride.html'],
    'route-eta.mjs?v=4':['ride.html','assets/catalogue-eta.mjs','assets/route-catalogue-worker.mjs'],
    'catalogue-eta.mjs?v=3':['ride.html','assets/route-eta-worker.mjs'],
    'route-eta-worker.mjs?v=3':['assets/catalogue-eta.mjs'],
    'route-library.css?v=19':['ride.html'],
    'quick-pacers.mjs?v=3':['ride.html'],
    'hill-gate-scenery.mjs?v=2':['ride.html'],
    'crown-fork-sidewalk.mjs?v=1':['assets/scenic-loop-scenery.mjs','assets/scenic-road-details.mjs'],
    'swift-district-render.mjs?v=8':['assets/scenic-loop-scenery.mjs'],
    'snowridge-east-crown.mjs?v=5':['assets/world-route-geometry.js'],
    'snowridge-east-profile-taper.mjs?v=5':['assets/snowridge-east-crown.mjs','assets/scenic-loop-world.mjs'],
    'snowridge-east-crown-terrain-witness.mjs?v=1':['assets/snowridge-east-crown.mjs','assets/scenic-loop-world.mjs']
  };
  const sw = await readFile(new URL('../sw.js',import.meta.url),'utf8');
  for (const [pin, consumers] of Object.entries(edges)) {
    assert.ok(sw.includes('/assets/'+pin),pin+' service worker');
    for (const file of consumers) assert.ok((await readFile(new URL('../'+file,import.meta.url),'utf8')).includes(pin),file+' '+pin);
  }
});
