import { compileWorldCircuit, WORLD_CIRCUITS } from './world-circuits.js?v=71';
import {migrateHillGateCircuit} from './hill-gate-roundabout.mjs?v=3';
import { WORLD_MAP_GRAPH, VENTOUX_WORLD_TRIALS, ALBULA_WORLD_TRIALS } from './world-map-graph.js?v=66';
import { worldMountainTrials,withWorldMountainSlice,findLegacyWorldMountainCombination } from './world-mountain-catalogue.mjs?v=8';
export { withWorldMountainSlice };
import { SCENIC_WORLD_POINTS } from './scenic-world-itineraries.mjs?v=2';
import { HERRIOT_TIME_TRIALS } from './james-herriot-itineraries.mjs';
import { herriotPhysicalCourseRevision } from './herriot-course-revision.mjs';
import {presentFlandersRoute} from './flanders-route-presentation.mjs?v=1';


const BASE_WORLD_TIME_TRIALS = [
  { id: 'tt-coast-sprint', name: 'Coast Sprint', category: 'flat', terrainType: 'coastal', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Bay Junction', edges: ['coast-west'] },
  { id: 'tt-coastline-tempo', name: 'Coastline Tempo', category: 'flat', terrainType: 'coastal', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'East Bay', edges: ['coast-west', 'coast-east'] },
  { id: 'tt-crosswind-coast', name: 'Crosswind Coast', category: 'flat', terrainType: 'wind-exposed', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'East Bay', edges: ['windy-canyon', 'coast-east'] },
  { id: 'tt-leuven-rolling', name: 'Leuven Â· City & Short Climbs', category: 'hilly', terrainType: 'city-climbs', start: 'leuven-city-start', startLabel: 'Leuven start', finishLabel: 'Leuven finish', edges: ['leuven-city-route'] },
  { id: 'tt-flanders-classic', name: 'Flanders Classic', category: 'hilly', terrainType: 'flanders-rolling', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Flanders finish', edges: ['tuesday-flanders-route'] },
  { id: 'tt-pienza-hills', name: 'Pienza Hills', category: 'hilly', terrainType: 'tuscan-hills', start: 'pienza-start', startLabel: 'Pienza start', finishLabel: 'Pienza finish', edges: ['pienza-route'] },
  { id: 'tt-borderlands-epic', name: 'Borderlands Epic', category: 'hilly', terrainType: 'border-hills', start: 'tuesday-border-start', startLabel: 'Borderlands start', finishLabel: 'Borderlands finish', edges: ['tuesday-border-route'] },
  { id: 'tt-greenfell-summit', name: 'Greenfell Â· klim', category: 'mountain', catalogueKind: 'climb', terrainType: 'greenfell-climb', start: 'hill-gate', startLabel: 'Greenfell voet', finishLabel: 'Greenfell top', edges: ['greenfell-climb'] },
  { id: 'tt-stelvio-pass', name: 'Stelvio Â· klim', category: 'mountain', catalogueKind: 'climb', terrainType: 'alpine-climb', start: 'stelvio-gate', startLabel: 'Stelvio voet', finishLabel: 'Stelvio pas', edges: ['stelvio-ai-climb'] },
  { id: 'tt-coast-to-stelvio', name: 'Coast to Stelvio', category: 'mountain', terrainType: 'coast-greenfell-stelvio', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Stelvio Pass', edges: ['coast-west', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', '-stelvio-gate-to-hill', 'stelvio-ai-climb'] },
  { id: 'tt-remco-flanders-borderlands', name: 'Flanders to Borderlands', category: 'hilly', challengeTier: 'remco', terrainType: 'flanders-borderlands', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Borderlands start', edges: ['tuesday-flanders-route', 'tuesday-flanders-close', '-tuesday-flanders-access', 'tuesday-flanders-to-border', 'flanders-ridge-to-border-start', 'tuesday-border-route', 'tuesday-border-close'] },
  { id: 'tt-remco-coast-stelvio', name: 'Coast to Stelvio Â· Greenfell', category: 'mountain', challengeTier: 'remco', terrainType: 'coast-greenfell-stelvio', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Stelvio Pass', edges: ['windy-canyon', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', 'greenfell-climb', 'greenfell-descent', 'hill-to-bay', 'coast-to-track', 'alpine-junction-to-stelvio-gate', 'stelvio-ai-climb'] },
  { id: 'tt-remco-coast-stelvio-valley', name: 'Coast to Stelvio Â· Valley Finish', category: 'mountain', challengeTier: 'remco', terrainType: 'coast-greenfell-stelvio-descent', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Track Alpine Junction', edges: ['windy-canyon', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', 'greenfell-climb', 'greenfell-descent', 'hill-to-bay', 'coast-to-track', 'alpine-junction-to-stelvio-gate', 'stelvio-ai-climb', 'stelvio-ridge-continuation', 'stelvio-valley-return'] },
  { id: 'tt-remco-flanders-pienza', name: 'Flanders, Borderlands & Pienza', category: 'mountain', challengeTier: 'remco', terrainType: 'flanders-borderlands-pienza', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Pienza finish', edges: ['tuesday-flanders-route', 'tuesday-flanders-close', '-tuesday-flanders-access', 'tuesday-flanders-to-border', 'flanders-ridge-to-border-start', 'tuesday-border-route', 'border-finish-to-pienza-low', 'border-pienza-common-tail', 'border-pienza-entry-south', 'pienza-close', 'pienza-route'] }
 ,...SCENIC_WORLD_POINTS
];
// Keep old hidden course IDs and archive distance after realigning the eastern
// Moorland road. The current playable window goes from its original 1350m
// anchor to the real Reeth junction; old archived records remain independent.
const legacyMoorlandIds=new Set(['tt-mountain-herriot-moor-return-profile-1-up','tt-mountain-herriot-moor-return-profile-1-down']);
const legacyMoorlandSource=WORLD_MAP_GRAPH.segments.find(e=>e.id==='herriot-moor-return');
const legacyMoorlandTrials=[...legacyMoorlandIds].map(id=>{
 const down=id.endsWith('-down'),slice='mountain-window-'+id.slice(3);
 return {id,name:'Moorland road · klim 1'+(down?' · afdaling':''),category:'mountain',terrainType:'yorkshire-dales',
  catalogueKind:down?'descent':'climb',start:slice+(down?'-b':'-a'),startLabel:down?'Boveneinde':'Begin klimdeel',finishLabel:down?'Einde afdaling':'Einde klimdeel',
  edges:[(down?'-':'')+slice],mountainSlice:{edgeId:legacyMoorlandSource.id,from:1350,to:legacyMoorlandSource.lengthMeters},mountainRoute:true,
  region:'Yorkshire Dales',countryCodes:['GB'],catalogHidden:true,legacyDistanceMeters:1855.6509156381267};
});
export const WORLD_TIME_TRIALS=Object.freeze([...BASE_WORLD_TIME_TRIALS,...VENTOUX_WORLD_TRIALS,...ALBULA_WORLD_TRIALS,...HERRIOT_TIME_TRIALS,...legacyMoorlandTrials,
 ...worldMountainTrials(WORLD_MAP_GRAPH,[...WORLD_CIRCUITS,...BASE_WORLD_TIME_TRIALS]).filter(trial=>!legacyMoorlandIds.has(trial.id))].map(route=>presentFlandersRoute(route,WORLD_MAP_GRAPH)));

export function findWorldTimeTrial(id){
 const known=WORLD_TIME_TRIALS.find(trial=>trial.id===id);
 if(known)return known;
 const legacy=findLegacyWorldMountainCombination(WORLD_MAP_GRAPH,[...WORLD_CIRCUITS,...BASE_WORLD_TIME_TRIALS],id);
 return legacy?presentFlandersRoute(legacy,WORLD_MAP_GRAPH):null;
}

/** Translation source labels keyed by stable terrain IDs; route records keep only the IDs. */
export const WORLD_TIME_TRIAL_TERRAIN_LABELS = Object.freeze({
  'yorkshire-dales': 'Yorkshire Dales',
  coastal: 'Coastal roads and flat bays',
  'wind-exposed': 'Exposed coastal roads',
  'city-climbs': 'City streets and short climbs',
  'flanders-rolling': 'Rolling Flanders roads',
  'tuscan-hills': 'Tuscan rolling hills',
  'border-hills': 'Borderlands hills',
  'greenfell-climb': 'Sustained Greenfell climb',
  'alpine-climb': 'Long alpine climb',
  'coast-greenfell-stelvio': 'Coast, Greenfell and Stelvio',
  'coast-greenfell-stelvio-descent': 'Coast, Greenfell, Stelvio and valley descent',
  'flanders-borderlands': 'Rolling Flanders and Borderlands roads',
  'flanders-borderlands-pienza': 'Flanders, Borderlands and Tuscan hills',
  'personal-mixed': 'Personal mixed roads',
});

export function compileWorldTimeTrial(graph, trial) {
  graph=graph.windyBayBaseGraph??graph;
  if (!trial || typeof trial.id !== 'string' || !trial.id.startsWith('tt-') ||
      !['flat', 'hilly', 'mountain'].includes(trial.category) ||
      !Array.isArray(trial.edges) || trial.edges.length === 0 ||
      trial.edges.some(edge => typeof edge !== 'string' || !edge || edge === '-') ||
      new Set(trial.edges).size !== trial.edges.length) {
    throw new Error('Time trials need a stable ID, category and at least one route edge.');
  }
  if(legacyMoorlandIds.has(trial.id)){
    const parent=graph.segments.find(e=>e.id==='herriot-moor-return'),down=trial.id.endsWith('-down');
    if(!parent||parent.lengthMeters<=1350)throw new Error('Legacy Moorland course source missing');
    const revision=herriotPhysicalCourseRevision(graph,[{edgeId:parent.id,fromNodeId:down?parent.to:parent.from,toNodeId:down?parent.from:parent.to,edge:parent}],`herriot-moor-legacy-r2-${Math.round(1350*10000)}-${Math.round(parent.lengthMeters*10000)}`);
    trial={...trial,mountainSlice:{edgeId:parent.id,from:1350,to:parent.lengthMeters},courseRevision:revision,recordKey:trial.id+'@'+revision};
  }
  const migrated=migrateHillGateCircuit(graph,trial,{allowOpen:true});
  const compiled = compileWorldCircuit(withWorldMountainSlice(graph,migrated), migrated, { allowOpen: true, includeProfileLegs: true });
  if (!Number.isFinite(compiled.distanceMeters) || compiled.distanceMeters <= 0) {
    throw new Error(`Time trial ${trial.id} must have positive distance.`);
  }
  if (compiled.closed || compiled.finishNodeId === compiled.start) {
    throw new Error(`Time trial ${trial.id} must finish at a different node from its start.`);
  }
  return { ...compiled, type: 'time-trial' };
}

export function compileAllWorldTimeTrials(graph, trials = WORLD_TIME_TRIALS) {
  const ids = new Set();
  return trials.map(trial => {
    if (ids.has(trial?.id)) throw new Error(`Duplicate time-trial ID: ${trial?.id}`);
    ids.add(trial?.id);
    return compileWorldTimeTrial(graph, trial);
  });
}

const PERSONAL_TRIAL_MIN_DISTANCE_METERS = 5000;
const PERSONAL_TRIAL_MAX_DISTANCE_METERS = 120000;
const PERSONAL_TRIAL_MAX_ASCENT_METERS = 4000;

function personalTrialFingerprint(edges, finalLengthMeters) {
  const value = `${edges.join('|')}|${Math.round(finalLengthMeters)}`;
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(36);
}

/**
 * Build a finite, non-repeating time trial from mapped road sections. The last
 * section may stop partway through so the requested distance is exact.
 */
export function generatePersonalWorldTimeTrial(graph, requestedDistanceMeters, requestedAscentMeters) {
  graph=graph.windyBayBaseGraph??graph;
  const targetDistance = Number(requestedDistanceMeters), targetAscent = Number(requestedAscentMeters);
  if (!Number.isFinite(targetDistance) || targetDistance < PERSONAL_TRIAL_MIN_DISTANCE_METERS || targetDistance > PERSONAL_TRIAL_MAX_DISTANCE_METERS) {
    throw new RangeError('Personal time-trial distance must be between 5 and 120 km.');
  }
  if (!Number.isFinite(targetAscent) || targetAscent < 0 || targetAscent > PERSONAL_TRIAL_MAX_ASCENT_METERS) {
    throw new RangeError('Personal time-trial climbing must be between 0 and 4,000 m.');
  }
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.segments)) throw new TypeError('A connected route graph is required.');

  const directedEdgesByNode = new Map(graph.nodes.map(node => [node.id, []]));
  const profileCache = new Map();
  for (const edge of graph.segments) {
    if (!edge?.id || !Number.isFinite(Number(edge.lengthMeters)) || edge.lengthMeters <= 0 ||
        edge.from === edge.to || ['sand', 'trail', 'rail-route'].includes(edge.kind)) continue;
    for (const reverse of [false, true]) {
      if(graph.hillGateRoundabout&&edge.allowedDirections&&!edge.allowedDirections[reverse?'reverse':'forward'])continue;
      const from = reverse ? edge.to : edge.from, to = reverse ? edge.from : edge.to;
      const route = compileWorldCircuit(graph, {
        id: 'tt-personal-edge-profile', start: from,physicalGraphRoute:!!graph.hillGateRoundabout,
        edges: [reverse ? `-${edge.id}` : edge.id]
      }, { allowOpen: true, includeProfileLegs: true });
      const leg = route.profileLegs[0];
      const key = `${edge.id}:${reverse ? 'reverse' : 'forward'}`;
      const samples = [0], cumulative = [0];
      let previous = leg.sampleRecordedElevation(reverse ? edge.lengthMeters : 0);
      for (let distance = 25; distance < edge.lengthMeters; distance += 25) {
        const current = leg.sampleRecordedElevation(reverse ? edge.lengthMeters - distance : distance);
        samples.push(distance); cumulative.push(cumulative.at(-1) + Math.max(0, current - previous));
        previous = current;
      }
      const endElevation = leg.sampleRecordedElevation(reverse ? 0 : edge.lengthMeters);
      samples.push(edge.lengthMeters); cumulative.push(cumulative.at(-1) + Math.max(0, endElevation - previous));
      const ascentAt = distance => {
        const target = Math.max(0, Math.min(edge.lengthMeters, distance));
        let low = 0, high = samples.length - 1;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (samples[middle] <= target) low = middle; else high = middle - 1;
        }
        if (samples[low] === target || low === samples.length - 1) return cumulative[low];
        const heightAtTarget = leg.sampleRecordedElevation(reverse ? edge.lengthMeters - target : target);
        const heightAtGrid = leg.sampleRecordedElevation(reverse ? edge.lengthMeters - samples[low] : samples[low]);
        return cumulative[low] + Math.max(0, heightAtTarget - heightAtGrid);
      };
      const routeStartElevation=leg.sampleRecordedElevation(reverse?edge.lengthMeters:0);
      const routeEndElevation=leg.sampleRecordedElevation(reverse?0:edge.lengthMeters);
      profileCache.set(key, { edge, from, to, reverse, ascentAt, ascentMeters: cumulative.at(-1), startElevation:routeStartElevation, endElevation:routeEndElevation });
      directedEdgesByNode.get(from)?.push(profileCache.get(key));
    }
  }

  const desiredAscentRate = targetAscent / targetDistance;
  let beam = graph.nodes.map(node => ({ start: node.id, at: node.id, edges: [], used: new Set(), distance: 0, ascent: 0 }));
  let best = null;
  const maxDepth = Math.min(graph.segments.length, 28);
  for (let depth = 0; depth < maxDepth && beam.length; depth++) {
    const next = [];
    for (const state of beam) {
      for (const directed of directedEdgesByNode.get(state.at) || []) {
        if (state.used.has(directed.edge.id)) continue;
        const remaining = targetDistance - state.distance;
        const routeLength = Math.min(directed.edge.lengthMeters, remaining);
        const edgeAscent = directed.ascentAt(routeLength);
        const transitionAscent=state.edges.length?Math.max(0,directed.startElevation-state.endElevation):0;
        const totalAscent = state.ascent + edgeAscent + transitionAscent;
        const edgeToken = `${directed.reverse ? '-' : ''}${directed.edge.id}`;
        const edges = [...state.edges, edgeToken];
        if (routeLength >= remaining - 1e-6 && directed.to !== state.start) {
          const score = Math.abs(totalAscent - targetAscent) / Math.max(100, targetAscent);
          if (!best || score < best.score || (score === best.score && edges.join('|') < best.edges.join('|'))) {
            best = { start: state.start, edges, finalLengthMeters: routeLength, ascentMeters: totalAscent, finishNodeId: directed.to, score };
          }
          continue;
        }
        if (routeLength <= 0 || routeLength >= remaining) continue;
        const used = new Set(state.used); used.add(directed.edge.id);
        const distance = state.distance + directed.edge.lengthMeters;
        const ascent = state.ascent + directed.ascentMeters + transitionAscent;
        const ratePenalty = Math.abs(ascent / distance - desiredAscentRate) / Math.max(0.025, desiredAscentRate + 0.025);
        const progressPenalty = (targetDistance - distance) / targetDistance;
        next.push({ start: state.start, at: directed.to, edges, used, distance, ascent, endElevation:directed.endElevation, score: ratePenalty + progressPenalty * 0.16 });
      }
    }
    const perNode = new Map();
    next.sort((left, right) => left.score - right.score || left.edges.join('|').localeCompare(right.edges.join('|')));
    beam = [];
    for (const state of next) {
      const count = perNode.get(state.at) || 0;
      if (count >= 48) continue;
      perNode.set(state.at, count + 1); beam.push(state);
      if (beam.length >= 1000) break;
    }
  }
  if (!best) return null;

  const id = `tt-personal-${Math.round(targetDistance)}-${Math.round(targetAscent)}-${personalTrialFingerprint(best.edges, best.finalLengthMeters)}`;
  const startNode = graph.nodes.find(node => node.id === best.start);
  const full = compileWorldCircuit(graph, { id, name: 'Your personal time trial', category: 'hilly', terrainType: 'personal-mixed', physicalGraphRoute:!!graph.hillGateRoundabout, start: best.start, startLabel: startNode?.name || 'World-map start', finishLabel: 'Personal distance marker', edges: best.edges }, { allowOpen: true, includeProfileLegs: true });
  const lastLeg = full.legs.at(-1), lastProfileLeg = full.profileLegs.at(-1);
  lastLeg.routeLengthMeters = best.finalLengthMeters;
  const profileLegs = full.profileLegs.slice(0, -1).concat({
    ...lastProfileLeg,
    lengthMeters: best.finalLengthMeters,
    routeLengthMeters: best.finalLengthMeters,
    sampleElevation: distance => lastProfileLeg.sampleElevation(lastProfileLeg.reverse ? lastProfileLeg.edge.lengthMeters - distance : distance),
    sampleRecordedElevation: distance => lastProfileLeg.sampleRecordedElevation(lastProfileLeg.reverse ? lastProfileLeg.edge.lengthMeters - distance : distance),
    reverse: false
  });
  const elevationAt = progress => {
    const leg = profileLegs.find(item => progress <= item.startMeters + item.lengthMeters) || profileLegs.at(-1);
    const local = Math.min(leg.lengthMeters, Math.max(0, progress - leg.startMeters));
    return leg.sampleRecordedElevation(leg.reverse ? leg.edge.lengthMeters - local : local);
  };
  let ascentMeters = 0, previous = elevationAt(0);
  const distanceMeters = targetDistance;
  for (let distance = 25; distance < distanceMeters; distance += 25) {
    const current = elevationAt(distance);
    ascentMeters += Math.max(0, current - previous); previous = current;
  }
  ascentMeters += Math.max(0, elevationAt(distanceMeters) - previous);
  const averageAscentRate = ascentMeters / distanceMeters;
  const category = averageAscentRate < 0.004 ? 'flat' : averageAscentRate >= 0.012 ? 'mountain' : 'hilly';
  return {
    ...full, name: 'Your personal time trial', category, terrainType: 'personal-mixed',
    finishLabel: `Finish Â· ${(distanceMeters / 1000).toFixed(1)} km marker`,
    distanceMeters, ascentMeters, profileLegs, closed: false,
    ...(graph.hillGateRoundabout?{groupedClimbs:hillGateRouteClimbs(graph,full.legs)}:{}),
    personalGoals: { distanceMeters: targetDistance, ascentMeters: targetAscent }
  };
}

