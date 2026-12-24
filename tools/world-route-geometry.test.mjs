import {fanTangent} from '../assets/world-junctions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldRouteGeometry, createWorldRouteStartApproach, routePolylineLength } from '../assets/world-route-geometry.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_GPX_ROUTES } from '../assets/world-gpx-route-data.js';
import { STELVIO_ROUTE_DATA } from '../assets/stelvio-route-data.js';
import { createElevationProfileSampler, createWorldRouteRuntime } from '../assets/world-route-runtime.js';

function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }

function intersection(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const denominator = cross(r, s);
  if (Math.abs(denominator) < 1e-7) return null;
  const offset = [c[0] - a[0], c[1] - a[1]];
  const t = cross(offset, s) / denominator, u = cross(offset, r) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { point: [a[0] + r[0] * t, a[1] + r[1] * t], t, u } : null;
}

function unannouncedCrossings(graph) {
  const cellSize = 64, pieces = [], buckets = new Map(), sharedPoints = new Map();
  const elevationSamplers = new Map(graph.segments.map(route => [route.id,
    route.elevationProfile?.length
      ? createElevationProfileSampler(route.elevationProfile)
      : () => Number(route.profileBaseMeters) || 0
  ]));
  for (let routeIndex = 0; routeIndex < graph.segments.length; routeIndex++) {
    const route = graph.segments[routeIndex];
    for (let otherIndex = routeIndex + 1; otherIndex < graph.segments.length; otherIndex++) {
      const other = graph.segments[otherIndex];
      const common = [route.from, route.to].filter(id => id === other.from || id === other.to);
      sharedPoints.set(`${routeIndex}:${otherIndex}`, common.map(id => graph.nodes.find(node => node.id === id)));
    }
    const routeLength = routePolylineLength(route.mapPoints);
    let cumulativeMeters = 0;
    for (let index = 1; index < route.mapPoints.length; index++) {
      const a = route.mapPoints[index - 1], b = route.mapPoints[index];
      const pieceLength = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const routeScale = route.lengthMeters / Math.max(1e-6, routeLength);
      const piece = {
        id: pieces.length, routeIndex, route, a, b,
        startProgressMeters: cumulativeMeters * routeScale,
        progressLengthMeters: pieceLength * routeScale
      };
      pieces.push(piece);
      const minX = Math.floor(Math.min(piece.a[0], piece.b[0]) / cellSize), maxX = Math.floor(Math.max(piece.a[0], piece.b[0]) / cellSize);
      const minY = Math.floor(Math.min(piece.a[1], piece.b[1]) / cellSize), maxY = Math.floor(Math.max(piece.a[1], piece.b[1]) / cellSize);
      for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
        const key = `${x},${y}`, bucket = buckets.get(key) || [];
        bucket.push(piece); buckets.set(key, bucket);
      }
      cumulativeMeters += pieceLength;
    }
  }
  const crossings = [], checked = new Set();
  for (const bucket of buckets.values()) for (let i = 0; i < bucket.length; i++) for (let j = i + 1; j < bucket.length; j++) {
    const first = bucket[i], second = bucket[j];
    if (first.routeIndex === second.routeIndex) continue;
    const low = Math.min(first.id, second.id), high = Math.max(first.id, second.id), pairKey = `${low}:${high}`;
    if (checked.has(pairKey)) continue;
    checked.add(pairKey);
    const firstIndex = Math.min(first.routeIndex, second.routeIndex), secondIndex = Math.max(first.routeIndex, second.routeIndex);
    const hit = intersection(first.a, first.b, second.a, second.b);
    if (!hit || (sharedPoints.get(`${firstIndex}:${secondIndex}`) || []).some(node => Math.hypot(hit.point[0] - node.x, hit.point[1] - node.y) <= 35)) continue;
    const firstElevation = elevationSamplers.get(first.route.id)(first.startProgressMeters + first.progressLengthMeters * hit.t);
    const secondElevation = elevationSamplers.get(second.route.id)(second.startProgressMeters + second.progressLengthMeters * hit.u);
    if (Math.abs(firstElevation - secondElevation) > 6) continue;
    crossings.push(`${first.route.id} × ${second.route.id} @ ${hit.point.map(Math.round)}`);
  }
  return [...new Set(crossings)];
}

