import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createElevationProfileSampler, createWorldRouteRuntime } from '../assets/world-route-runtime.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';

function chainGraph() {
  return {
    nodes: [{ id: 'west', x: 0, y: 0 }, { id: 'east', x: 10, y: 0 }],
    segments: [{ id: 'coast', from: 'west', to: 'east', lengthMeters: 100, mapPoints: [[0, 0], [10, 0]], elevationProfile: [[0, 0], [100, 50]] }],
    junctions: []
  };
}

function forkGraph(lengthMeters = 100) {
  return {
    junctionControl: { defaultSide: 'left', cadencePauseSide: 'right', announceDistanceMeters: 120, decisionStripMeters: 24, pauseBelowRpm: 3, pauseDurationMs: 900 },
    nodes: [
      { id: 'start', x: 0, y: 0 }, { id: 'split', x: 10, y: 0 },
      { id: 'left-end', x: 20, y: -5 }, { id: 'right-end', x: 20, y: 5 }
    ],
    segments: [
      { id: 'approach', from: 'start', to: 'split', lengthMeters, mapPoints: [[0, 0], [10, 0]], elevationProfile: [[0, 0], [lengthMeters, 0]] },
      { id: 'left-road', from: 'split', to: 'left-end', lengthMeters: 10, mapPoints: [[10, 0], [20, -5]], elevationProfile: [[0, 0], [10, 0]] },
      { id: 'right-road', from: 'split', to: 'right-end', lengthMeters: 10, mapPoints: [[10, 0], [20, 5]], elevationProfile: [[0, 0], [10, 0]] }
    ],
    junctions: [{ id: 'split', name: 'Split', branches: [
      { edge: 'left-road', side: 'left', default: true },
      { edge: 'right-road', side: 'right' }
    ] }]
  };
}

test('samples a forward segment and interpolates its 3D position', () => {
  const runtime = createWorldRouteRuntime({ graph: chainGraph(), startNodeId: 'west' });
  assert.deepEqual(runtime.sampleAt(0), { x: 0, y: 0, z: 0, segmentId: 'coast', segmentProgressMeters: 0, elevationMeters: 0 });
  assert.deepEqual(runtime.sampleAt(50), { x: 5, y: 25, z: 0, segmentId: 'coast', segmentProgressMeters: 50, elevationMeters: 25 });
  assert.deepEqual(runtime.sampleAt(100), { x: 10, y: 50, z: 0, segmentId: 'coast', segmentProgressMeters: 100, elevationMeters: 50 });
});

test('smooths profile grade changes without overshooting the supplied heights', () => {
  const sample = createElevationProfileSampler([[0, 0], [100, 0], [200, 20], [300, 20]]);
  const leftGrade = (sample(100) - sample(99.9)) / 0.1;
  const rightGrade = (sample(100.1) - sample(100)) / 0.1;
  assert.ok(Math.abs(leftGrade - rightGrade) < 0.1);
  const heights = Array.from({ length: 301 }, (_, distance) => sample(distance));
  assert.ok(Math.min(...heights) >= 0);
  assert.ok(Math.max(...heights) <= 20);
  assert.equal(sample(100), 0);
  assert.equal(sample(200), 20);
});

test('traverses an edge from its other endpoint in reverse', () => {
  const runtime = createWorldRouteRuntime({ graph: chainGraph(), startNodeId: 'east', direction: 'reverse' });
  assert.deepEqual(runtime.sampleAt(0), { x: 10, y: 50, z: 0, segmentId: 'coast', segmentProgressMeters: 0, elevationMeters: 50 });
  assert.deepEqual(runtime.sampleAt(50), { x: 5, y: 25, z: 0, segmentId: 'coast', segmentProgressMeters: 50, elevationMeters: 25 });
  assert.deepEqual(runtime.advance(100).state.position, { x: 0, y: 0, z: 0, segmentId: 'coast', segmentProgressMeters: 0, elevationMeters: 0 });
});

