import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { WORLD_TIME_TRIALS, withWorldMountainSlice, compileAllWorldTimeTrials, compileWorldTimeTrial, generatePersonalWorldTimeTrial, getElapsedTimeAtDistance, getWorldTimeTrialRecords, summarizeTimeTrialSplits } from '../assets/world-time-trials.js';

const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const trials = compileAllWorldTimeTrials(graph, WORLD_TIME_TRIALS.filter(r=>!r.id.startsWith('tt-mountain-')));

test('all trials are connected, finite routes with graph-derived distance and ascent', () => {
 const legacy = trials.filter(route => !route.id.startsWith('tt-ventoux-')&&!route.id.startsWith('tt-albula-'));
  const albula = trials.filter(route => route.id.startsWith('tt-albula-'));
  const ventoux = trials.filter(route => route.id.startsWith('tt-ventoux-'));
  assert.equal(legacy.length, 49);
  assert.equal(ventoux.length, 24);
  assert.deepEqual(new Set(ventoux.map(route => route.id)), new Set(['bedoin','malaucene','sault'].flatMap(pass => ['up','down'].flatMap(direction => [`tt-ventoux-${pass}-${direction}`, ...[1,2,3].map(stage => `tt-ventoux-stage-${pass}-${direction}-${stage}`)]))));
  assert.equal(albula.length,12);
  assert.deepEqual(new Set(albula.map(route => route.id)), new Set(['surava-pass','la-punt-pass','pass-surava','pass-la-punt','surava-la-punt','la-punt-surava','surava-filisur','filisur-bergun','bergun-pass','filisur-surava','bergun-filisur','pass-bergun'].map(id => 'tt-albula-'+id)));
  assert.equal(trials.length,85);
  assert.deepEqual(Object.fromEntries(['flat', 'hilly', 'mountain'].map(category => [category, legacy.filter(route => route.category === category && !route.challengeTier && !route.id.startsWith('tt-scenic-') && !['tt-greenfell-summit','tt-stelvio-pass','tt-herriot-dales-classic'].includes(route.id)).length])), { flat: 3, hilly: 4, mountain: 1 });
  assert.equal(new Set(trials.map(route => route.id)).size, trials.length);
  for (const route of trials) {
    assert.ok(route.distanceMeters > 0);
    assert.ok(Number.isFinite(route.ascentMeters) && route.ascentMeters >= 0);
    assert.notEqual(route.finishNodeId, route.start);
    assert.equal(route.closed, false);
    assert.equal(route.legs.at(-1).toNodeId, route.finishNodeId);
    assert.equal(route.profileLegs.length, route.legs.length);
    assert.ok(route.profileLegs.every(leg => typeof leg.sampleElevation === 'function' && Number.isFinite(leg.sampleElevation(leg.lengthMeters / 2))));
    const courseGraph = withWorldMountainSlice(graph, WORLD_TIME_TRIALS.find(def => def.id === route.id));
    assert.equal(route.distanceMeters, route.legs.reduce((sum, leg) => sum + courseGraph.segments.find(segment => segment.id === leg.edgeId).lengthMeters, 0));
    const first = courseGraph.segments.find(segment => segment.id === route.legs[0].edgeId);
    const last = courseGraph.segments.find(segment => segment.id === route.legs.at(-1).edgeId);
    assert.ok(first && last);
  }
  assert.deepEqual(trials.find(route => route.id === 'tt-leuven-rolling').legs.map(leg => leg.edgeId), ['leuven-city-route']);
  assert.deepEqual(trials.find(route => route.id === 'tt-flanders-classic').legs.map(leg => leg.edgeId), ['tuesday-flanders-route']);
  assert.deepEqual(trials.find(route => route.id === 'tt-pienza-hills').legs.map(leg => leg.edgeId), ['pienza-route']);
  assert.deepEqual(trials.find(route => route.id === 'tt-borderlands-epic').legs.map(leg => leg.edgeId), ['tuesday-border-route']);
});

test('Remco Flanders-Pienza trial uses the new low gateway and both Pienza climb legs', () => {
  const trial = trials.find(route => route.id === 'tt-remco-flanders-pienza');
  assert.ok(trial);
  assert.equal(trial.finishNodeId, 'pienza-finish');
  assert.deepEqual(trial.legs.slice(-6).map(leg => leg.edgeId), [
    'tuesday-border-route', 'border-finish-to-pienza-low', 'border-pienza-common-tail', 'border-pienza-entry-south', 'pienza-close', 'pienza-route'
  ]);
  assert.ok(!trial.legs.some(leg => leg.edgeId === 'tuesday-border-to-pienza'));
  assert.ok(!trial.closed);
});