function maximumHeadingStepDegrees(points) {
  let maximum = 0;
  for (let i = 2; i < points.length; i++) {
    const a = [points[i - 1][0] - points[i - 2][0], points[i - 1][1] - points[i - 2][1]];
    const b = [points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]];
    const lengths = Math.hypot(...a) * Math.hypot(...b);
    if (lengths < 1e-5) continue;
    maximum = Math.max(maximum, Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / lengths))) * 180 / Math.PI);
  }
  return maximum;
}

function terminalTangent(points, atStart) {
  const a = atStart ? points[0] : points.at(-2), b = atStart ? points[1] : points.at(-1);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
}

function vectorAngleDegrees(a, b) {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]));
  return Math.acos(dot) * 180 / Math.PI;
}

function advanceAtSpeed(runtime, distanceMeters, cadenceRpm, speedKmh = 54) {
  const speedMps = speedKmh / 3.6, maxStepMeters = speedMps * 0.05;
  const events = [];
  let remainingMeters = distanceMeters;
  while (remainingMeters > 1e-8) {
    const stepMeters = Math.min(maxStepMeters, remainingMeters);
    const result = runtime.advance(stepMeters, {
      cadenceRpm,
      elapsedMs: stepMeters / speedMps * 1000
    });
    events.push(...result.events);
    remainingMeters -= stepMeters;
  }
  return events;
}

test('centripetal road curves preserve junction endpoints and stay smooth at sampled resolution', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  for (const segment of graph.segments) {
    const from = graph.nodes.find(node => node.id === segment.from), to = graph.nodes.find(node => node.id === segment.to);
    assert.deepEqual(segment.mapPoints[0], [from.x, from.y], `${segment.id} start`);
    assert.deepEqual(segment.mapPoints.at(-1), [to.x, to.y], `${segment.id} end`);
    // Recorded GPX roads retain genuine city turns and the Pienza switchback;
    // generated roads still use the tighter curve limit.
    // Mountain of Death is recorded source at 1.5 m sampling; native hairpins peak 15.90 degrees, not an authored kink.
    const maxStep = /^mountain-death-native-(ascent|descent)$/.test(segment.id)?16:segment.id==='leckhampton-native-a-b'?26:segment.kind === 'trail' ? 15
      : segment.id === 'pienza-route' ? 85
        : segment.kind === 'gpx-route' ? 25 : 12;
    assert.ok(maximumHeadingStepDegrees(segment.mapPoints) <= maxStep, `${segment.id} has an angular bend`);
  }
});