export function getWorldTimeTrialRecords(activities = [], course = null) {
  const records = new Map();
  for (const activity of Array.isArray(activities) ? activities : []) {
    const result = activity?.timeTrial;
    const routeId = result?.routeId;
    const timeSeconds = Number(result?.finishTimeSeconds);
    const courseDistance = Number(result?.distanceMeters);
    const riddenDistance = Number(activity?.distanceMeters);
    if (activity?.saved === false || !routeId || result?.status !== 'finished' ||
        !Number.isFinite(timeSeconds) || timeSeconds <= 0 || !Number.isFinite(courseDistance) || courseDistance <= 0 ||
        !Number.isFinite(riddenDistance) || riddenDistance + 1 < courseDistance) continue;
    const revision=result.courseRevision??null;
    if (course && (routeId !== course.id || Math.abs(courseDistance - course.distanceMeters) > 1 || revision!==(course.courseRevision??null))) continue;
    const recordKey=!course&&revision?routeId+'@'+revision:routeId;
    const previous = records.get(recordKey);
    if (!previous || timeSeconds < previous.timeSeconds) {
      records.set(recordKey, {
        routeId,...(revision?{courseRevision:revision}:{}),
        activityId: String(activity.id || ''),
        startedAt: activity.startedAt || null,
        timeSeconds,
        distanceMeters: courseDistance,
        samples: Array.isArray(activity.samples) ? activity.samples : [],
        averageSpeedKph: courseDistance / timeSeconds * 3.6
      });
    }
  }
  return records;
}