test('Remco challenges are finite 50–100 km routes with unique roads and distinct endpoints', () => {
  const challenges = trials.filter(route => route.challengeTier === 'remco');
  assert.equal(challenges.length, 4);
  assert.deepEqual(challenges.map(route => [route.id, Number(route.distanceMeters.toFixed(3)), Math.round(route.ascentMeters)]), [
    ['tt-remco-flanders-borderlands', 59893, 1114],
    ['tt-remco-coast-stelvio', 66864, 1802],
    ['tt-remco-coast-stelvio-valley', 85908.631, 1801],
    ['tt-remco-flanders-pienza', 88419.691, 1523],
  ]);
  for (const route of challenges) {
    assert.ok(route.distanceMeters >= 50000 && route.distanceMeters <= 100000, `${route.id}: ${route.distanceMeters}`);
    assert.notEqual(route.finishNodeId, route.start);
    assert.equal(new Set(route.legs.map(leg => leg.edgeId)).size, route.legs.length, `${route.id} repeats a road`);
    assert.ok(route.terrainType, `${route.id} is missing terrain metadata`);
  }
});

test('personal time trials hit the requested distance exactly and approximate the requested climb', () => {
  const route = generatePersonalWorldTimeTrial(graph, 50000, 500);
  const repeated = generatePersonalWorldTimeTrial(graph, 50000, 500);
  assert.ok(route);
  assert.equal(route.id, repeated.id);
  assert.equal(route.distanceMeters, 50000);
  assert.equal(route.personalGoals.distanceMeters, 50000);
  assert.equal(route.personalGoals.ascentMeters, 500);
  assert.ok(Math.abs(route.ascentMeters - 500) <= 25, `actual ascent: ${route.ascentMeters}`);
  assert.equal(new Set(route.legs.map(leg => leg.edgeId)).size, route.legs.length);
  assert.notEqual(route.finishNodeId, route.start);
  assert.equal(route.closed, false);
  const precedingMeters = route.legs.slice(0, -1).reduce((sum, leg) => sum + graph.segments.find(edge => edge.id === leg.edgeId).lengthMeters, 0);
  assert.equal(route.legs.at(-1).routeLengthMeters, route.distanceMeters - precedingMeters);
  assert.equal(route.profileLegs.at(-1).lengthMeters, route.legs.at(-1).routeLengthMeters);
  const runtime = createWorldRouteRuntime({ graph, startNodeId: route.start, itinerary: route.legs, finite: true });
  const finish = runtime.advance(route.distanceMeters + 100);
  assert.equal(finish.state.routeDistanceMeters, 50000);
  assert.equal(finish.state.progressMeters, 50000);
  assert.equal(finish.state.finished, true);
  assert.deepEqual(finish.events.filter(event => event.type === 'route-finished').map(event => event.progressMeters), [50000]);
});

test('personal time-trial ascent measures a reverse partial final road from its real endpoint',()=>{
  const small={nodes:[{id:'a',elevationMeters:0},{id:'b',elevationMeters:0},{id:'c',elevationMeters:100}],segments:[
    {id:'flat',from:'a',to:'b',lengthMeters:4000,kind:'connector',mapPoints:[[0,0],[4000,0]],elevationProfile:[[0,0],[4000,0]]},
    {id:'up-reverse',from:'c',to:'b',lengthMeters:3000,kind:'connector',mapPoints:[[0,0],[3000,0]],elevationProfile:[[0,100],[3000,0]]}
  ]};
  const route=generatePersonalWorldTimeTrial(small,5000,33.3);
  assert.deepEqual(route.legs.map(leg=>[leg.edgeId,leg.reverse]),[['flat',false],['up-reverse',true]]);
  assert.equal(route.legs.at(-1).routeLengthMeters,1000);
  assert.ok(Math.abs(route.ascentMeters-33.3333333333)<1e-6,`actual ascent: ${route.ascentMeters}`);
});

test('personal time-trial requests validate targets and report when the mapped network is too short', () => {
  assert.throws(() => generatePersonalWorldTimeTrial(graph, 4999, 0), /between 5 and 120 km/);
  assert.throws(() => generatePersonalWorldTimeTrial(graph, 5000, 4001), /between 0 and 4,000 m/);
  const shortGraph = {
    nodes: [{ id: 'a', elevationMeters: 0 }, { id: 'b', elevationMeters: 0 }],
    segments: [{ id: 'short-road', from: 'a', to: 'b', lengthMeters: 4000, kind: 'connector', mapPoints: [[0, 0], [1, 0]], elevationProfile: [[0, 0], [4000, 0]] }]
  };
  assert.equal(generatePersonalWorldTimeTrial(shortGraph, 5000, 0), null);
});

