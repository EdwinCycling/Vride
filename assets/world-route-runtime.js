import {SWIFT_BRIDGE_TURN_RANGE,createSwiftBridgeTrajectory} from './swift-bridge-trajectory.mjs?v=1';
import {LEUVEN_FLANDERS_RANGE,isLeuvenFlandersCircuitId,leuvenFlandersPair,createLeuvenFlandersTrajectory} from './leuven-flanders-trajectory.mjs?v=1';
import {GREENFELL_SUMMIT_RANGE,isGreenfellSummitCircuitId,greenfellSummitPair,createGreenfellSummitTrajectory} from './greenfell-summit-trajectory.mjs?v=2';
import {PINE_HILL_GATE_RANGE,isPineHillGateCircuitId,pineHillGatePair,createPineHillGateTrajectory} from './pine-hill-gate-trajectory.mjs?v=1';
import {STELVIO_GATE_RANGE,isStelvioGateCircuitId,stelvioGatePair,createStelvioGateTrajectory} from './stelvio-gate-trajectory.mjs?v=1';
import {VALLEY_JUNCTION_RANGE,isValleyJunctionCircuitId,valleyJunctionPair,createValleyJunctionTrajectory} from './valley-junction-trajectory.mjs?v=1';
import {TRACK_ALPINE_RANGE,isTrackAlpineCircuitId,trackAlpinePair,createTrackAlpineTrajectory} from './track-alpine-trajectory.mjs?v=1';
import {createExpeditionJunctionTrajectory,isFlatSaharaCoastTurn,isPienzaFanCircuitId,isPienzaFanTurn,EXPEDITION_TURN_RANGE} from './expedition-junction-trajectory.mjs?v=5';
import {createDarrowbyTurn,DARROWBY_JUNCTION,DARROWBY_TURN_RANGE} from './james-herriot-darrowby-junction.mjs';
import {createWindBayTrajectory} from './wind-junction-trajectory.mjs';
import {BAY_HILL_RETURN_RANGE,isBayHillReturnCircuitId,isBayHillReturnTurn,createBayHillReturnTrajectory} from './bay-hill-return-trajectory.mjs?v=2';
import {createHillGateTrajectory} from './hill-junction-trajectory.mjs';
import { createPolylineSampler } from './world-scenery.js?v=5';
import {flandersSurface} from './flanders-climbs.mjs';

const DEFAULT_CADENCE_CONTROL = Object.freeze({
  defaultSide: 'left',
  cadencePauseSide: 'right',
  announceDistanceMeters: 120,
  decisionStripMeters: 24,
  pauseBelowRpm: 3,
  pauseDurationMs: 900
});

const EPSILON = 1e-8;