test('Stelvio GPX keeps its HC climb, removes the recorded teleport and rides both ways near Hill Gate', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const climb = graph.segments.find(segment => segment.id === 'stelvio-ai-climb');
  const continuation = graph.segments.find(segment => segment.id === 'stelvio-ridge-continuation');
  const gate = graph.nodes.find(node => node.id === 'stelvio-gate');
  const hillGate = graph.nodes.find(node => node.id === 'hill-gate');
  const pass = graph.nodes.find(node => node.id === 'stelvio-pass');

  assert.equal(STELVIO_ROUTE_DATA.discardedTeleportHops.length, 1);
  assert.equal(STELVIO_ROUTE_DATA.discardedTeleportHops[0].elapsedSeconds, 1);
  assert.ok(STELVIO_ROUTE_DATA.discardedTeleportHops[0].distanceMeters > 1800);
  assert.equal(climb.lengthMeters, 13920);
  assert.equal(continuation.lengthMeters, 5449);
  assert.equal(climb.climb.category, 'HC');
  assert.equal(climb.climb.summitMeters, climb.lengthMeters);
  assert.equal(climb.elevationProfile[0][1], STELVIO_ROUTE_DATA.virtualStartElevationMeters);
  assert.equal(climb.elevationProfile.at(-1)[1], STELVIO_ROUTE_DATA.virtualPassElevationMeters);
  assert.equal(continuation.elevationProfile.at(-1)[1], STELVIO_ROUTE_DATA.virtualEndElevationMeters);
  assert.ok(Math.hypot(gate.x - hillGate.x, gate.y - hillGate.y) < 3000, 'Stelvio starts near Hill Gate');
  assert.equal(graph.segments.find(segment => segment.id === 'greenfell-climb').from, 'hill-gate');

  const forward = createWorldRouteRuntime({ graph, startNodeId: 'stelvio-gate', direction: 'forward' }).getState();
  assert.equal(forward.segmentId, 'stelvio-ai-climb');
  assert.equal(forward.toNodeId, 'stelvio-pass');
  const reverse = createWorldRouteRuntime({ graph, startNodeId: 'stelvio-pass', direction: 'reverse' }).getState();
  assert.equal(reverse.segmentId, 'stelvio-ai-climb');
  assert.equal(reverse.fromNodeId, 'stelvio-pass');
  assert.equal(reverse.toNodeId, 'stelvio-gate');
  const forwardOverPass = createWorldRouteRuntime({ graph, startNodeId: 'stelvio-pass', direction: 'forward' }).getState();
  assert.equal(forwardOverPass.segmentId, 'stelvio-ridge-continuation');
  assert.equal(pass.elevationMeters, STELVIO_ROUTE_DATA.virtualPassElevationMeters);
  const valleyReverse = createWorldRouteRuntime({ graph, startNodeId: 'stelvio-ridge-end', direction: 'reverse' }).getState();
  assert.equal(valleyReverse.segmentId, 'stelvio-ridge-continuation');
  assert.equal(valleyReverse.fromNodeId, 'stelvio-ridge-end');
  assert.equal(valleyReverse.toNodeId, 'stelvio-pass');
});

test('recorded source contains overlapping climb and descent with different heights', () => {
  const climb = STELVIO_ROUTE_DATA.rideGeometry.climbRidePoints;
  const descentOffset = climb.at(-1);
  const descent = STELVIO_ROUTE_DATA.rideGeometry.ridgeRidePoints.map(([x, y]) => [x + descentOffset[0], y + descentOffset[1]]);
  const spacing = STELVIO_ROUTE_DATA.rideGeometry.spacingMeters;
  const climbElevation = createElevationProfileSampler(STELVIO_ROUTE_DATA.climbElevationProfile);
  const descentElevation = createElevationProfileSampler(STELVIO_ROUTE_DATA.ridgeElevationProfile);
  const differences = [];
  for (let climbIndex = 1; climbIndex < climb.length; climbIndex++) {
    for (let descentIndex = 1; descentIndex < descent.length; descentIndex++) {
      const hit = intersection(climb[climbIndex - 1], climb[climbIndex], descent[descentIndex - 1], descent[descentIndex]);
      if (!hit) continue;
      const climbMeters = (climbIndex - 1 + hit.t) * spacing;
      const descentMeters = (descentIndex - 1 + hit.u) * spacing;
      if (climbMeters >= STELVIO_ROUTE_DATA.climbLengthMeters - spacing * 3 && descentMeters <= spacing * 3) continue;
      differences.push(Math.abs(climbElevation(climbMeters) - descentElevation(descentMeters)));
    }
  }
  assert.ok(differences.length >= 10, 'the source GPX preserves its multiple mountain switchbacks');
  assert.ok(differences.every(meters => meters >= 15), 'every crossing switchback has enough source elevation separation');
});