test('finite runtime clamps overshoot at the finish and never begins another leg', () => {
  const route = trials.find(item => item.id === 'tt-coastline-tempo');
  const ride = createWorldRouteRuntime({ graph, startNodeId: route.start, itinerary: route.legs, finite: true });
  const result = ride.advance(route.distanceMeters * 3, { cadenceRpm: 80, elapsedMs: 900000 });
  assert.equal(result.events.filter(event => event.type === 'route-finished').length, 1);
  assert.equal(result.state.finished, true);
  assert.equal(result.state.progressMeters, route.distanceMeters);
  assert.equal(result.state.remainingDistanceMeters, 0);
  assert.equal(result.state.plannedNextEdgeId, null);
  assert.equal(ride.sampleAt(route.distanceMeters * 4).segmentProgressMeters, graph.segments.find(segment => segment.id === route.legs.at(-1).edgeId).lengthMeters);
  const repeated = ride.advance(route.distanceMeters, { cadenceRpm: 80, elapsedMs: 900000 });
  assert.deepEqual(repeated.events, []);
  assert.equal(repeated.state.progressMeters, route.distanceMeters);
  assert.equal(repeated.state.segmentId, route.legs.at(-1).edgeId);
});

test('Coast Sprint finish clamps at the road endpoint and retains its record key', () => {
  const route = trials.find(item => item.id === 'tt-coast-sprint');
  const ride = createWorldRouteRuntime({ graph, startNodeId: route.start, itinerary: route.legs, finite: true });
  const finish = ride.advance(route.distanceMeters + 100, { cadenceRpm: 80, elapsedMs: 180000 });
  assert.equal(finish.state.finished, true);
  assert.equal(finish.state.progressMeters, route.distanceMeters);
  assert.equal(finish.state.remainingDistanceMeters, 0);
  assert.deepEqual(ride.sampleAt(route.distanceMeters + 100), ride.sampleAt(route.distanceMeters));

  const completed = {
    id: 'coast-sprint-finish', distanceMeters: route.distanceMeters,
    timeTrial: { routeId: route.id, status: 'finished', finishTimeSeconds: 180, distanceMeters: route.distanceMeters }
  };
  assert.equal(getWorldTimeTrialRecords([completed]).get('tt-coast-sprint').activityId, completed.id);
});

test('time-trial definitions reject duplicate IDs, repeated edges, broken paths, closed paths and zero distance', () => {
  const base = { id: 'tt-test', category: 'flat', start: 'coast-start', edges: ['coast-west'] };
  assert.throws(() => compileAllWorldTimeTrials(graph, [base, { ...base }]), /Duplicate/);
  assert.throws(() => compileWorldTimeTrial(graph, { ...base, id: '' }));
  assert.throws(() => compileWorldTimeTrial(graph, { ...base, edges: ['coast-west', 'coast-west'] }));
  assert.throws(() => compileWorldTimeTrial(graph, { ...base, edges: ['missing-road'] }), /Unknown edge/);
  const loop = WORLD_CIRCUITS.find(route => route.id === 'track-one');
  assert.throws(() => compileWorldTimeTrial(graph, { ...loop, id: 'tt-closed', category: 'flat' }), /distinct finish/);
  const zeroGraph = { nodes: [{ id: 'a', elevationMeters: 0 }, { id: 'b', elevationMeters: 0 }], segments: [{ id: 'zero', from: 'a', to: 'b', lengthMeters: 0, mapPoints: [[0, 0], [1, 0]], elevationProfile: [[0, 0], [0, 0]] }] };
  assert.throws(() => compileWorldTimeTrial(zeroGraph, { id: 'tt-zero', category: 'flat', start: 'a', edges: ['zero'] }), /positive distance/);
});

test('saved completed activities alone determine the fastest personal record per route', () => {
  const activities = [
    { id: 'slow', startedAt: '2026-01-02T00:00:00Z', distanceMeters: 9600, timeTrial: { routeId: 'tt-coastline-tempo', status: 'finished', finishTimeSeconds: 700, distanceMeters: 9600 } },
    { id: 'best', startedAt: '2026-01-03T00:00:00Z', distanceMeters: 9600, timeTrial: { routeId: 'tt-coastline-tempo', status: 'finished', finishTimeSeconds: 640, distanceMeters: 9600 } },
    { id: 'incomplete', distanceMeters: 9600, timeTrial: { routeId: 'tt-coastline-tempo', status: 'incomplete', finishTimeSeconds: 500, distanceMeters: 9600 } },
    { id: 'unsaved', saved: false, distanceMeters: 9600, timeTrial: { routeId: 'tt-coastline-tempo', status: 'finished', finishTimeSeconds: 400, distanceMeters: 9600 } },
    { id: 'short', distanceMeters: 5000, timeTrial: { routeId: 'tt-coastline-tempo', status: 'finished', finishTimeSeconds: 300, distanceMeters: 9600 } },
    { id: 'bad-time', distanceMeters: 9600, timeTrial: { routeId: 'tt-coastline-tempo', status: 'finished', finishTimeSeconds: -1, distanceMeters: 9600 } }
  ];
  const records = getWorldTimeTrialRecords(activities);
  assert.equal(records.size, 1);
  assert.equal(records.get('tt-coastline-tempo').activityId, 'best');
  assert.equal(records.get('tt-coastline-tempo').timeSeconds, 640);
  assert.equal(getWorldTimeTrialRecords(activities.slice(0, 1)).get('tt-coastline-tempo').timeSeconds, 700);
});