function finitePositive(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${label} must be a positive finite number`);
  return number;
}

function pointDistance(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function normalizeProfile(segment, lengthMeters) {
  const profile = Array.isArray(segment.elevationProfile) ? segment.elevationProfile : [];
  const points = profile
    .filter(point => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
    .map(point => [Math.max(0, Math.min(lengthMeters, Number(point[0]))), Number(point[1])])
    .sort((a, b) => a[0] - b[0]);
  if (!points.length) {
    const base = Number.isFinite(Number(segment.profileBaseMeters)) ? Number(segment.profileBaseMeters) : 0;
    return [[0, base], [lengthMeters, base]];
  }
  if (points[0][0] > 0) points.unshift([0, points[0][1]]);
  else points[0][0] = 0;
  if (points.at(-1)[0] < lengthMeters) points.push([lengthMeters, points.at(-1)[1]]);
  else points.at(-1)[0] = lengthMeters;
  return points;
}

export function createElevationProfileSampler(profile) {
  const secants = profile.slice(1).map((point, index) => {
    const previous = profile[index], span = point[0] - previous[0];
    return span > EPSILON ? (point[1] - previous[1]) / span : 0;
  });
  const slopes = profile.map((_, index) => {
    if (index === 0) return secants[0] || 0;
    if (index === profile.length - 1) return secants.at(-1) || 0;
    const before = secants[index - 1], after = secants[index];
    if (before * after <= 0) return 0;
    const leftSpan = profile[index][0] - profile[index - 1][0];
    const rightSpan = profile[index + 1][0] - profile[index][0];
    const w1 = 2 * rightSpan + leftSpan, w2 = rightSpan + 2 * leftSpan;
    return (w1 + w2) / (w1 / before + w2 / after);
  });
  // Normalized route profiles are ordered and stable for the sampler's lifetime.
  // Use the *first* matching upper bracket, including duplicate chainages. Keep
  // the existing linear search semantics for legacy/malformed, unordered data.
  const ordered = profile.every((p,i)=>Number.isFinite(p[0]) && (!i || p[0]>=profile[i-1][0]));
  return distanceMeters => {
    if (distanceMeters <= profile[0][0]) return profile[0][1];
    let index = 1;
    if (ordered) {
      // A NaN query matched no element in the old loop, so it returns the tail.
      if (!(distanceMeters <= profile.at(-1)[0])) return profile.at(-1)[1];
      let lo = 1, hi = profile.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (distanceMeters <= profile[mid][0]) hi = mid;
        else lo = mid + 1;
      }
      index = lo;
    } else {
      while (index < profile.length && !(distanceMeters <= profile[index][0])) index++;
    }
    if (index >= profile.length) return profile.at(-1)[1];
    const next = profile[index], previous = profile[index - 1];
    const span = next[0] - previous[0];
    if (span <= EPSILON) return next[1];
    const t = (distanceMeters - previous[0]) / span, t2 = t * t, t3 = t2 * t;
    const value = (2 * t3 - 3 * t2 + 1) * previous[1]
      + (t3 - 2 * t2 + t) * span * slopes[index - 1]
      + (-2 * t3 + 3 * t2) * next[1]
      + (t3 - t2) * span * slopes[index];
    return Math.max(Math.min(previous[1], next[1]), Math.min(Math.max(previous[1], next[1]), value));
  };
}

/**
 * Create a continuously traversable, bidirectional runtime over a virtual road graph.
 * `progressMeters` passed to sampleAt is cumulative distance since runtime creation.
 */
export function createWorldRouteRuntime({
  graph,
  startNodeId,
  direction = 'forward',
  cadenceControl = {},
  itinerary = null,
  finite = false,
  raceMode = false,
  pienzaFanTurns = true,
  pienzaFanCircuitId = null,
  borderClosureCircuitId = null,
  borderClosureOptical = true,
  bayHillReturnCircuitId = null,
  bayHillReturnOptical = true,
  trackAlpineCircuitId = null,
  trackAlpineOptical = true,
  leuvenFlandersCircuitId = null,
  leuvenFlandersOptical = true,
  greenfellSummitCircuitId = null,
  greenfellSummitOptical = true,
  pineHillGateCircuitId = null,
  pineHillGateOptical = true,
  stelvioGateCircuitId = null,
  stelvioGateOptical = true,
  valleyJunctionCircuitId = null,
  valleyJunctionOptical = true,
  swiftBridgeOptical = true
} = {}) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.segments)) {
    throw new Error('A graph with nodes and segments is required');
  }
  if (direction !== 'forward' && direction !== 'reverse') throw new Error('direction must be "forward" or "reverse"');

  if(graph.hillGateRoundabout&&!itinerary&&(startNodeId==='hill-gate'||startNodeId===graph.hillGateRoundabout.freeStart)){startNodeId=direction==='reverse'?graph.hillGateRoundabout.arms['stelvio-gate-to-hill'].exitId:graph.hillGateRoundabout.freeStart;direction='forward';}
  if(!itinerary){const pine=graph.pineTrailheadRoundabout;if(pine&&(startNodeId==='pine-trailhead'||startNodeId===pine.freeStart)){startNodeId=pine.arms[direction==='reverse'?'mtb-finish':'mtb-start'].exitId;direction='forward';}else if(pine&&startNodeId?.startsWith('pine-rb-'))direction='forward';else if(!pine&&startNodeId?.startsWith('pine-rb-')){direction=startNodeId==='pine-rb-mtb-finish-exit'?'reverse':direction;startNodeId='pine-trailhead';}}
  const nodes = new Map();
  for (const node of graph.nodes) {
    if (!node?.id || nodes.has(node.id)) throw new Error(`Node ids must be present and unique: "${node?.id ?? ''}"`);
    nodes.set(node.id, node);
  }
  if (!nodes.has(startNodeId)) throw new Error(`Start node "${startNodeId}" is not in the graph`);
  const control = { ...DEFAULT_CADENCE_CONTROL, ...(graph.junctionControl || {}), ...cadenceControl };
  control.announceDistanceMeters = Math.min(120, Math.max(0, Number(control.announceDistanceMeters) || 0));
  control.decisionStripMeters = Math.max(0, Number(control.decisionStripMeters) || 0);
  control.pauseBelowRpm = Math.max(0, Number(control.pauseBelowRpm) || 0);
  control.pauseDurationMs = Math.max(0, Number(control.pauseDurationMs) || 0);

  const segments = new Map();
  const incident = new Map([...nodes.keys()].map(id => [id, []]));
  for (const source of graph.segments) {
    if (!source?.id || segments.has(source.id)) throw new Error(`Segment ids must be present and unique: "${source?.id ?? ''}"`);
    if (!nodes.has(source.from) || !nodes.has(source.to)) throw new Error(`Segment "${source.id}" references a disconnected node`);
    const lengthMeters = finitePositive(source.lengthMeters, `Segment "${source.id}" lengthMeters`);
    const sourcePoints = Array.isArray(source.mapPoints) ? source.mapPoints : [];
    if (sourcePoints.length < 2 || sourcePoints.some(point => !Array.isArray(point) || !Number.isFinite(Number(point[0])) || !Number.isFinite(Number(point[1])))) {
      throw new Error(`Segment "${source.id}" must contain at least two finite mapPoints`);
    }
    const points = sourcePoints.map(point => [Number(point[0]), Number(point[1])]);
    const from = nodes.get(source.from), to = nodes.get(source.to);
    if (Number.isFinite(Number(from.x)) && Number.isFinite(Number(from.y))) points[0] = [Number(from.x), Number(from.y)];
    if (Number.isFinite(Number(to.x)) && Number.isFinite(Number(to.y))) points[points.length - 1] = [Number(to.x), Number(to.y)];
    const segment = { ...source, lengthMeters, points, profile: normalizeProfile(source, lengthMeters), sampleElevation: null };
    segments.set(segment.id, segment);
    incident.get(segment.from).push(segment.id);
    if (segment.to !== segment.from) incident.get(segment.to).push(segment.id);
  }

  // Give every shared graph node one canonical height so neighboring road samples meet in 3D.
  const nodeHeightSums = new Map([...nodes.keys()].map(id => [id, { sum: 0, count: 0 }]));
  for (const segment of segments.values()) {
    const fromHeight = segment.profile[0][1], toHeight = segment.profile.at(-1)[1];
    for (const [nodeId, height] of [[segment.from, fromHeight], [segment.to, toHeight]]) {
      const entry = nodeHeightSums.get(nodeId);
      entry.sum += height; entry.count++;
    }
  }
  const nodeHeights = new Map([...nodeHeightSums].map(([id, value]) => {
    const explicit = Number(nodes.get(id).elevationMeters);
    return [id, Number.isFinite(explicit) ? explicit : value.sum / Math.max(1, value.count)];
  }));
  for (const segment of segments.values()) {
    const profile = segment.profile, startOffset = nodeHeights.get(segment.from) - profile[0][1], endOffset = nodeHeights.get(segment.to) - profile.at(-1)[1];
    for (const point of profile) {
      const ratio = point[0] / segment.lengthMeters;
      point[1] += startOffset + (endOffset - startOffset) * ratio;
    }
    segment.sampleElevation = segment.canonicalElevationAt??(segment.nativePoseAt ? m=>segment.nativePoseAt(m).y : createElevationProfileSampler(profile));
  }
  for (const [nodeId, edgeIds] of incident) {
    if (!edgeIds.length) throw new Error(`Node "${nodeId}" is disconnected from every segment`);
  }

  const junctions = new Map();
  for (const junction of graph.junctions || []) {
    const previous = junctions.get(junction.id) || {};
    const merged = { ...previous, ...junction };
    for (const property of ['branches', 'reverseBranches']) {
      const options = [...(previous[property] || []), ...(junction[property] || [])];
      if (options.length) merged[property] = [...new Map(options.map(branch => [`${branch.edge}:${branch.side}`, branch])).values()];
    }
    junctions.set(junction.id, merged);
  }
  // The connection to an existing source road is a runtime choice. Keeping it
  // out of the geometry junction list preserves that road's surveyed curve.
  for(const segment of graph.segments)if(segment.flandersNetwork){
    for(const id of [segment.from,segment.to])if(!junctions.has(id))junctions.set(id,{id,flandersNetworkJunction:true});
  }
  for (const junction of junctions.values()) {
    if (!nodes.has(junction.id)) throw new Error(`Junction "${junction.id}" is disconnected from the graph`);
    for (const branch of junction.branches || []) {
      if (!segments.has(branch.edge) || !incident.get(junction.id).includes(branch.edge)) {
        throw new Error(`Junction "${junction.id}" references disconnected segment "${branch.edge}"`);
      }
    }
    for (const branch of junction.reverseBranches || []) {
      if (!segments.has(branch.edge) || !incident.get(junction.id).includes(branch.edge)) {
        throw new Error(`Junction "${junction.id}" references disconnected reverse segment "${branch.edge}"`);
      }
    }
  }

  function orientSegment(segment, fromNodeId, planned = null) {
    if (segment.from === segment.to) {
      // A closed edge has identical endpoints. Explicit reversed circuit legs
      // work with the usual forward runtime, and the existing global reverse
      // request still reverses closed edges of a forward itinerary.
      const reversed = typeof planned?.reverse === 'boolean' ? planned.reverse : direction === 'reverse';
      return { fromNodeId, toNodeId: fromNodeId, reversed };
    }
    if (segment.from === fromNodeId) return { fromNodeId, toNodeId: segment.to, reversed: false };
    if (segment.to === fromNodeId) return { fromNodeId, toNodeId: segment.from, reversed: true };
    throw new Error(`Segment "${segment.id}" is disconnected from node "${fromNodeId}"`);
  }

  // Track Gate's authored left/right and reverse branches must remain stable for
  // the synthetic starting approach and temporary retrace legs. Only the two
  // genuine access-road arrivals need geometric selection for Mountain of Death.
  function useNativeDynamicJunction(nodeId, previousEdgeId) {
    if (!junctions.get(nodeId)?.nativeDynamicJunction || !previousEdgeId) return false;
    return nodeId !== 'track-gate' || ['alpine-fork-to-track','track-to-death-fork'].includes(previousEdgeId);
  }
  // Sample an endpoint over a short baseline, so tiny mesh triangles cannot
  // change the turn order. A closed road has a distinct exit in each direction.
  function outwardHeading(edge, reversed) {
    const points=edge.points, a=points[reversed?points.length-1:0];
    let b=a;
    for(let i=1;i<points.length;i++){
      b=points[reversed?points.length-1-i:i];
      if(Math.hypot(b[0]-a[0],b[1]-a[1])>=10)break;
    }
    return Math.atan2(b[1]-a[1],b[0]-a[0]);
  }
  function expeditionBranches(nodeId, previousEdgeId, previousReversed=false) {
    const incoming=segments.get(previousEdgeId);
    if(!incoming||!incident.get(nodeId)?.includes(previousEdgeId))return [];
    const outwardReverse=incoming.from===incoming.to ? !previousReversed : incoming.to===nodeId;
    const heading=outwardHeading(incoming,outwardReverse)+Math.PI;
    const options=[];
    for(const id of incident.get(nodeId)){
      const edge=segments.get(id),closed=edge.from===edge.to;
      if(id===previousEdgeId&&!closed)continue;
      const directions=closed?[false,true]:[edge.to===nodeId];
      for(const reverse of directions){
        if(edge.allowedDirections&&!edge.allowedDirections[reverse?'reverse':'forward'])continue;
        if(id===previousEdgeId&&closed&&reverse!==previousReversed)continue;
        const delta=outwardHeading(edge,reverse)-heading;
        const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
        const side=Math.abs(angle)<.25?'straight':angle<0?'left':'right';
        options.push({edge:id,reverse,choiceId:id+':'+(reverse?'reverse':'forward'),side,angle,
          label:edge.name+(closed&&reverse?' Â· omgekeerd':''),default:false});
      }
    }
    options.sort((a,b)=>a.angle-b.angle);
    if(options.length)options.reduce((a,b)=>Math.abs(a.angle)<=Math.abs(b.angle)?a:b).default=true;
    return options;
  }
  function branchesAt(nodeId, previousEdgeId=null, previousReversed=false) {
    const junction = junctions.get(nodeId);
    if((junction?.expeditionAccess||junction?.scenicDynamicJunction||junction?.flandersNetworkJunction||junction?.hillRoundaboutNode||junction?.pineRoundaboutNode)&&previousEdgeId)return expeditionBranches(nodeId,previousEdgeId,previousReversed);
    if(useNativeDynamicJunction(nodeId,previousEdgeId)){
      const outVector=edge=>{const points=edge.from===nodeId?edge.points:[...edge.points].reverse(),a=points[0],b=points[Math.min(5,points.length-1)];return [b[0]-a[0],b[1]-a[1]];};
      const incoming=segments.get(previousEdgeId);if(incoming&&incident.get(nodeId).includes(previousEdgeId)){
        const v=outVector(incoming),heading=Math.atan2(-v[1],-v[0]),choices=incident.get(nodeId).filter(id=>id!==previousEdgeId).map(id=>{const e=segments.get(id),w=outVector(e),a=Math.atan2(Math.sin(Math.atan2(w[1],w[0])-heading),Math.cos(Math.atan2(w[1],w[0])-heading));return {edge:id,label:e.name,angle:a,default:false};}).sort((a,b)=>a.angle-b.angle);
        if(choices.length===2){choices[0].side='left';choices[1].side='right';if(Math.abs(choices[0].angle)<.25)choices[0].side='straight';else if(Math.abs(choices[1].angle)<.25)choices[1].side='straight';}
        else choices.forEach((b,i)=>b.side=i===0?'left':i===1?'straight':'right');
        const preferred=(nodeId==='track-gate'&&previousEdgeId==='alpine-fork-to-track'?choices.find(b=>b.edge==='track-loop'):nodeId==='hill-summit'?choices.find(b=>b.edge==='greenfell-descent')??choices.find(b=>b.edge==='greenfell-climb'):nodeId==='valley-junction'?(previousEdgeId==='greenfell-valley-link'?choices.find(b=>b.edge==='valley-link-to-a'):choices.find(b=>b.edge==='greenfell-valley-link')):incoming.nativeRouteSection?choices.find(b=>segments.get(b.edge).nativeRouteSection):null)??choices.reduce((a,b)=>Math.abs(a.angle)<Math.abs(b.angle)?a:b);
        if(preferred)preferred.default=true;return choices;
      }
    }
    const branches = direction === 'reverse' && junction?.reverseBranches?.length
      ? junction.reverseBranches
      : (junction?.branches || []);
    return branches.filter(branch => incident.get(nodeId).includes(branch.edge));
  }

  function selectBranch(nodeId, cadenceStoppedMs = 0, previousEdgeId=null, previousReversed=false) {
    const branches = branchesAt(nodeId,previousEdgeId,previousReversed);
    if((junctions.get(nodeId)?.expeditionAccess||junctions.get(nodeId)?.scenicDynamicJunction||junctions.get(nodeId)?.flandersNetworkJunction||junctions.get(nodeId)?.hillRoundaboutNode||junctions.get(nodeId)?.pineRoundaboutNode)&&previousEdgeId&&branches.length){
      const paused=cadenceStoppedMs>=control.pauseDurationMs&&control.pauseDurationMs>0;
      const selected=branches.find(b=>paused?!b.default:b.default)||branches[0];
      return {edgeId:selected.edge,side:selected.side,reverse:selected.reverse,choiceId:selected.choiceId,diverted:paused};
    }
    if(useNativeDynamicJunction(nodeId,previousEdgeId)&&branches.length){const paused=cadenceStoppedMs>=control.pauseDurationMs&&control.pauseDurationMs>0,selected=branches.find(b=>paused?!b.default:b.default)||branches[0];return {edgeId:selected.edge,side:selected.side,diverted:paused};}
    const side = cadenceStoppedMs >= control.pauseDurationMs && control.pauseDurationMs > 0
      ? control.cadencePauseSide
      : control.defaultSide;
    const selected = branches.find(branch => branch.side === side)
      || branches.find(branch => branch.default)
      || branches[0];
    return selected ? { edgeId: selected.edge, side: selected.side || control.defaultSide, diverted: side === control.cadencePauseSide && cadenceStoppedMs >= control.pauseDurationMs } : null;
  }

  function chooseInitialEdge(nodeId, preferConfiguredStart = false) {
    const edges = incident.get(nodeId);
    const legal=edges.filter(edgeId=>canLeave(segments.get(edgeId),nodeId));
    const directional = legal.filter(edgeId => {
      const edge = segments.get(edgeId);
      if (edge.from === edge.to) return true;
      return direction === 'forward' ? edge.from === nodeId : edge.to === nodeId;
    });
    const configuredStartEdge = preferConfiguredStart && nodeId === startNodeId
      ? graph.startSegments?.[nodeId]
      : null;
    if (configuredStartEdge && directional.includes(configuredStartEdge)) return configuredStartEdge;
    if (directional.length) {
      const junctionBranch = selectBranch(nodeId, 0);
      if (junctionBranch && directional.includes(junctionBranch.edgeId)) return junctionBranch.edgeId;
      return directional[0];
    }
    const junctionBranch = selectBranch(nodeId, 0);
    if(!legal.length)throw Error('No permitted road leaves node '+nodeId);
    return legal.includes(junctionBranch?.edgeId)?junctionBranch.edgeId:legal[0];
  }

  function canLeave(edge,nodeId){
    if(!edge.allowedDirections)return true;
    if(edge.from===edge.to)return !!(edge.allowedDirections.forward||edge.allowedDirections.reverse);
    return !!edge.allowedDirections[edge.from===nodeId?'forward':'reverse'];
  }

  function chooseNextEdge(nodeId, previousEdgeId, cadenceStoppedMs, requestedSide = null, previousReversed=false) {
    if (requestedSide) {
      const choices=branchesAt(nodeId,previousEdgeId,previousReversed);
      const requested=choices.find(branch=>branch.choiceId===requestedSide)||choices.find(branch=>branch.side===requestedSide);
      if (requested) return { edgeId: requested.edge, side: requested.side, reverse:requested.reverse, choiceId:requested.choiceId, diverted: false };
    }
    const selected = selectBranch(nodeId, cadenceStoppedMs,previousEdgeId,previousReversed);
    if (selected) return selected;
    const edges = incident.get(nodeId);
    const legal=edges.filter(edgeId=>canLeave(segments.get(edgeId),nodeId));
    const onward = legal.filter(edgeId => edgeId !== previousEdgeId);
    const candidates = onward.length ? onward : legal;
    if(!candidates.length)return null;
    const edgeId = candidates.find(candidateId => {
      const edge = segments.get(candidateId);
      if (edge.from === edge.to) return true;
      return direction === 'forward' ? edge.from === nodeId : edge.to === nodeId;
    }) || candidates[0];
    return edgeId ? { edgeId, side: null, diverted: false } : null;
  }

  function makeLeg(edgeId, fromNodeId, globalStartMeters, planIndex = null, forcedReverse=null) {
    const segment = segments.get(edgeId);
    const planned = planIndex === null ? null : plannedLegs?.[planIndex];
    const oriented = orientSegment(segment, fromNodeId, forcedReverse===null?planned:{reverse:forcedReverse});
    const points = oriented.reversed ? [...segment.points].reverse() : segment.points;
    const lengthMeters = planned?.routeLengthMeters === undefined ? segment.lengthMeters : Number(planned.routeLengthMeters);
    return { edgeId, segment, ...oriented, lengthMeters, points, samplePosition: createPolylineSampler(points), startMeters: globalStartMeters, planIndex, announced: false, cadenceStoppedMs: 0, chosenBranch: null, remoteBranchSelection: null };
  }

  function sampleLeg(leg, localProgressMeters) {
    const local = Math.max(0, Math.min(leg.lengthMeters, localProgressMeters));
    const canonicalProgress = leg.reversed ? leg.segment.lengthMeters - local : local;
    const elevation = leg.segment.sampleElevation(canonicalProgress);
    const shared = leg.segment.sharedRoad?.sample(canonicalProgress / leg.segment.lengthMeters);
    const native=leg.segment.nativePoseAt?.(canonicalProgress);
    const [x, z] = native ? [native.x,native.z] : shared ? [shared.x, shared.z] : leg.samplePosition(local / leg.segment.lengthMeters);
    // Rider and pavement share a visual surface; grade and activity elevation
    // continue to follow the recorded profile, not the deduplicated visual mesh.
    const surfaceKind = (flandersSurface(leg.segment,canonicalProgress)?.stone??0)>=.5
      ? 'cobbles' : leg.segment.surfaceKind ?? leg.segment.kind;
    return { x, y: native?.y ?? shared?.y ?? elevation, z, segmentId: leg.edgeId, segmentProgressMeters: local, elevationMeters: elevation,
      ...(native?{nativeGradePercent:leg.segment.nativeGradeAt(canonicalProgress)*(leg.reversed?-1:1)}:{}),
      ...(surfaceKind ? {surfaceKind} : {}) };
  }

  let cumulativeProgressMeters = 0;
  let currentNodeId = startNodeId;
  const plannedLegs = Array.isArray(itinerary) && itinerary.length ? itinerary : null;
  let plannedFinishNodeId = null;
  let plannedDistanceMeters = 0;
  if (plannedLegs) {
    let node = startNodeId;
    for (const planned of plannedLegs) {
      const edge=segments.get(planned.edgeId);
      if (!edge || planned.fromNodeId !== node || (edge.from !== node && edge.to !== node)) throw new Error('Invalid planned circuit');
      if(edge.allowedDirections&&!edge.allowedDirections[(edge.from===edge.to?planned.reverse:edge.to===node)?'reverse':'forward'])
        throw new Error('Planned route uses a prohibited direction');
      node=edge.from===edge.to ? node : edge.from===node ? edge.to : edge.from;
      const lengthMeters = planned.routeLengthMeters === undefined ? edge.lengthMeters : Number(planned.routeLengthMeters);
      if (!Number.isFinite(lengthMeters) || lengthMeters <= 0 || lengthMeters > edge.lengthMeters + EPSILON) throw new Error('Invalid planned route section length');
      if (planned.routeLengthMeters !== undefined && planned !== plannedLegs.at(-1)) throw new Error('Only the final route section may be shortened');
      plannedDistanceMeters += lengthMeters;
    }
    plannedFinishNodeId = node;
    if (finite ? node === startNodeId : node !== startNodeId) {
      throw new Error(finite ? 'A finite planned route must have a distinct finish' : 'Planned circuit must be closed');
    }
  } else if (finite) {
    throw new Error('A finite route requires a planned itinerary');
  }
  // Only these named, full-leg closed plans may reuse the already verified
  // Windkloof/Bay riding line. Both physical directions are equivalent; any
  // changed itinerary, free ride, finite time trial or retrace keeps its base path.
  const windSuffix=['windy-canyon','bay-to-coast-start'];
  const ridgeReturn=['coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start'];
  const expeditionPrefix=id=>[`${id}-access`,id,`-${id}-access`];
  const namedWindPlans=[windSuffix,
    ...['coral-passage','emerald-canopy'].flatMap(id=>[[...expeditionPrefix(id),...windSuffix],[...expeditionPrefix(id),...windSuffix,...ridgeReturn]]),
    [...windSuffix,...ridgeReturn.slice(0,5),...expeditionPrefix('fjord-frost'),...ridgeReturn.slice(5)]];
  const reverseWindPlan=plan=>[...plan].reverse().map(edge=>edge.startsWith('-')?edge.slice(1):'-'+edge);
  const signature=plannedLegs?.filter(p=>!segments.get(p.edgeId)?.hillRoundaboutPhysical&&!segments.get(p.edgeId)?.pineRoundaboutPhysical).map(p=>(p.reverse?'-':'')+p.edgeId).join('|');
  // The standalone Borderlands closing road already carries a continuous
  // authored line. Its short rendered ribbon contact snaps near the apron.
  // Only this exact named full loop can borrow the raw optical centre, with
  // height and wheel support still supplied by the existing drawn pavement.
  const borderClosurePlan=(()=>{
    if(!borderClosureOptical||borderClosureCircuitId!=='tuesday-group-ride-border'||finite||raceMode||startNodeId!=='tuesday-border-start'||signature!=='tuesday-border-route|tuesday-border-close')return null;
    const first=segments.get('tuesday-border-route'),last=segments.get('tuesday-border-close');
    if(first?.lengthMeters!==30240||last?.lengthMeters!==3648||first.from!=='tuesday-border-start'||first.to!=='tuesday-border-finish'||last.from!==first.to||last.to!==first.from||first.surfaceSource||last.surfaceSource||first.nativePoseAt||last.nativePoseAt||
      plannedLegs.some((p,i)=>p.routeLengthMeters!==undefined&&Number(p.routeLengthMeters)!==(i?3648:30240)))return null;
    const a=makeLeg(last.id,last.from,30240,1,false),b=makeLeg(first.id,first.from,33888,0,false);
    const anchors=[[-12,12807.066757617731,2449.4644093560237],[-8,12805.749882316231,2445.6825688981326],[-4,12805.597055785986,2441.719489998507],[-1,12807.500073292795,2439.5244572165952],[0,12808.45,2439.21],[1,12809.39041096309,2438.994858554442]];
    if(anchors.some(([offset,x,z])=>{const p=offset<=0?sampleLeg(a,a.lengthMeters+offset):sampleLeg(b,offset);return Math.hypot(p.x-x,p.z-z)>.05;}))return null;
    const mapLength=last.mapPoints.slice(1).reduce((length,p,i)=>length+Math.hypot(p[0]-last.mapPoints[i][0],p[1]-last.mapPoints[i][1]),0);
    if(!(mapLength>0&&Number.isFinite(mapLength)))return null;
    const refs=Array.from({length:11},(_,i)=>i*2).flatMap(d=>[{id:last.id,ratio:1-d/last.lengthMeters},{id:first.id,ratio:d/first.lengthMeters}]);
    return {mapLength,next:b,refs};
  })();
  const namedWind=!!plannedLegs&&!finite&&(!raceMode||plannedLegs.length===2)&&startNodeId==='coast-start'&&
    plannedLegs.every(p=>p.routeLengthMeters===undefined||p.routeLengthMeters===segments.get(p.edgeId).lengthMeters)&&
    namedWindPlans.some(plan=>[plan,reverseWindPlan(plan)].some(candidate=>signature===candidate.join('|')));
  const canyon=segments.get('windy-canyon'),windReturn=segments.get('bay-to-coast-start');
  let windTurn=null;const windJoins=[];
  if(namedWind&&canyon?.lengthMeters===10000&&windReturn?.lengthMeters===4100){
    let station=0;
    for(let i=0;i<plannedLegs.length-1;i++){
      const a=plannedLegs[i],b=plannedLegs[i+1];
      station+=a.routeLengthMeters??segments.get(a.edgeId).lengthMeters;
      const forward=a.edgeId==='windy-canyon'&&a.fromNodeId==='coast-start'&&b.edgeId==='bay-to-coast-start'&&b.fromNodeId==='bay-junction';
      const reversed=a.edgeId==='bay-to-coast-start'&&a.fromNodeId==='coast-start'&&b.edgeId==='windy-canyon'&&b.fromNodeId==='bay-junction';
      if(forward||reversed)windJoins.push({station,a,b,reversed});
    }
    if(windJoins.length){const cAt=createPolylineSampler(canyon.points),rAt=createPolylineSampler(windReturn.points);
      windTurn=createWindBayTrajectory(m=>cAt(m/canyon.lengthMeters),m=>rAt(m/windReturn.lengthMeters),canyon.lengthMeters,windReturn.lengthMeters);}
  }
  function windTurnAt(progress,leg){
    if(!windTurn||leg.segment.surfaceRetrace||!plannedDistanceMeters)return null;
    const lap=progress%plannedDistanceMeters;
    for(const j of windJoins){const offset=lap-j.station;if(Math.abs(offset)>windTurn.halfRange+EPSILON)continue;
      const expected=offset<=0?j.a:j.b;
      if(Math.abs(offset)>EPSILON&&(leg.edgeId!==expected.edgeId||leg.fromNodeId!==expected.fromNodeId))continue;
      return windTurn.sample(offset,j.reversed);}
    return null;
  }
  // The checked Hill Gate pair is traversed by planned combined rides. Do
  // not affect the other three arms, race branches, free rides or retraces.
  let hillTurn=null;const hillJoins=[];
  const hillDescent=segments.get('greenfell-descent'),hillOutbound=segments.get('stelvio-gate-to-hill');
  if(plannedLegs&&hillDescent?.lengthMeters===6994&&hillOutbound?.lengthMeters===2800){
    let station=0;
    for(let i=0;i<plannedLegs.length-1;i++){
      const a=plannedLegs[i],b=plannedLegs[i+1];
      station+=a.routeLengthMeters??segments.get(a.edgeId).lengthMeters;
      const forward=a.edgeId==='greenfell-descent'&&a.fromNodeId==='hill-summit'&&b.edgeId==='stelvio-gate-to-hill'&&b.fromNodeId==='hill-gate';
      const reversed=a.edgeId==='stelvio-gate-to-hill'&&a.fromNodeId==='stelvio-gate'&&b.edgeId==='greenfell-descent'&&b.fromNodeId==='hill-gate';
      if((forward||reversed)&&b.routeLengthMeters===undefined)hillJoins.push({station,a,b,reversed});
    }
    if(hillJoins.length){
      const descent=createPolylineSampler(hillDescent.points),outbound=createPolylineSampler([...hillOutbound.points].reverse());
      hillTurn=createHillGateTrajectory(m=>descent(m/hillDescent.lengthMeters),m=>outbound(m/hillOutbound.lengthMeters),hillDescent.lengthMeters,hillOutbound.lengthMeters);
    }
  }
  function hillTurnAt(progress,leg){
    if(!hillTurn||leg.segment.surfaceRetrace||!plannedDistanceMeters)return null;
    const lap=finite?progress:progress%plannedDistanceMeters;
    for(const j of hillJoins){
      const offset=lap-j.station;if(Math.abs(offset)>hillTurn.halfRange+EPSILON)continue;
      const expected=offset<=0?j.a:j.b;
      if(Math.abs(offset)>EPSILON&&(leg.edgeId!==expected.edgeId||leg.fromNodeId!==expected.fromNodeId))continue;
      return hillTurn.sample(offset,j.reversed);
    }
    return null;
  }
  let routeFinished = false;
  let currentLeg = makeLeg(plannedLegs ? plannedLegs[0].edgeId : chooseInitialEdge(startNodeId, true), startNodeId, 0, 0);
  // A closed circuit starts on the same curved handover used on later laps.
  if(plannedLegs?.length>1&&!finite){
    const i=plannedLegs.length-1,last=plannedLegs[i],length=last.routeLengthMeters??segments.get(last.edgeId).lengthMeters;
    currentLeg.previousLeg=makeLeg(last.edgeId,last.fromNodeId,-length,i);
  }
  const completedLegs = [];
  const completedSurfaceLegs = [];
  const decisions = [];

  const previewLegs = new WeakMap();
  function legForProgress(progressMeters, preview = false) {
    // Historical samples must use the leg containing the requested station.
    // A completed loop may already have started its next lap.
    if(progressMeters<currentLeg.startMeters-EPSILON){
      let low=0,high=completedSurfaceLegs.length-1;
      while(low<high){const mid=(low+high)>>1;if(completedSurfaceLegs[mid].end<=progressMeters)low=mid+1;else high=mid;}
      return completedSurfaceLegs[low]?.leg??currentLeg;
    }
    for (let index = preview ? -1 : completedLegs.length - 1; index >= 0; index--) {
      const leg = completedLegs[index];
      const endMeters = leg.startMeters + leg.lengthMeters;
      if (progressMeters < endMeters - EPSILON || (Math.abs(progressMeters - endMeters) <= EPSILON && index === completedLegs.length - 1 && !currentLeg)) return leg;
    }
    if (progressMeters <= currentLeg.startMeters + currentLeg.lengthMeters + EPSILON) return currentLeg;

    let leg = currentLeg;
    let guard = 0;
    while (progressMeters > leg.startMeters + leg.lengthMeters + EPSILON) {
      if (++guard > 100000) throw new Error('Could not sample route: graph traversal exceeded 100000 segments');
      const endMeters = leg.startMeters + leg.lengthMeters;
      const recorded = decisions.find(decision => Math.abs(decision.progressMeters - endMeters) <= EPSILON);
      const nextPlanIndex = plannedLegs ? leg.planIndex + 1 : null;
      if (finite && nextPlanIndex >= plannedLegs.length) return leg;
      const planIndex=plannedLegs ? (nextPlanIndex % plannedLegs.length) : null;
      const next = recorded || (plannedLegs ? {edgeId:plannedLegs[planIndex].edgeId,reverse:plannedLegs[planIndex].reverse} : chooseNextEdge(leg.toNodeId, leg.edgeId, preview ? leg.cadenceStoppedMs : 0, (preview||junctions.get(leg.toNodeId)?.expeditionAccess||junctions.get(leg.toNodeId)?.flandersNetworkJunction||junctions.get(leg.toNodeId)?.hillRoundaboutNode||junctions.get(leg.toNodeId)?.pineRoundaboutNode) ? (leg.remoteBranchSelection?.choiceId??leg.remoteBranchSelection?.side) : null, leg.reversed));
      if (!next) throw new Error(`No connected segment leaves node "${leg.toNodeId}"`);
      const cached=previewLegs.get(leg);
      if(cached?.edgeId===next.edgeId && cached.direction===direction && (next.reverse==null||cached.leg.reversed===next.reverse)) leg=cached.leg;
      else {
        const nextLeg=makeLeg(next.edgeId,leg.toNodeId,endMeters,planIndex,next.reverse??null);
        nextLeg.previousLeg=leg;
        previewLegs.set(leg,{edgeId:next.edgeId,direction,leg:nextLeg});
        leg=nextLeg;
      }
    }
    return leg;
  }

  const expeditionTurns=new WeakMap();
  function nextTurnLeg(leg){
    const end=leg.startMeters+leg.lengthMeters;
    const recorded=decisions.find(d=>Math.abs(d.progressMeters-end)<=EPSILON);
    const index=plannedLegs?leg.planIndex+1:null;
    if(finite&&index>=plannedLegs.length)return null;
    const planIndex=plannedLegs?index%plannedLegs.length:null;
    const next=recorded||(plannedLegs?{edgeId:plannedLegs[planIndex].edgeId,reverse:plannedLegs[planIndex].reverse}:
      chooseNextEdge(leg.toNodeId,leg.edgeId,leg.cadenceStoppedMs,leg.remoteBranchSelection?.choiceId??leg.remoteBranchSelection?.side,leg.reversed));
    if(!next)return null;
    const cached=previewLegs.get(leg);
    if(cached?.edgeId===next.edgeId&&cached.direction===direction&&(next.reverse==null||cached.leg.reversed===next.reverse))return cached.leg;
    const nextLeg=makeLeg(next.edgeId,leg.toNodeId,end,planIndex,next.reverse??null);
    nextLeg.previousLeg=leg;previewLegs.set(leg,{edgeId:next.edgeId,direction,leg:nextLeg});return nextLeg;
  }

  const darrowbyTurns=new WeakMap();
  function darrowbyTurnAt(progress,leg){
    const local=progress-leg.startMeters,r=DARROWBY_TURN_RANGE,node=DARROWBY_JUNCTION.node;
    let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId===node){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId===node){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!a||!b)return null;
    let cached=darrowbyTurns.get(a);
    if(cached?.b!==b){cached={b,turn:createDarrowbyTurn(a,b,node)};darrowbyTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const d of [0,3.5,7,10.5,14]){
      const before=surfaceForLeg(a,a.lengthMeters-d),after=surfaceForLeg(b,d);
      refs.push({id:before.id,ratio:before.ratio},{id:after.id,ratio:after.ratio});
    }
    return {...turn,refs};
  }
  function expeditionTurnAt(progress,leg){
    const local=progress-leg.startMeters,r=EXPEDITION_TURN_RANGE;
    let a,b,offset;
    const scopedNode=id=>junctions.get(id)?.expeditionAccess||id==='pine-trailhead'||id==='coast-start'||id==='pienza-start';
    if(local<=r&&leg.previousLeg&&!scopedNode(leg.previousLeg.toNodeId))return null;
    if(local>=leg.lengthMeters-r&&!scopedNode(leg.toNodeId))return null;
    if(local<=r&&leg.previousLeg){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(a&&b&&a.edgeId===b.edgeId&&a.reversed===b.reversed)return null;
    const pineFit=a?.toNodeId==='pine-trailhead'&&[a?.edgeId,b?.edgeId].includes('east-bay-to-pine-trailhead')&&[a?.edgeId,b?.edgeId].includes('pine-trailhead-to-hill');
    const sandFit=isFlatSaharaCoastTurn(a,b,a?.toNodeId);
    const pienzaFit=pienzaFanTurns&&isPienzaFanCircuitId(pienzaFanCircuitId)&&!!plannedLegs&&!finite&&!raceMode&&isPienzaFanTurn(a,b,a?.toNodeId);
    if(!a||!b||(!pineFit&&!sandFit&&!pienzaFit&&(!junctions.get(a.toNodeId)?.expeditionAccess||
      !(a.segment.expedition||b.segment.expedition||a.segment.expeditionAccess||b.segment.expeditionAccess))))return null;
    let cached=expeditionTurns.get(a);
    if(cached?.b!==b){cached={b,turn:createExpeditionJunctionTrajectory(a,b,a.toNodeId)};expeditionTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];
    for(const delta of [0,3.5,7,10.5,14]){
      const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);
      refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});
    }
    return {...turn,refs};
  }

  const bayHillReturnTurns=new WeakMap();
  function bayHillReturnTurnAt(progress,leg){
    if(!bayHillReturnOptical||!isBayHillReturnCircuitId(bayHillReturnCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=BAY_HILL_RETURN_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='bay-junction'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='bay-junction'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!isBayHillReturnTurn(a,b,a?.toNodeId))return null;
    let cached=bayHillReturnTurns.get(a);if(cached?.b!==b){cached={b,turn:createBayHillReturnTrajectory(a,b,a.toNodeId)};bayHillReturnTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5,21]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }

  const trackAlpineTurns=new WeakMap();
  function trackAlpineTurnAt(progress,leg){
    if(!trackAlpineOptical||!isTrackAlpineCircuitId(trackAlpineCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=TRACK_ALPINE_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='track-alpine-junction'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='track-alpine-junction'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!trackAlpinePair(a,b,a?.toNodeId,trackAlpineCircuitId))return null;
    let cached=trackAlpineTurns.get(a);if(cached?.b!==b){cached={b,turn:createTrackAlpineTrajectory(a,b,a.toNodeId,trackAlpineCircuitId)};trackAlpineTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }

  const leuvenFlandersTurns=new WeakMap();
  function leuvenFlandersTurnAt(progress,leg){
    if(!leuvenFlandersOptical||!isLeuvenFlandersCircuitId(leuvenFlandersCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=LEUVEN_FLANDERS_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='tuesday-flanders-junction'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='tuesday-flanders-junction'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!leuvenFlandersPair(a,b,a?.toNodeId,leuvenFlandersCircuitId))return null;
    let cached=leuvenFlandersTurns.get(a);if(cached?.b!==b){cached={b,turn:createLeuvenFlandersTrajectory(a,b,a.toNodeId,leuvenFlandersCircuitId)};leuvenFlandersTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }
  const greenfellSummitTurns=new WeakMap();
  function greenfellSummitTurnAt(progress,leg){
    if(!greenfellSummitOptical||!isGreenfellSummitCircuitId(greenfellSummitCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=GREENFELL_SUMMIT_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='hill-summit'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='hill-summit'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!greenfellSummitPair(a,b,a?.toNodeId,greenfellSummitCircuitId))return null;
    let cached=greenfellSummitTurns.get(a);if(cached?.b!==b){cached={b,turn:createGreenfellSummitTrajectory(a,b,a.toNodeId,greenfellSummitCircuitId)};greenfellSummitTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }
  const pineHillGateTurns=new WeakMap();
  function pineHillGateTurnAt(progress,leg){
    if(!pineHillGateOptical||!isPineHillGateCircuitId(pineHillGateCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=PINE_HILL_GATE_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='hill-gate'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='hill-gate'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!pineHillGatePair(a,b,a?.toNodeId,pineHillGateCircuitId))return null;
    let cached=pineHillGateTurns.get(a);if(cached?.b!==b){cached={b,turn:createPineHillGateTrajectory(a,b,a.toNodeId,pineHillGateCircuitId)};pineHillGateTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5,21]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }
  const stelvioGateTurns=new WeakMap();
  function stelvioGateTurnAt(progress,leg){
    if(!stelvioGateOptical||!isStelvioGateCircuitId(stelvioGateCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=STELVIO_GATE_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='stelvio-gate'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='stelvio-gate'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!stelvioGatePair(a,b,a?.toNodeId,stelvioGateCircuitId))return null;
    let cached=stelvioGateTurns.get(a);if(cached?.b!==b){cached={b,turn:createStelvioGateTrajectory(a,b,a.toNodeId,stelvioGateCircuitId)};stelvioGateTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5,21]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }

  const valleyJunctionTurns=new WeakMap();
  function valleyJunctionTurnAt(progress,leg){
    if(!valleyJunctionOptical||!isValleyJunctionCircuitId(valleyJunctionCircuitId)||!plannedLegs||finite||raceMode)return null;
    const local=progress-leg.startMeters,r=VALLEY_JUNCTION_RANGE;let a,b,offset;
    if(local<=r&&leg.previousLeg?.toNodeId==='valley-junction'){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r&&leg.toNodeId==='valley-junction'){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!valleyJunctionPair(a,b,a?.toNodeId,valleyJunctionCircuitId))return null;
    let cached=valleyJunctionTurns.get(a);if(cached?.b!==b){cached={b,turn:createValleyJunctionTrajectory(a,b,a.toNodeId,valleyJunctionCircuitId)};valleyJunctionTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5,21]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }

  // Only the exact closed, full Azure/Crown bridge itineraries; no free turn,
  // race/time trial, route shortcut or timer changes. The node stays the start/finish.
  const swiftBridgeCircuit=swiftBridgeOptical&&!finite&&!raceMode&&plannedLegs?.length===3&&
    plannedLegs.every(p=>p.routeLengthMeters===undefined||p.routeLengthMeters===segments.get(p.edgeId).lengthMeters)&&
    ['azure','crown'].some(area=>{const base='scenicloop-'+area+'-',forward=[base+'water-bridge',base+'2',base+'3'].join('|'),reverse=['-'+base+'3','-'+base+'2','-'+base+'water-bridge'].join('|');return startNodeId===base+'n0'&&(signature===forward||signature===reverse);});
  const swiftBridgeTurns=new WeakMap();
  function swiftBridgeTurnAt(progress,leg){
    if(!swiftBridgeCircuit)return null;
    const local=progress-leg.startMeters,r=SWIFT_BRIDGE_TURN_RANGE;let a,b,offset;
    if(local<=r+EPSILON&&leg.previousLeg){a=leg.previousLeg;b=leg;offset=local;}
    else if(local>=leg.lengthMeters-r-EPSILON){a=leg;b=nextTurnLeg(leg);offset=local-leg.lengthMeters;}
    if(!a||!b)return null;
    let cached=swiftBridgeTurns.get(a);if(cached?.b!==b){cached={b,turn:createSwiftBridgeTrajectory(a,b)};swiftBridgeTurns.set(a,cached);}
    const turn=cached.turn?.sample(offset);if(!turn)return null;
    const refs=[];for(const delta of [0,3.5,7,10.5,14,17.5]){const ar=surfaceForLeg(a,a.lengthMeters-delta),br=surfaceForLeg(b,delta);refs.push({id:ar.id,ratio:ar.ratio},{id:br.id,ratio:br.ratio});}
    return {...turn,refs};
  }
  function sampleAt(progressMeters) {
    const target = Number(progressMeters);
    if (!Number.isFinite(target) || target < 0) throw new Error('progressMeters must be a non-negative finite number');
    const routeProgress = finite ? Math.min(target, plannedDistanceMeters) : target;
    const leg = legForProgress(routeProgress);
    const result=sampleLeg(leg,routeProgress-leg.startMeters);
    const turn=darrowbyTurnAt(routeProgress,leg)??expeditionTurnAt(routeProgress,leg)??windTurnAt(routeProgress,leg)??hillTurnAt(routeProgress,leg)??bayHillReturnTurnAt(routeProgress,leg)??trackAlpineTurnAt(routeProgress,leg)??leuvenFlandersTurnAt(routeProgress,leg)??greenfellSummitTurnAt(routeProgress,leg)??pineHillGateTurnAt(routeProgress,leg)??stelvioGateTurnAt(routeProgress,leg)??valleyJunctionTurnAt(routeProgress,leg)??swiftBridgeTurnAt(routeProgress,leg);
    return turn?{...result,x:turn.x,z:turn.z}:result;
  }

  function surfaceForLeg(leg, localProgressMeters) {
    const local=Math.max(0,Math.min(leg.lengthMeters,localProgressMeters));
    const retrace=leg.segment.surfaceRetrace;
    if(retrace){
      const original=surfaceForLeg(retrace.parent,retrace.start-local);
      // Keep the side of the road at the actual turn, then ease into the
      // selected lane in the opposite direction instead of jumping 3.5 m.
      const t=Math.min(1,local/9), swap=2*t*t*(3-2*t)-1;
      return {...original,direction:-original.direction,laneFactor:original.laneFactor*swap};
    }
    const reversed=leg.reversed?-1:1, ratio=reversed<0 ? 1-local/leg.segment.lengthMeters : local/leg.segment.lengthMeters;
    const source=leg.segment.surfaceSource;
    return source ? {id:source.id,ratio:source.from+(source.to-source.from)*ratio,direction:reversed*Math.sign(source.to-source.from),laneFactor:1}
      : {id:leg.edgeId,ratio,direction:reversed,laneFactor:1};
  }

  function borderClosureContactAt(progress,leg){
    if(!borderClosurePlan||leg.edgeId!=='tuesday-border-close'||leg.reversed)return null;
    const local=progress-leg.startMeters,remaining=leg.lengthMeters-local;
    // Leave the actual start, finish, and all other road locations untouched.
    if(remaining>12+1e-8||remaining<=1e-8)return null;
    const f=Math.max(0,Math.min(1,(12-remaining)/3)),w=.05+.85*f*f*(3-2*f);
    const a=sampleLeg(leg,local-w),b=local+w<=leg.lengthMeters?sampleLeg(leg,local+w):sampleLeg(borderClosurePlan.next,local+w-leg.lengthMeters),p=sampleLeg(leg,local);
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);if(!(n>1e-8))return null;
    // Exactly the existing ribbon's smooth lane convergence over its last 7m.
    const u=Math.max(0,Math.min(1,(1-local/leg.lengthMeters)*borderClosurePlan.mapLength/7)),laneFactor=u*u*(3-2*u);
    return {x:p.x,z:p.z,tx:dx/n,tz:dz/n,nodeId:'tuesday-border-start',refs:borderClosurePlan.refs,laneFactor,borderClosureOptical:true};
  }

  function sampleSurfaceAt(progressMeters) {
    const number=Number(progressMeters);
    const target=Number.isFinite(number)?Math.max(0,number):0;
    const progress=finite?Math.min(target,plannedDistanceMeters):target;
    const leg=legForProgress(progress,true);
    const ref=surfaceForLeg(leg,progress-leg.startMeters);
    const village=darrowbyTurnAt(progress,leg);if(village)ref.junctionTurn=village;
    const expedition=expeditionTurnAt(progress,leg)??borderClosureContactAt(progress,leg);if(expedition)ref.expeditionTurn=expedition;
    const turn=windTurnAt(progress,leg);if(turn)ref.windTurn=turn;
    const hill=hillTurnAt(progress,leg);if(hill)ref.hillTurn=hill;
    if(!expedition&&!turn&&!hill){const bay=bayHillReturnTurnAt(progress,leg)??trackAlpineTurnAt(progress,leg)??leuvenFlandersTurnAt(progress,leg)??greenfellSummitTurnAt(progress,leg)??pineHillGateTurnAt(progress,leg)??stelvioGateTurnAt(progress,leg)??valleyJunctionTurnAt(progress,leg)??swiftBridgeTurnAt(progress,leg);if(bay)ref.expeditionTurn=bay;}
    if(ref.id==='track-loop' && !finite && plannedLegs?.length===1)ref.keepLapLane=true;
    return ref;
  }

  function getState() {
    const localProgressMeters = Math.max(0, cumulativeProgressMeters - currentLeg.startMeters);
    const distanceToJunctionMeters = Math.max(0, currentLeg.lengthMeters - localProgressMeters);
    const reachesJunction = currentLeg.lengthMeters >= currentLeg.segment.lengthMeters - EPSILON;
    const junction = reachesJunction ? junctions.get(currentLeg.toNodeId) : null;
    const inDecisionStrip = !!junction && distanceToJunctionMeters <= control.decisionStripMeters + EPSILON;
    const announced = !!junction && (currentLeg.announced || distanceToJunctionMeters <= control.announceDistanceMeters + EPSILON);
    return {
      startNodeId,
      currentNodeId,
      direction,
      planned: !!plannedLegs,
      circuitLeg: plannedLegs ? currentLeg.planIndex : null,
      plannedNextEdgeId: plannedLegs && !(finite && currentLeg.planIndex === plannedLegs.length - 1)
        ? plannedLegs[(currentLeg.planIndex + 1) % plannedLegs.length].edgeId : null,
      finite,
      finished: routeFinished,
      finishNodeId: finite ? plannedFinishNodeId : null,
      routeDistanceMeters: finite ? plannedDistanceMeters : null,
      remainingDistanceMeters: finite ? Math.max(0, plannedDistanceMeters - cumulativeProgressMeters) : null,
      segmentId: currentLeg.edgeId,
      fromNodeId: currentLeg.fromNodeId,
      toNodeId: currentLeg.toNodeId,
      segmentProgressMeters: localProgressMeters,
      segmentLengthMeters: currentLeg.lengthMeters,
      progressMeters: cumulativeProgressMeters,
      position: sampleLeg(currentLeg, localProgressMeters),
      junction: junction ? {
        id: currentLeg.toNodeId,
        name: junction.name || currentLeg.toNodeId,
        distanceToJunctionMeters,
        announced,
        insideDecisionStrip: inDecisionStrip,
        cadenceStoppedMs: currentLeg.cadenceStoppedMs,
        chosenBranch: currentLeg.chosenBranch,
        selectedChoiceId: currentLeg.remoteBranchSelection?.choiceId??null,
        choices: plannedLegs ? [] : branchesAt(currentLeg.toNodeId,currentLeg.edgeId,currentLeg.reversed).map(branch => ({
          direction: branch.side, edgeId: branch.edge, choiceId:branch.choiceId, reverse:branch.reverse, default:branch.default===true,
          label: branch.label || segments.get(branch.edge)?.name || branch.edge
        }))
      } : null
    };
  }

  function advance(distanceMeters, { cadenceRpm = null, elapsedMs = 0 } = {}) {
    let remainingMeters = Number(distanceMeters);
    let remainingElapsedMs = Number(elapsedMs);
    if (!Number.isFinite(remainingMeters) || remainingMeters < 0) throw new Error('distanceMeters must be a non-negative finite number');
    if (!Number.isFinite(remainingElapsedMs) || remainingElapsedMs < 0) throw new Error('elapsedMs must be a non-negative finite number');
    if (routeFinished) return { events: [], state: getState() };
    if (finite) remainingMeters = Math.min(remainingMeters, Math.max(0, plannedDistanceMeters - cumulativeProgressMeters));
    const events = [];
    let guard = 0;
    while (remainingMeters > EPSILON || currentLeg.lengthMeters - (cumulativeProgressMeters - currentLeg.startMeters) <= EPSILON) {
      if (++guard > 100000) throw new Error('Could not advance route: graph traversal exceeded 100000 segments');
      const localProgress = Math.max(0, cumulativeProgressMeters - currentLeg.startMeters);
      const distanceToJunction = Math.max(0, currentLeg.lengthMeters - localProgress);
      const reachesJunction = currentLeg.lengthMeters >= currentLeg.segment.lengthMeters - EPSILON;
      const junction = reachesJunction ? junctions.get(currentLeg.toNodeId) : null;
      const announcementMeters = control.announceDistanceMeters;
      if (junction && !currentLeg.announced && distanceToJunction <= announcementMeters + EPSILON) {
        currentLeg.announced = true;
        events.push({ type: 'junction-approaching', junctionId: currentLeg.toNodeId, junctionName: junction.name || currentLeg.toNodeId, segmentId: currentLeg.edgeId, distanceToJunctionMeters: distanceToJunction, announceDistanceMeters: announcementMeters });
      }

      if (remainingMeters <= EPSILON && distanceToJunction > EPSILON) break;
      const stepMeters = Math.min(remainingMeters, distanceToJunction);
      const stripStart = Math.max(0, currentLeg.lengthMeters - control.decisionStripMeters);
      const overlapStart = Math.max(localProgress, stripStart);
      const overlapEnd = Math.min(localProgress + stepMeters, currentLeg.lengthMeters);
      const overlapMeters = Math.max(0, overlapEnd - overlapStart);
      const inStripAtRest = stepMeters <= EPSILON && localProgress >= stripStart - EPSILON;
      const lowCadence = cadenceRpm !== null && Number.isFinite(Number(cadenceRpm)) && Number(cadenceRpm) < control.pauseBelowRpm;
      if (junction && (overlapMeters > 0 || inStripAtRest)) {
        if (lowCadence) {
          const timeFraction = stepMeters > EPSILON ? Math.min(1, overlapMeters / stepMeters) : 1;
          currentLeg.cadenceStoppedMs += remainingElapsedMs * timeFraction;
        } else if (cadenceRpm !== null) currentLeg.cadenceStoppedMs = 0;
      }
      const elapsedInStep = stepMeters > EPSILON && remainingMeters > EPSILON
        ? remainingElapsedMs * Math.min(1, stepMeters / remainingMeters)
        : (stepMeters <= EPSILON ? remainingElapsedMs : 0);
      remainingElapsedMs = Math.max(0, remainingElapsedMs - elapsedInStep);
      remainingMeters = Math.max(0, remainingMeters - stepMeters);
      cumulativeProgressMeters += stepMeters;

      const afterDistance = currentLeg.lengthMeters - (cumulativeProgressMeters - currentLeg.startMeters);
      if (junction && !currentLeg.announced && afterDistance <= announcementMeters + EPSILON) {
        currentLeg.announced = true;
        events.push({ type: 'junction-approaching', junctionId: currentLeg.toNodeId, junctionName: junction.name || currentLeg.toNodeId, segmentId: currentLeg.edgeId, distanceToJunctionMeters: afterDistance, announceDistanceMeters: announcementMeters });
      }
      if (afterDistance > EPSILON) break;

      currentNodeId = currentLeg.toNodeId;
      if (finite && currentLeg.planIndex === plannedLegs.length - 1) {
        cumulativeProgressMeters = plannedDistanceMeters;
        routeFinished = true;
        events.push({ type: 'route-finished', finishNodeId: plannedFinishNodeId, progressMeters: cumulativeProgressMeters });
        break;
      }
      const nextPlanIndex=plannedLegs ? (currentLeg.planIndex + 1) % plannedLegs.length : null;
      const branch = plannedLegs ? {edgeId:plannedLegs[nextPlanIndex].edgeId,side:null,diverted:false} : chooseNextEdge(currentNodeId, currentLeg.edgeId, currentLeg.cadenceStoppedMs, (currentLeg.remoteBranchSelection?.choiceId??currentLeg.remoteBranchSelection?.side), currentLeg.reversed);
      if(!branch){
        routeFinished=true;events.push({type:'route-finished',finishNodeId:currentNodeId,progressMeters:cumulativeProgressMeters});break;
      }
      currentLeg.chosenBranch = { edgeId: branch.edgeId, side: branch.side, reverse:branch.reverse, diverted: branch.diverted };
      const decision = { progressMeters: cumulativeProgressMeters, nodeId: currentNodeId, ...currentLeg.chosenBranch, cadenceStoppedMs: currentLeg.cadenceStoppedMs };
      decisions.push(decision);
      if (junction) events.push({ type: 'junction-choice', junctionId: currentNodeId, junctionName: junction.name || currentNodeId, segmentId: branch.edgeId, side: branch.side, diverted: branch.diverted, cadenceStoppedMs: currentLeg.cadenceStoppedMs });
      completedLegs.push(currentLeg);
      completedSurfaceLegs.push({leg:currentLeg,end:cumulativeProgressMeters});
      const previousLeg=currentLeg;
      currentLeg = makeLeg(branch.edgeId, currentNodeId, cumulativeProgressMeters, nextPlanIndex,branch.reverse??null);
      currentLeg.previousLeg=previousLeg;
      if (remainingMeters <= EPSILON) break;
    }
    return { events, state: getState() };
  }

  function turnAround() {
    if (plannedLegs) return { type: 'turnaround-unavailable', reason: 'planned-circuit' };
    if(currentLeg.segment.allowedDirections&&!currentLeg.segment.allowedDirections[currentLeg.reversed?'forward':'reverse'])
      return {type:'turnaround-unavailable',reason:'one-way'};
    const local = Math.max(0, cumulativeProgressMeters - currentLeg.startMeters);
    const previousNodeId = currentLeg.fromNodeId;
    direction = direction === 'forward' ? 'reverse' : 'forward';
    currentLeg.cadenceStoppedMs = 0;
    currentLeg.announced = false;
    if (local <= EPSILON) {
      currentNodeId = previousNodeId;
      currentLeg = makeLeg(chooseInitialEdge(currentNodeId), currentNodeId, cumulativeProgressMeters);
      return { type: 'turnaround', direction, position: getState().position };
    }

    const retrace = currentLeg;
    completedSurfaceLegs.push({leg:retrace,end:cumulativeProgressMeters});
    const start = sampleLeg(retrace, local);
    const id = `turnaround-${Math.round(cumulativeProgressMeters)}-${segments.size}`;
    const turnNodeId = `${id}-start`;
    const spacing = Math.max(2, Math.ceil(local / 25));
    const mapPoints = [], elevationProfile = [];
    for (let index = 0; index <= spacing; index++) {
      const backtrack = local * (1 - index / spacing);
      const point = sampleLeg(currentLeg, backtrack);
      mapPoints.push([point.x, point.z]);
      elevationProfile.push([local - backtrack, point.elevationMeters]);
    }
    nodes.set(turnNodeId, { id: turnNodeId, x: start.x, y: start.z, elevationMeters: start.y });
    incident.set(turnNodeId, []);
    const segment = { id, from: turnNodeId, to: previousNodeId, lengthMeters: local, kind: start.surfaceKind, mapPoints, points: mapPoints, elevationProfile, profile: elevationProfile, sampleElevation: createElevationProfileSampler(elevationProfile), surfaceRetrace: { parent: retrace, start: local } };
    if (retrace.segment.nativePoseAt) {
      segment.nativePoseAt=distance=>sampleLeg(retrace,local-distance);
      segment.nativeGradeAt=distance=>-sampleLeg(retrace,local-distance).nativeGradePercent;
      segment.sampleElevation=distance=>segment.nativePoseAt(distance).elevationMeters;
    } else if (retrace.segment.sharedRoad) {
      // Evaluate the parent leg's path directly instead of cutting curves on
      // the turnaround's 25-metre sampled profile.
      segment.sharedRoad = { sample: ratio => sampleLeg(retrace, local * (1 - ratio)) };
      segment.sampleElevation = distance => sampleLeg(retrace, local - distance).elevationMeters;
    }
    segments.set(id, segment);
    incident.get(turnNodeId).push(id);
    incident.get(previousNodeId).push(id);
    currentNodeId = turnNodeId;
    currentLeg = makeLeg(id, turnNodeId, cumulativeProgressMeters);
    return { type: 'turnaround', direction, position: getState().position };
  }

  function selectNextBranch(side, junctionId) {
    const state = getState();
    const junction = state.junction;
    if (plannedLegs || !junction?.announced || junction.id !== junctionId) return false;
    const choices=branchesAt(junctionId,currentLeg.edgeId,currentLeg.reversed);
    const branch=choices.find(option=>option.choiceId===side)||choices.find(option=>option.side===side);
    if (!branch) return false;
    currentLeg.remoteBranchSelection = { side:branch.side, edgeId:branch.edge, choiceId:branch.choiceId };
    return { junctionId, side:branch.side, choiceId:branch.choiceId, edgeId:branch.edge, label: branch.label || segments.get(branch.edge)?.name || branch.edge };
  }

  return { sampleAt, sampleSurfaceAt, advance, getState, turnAround, selectNextBranch };
}