test('finite itineraries can stop at an exact distance partway along the final road', () => {
  const graph = chainGraph();
  const ride = createWorldRouteRuntime({
    graph, startNodeId: 'west', finite: true,
    itinerary: [{ edgeId: 'coast', fromNodeId: 'west', toNodeId: 'east', routeLengthMeters: 40 }]
  });
  assert.equal(ride.getState().routeDistanceMeters, 40);
  assert.equal(ride.sampleAt(40).x, 4);
  const finished = ride.advance(75);
  assert.equal(finished.state.progressMeters, 40);
  assert.equal(finished.state.position.x, 4);
  assert.equal(finished.state.finished, true);
  assert.deepEqual(finished.events.filter(event => event.type === 'route-finished').map(event => event.progressMeters), [40]);
  assert.equal(finished.state.junction, null);
  assert.deepEqual(ride.advance(20).events, []);
});

test('turns around mid-road, retraces to the previous junction, then follows reverse branches', () => {
  const runtime = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'hill-gate' });
  runtime.advance(1800);
  const before = runtime.getState().position;
  const turned = runtime.turnAround();
  assert.equal(turned.direction, 'reverse');
  assert.deepEqual([turned.position.x, turned.position.y, turned.position.z], [before.x, before.y, before.z]);
  assert.equal(runtime.getState().segmentId.startsWith('turnaround-'), true);
  const backtrackLength = runtime.getState().segmentLengthMeters;
  const atHillGate = runtime.advance(backtrackLength);
  assert.equal(atHillGate.state.position.elevationMeters, 100);
  assert.equal(atHillGate.state.segmentId, 'stelvio-gate-to-hill');
  assert.equal(atHillGate.state.direction, 'reverse');
});

test('takes the default left branch at a junction', () => {
  const runtime = createWorldRouteRuntime({ graph: forkGraph(), startNodeId: 'start' });
  const result = runtime.advance(100, { cadenceRpm: 80, elapsedMs: 10000 });
  assert.equal(result.events.find(event => event.type === 'junction-choice')?.segmentId, 'left-road');
  assert.equal(result.events.find(event => event.type === 'junction-choice')?.side, 'left');
  assert.equal(result.state.segmentId, 'left-road');
});

test('announces within the strip and diverts right after a cadence pause', () => {
  const runtime = createWorldRouteRuntime({ graph: forkGraph(), startNodeId: 'start' });
  const approaching = runtime.advance(76, { cadenceRpm: 80, elapsedMs: 7600 });
  assert.equal(approaching.events.some(event => event.type === 'junction-approaching'), true);
  runtime.advance(0, { cadenceRpm: 0, elapsedMs: 450 });
  runtime.advance(0, { cadenceRpm: 0, elapsedMs: 500 });
  const result = runtime.advance(24, { cadenceRpm: 0, elapsedMs: 2400 });
  const choice = result.events.find(event => event.type === 'junction-choice');
  assert.equal(choice?.segmentId, 'right-road');
  assert.equal(choice?.side, 'right');
  assert.equal(choice?.diverted, true);
  assert.equal(result.state.segmentId, 'right-road');
});

test('accepts a remote branch only for the announced junction and offered direction', () => {
  const runtime = createWorldRouteRuntime({ graph: forkGraph(), startNodeId: 'start' });
  const junction = runtime.getState().junction;
  assert.deepEqual(junction.choices.map(choice => choice.direction), ['left', 'right']);
  assert.equal(runtime.selectNextBranch('right', 'another-split'), false);
  assert.equal(runtime.selectNextBranch('straight', junction.id), false);
  assert.equal(runtime.selectNextBranch('right', junction.id).edgeId, 'right-road');
  const result = runtime.advance(100, { cadenceRpm: 80, elapsedMs: 10000 });
  assert.equal(result.events.find(event => event.type === 'junction-choice')?.segmentId, 'right-road');
});

test('keeps 3D endpoints continuous when a junction edge changes', () => {
  const runtime = createWorldRouteRuntime({ graph: forkGraph(), startNodeId: 'start' });
  const before = runtime.sampleAt(100);
  runtime.advance(100);
  const after = runtime.sampleAt(100);
  assert.deepEqual([after.x, after.y, after.z], [before.x, before.y, before.z]);
  assert.deepEqual(runtime.getState().position, { x: 10, y: 0, z: 0, segmentId: 'left-road', segmentProgressMeters: 0, elevationMeters: 0 });
});