test('Stelvio pass flows into the virtual descent without a sharp turnaround or profile change', () => {
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const climb=graph.segments.find(segment=>segment.id==='stelvio-ai-climb');
  const descent=graph.segments.find(segment=>segment.id==='stelvio-ridge-continuation');
  assert.deepEqual(climb.elevationProfile, STELVIO_ROUTE_DATA.climbElevationProfile);
  assert.deepEqual(descent.elevationProfile, STELVIO_ROUTE_DATA.ridgeElevationProfile);
  assert.ok(vectorAngleDegrees(terminalTangent(climb.mapPoints,false),terminalTangent(descent.mapPoints,true)) < 4);
  assert.ok(Math.abs(routePolylineLength(descent.mapPoints)/descent.lengthMeters-1)<.03);
});

test('world roads meet only at declared junctions when they share road height', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  assert.deepEqual(unannouncedCrossings(graph), []);
});

test('generated GPX closure controls start at their finish anchor', () => {
  for (const route of WORLD_GPX_ROUTES) {
    assert.deepEqual(route.closeGeometryPoints[0], [0, 0], `${route.id} closure starts at its finish`);
  }
});

test('unchanged routes keep their flow axis and redesigned branches follow their spaced bearing', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  for (const junction of graph.junctions) {
    if(junction.preserveOriginalGeometry){assert.ok(junction.id==='hill-summit'||junction.id.startsWith('alpine-valley-')||junction.id.startsWith('leckhampton-')||junction.id==='valley-junction',junction.id);continue;}
    const flow = junction.flowDirection;
    assert.ok(flow, `${junction.id} should define its mainline flow`);
    const incident = graph.segments.filter(segment => segment.from === junction.id || segment.to === junction.id);
    for (const segment of incident) {
      if (segment.from === segment.to) continue;
      if (segment.from === junction.id && segment.junctionFlowStart === false) continue;
      if (segment.to === junction.id && segment.junctionFlowEnd === false) continue;
      const tangent = terminalTangent(segment.mapPoints, segment.from === junction.id);
      const expected=fanTangent(junction.id,segment.id,segment.from===junction.id)??flow;
      const oppositeFlow = [-expected[0], -expected[1]];
      assert.ok(Math.min(vectorAngleDegrees(tangent, expected), vectorAngleDegrees(tangent, oppositeFlow)) <= 4,
        `${segment.id} does not merge into ${junction.id}'s flow axis`);
    }
  }
});

test('Track Gate takes both sides, then both return directions after a 200 m turnaround', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  assert.equal(graph.junctions.filter(junction => junction.id === 'track-gate').length, 1);
  const trackGate = graph.junctions.find(junction => junction.id === 'track-gate');
  assert.deepEqual(trackGate.branches.map(branch => [branch.side, branch.edge]), [
    ['left', 'track-loop'], ['right', 'alpine-fork-to-track'], ['straight', 'track-to-death-fork']
  ]);
  assert.deepEqual(trackGate.reverseBranches.map(branch => [branch.side, branch.edge]), [
    ['left', 'alpine-fork-to-track'], ['right', 'track-loop'], ['straight', 'track-to-death-fork']
  ]);

  for (const [cadenceRpm, forwardEdge, returnEdge, side, diverted] of [
    [82, 'track-loop', 'alpine-fork-to-track', 'left', false],
    [0, 'alpine-fork-to-track', 'track-loop', 'right', true]
  ]) {
    const approach = createWorldRouteStartApproach(graph, {
      startNodeId: 'track-gate', direction: 'forward', distanceMeters: 250
    });
    const runtimeGraph = {
      ...graph,
      nodes: [...graph.nodes, approach.node],
      segments: [...graph.segments, approach.segment],
      // Keep the authored split records separate to verify runtime merging as well.
      junctions: WORLD_MAP_GRAPH.junctions
    };
    const runtime = createWorldRouteRuntime({
      graph: runtimeGraph, startNodeId: approach.startNodeId, direction: 'forward'
    });

    const forwardChoice = advanceAtSpeed(runtime, 250, cadenceRpm)
      .find(event => event.type === 'junction-choice' && event.junctionId === 'track-gate');
    assert.equal(forwardChoice?.segmentId, forwardEdge, `forward branch at ${cadenceRpm} rpm`);
    assert.equal(forwardChoice?.side, side);
    assert.equal(forwardChoice?.diverted, diverted);

    const distanceAfterJunction = Math.max(0, 200 - runtime.getState().segmentProgressMeters);
    advanceAtSpeed(runtime, distanceAfterJunction, cadenceRpm);
    assert.ok(Math.abs(runtime.getState().segmentProgressMeters - 200) < 0.1);
    assert.equal(runtime.turnAround().direction, 'reverse');
    const reverseChoice = advanceAtSpeed(runtime, 200, cadenceRpm)
      .find(event => event.type === 'junction-choice' && event.junctionId === 'track-gate');
    assert.equal(reverseChoice?.segmentId, returnEdge, `reverse branch at ${cadenceRpm} rpm`);
    assert.equal(reverseChoice?.side, side);
    assert.equal(reverseChoice?.diverted, diverted);
  }
});

