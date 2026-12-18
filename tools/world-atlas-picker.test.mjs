import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATURED_WORLD_ROUTES, WORLD_ATLAS_OVERVIEW, worldAtlasRouteView, zoomWorldAtlas } from '../assets/world-atlas-picker.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';

test('featured rides reuse original, local circuits and exclude multi-region tours', () => {
  const expected = [
    ['tuesday-flanders-route', 'tuesday-flanders-close'],
    ['pienza-route', 'pienza-close'],
    ['windy-canyon', 'bay-to-coast-start'],
    ['pine-hollow-mtb'],
  ];
  assert.equal(FEATURED_WORLD_ROUTES.length, 4);
  FEATURED_WORLD_ROUTES.forEach(({ id }, index) => {
    const route = WORLD_CIRCUITS.find(circuit => circuit.id === id);
    const compiled = compileWorldCircuit(WORLD_MAP_GRAPH, route);
    assert.deepEqual(compiled.legs.map(leg => leg.edgeId), expected[index]);
    assert.ok(compiled.closed && compiled.distanceMeters > 0 && !['big', 'combined'].includes(compiled.category));
  });
});

test('each featured route fits into its own map view with no clipped mapped geometry', () => {
  for (const { id } of FEATURED_WORLD_ROUTES) {
    const compiled = compileWorldCircuit(WORLD_MAP_GRAPH, WORLD_CIRCUITS.find(route => route.id === id));
    const edges = compiled.legs.map(leg => leg.edgeId);
    const [x, y, width, height] = worldAtlasRouteView(WORLD_MAP_GRAPH, edges);
    assert.ok(width < 1450, id);
    for (const { mapPoints } of WORLD_MAP_GRAPH.segments.filter(segment => edges.includes(segment.id))) {
      for (const [px, py] of mapPoints) {
        assert.ok(px >= x && px <= x + width && py >= y && py <= y + height, `${id}: ${px},${py}`);
      }
    }
  }
});

test('overview, zoom bounds and invalid zoom inputs are deterministic', () => {
  assert.deepEqual(worldAtlasRouteView(WORLD_MAP_GRAPH, []), WORLD_ATLAS_OVERVIEW);
  assert.deepEqual(zoomWorldAtlas(WORLD_ATLAS_OVERVIEW, 5), WORLD_ATLAS_OVERVIEW);
  assert.deepEqual(zoomWorldAtlas(WORLD_ATLAS_OVERVIEW, NaN), WORLD_ATLAS_OVERVIEW);
  const [x, y, width, height] = zoomWorldAtlas(WORLD_ATLAS_OVERVIEW, 0.0001);
  assert.ok(x > 0 && y > 0 && width === 280 && Math.abs(width / height - 1500 / 760) < 1e-10);
});