export function getElapsedTimeAtDistance(samples = [], targetDistanceMeters = 0) {
  const target = Number(targetDistanceMeters);
  if (!Number.isFinite(target) || target < 0) return null;
  const measured = (Array.isArray(samples) ? samples : [])
    .map(sample => ({ distance: Number(sample?.distanceMeters), elapsed: Number(sample?.elapsed) }))
    .filter(sample => Number.isFinite(sample.distance) && sample.distance >= 0 && Number.isFinite(sample.elapsed) && sample.elapsed >= 0)
    .sort((left, right) => left.distance - right.distance || left.elapsed - right.elapsed);
  if (!measured.length || target > measured.at(-1).distance) return null;
  let before = measured[0];
  if (target === 0) return before.distance === 0 ? before.elapsed : null;
  if (target < before.distance) return null;
  if (target === before.distance) return before.elapsed;
  for (let index = 1; index < measured.length; index++) {
    const after = measured[index];
    if (target <= after.distance) {
      const span = after.distance - before.distance;
      const fraction = span > 0 ? (target - before.distance) / span : 0;
      return before.elapsed + (after.elapsed - before.elapsed) * fraction;
    }
    before = after;
  }
  return null;
}

export function summarizeTimeTrialSplits(samples = [], distanceMeters = 0, elapsedSeconds = 0, routeDistanceMeters = Infinity, finish = false) {
  const measured = (Array.isArray(samples) ? samples : [])
    .map(sample => ({ distance: Number(sample?.distanceMeters), elapsed: Number(sample?.elapsed) }))
    .filter(sample => Number.isFinite(sample.distance) && sample.distance >= 0 && Number.isFinite(sample.elapsed) && sample.elapsed >= 0)
    .sort((left, right) => left.distance - right.distance || left.elapsed - right.elapsed);
  const atDistance = target => {
    if (!measured.length) return target <= 0 ? 0 : null;
    let before = measured[0];
    if (target <= before.distance) return before.elapsed;
    for (let index = 1; index < measured.length; index++) {
      const after = measured[index];
      if (target <= after.distance) {
        const span = after.distance - before.distance;
        const fraction = span > 0 ? (target - before.distance) / span : 0;
        return before.elapsed + (after.elapsed - before.elapsed) * fraction;
      }
      before = after;
    }
    return null;
  };
  const distance = Math.min(Math.max(0, Number(distanceMeters) || 0), Number(routeDistanceMeters) || Infinity);
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const completed = [];
  let startDistanceMeters = 0, startElapsedSeconds = 0;
  for (let boundary = 1000; boundary <= distance + 1e-6; boundary += 1000) {
    const boundaryTime = atDistance(boundary);
    if (boundaryTime == null) break;
    completed.push({ number: completed.length + 1, startDistanceMeters, distanceMeters: boundary - startDistanceMeters, timeSeconds: Math.max(0, boundaryTime - startElapsedSeconds), finish: false });
    startDistanceMeters = boundary;
    startElapsedSeconds = boundaryTime;
  }
  const partialDistanceMeters = Math.max(0, distance - startDistanceMeters);
  const currentTime = partialDistanceMeters > 0 ? Math.max(0, elapsed - startElapsedSeconds) : 0;
  if (finish && partialDistanceMeters > 1) {
    completed.push({ number: completed.length + 1, startDistanceMeters, distanceMeters: partialDistanceMeters, timeSeconds: currentTime, finish: true });
    return { completed, current: null };
  }
  return {
    completed,
    current: { number: completed.length + 1, startDistanceMeters, distanceMeters: partialDistanceMeters, timeSeconds: currentTime, finish: false }
  };
}

import {hillGateRouteClimbs} from './hill-gate-climb-group.mjs?v=1';
