import {normalizeCircuitLapGoal} from './world-circuit-lap-hud.js?v=3';

export const normalizeLapEndMode = value => value === 'stop' ? 'stop' : 'continue';

const LAP_GOALS_KEY = 'vride-route-lap-goals';
export function readRouteLapGoal(storage, routeId) {
  try {
    const goals = JSON.parse(storage.getItem(LAP_GOALS_KEY) || '{}');
    return normalizeCircuitLapGoal(typeof routeId === 'string' && Object.hasOwn(goals, routeId) ? goals[routeId] : null);
  } catch { return normalizeCircuitLapGoal(null); }
}
export function writeRouteLapGoal(storage, routeId, value) {
  const goal = normalizeCircuitLapGoal(value);
  if (typeof routeId !== 'string' || !routeId) return goal;
  try {
    const goals = JSON.parse(storage.getItem(LAP_GOALS_KEY) || '{}');
    storage.setItem(LAP_GOALS_KEY, JSON.stringify({ ...goals, [routeId]: goal }));
  } catch {}
  return goal;
}

/** An explicit no-goal choice applies only to its chosen route. Older choices keep a finite goal. */
export function resolveLapPlanSelection(activeId, stored, defaultGoal) {
  const matched = !!stored && typeof activeId === 'string' && activeId !== '' && stored.routeId === activeId;
  const goalEnabled = !(matched && stored.goalEnabled === false);
  return {
    goalEnabled,
    goal: goalEnabled ? normalizeCircuitLapGoal(defaultGoal) : null,
    mode: goalEnabled && matched ? normalizeLapEndMode(stored.mode) : 'continue',
    matched
  };
}

export function createLapPlanSelection(routeId, mode, goalEnabled = true) {
  const explicitGoal = goalEnabled !== false;
  return {routeId, goalEnabled: explicitGoal, mode: explicitGoal ? normalizeLapEndMode(mode) : 'continue'};
}

// The route compiler is the sole authority: only longer released circuits
// starting along the exact same directed legs, and immediately departing the
// shared finish onto another edge. No new links or automatic substitutions.
export function circuitContinuationIds(graph, definitions, compile, routeId) {
  const base=definitions.find(item=>item.id===routeId);
  if(!base) return [];
  let original;
  try { original=compile(graph,base); } catch { return []; }
  if(!original.closed || !original.legs.length) return [];
  const seen=new Set();
  return definitions.flatMap(candidate=>{
    if(candidate.catalogHidden||candidate===base || candidate.start!==base.start || candidate.edges.length<=base.edges.length) return [];
    if (!base.edges.every((edge,i)=>edge===candidate.edges[i])) return [];
    const spell=edge=>edge.replace(/^-/,'');
    if(original.legs.some(leg=>leg.edgeId===spell(candidate.edges[base.edges.length]))) return [];
    let attached;
    try { attached=compile(graph,candidate); } catch { return []; }
    if(!attached.closed || attached.distanceMeters<=original.distanceMeters ||
       attached.legs[original.legs.length]?.fromNodeId!==original.finishNodeId) return [];
    if(graph.hillGateRoundabout&&!original.legs.every((leg,i)=>attached.legs[i]?.edgeId===leg.edgeId&&attached.legs[i]?.reverse===leg.reverse&&attached.legs[i]?.fromNodeId===leg.fromNodeId&&attached.legs[i]?.toNodeId===leg.toNodeId))return [];
    const key=candidate.edges.join('|');
    if(seen.has(key)) return [];
    seen.add(key);
    return [candidate.id];
  });
}

export function establishLapStop({mode,goal,goalEnabled=true,lapLength,progress=0}) {
  if(goalEnabled===false || normalizeLapEndMode(mode)!=='stop' || !Number.isFinite(lapLength) || lapLength<=0 ||
    !Number.isFinite(progress) || progress<0) return null;
  const nearestLine=Math.round(progress/lapLength)*lapLength;
  const atLine=Math.abs(progress-nearestLine)<=1e-6;
  // A partial approach after a manual restart isn't a completed lap.
  const nextAnchor=atLine ? nearestLine : Math.ceil(progress/lapLength)*lapLength;
  return {finishProgress:nextAnchor+normalizeCircuitLapGoal(goal)*lapLength, stopped:false};
}

export function limitLapAdvance(plan,progress,requested) {
  const amount=Number(requested), step=Number.isFinite(amount) ? Math.max(0,amount) : 0;
  if(!plan) return {distance:step,reached:false};
  if(plan.stopped) return {distance:0,reached:false};
  if(!Number.isFinite(progress)) return {distance:0,reached:false};
  const remaining=Math.max(0,plan.finishProgress-progress);
  return {distance:Math.min(step,remaining),reached:step>=remaining};
}