test('Alpine Junction splits the existing coast road cleanly and sends right toward the HC climb', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const junction = graph.junctions.find(item => item.id === 'track-alpine-junction');
  const node = graph.nodes.find(item => item.id === 'track-alpine-junction');
  assert.deepEqual(junction.branches.map(branch => [branch.side, branch.edge]), [
    ['left', 'alpine-fork-to-track'], ['right', 'alpine-junction-to-stelvio-gate']
  ]);
  assert.deepEqual(junction.reverseBranches.map(branch => [branch.side, branch.edge]), [
    ['left', 'alpine-fork-to-track'], ['right', 'coast-to-track']
  ]);
  assert.equal(junction.branches[1].climb.category, 'HC');
  assert.ok(Math.abs(graph.segments.find(segment => segment.id === 'coast-to-track').mapPoints.at(-1)[0] - node.x) < 1e-6);
  assert.ok(Math.abs(graph.segments.find(segment => segment.id === 'alpine-fork-to-track').mapPoints[0][0] - node.x) < 1e-6);
  assert.ok(Math.abs(graph.segments.find(segment => segment.id === 'alpine-junction-to-stelvio-gate').mapPoints[0][0] - node.x) < 1e-6);

  const approach = createWorldRouteStartApproach(graph, {
    startNodeId: 'track-alpine-junction', direction: 'forward', distanceMeters: 250,
    sampleElevationAt: (profile, meters) => createElevationProfileSampler(profile)(meters)
  });
  const runtimeGraph = { ...graph, nodes: [...graph.nodes, approach.node], segments: [...graph.segments, approach.segment] };
  for (const [cadenceRpm, edge, side, diverted] of [
    [82, 'alpine-fork-to-track', 'left', false],
    [0, 'alpine-junction-to-stelvio-gate', 'right', true]
  ]) {
    const runtime = createWorldRouteRuntime({ graph: runtimeGraph, startNodeId: approach.startNodeId, direction: 'forward' });
    const choice = advanceAtSpeed(runtime, 250, cadenceRpm)
      .find(event => event.type === 'junction-choice' && event.junctionId === 'track-alpine-junction');
    assert.equal(choice?.segmentId, edge);
    assert.equal(choice?.side, side);
    assert.equal(choice?.diverted, diverted);
  }
});

test('world-route distance follows the rendered road distance closely enough for camera tracking', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const outliers = graph.segments
    .map(segment => ({ id: segment.id, ratio: routePolylineLength(segment.mapPoints) / segment.lengthMeters }))
    .filter(segment => segment.ratio < 0.8 || segment.ratio > 1.2)
    .map(segment => `${segment.id}: ${segment.ratio.toFixed(2)}×`);
  assert.deepEqual(outliers, []);
});