test('kilometre splits interpolate measured samples and stop at the finite finish', () => {
  const splits = summarizeTimeTrialSplits([
    { distanceMeters: 0, elapsed: 0 }, { distanceMeters: 1000, elapsed: 100 },
    { distanceMeters: 2000, elapsed: 205 }, { distanceMeters: 3000, elapsed: 315 }
  ], 2500, 260, 2500, true);
  assert.deepEqual(splits.completed.map(split => Math.round(split.timeSeconds)), [100, 105, 55]);
  assert.equal(splits.completed.at(-1).finish, true);
  const accountA = getWorldTimeTrialRecords([{ id: 'a', distanceMeters: 3200, timeTrial: { routeId: 'tt-coast-sprint', status: 'finished', distanceMeters: 3200, finishTimeSeconds: 500 } }]);
  const accountB = getWorldTimeTrialRecords([]);
  assert.equal(accountA.has('tt-coast-sprint'), true);
  assert.equal(accountB.has('tt-coast-sprint'), false);
});

test('record comparison interpolates the saved best effort at the same course distance', () => {
  const samples = [{ distanceMeters: 0, elapsed: 0 }, { distanceMeters: 500, elapsed: 60 }, { distanceMeters: 1500, elapsed: 190 }];
  assert.equal(getElapsedTimeAtDistance(samples, 0), 0);
  assert.equal(getElapsedTimeAtDistance(samples, 1000), 125);
  assert.equal(getElapsedTimeAtDistance(samples, 1600), null);
  assert.equal(getElapsedTimeAtDistance(samples, -1), null);
  assert.equal(getElapsedTimeAtDistance([{ distanceMeters: 400, elapsed: 72 }, { distanceMeters: 1000, elapsed: 120 }], 100), null);
  assert.equal(getElapsedTimeAtDistance([{ distanceMeters: 400, elapsed: 72 }, { distanceMeters: 1000, elapsed: 120 }], 400), 72);
  assert.equal(getElapsedTimeAtDistance([{ distanceMeters: 400, elapsed: 72 }, { distanceMeters: 1000, elapsed: 120 }], 0), null);
  const records = getWorldTimeTrialRecords([{ id: 'best', startedAt: '2026-01-03T00:00:00Z', distanceMeters: 1500, samples, timeTrial: { routeId: 'tt-test', status: 'finished', finishTimeSeconds: 190, distanceMeters: 1500 } }]);
  assert.deepEqual(records.get('tt-test').samples, samples);
});

test('ordinary World Map circuits remain closed and repeated', () => {
  const circuit = compileWorldCircuit(graph, WORLD_CIRCUITS.find(route => route.id === 'coast-short'));
  const ride = createWorldRouteRuntime({ graph, startNodeId: circuit.start, itinerary: circuit.legs });
  ride.advance(circuit.distanceMeters * 2 + 10, { cadenceRpm: 80, elapsedMs: 100000 });
  assert.equal(ride.getState().finite, false);
  assert.equal(ride.getState().circuitLeg, 0);
  assert.ok(ride.getState().progressMeters > circuit.distanceMeters * 2);
});

test('rewritten courses do not compare a PB set on another distance or discard the old activity',()=>{
  const past={id:'old-pienza',distanceMeters:27563,timeTrial:{routeId:'tt-pienza-hills',distanceMeters:27563,status:'finished',finishTimeSeconds:2710}};
  const current={id:'current',distanceMeters:16615,timeTrial:{routeId:'tt-pienza-hills',distanceMeters:16615,status:'finished',finishTimeSeconds:2850}};
  const course={id:'tt-pienza-hills',distanceMeters:16615};
  assert.equal(getWorldTimeTrialRecords([past],course).size,0);
  assert.equal(getWorldTimeTrialRecords([past,current],course).get(course.id).activityId,'current');
  assert.equal(getWorldTimeTrialRecords([past]).get(course.id).activityId,'old-pienza');
});
