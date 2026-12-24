import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { filterWorldRouteSummaries, formatWorldRouteStars, summarizeWorldCircuit } from '../assets/world-route-comparison.js';

const summaries = WORLD_CIRCUITS.map(route => summarizeWorldCircuit(compileWorldCircuit(WORLD_MAP_GRAPH, route), WORLD_MAP_GRAPH));
const bigRoutes = summaries.filter(route => route.category === 'big');

test('ten unique ISCA Grand Tours cover distinct distances, climbs, surfaces and world sections', () => {
  assert.equal(bigRoutes.length, 10);
  const signatures = bigRoutes.map(route => route.legs.map(leg => `${leg.reverse ? '-' : ''}${leg.edgeId}`).join('|'));
  assert.equal(new Set(signatures).size, 10);
  assert.ok(Math.min(...bigRoutes.map(route => route.distanceKm)) < 40);
  assert.ok(Math.max(...bigRoutes.map(route => route.distanceKm)) > 110, 'longest tour stays above 110 km without Pienza’s reversed recording');
  assert.ok(Math.min(...bigRoutes.map(route => route.ascentMeters)) < 600);
  assert.ok(Math.max(...bigRoutes.map(route => route.ascentMeters)) > 3000);
  assert.ok(bigRoutes.every(route => route.legCount >= 6), 'each Big Route should ride at least six route sections');
  assert.ok(bigRoutes.every(route => route.edgeCount >= 5), 'each Big Route should include at least five distinct mapped roads');
  assert.deepEqual(new Set(bigRoutes.map(route => route.surface)), new Set(['road', 'mixed']));
});

test('surface and half-star difficulty labels describe representative routes', () => {
  assert.equal(summaries.find(route => route.id === 'pine-mtb').surface, 'trail');
  assert.equal(summaries.find(route => route.id === 'sahara').surface, 'sand');
  assert.equal(summaries.find(route => route.id === 'ultimate').surface, 'mixed');
  assert.ok(summaries.some(route => route.difficultyStars === 1));
  assert.ok(summaries.some(route => route.difficultyStars === 5));
  for (const route of summaries) {
    assert.ok(route.difficultyStars >= 1 && route.difficultyStars <= 5, `${route.id}: ${route.difficultyStars}`);
    assert.equal(route.difficultyStars * 2 % 1, 0, `${route.id} should use half-star increments`);
  }
  assert.equal(formatWorldRouteStars(1), '★');
  assert.equal(formatWorldRouteStars(2.5), '★★½');
  assert.equal(formatWorldRouteStars(5), '★★★★★');
});

test('combined filters narrow by distance, ascent, surface and difficulty', () => {
  const filtered = filterWorldRouteSummaries(summaries, {
    distance: 'km25to50', ascent: 'm500to1000', surface: 'road', difficulty: 'stars25to35',
  });
  assert.ok(filtered.length > 0);
  assert.ok(filtered.every(route => route.distanceKm >= 25 && route.distanceKm < 50));
  assert.ok(filtered.every(route => route.ascentMeters >= 500 && route.ascentMeters < 1000));
  assert.ok(filtered.every(route => route.surface === 'road'));
  assert.ok(filtered.every(route => route.difficultyStars >= 2.5 && route.difficultyStars <= 3.5));
  assert.ok(filterWorldRouteSummaries(summaries, { distance: 'over100' }).every(route => route.distanceKm >= 100));
  assert.ok(filterWorldRouteSummaries(summaries, { ascent: 'over1500' }).every(route => route.ascentMeters >= 1500));
});

test('star difficulty filters only Grand Tours and is ignored for other route groups', () => {
  const grandTours = filterWorldRouteSummaries(summaries, { group: 'grand-tours', difficulty: 'stars4to45' });
  assert.ok(grandTours.length > 0);
  assert.ok(grandTours.every(route => route.category === 'big' && route.difficultyStars >= 4 && route.difficultyStars < 5));
  const otherRoutes = filterWorldRouteSummaries(summaries, { group: 'other', difficulty: 'all' });
  assert.equal(otherRoutes.some(route => route.category === 'big'), false);
  const starOnly = filterWorldRouteSummaries(summaries, { difficulty: 'stars5' });
  assert.ok(starOnly.length > 0);
  assert.ok(starOnly.every(route => route.category === 'big' && route.difficultyStars === 5));
});
