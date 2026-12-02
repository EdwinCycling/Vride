import { compileWorldCircuit } from './world-circuits.js?v=21';

export const WORLD_TIME_TRIALS = Object.freeze([
  { id: 'tt-coast-sprint', name: 'Coast Sprint', category: 'flat', terrainType: 'coastal', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Bay Junction', edges: ['coast-west'] },
  { id: 'tt-coastline-tempo', name: 'Coastline Tempo', category: 'flat', terrainType: 'coastal', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'East Bay', edges: ['coast-west', 'coast-east'] },
  { id: 'tt-crosswind-coast', name: 'Crosswind Coast', category: 'flat', terrainType: 'wind-exposed', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'East Bay', edges: ['windy-canyon', 'coast-east'] },
  { id: 'tt-leuven-rolling', name: 'Leuven · City & Short Climbs', category: 'hilly', terrainType: 'city-climbs', start: 'leuven-city-start', startLabel: 'Leuven start', finishLabel: 'Leuven finish', edges: ['leuven-city-route'] },
  { id: 'tt-flanders-classic', name: 'Flanders Classic', category: 'hilly', terrainType: 'flanders-rolling', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Flanders finish', edges: ['tuesday-flanders-route'] },
  { id: 'tt-pienza-hills', name: 'Pienza Hills', category: 'hilly', terrainType: 'tuscan-hills', start: 'pienza-start', startLabel: 'Pienza start', finishLabel: 'Pienza finish', edges: ['pienza-route'] },
  { id: 'tt-borderlands-epic', name: 'Borderlands Epic', category: 'hilly', terrainType: 'border-hills', start: 'tuesday-border-start', startLabel: 'Borderlands start', finishLabel: 'Borderlands finish', edges: ['tuesday-border-route'] },
  { id: 'tt-greenfell-summit', name: 'Greenfell Summit', category: 'mountain', terrainType: 'greenfell-climb', start: 'hill-gate', startLabel: 'Hill Gate', finishLabel: 'Greenfell summit', edges: ['greenfell-climb'] },
  { id: 'tt-stelvio-pass', name: 'Stelvio Pass', category: 'mountain', terrainType: 'alpine-climb', start: 'stelvio-gate', startLabel: 'Stelvio Gate', finishLabel: 'Stelvio Pass', edges: ['stelvio-ai-climb'] },
  { id: 'tt-coast-to-stelvio', name: 'Coast to Stelvio', category: 'mountain', terrainType: 'coast-greenfell-stelvio', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Stelvio Pass', edges: ['coast-west', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', '-stelvio-gate-to-hill', 'stelvio-ai-climb'] },
  { id: 'tt-remco-flanders-borderlands', name: 'Flanders to Borderlands', category: 'hilly', challengeTier: 'remco', terrainType: 'flanders-borderlands', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Borderlands start', edges: ['tuesday-flanders-route', 'tuesday-flanders-close', '-tuesday-flanders-access', 'tuesday-flanders-to-border', 'tuesday-border-route', 'tuesday-border-close'] },
  { id: 'tt-remco-coast-stelvio', name: 'Coast to Stelvio · Greenfell', category: 'mountain', challengeTier: 'remco', terrainType: 'coast-greenfell-stelvio', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Stelvio Pass', edges: ['windy-canyon', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', 'greenfell-climb', 'greenfell-descent', 'hill-to-bay', 'coast-to-track', 'alpine-junction-to-stelvio-gate', 'stelvio-ai-climb'] },
  { id: 'tt-remco-coast-stelvio-valley', name: 'Coast to Stelvio · Valley Finish', category: 'mountain', challengeTier: 'remco', terrainType: 'coast-greenfell-stelvio-descent', start: 'coast-start', startLabel: 'Tidefold Coast', finishLabel: 'Track Alpine Junction', edges: ['windy-canyon', 'coast-east', 'east-bay-to-pine-trailhead', 'pine-trailhead-to-hill', 'greenfell-climb', 'greenfell-descent', 'hill-to-bay', 'coast-to-track', 'alpine-junction-to-stelvio-gate', 'stelvio-ai-climb', 'stelvio-ridge-continuation', 'stelvio-valley-return'] },
  { id: 'tt-remco-flanders-pienza', name: 'Flanders, Borderlands & Pienza', category: 'mountain', challengeTier: 'remco', terrainType: 'flanders-borderlands-pienza', start: 'tuesday-flanders-start', startLabel: 'Flanders start', finishLabel: 'Pienza start', edges: ['tuesday-flanders-route', 'tuesday-flanders-close', '-tuesday-flanders-access', 'tuesday-flanders-to-border', 'tuesday-border-route', 'tuesday-border-close', 'tuesday-border-to-pienza', 'pienza-route', 'pienza-close'] }
]);

/** Translation source labels keyed by stable terrain IDs; route records keep only the IDs. */
export const WORLD_TIME_TRIAL_TERRAIN_LABELS = Object.freeze({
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
});

export function compileWorldTimeTrial(graph, trial) {
  if (!trial || typeof trial.id !== 'string' || !trial.id.startsWith('tt-') ||
      !['flat', 'hilly', 'mountain'].includes(trial.category) ||
      !Array.isArray(trial.edges) || trial.edges.length === 0 ||
      trial.edges.some(edge => typeof edge !== 'string' || !edge || edge === '-') ||
      new Set(trial.edges).size !== trial.edges.length) {
    throw new Error('Time trials need a stable ID, category and at least one route edge.');
  }
  const compiled = compileWorldCircuit(graph, trial, { allowOpen: true, includeProfileLegs: true });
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

export function getWorldTimeTrialRecords(activities = []) {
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
    const previous = records.get(routeId);
    if (!previous || timeSeconds < previous.timeSeconds) {
      records.set(routeId, {
        routeId,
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