test('continues indefinitely around a declared loop and preserves cumulative progress', () => {
  const graph = {
    nodes: [{ id: 'oval', x: 3, y: 4 }],
    segments: [{ id: 'loop', from: 'oval', to: 'oval', lengthMeters: 100, mapPoints: [[3, 4], [13, 4], [3, 4]], elevationProfile: [[0, 2], [100, 2]] }],
    junctions: [{ id: 'oval', branches: [{ edge: 'loop', side: 'left', default: true }] }]
  };
  const runtime = createWorldRouteRuntime({ graph, startNodeId: 'oval' });
  const result = runtime.advance(250, { cadenceRpm: 60, elapsedMs: 25000 });
  assert.equal(result.state.progressMeters, 250);
  assert.equal(result.state.segmentId, 'loop');
  assert.equal(result.state.segmentProgressMeters, 50);
  assert.deepEqual(result.state.position, runtime.sampleAt(250));
  assert.deepEqual(runtime.sampleAt(100), { x: 3, y: 2, z: 4, segmentId: 'loop', segmentProgressMeters: 0, elevationMeters: 2 });
});

test('reports disconnected starts and segment references explicitly', () => {
  const disconnected = { nodes: [{ id: 'lonely', x: 0, y: 0 }], segments: [], junctions: [] };
  assert.throws(() => createWorldRouteRuntime({ graph: disconnected, startNodeId: 'lonely' }), /disconnected from every segment/);
  assert.throws(() => createWorldRouteRuntime({ graph: chainGraph(), startNodeId: 'missing' }), /not in the graph/);
});

test('world atlas graph edges meet at mapped junctions and offer reverse branch choices', () => {
  const edgeIds = new Set(WORLD_MAP_GRAPH.segments.map(segment => segment.id));
  for (const junction of WORLD_MAP_GRAPH.junctions) {
    for (const branch of [...(junction.branches || []), ...(junction.reverseBranches || [])]) {
      assert.equal(edgeIds.has(branch.edge), true, `${junction.id} points to missing ${branch.edge}`);
    }
  }
  const returning = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'coast-start', direction: 'reverse' });
  assert.equal(returning.getState().direction, 'reverse');
  assert.equal(returning.getState().segmentId, 'bay-to-coast-start');
  const junction = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'bay-junction', direction: 'reverse' });
  assert.equal(junction.getState().segmentId, 'coast-west');
});

test('coast start split selects the coastal road by default and keeps both approaches connected', () => {
  const junction = WORLD_MAP_GRAPH.junctions.find(item => item.id === 'coast-start');
  assert.ok(junction);
  assert.deepEqual(junction.branches.map(branch => branch.edge), ['coast-west', 'bay-to-coast-start']);
  const runtime = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'coast-start' });
  assert.equal(runtime.getState().segmentId, 'coast-west');
  const returnRuntime = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'coast-start', direction: 'reverse' });
  assert.equal(returnRuntime.getState().segmentId, 'bay-to-coast-start');
});

test('Pine Hollow can start on its 15 km MTB loop and return to the same split', () => {
  const trailhead = WORLD_MAP_GRAPH.nodes.find(node => node.id === 'pine-trailhead');
  const forward = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'pine-trailhead' });
  assert.equal(forward.getState().segmentId, 'pine-hollow-mtb');
  assert.equal(forward.getState().segmentLengthMeters, 15000);
  const lap = forward.advance(15000, { cadenceRpm: 80, elapsedMs: 1500000 });
  const exit = lap.events.find(event => event.type === 'junction-choice');
  assert.equal(exit?.junctionId, 'pine-trailhead');
  assert.equal(exit?.segmentId, 'pine-trailhead-to-hill');
  assert.equal(exit?.side, 'left');
  assert.deepEqual([lap.state.position.x, lap.state.position.z], [trailhead.x, trailhead.y]);

  const reverse = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'pine-trailhead', direction: 'reverse' });
  assert.equal(reverse.getState().segmentId, 'pine-hollow-mtb');
  const reverseLap = reverse.advance(15000, { cadenceRpm: 80, elapsedMs: 1500000 });
  assert.equal(reverseLap.events.find(event => event.type === 'junction-choice')?.segmentId, 'east-bay-to-pine-trailhead');
  assert.deepEqual([reverseLap.state.position.x, reverseLap.state.position.z], [trailhead.x, trailhead.y]);
});

