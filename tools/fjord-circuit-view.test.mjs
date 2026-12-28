import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFjordCircuitView } from '../assets/fjord-circuit-view.mjs';
import { WORLD_MAP_GRAPH, selectWorldExpeditionGraph } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';

test('the published Fjord URL scopes only its rendered roads', () => {
  const params = new URLSearchParams('course=world&start=fjord-frost-fork&direction=forward&route=fjord-frost&race=0&raceDifficulty=below');
  const view = createFjordCircuitView(true, params);
  assert.equal(view.active, true);
  for (const id of ['fjord-frost', 'fjord-frost-access', 'greenfell-climb', 'greenfell-descent']) {
    assert.equal(view.includesRoad(id), true, id);
  }
  assert.equal(view.includesRoad('coast-west'), false);
  const graph = selectWorldExpeditionGraph(WORLD_MAP_GRAPH, new Set(['fjord-frost']));
  const definition = WORLD_CIRCUITS.find(route => route.id === 'fjord-frost');
  const circuit = compileWorldCircuit(graph, definition);
  const runtime = createWorldRouteRuntime({ graph, startNodeId: circuit.start, itinerary: circuit.legs });
  for (const leg of circuit.legs) {
    assert.ok(view.includesRoad(leg.edgeId), leg.edgeId);
    runtime.advance(runtime.getState().segmentLengthMeters);
  }
  assert.equal(runtime.getState().segmentId, circuit.legs[0].edgeId);
});

test('free rides, combined routes, trials and other courses keep all roads', () => {
  for (const [world, query] of [
    [true, 'course=world&start=fjord-frost-fork'],
    [true, 'course=world&route=fjord-frost-link'],
    [true, 'course=world&route=fjord-frost&trial=example'],
    [true, 'course=world&route=coast-short'],
    [false, 'route=fjord-frost']
  ]) {
    const view = createFjordCircuitView(world, new URLSearchParams(query));
    assert.equal(view.active, false, query);
    assert.equal(view.includesRoad('coast-west'), true, query);
  }
});

test('the ride and offline shell use the same view module', async () => {
  const [ride, shell] = await Promise.all(['../ride.html', '../sw.js'].map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  assert.ok(ride.includes('./assets/fjord-circuit-view.mjs?v=1'));
  assert.ok(shell.includes('/assets/fjord-circuit-view.mjs?v=1'));
});