test('hill-gate starts roll into the split and still enter the selected branch at the junction', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const samplers = new WeakMap();
  const sampleElevationAt = (profile, distanceMeters) => {
    let sampler = samplers.get(profile);
    if (!sampler) { sampler = createElevationProfileSampler(profile); samplers.set(profile, sampler); }
    return sampler(distanceMeters);
  };
  for (const [direction, branchId, incomingId] of [
    ['forward', 'greenfell-climb', 'stelvio-gate-to-hill'],
    ['reverse', 'stelvio-gate-to-hill', 'greenfell-climb']
  ]) {
    const approach = createWorldRouteStartApproach(graph, { startNodeId: 'hill-gate', direction, distanceMeters: 250, sampleElevationAt });
    assert.ok(approach, `${direction} start should have a smooth incoming road`);
    assert.equal(approach.segment.name, graph.segments.find(segment => segment.id === incomingId).name);
    const source = graph.segments.find(segment => segment.id === incomingId);
    assert.ok(Math.abs(routePolylineLength(approach.segment.mapPoints) - 250 * routePolylineLength(source.mapPoints) / source.lengthMeters) < 0.1);
    const hillGate = graph.nodes.find(node => node.id === 'hill-gate');
    assert.ok(Math.hypot(approach.segment.mapPoints.at(-1)[0] - hillGate.x, approach.segment.mapPoints.at(-1)[1] - hillGate.y) < 1e-6);

    const runtimeGraph = { ...graph, nodes: [...graph.nodes, approach.node], segments: [...graph.segments, approach.segment] };
    const runtime = createWorldRouteRuntime({ graph: runtimeGraph, startNodeId: approach.startNodeId, direction });
    assert.equal(runtime.getState().segmentId, 'world-start-approach');
    assert.ok(Math.abs(runtime.getState().junction.distanceToJunctionMeters - 250) < 1e-6);
    runtime.advance(250, { cadenceRpm: 82 });
    assert.equal(runtime.getState().segmentId, branchId);
    assert.equal(runtime.getState().segmentProgressMeters, 0);
  }
});

test('coast-start begins on the selected road when its incoming turn would face away from the route', () => {
  const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const samplers = new WeakMap();
  const sampleElevationAt = (profile, distanceMeters) => {
    let sampler = samplers.get(profile);
    if (!sampler) { sampler = createElevationProfileSampler(profile); samplers.set(profile, sampler); }
    return sampler(distanceMeters);
  };
  for (const [direction, sourceId, nextNodeId] of [
    ['forward', 'coast-west', 'bay-junction'],
    ['reverse', 'bay-to-coast-start', 'bay-junction']
  ]) {
    const start = createWorldRouteStartApproach(graph, { startNodeId: 'coast-start', direction, distanceMeters: 250, sampleElevationAt });
    assert.ok(start, `${direction} coast start should land on a road`);
    assert.equal(start.segment.to, nextNodeId);
    assert.equal(start.segment.name, graph.segments.find(segment => segment.id === sourceId).name);
    assert.ok(Math.abs(start.segment.lengthMeters - (graph.segments.find(segment => segment.id === sourceId).lengthMeters - 250)) < 1);
    assert.ok(Math.hypot(start.node.x - graph.nodes.find(node => node.id === 'coast-start').x, start.node.y - graph.nodes.find(node => node.id === 'coast-start').y) > 240);

    const runtimeGraph = { ...graph, nodes: [...graph.nodes, start.node], segments: [...graph.segments, start.segment] };
    const runtime = createWorldRouteRuntime({ graph: runtimeGraph, startNodeId: start.startNodeId, direction });
    assert.equal(runtime.getState().segmentId, 'world-start-approach');
    assert.equal(runtime.getState().toNodeId, nextNodeId);
  }
});