test('cadence pause at Pine Hollow from East Bay or after a lap selects the right MTB branch', () => {
  const fromBay = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'east-bay' });
  assert.equal(fromBay.getState().segmentId, 'east-bay-to-pine-trailhead');
  fromBay.advance(2500 - 24, { cadenceRpm: 80, elapsedMs: 247600 });
  fromBay.advance(0, { cadenceRpm: 0, elapsedMs: 900 });
  const enteredLoop = fromBay.advance(24, { cadenceRpm: 0, elapsedMs: 2400 });
  assert.equal(enteredLoop.events.find(event => event.type === 'junction-choice')?.segmentId, 'pine-hollow-mtb');
  assert.equal(enteredLoop.state.segmentId, 'pine-hollow-mtb');

  const repeat = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'pine-trailhead' });
  repeat.advance(15000 - 24, { cadenceRpm: 80, elapsedMs: 1497600 });
  repeat.advance(0, { cadenceRpm: 0, elapsedMs: 900 });
  const nextLap = repeat.advance(24, { cadenceRpm: 0, elapsedMs: 2400 });
  const choice = nextLap.events.find(event => event.type === 'junction-choice');
  assert.equal(choice?.junctionId, 'pine-trailhead');
  assert.equal(choice?.segmentId, 'pine-hollow-mtb');
  assert.equal(choice?.side, 'right');
  assert.deepEqual([nextLap.state.position.x, nextLap.state.position.z], [770, 290]);
});

test('Greenfell climb reaches its mapped 415 m summit and continues onto the descent', () => {
  const climb = createWorldRouteRuntime({ graph: WORLD_MAP_GRAPH, startNodeId: 'hill-gate' });
  assert.equal(climb.getState().segmentId, 'greenfell-climb');
  assert.equal(climb.sampleAt(6800).elevationMeters, 415);
  const summit = climb.advance(6800);
  assert.equal(summit.state.segmentId, 'greenfell-descent');
  assert.equal(summit.state.position.elevationMeters, 415);
});

test('Sahara retains its rendered surface and resistance type after repeated free-ride U-turns', () => {
  const segments = [
    { id: 'plain', kind: 'road', from: 'a', to: 'b', lengthMeters: 100, mapPoints: [[0,0],[100,0]], elevationProfile: [[0,0],[100,0]] },
    { id: 'dune', kind: 'sand', from: 'b', to: 'c', lengthMeters: 100, mapPoints: [[100,0],[200,0]], elevationProfile: [[0,0],[100,0]] }
  ];
  const graph = { nodes:[{id:'a',x:0,y:0},{id:'b',x:100,y:0},{id:'c',x:200,y:0}], segments, junctions:[] };
  const rider = createWorldRouteRuntime({ graph, startNodeId:'a' });
  assert.equal(rider.getState().position.surfaceKind,'road');
  assert.equal(rider.sampleAt(125).surfaceKind,'sand');
  rider.advance(170);
  assert.equal(rider.getState().position.surfaceKind,'sand');
  const first = rider.turnAround().position;
  assert.match(first.segmentId,/^turnaround-/);
  assert.equal(first.surfaceKind,'sand');
  rider.advance(11);
  const second = rider.turnAround().position;
  assert.match(second.segmentId,/^turnaround-/);
  assert.notEqual(first.segmentId,second.segmentId);
  assert.equal(second.surfaceKind,'sand');
  const coast = createWorldRouteRuntime({graph,startNodeId:'a'});
  coast.advance(35);
  assert.equal(coast.turnAround().position.surfaceKind,'road');
});

test('Sahara optics, trainer rolling resistance and simulated resistance use the pose surface', () => {
  const ride = readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(ride,/const isWorldSand = pose => pose\?\.surfaceKind === 'sand';/);
  assert.match(ride,/opticalRideY=p=>worldRenderedGround && isWorldSand\(p\) \? worldRenderedGround/);
  const sendGrade = ride.slice(ride.indexOf('async function sendGrade()'),ride.indexOf('async function sendGrade()')+1100);
  assert.match(sendGrade,/WORLD_ROUTE \? worldSurfaceForPose\(worldRouteRuntime\.getState\(\)\.position\) : SURFACES\[0\]/);
  assert.match(ride,/const worldSurfaceForPose = pose => pose\?\.surfaceKind==='cobbles'\?SURFACES\[3\]:isWorldSand\(pose\)\?SURFACES\[10\]:isWorldGravel\(pose\)\?SURFACES\[7\]:SURFACES\[0\]/);
  assert.match(ride,/const rollingCrr = WORLD_ROUTE \? worldSurfaceForPose\(worldRouteRuntime\.getState\(\)\.position\)\.crr : SURFACES\[0\]\.crr/);
});
