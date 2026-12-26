import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS, isWorldRoadCircuit, resolveWorldRaceConfig } from '../assets/world-circuits.js';

const circuitById = new Map(WORLD_CIRCUITS.map(circuit => [circuit.id, circuit]));

test('race route picker keeps closed road circuits including the windy road', () => {
  const eligible = WORLD_CIRCUITS.filter(circuit => isWorldRoadCircuit(WORLD_MAP_GRAPH, circuit)).map(circuit => circuit.id);
  assert.deepEqual(eligible, [
    'mountain-of-death','mountain-of-death-reverse',
    'alpine-valley','alpine-valley-reverse','greenfell-alpine-valley','greenfell-alpine-valley-reverse',
    'leckhampton','leckhampton-reverse','alpine-valley-leckhampton','alpine-valley-leckhampton-reverse',
    'track-one', 'coast-short', 'coast-long', 'windy-ride', 'coast-greenfell', 'windy-greenfell',
    'greenfell', 'bay-hills', 'stelvio', 'stelvio-two', 'stelvio-three', 'all-climbs', 'stelvio-pienza-xl', 'leuven-city',
    'tuesday-group-ride-flanders', 'tuesday-group-ride-border', 'pienza', 'pienza-reverse', 'lowlands-duo',
    'borderlands-pienza-duo', 'four-gpx-grand-tour', 'coast-gpx-grand-tour', 'total-all',
    'scenic-greenfell-leckhampton','scenic-greenfell-leckhampton-return',
    'scenic-flanders-border','scenic-flanders-border-return','scenic-leuven-border','scenic-leuven-border-return',
    'scenic-bay-pienza','scenic-bay-pienza-return','scenic-border-pienza-alternate','scenic-border-pienza-alternate-return',
    'scenic-border-pienza-alternate-v2','scenic-border-pienza-alternate-v2-return'
  ]);
});

test('the complete circuit is checked so any trail or sand leg excludes it', () => {
  for (const id of ['pine-mtb', 'sahara', 'sahara-coast', 'forest-mountains', 'ultimate']) {
    assert.equal(isWorldRoadCircuit(WORLD_MAP_GRAPH, circuitById.get(id)), false, id);
  }
});

test('saved race setup restores after reload and URL settings override saved values', () => {
  const localStorage = new Map();
  localStorage.set('vride-world-map-setup', JSON.stringify({
    routeId: 'windy-ride', race: { enabled: true, difficulty: 'above' }
  }));
  const reloadedSetup = JSON.parse(localStorage.get('vride-world-map-setup'));
  const circuit = circuitById.get(reloadedSetup.routeId);

  assert.deepEqual(resolveWorldRaceConfig({ graph: WORLD_MAP_GRAPH, circuit, storedRace: reloadedSetup.race }), {
    enabled: true, difficulty: 'above'
  });
  assert.deepEqual(resolveWorldRaceConfig({
    graph: WORLD_MAP_GRAPH, circuit, storedRace: reloadedSetup.race,
    params: new URLSearchParams('race=0&raceDifficulty=below')
  }), { enabled: false, difficulty: 'below' });
});

test('ordinary rides and ineligible circuits never activate race mode', () => {
  const storedRace = { enabled: true, difficulty: 'around' };
  assert.deepEqual(resolveWorldRaceConfig({ graph: WORLD_MAP_GRAPH, circuit: null, storedRace }), {
    enabled: false, difficulty: 'around'
  });
  assert.deepEqual(resolveWorldRaceConfig({ graph: WORLD_MAP_GRAPH, circuit: circuitById.get('forest-mountains'), storedRace }), {
    enabled: false, difficulty: 'around'
  });
});
