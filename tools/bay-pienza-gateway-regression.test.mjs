import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry, routePolylineLength } from '../assets/world-route-geometry.js';
import { createPolylineSampler } from '../assets/world-scenery.js';
import { measureConnectorStraightness } from '../assets/world-connector-curves.js';

function armsAt(graph, junctionId, distanceM) {
  return graph.segments.flatMap(segment => {
    const sample = createPolylineSampler(segment.mapPoints);
    const ratio = distanceM / routePolylineLength(segment.mapPoints);
    return [
      ...(segment.from === junctionId ? [{ id: segment.id, xy: sample(ratio) }] : []),
      ...(segment.to === junctionId ? [{ id: segment.id, xy: sample(1 - ratio) }] : [])
    ];
  });
}

function minArmGap(arms) {
  let best = { gap: Infinity, a: null, b: null };
  for (let i = 0; i < arms.length; i++) for (let j = i + 1; j < arms.length; j++) {
    const gap = Math.hypot(arms[i].xy[0] - arms[j].xy[0], arms[i].xy[1] - arms[j].xy[1]);
    if (gap < best.gap) best = { gap, a: arms[i].id, b: arms[j].id };
  }
  return best;
}

test('Bay high Pienza gateway fans clear and does not veto coast-to-track bend design', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const bayGap = minArmGap(armsAt(graph, 'bay-junction', 17));
  assert.ok(bayGap.gap > 7.6, `${bayGap.a} / ${bayGap.b} at Bay: ${bayGap.gap.toFixed(2)}m`);

  const coastTrack = graph.segments.find(segment => segment.id === 'coast-to-track');
  const straight = measureConnectorStraightness(coastTrack.mapPoints);
  assert.ok(straight.length < 310, `coast-to-track straight run ${straight.length.toFixed(2)}m`);

  const gateway = graph.segments.find(segment => segment.id === 'bay-to-pienza-high');
  const source = WORLD_MAP_GRAPH.segments.find(segment => segment.id === gateway.id);
  const from = graph.nodes.find(node => node.id === gateway.from);
  const to = graph.nodes.find(node => node.id === gateway.to);
  assert.equal(gateway.lengthMeters, source.lengthMeters);
  assert.deepEqual(gateway.elevationProfile, source.elevationProfile);
  assert.deepEqual(gateway.mapPoints[0], [from.x, from.y]);
  assert.deepEqual(gateway.mapPoints.at(-1), [to.x, to.y]);
});
