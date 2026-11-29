import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry, routePolylineLength } from '../assets/world-route-geometry.js';
import { WORLD_CIRCUITS } from '../assets/world-circuits.js';

test('mountain circuits use the Stelvio descent and valley road without immediate reversals', () => {
  for (const id of ['stelvio', 'stelvio-three', 'all-climbs', 'ultimate']) {
    const route = WORLD_CIRCUITS.find(item => item.id === id);
    assert.ok(route.edges.includes('stelvio-ridge-continuation'), id);
    assert.ok(route.edges.includes('stelvio-valley-return'), id);
    for (let i = 0; i < route.edges.length; i++) {
      const a = route.edges[i], b = route.edges[(i + 1) % route.edges.length];
      assert.notEqual(a.replace(/^-/, ''), b.replace(/^-/, ''), `${id} reverses at ${a}`);
    }
  }
});

test('valley road connects the recorded descent to the ring road at realistic scale', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const descent = graph.segments.find(edge => edge.id === 'stelvio-ridge-continuation');
  const valley = graph.segments.find(edge => edge.id === 'stelvio-valley-return');
  const junction = graph.nodes.find(node => node.id === 'track-alpine-junction');
  assert.deepEqual(valley.mapPoints[0], descent.mapPoints.at(-1));
  assert.deepEqual(valley.mapPoints.at(-1), [junction.x, junction.y]);
  assert.ok(Math.abs(routePolylineLength(valley.mapPoints) / valley.lengthMeters - 1) < .03);
  assert.ok(valley.elevationProfile.at(-1)[1] < valley.elevationProfile[0][1]);
});
