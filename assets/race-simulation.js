import { trimRideCornerSpeed } from './ride-cornering.js?v=5';

const DEFAULT_COURSE_LENGTH_METERS = 10000;
const AIR_DENSITY_KG_M3 = 1.225;
const ROLLING_RESISTANCE = 0.004;
const GRAVITY_M_S2 = 9.80665;
const MIN_GAP_METERS = 2.2;
const LANE_WIDTH_METERS = 1.35;
const ROAD_HALF_WIDTH_METERS = 3.4;
const LANE_CHANGE_SPEED_MPS = 0.65;
const LATERAL_COLLISION_THRESHOLD_METERS = 0.95;
const TRAJECTORY_SAMPLE_SECONDS = 0.1;
const PASS_LOOKAHEAD_METERS = 12;
const PASS_LOOKBEHIND_METERS = 8;
const PACK_WHEEL_LOOKAHEAD = 20;
const PACK_ALIGN_MAX_METERS = 2.15;
const PACK_GAP_IDEAL = 3.8;
const PACK_CLEAR_PAST = 5.2;
const PACK_MIN_COMMIT_SECONDS = 1.65;
const PACK_REPLAN_SECONDS = 0.26;
const PACK_LATERAL_MARGIN = 0.05;
const FINISH_SPRINT_DISTANCE_METERS = 220;
const FINISH_SPRINT_SECONDS = 12;
const NEUTRALIZED_DISTANCE_METERS = 400;
const EPSILON = 1e-9;

// The field's normal cruising effort is roughly 75–85% of its FTP.
// Calibrate the difficulty at field level without altering measured rider power.
export function raceFieldFtpScale(difficulty) {
  return difficulty==='below'?1:difficulty==='above'?1.24:1.12;
}

const RIDER_NAMES = ['Alex', 'Bruno', 'Carlos', 'Dario', 'Elias', 'Felix', 'Gabriel', 'Hugo', 'Idris', 'Jonas', 'Kenji', 'Luca', 'Mateo', 'Niko', 'Oscar', 'Paulo', 'Quentin', 'Rafael', 'Sacha', 'Theo', 'Umar', 'Viktor', 'William', 'Xavier', 'Youssef', 'Zane', 'Arjun', 'Bastian', 'Chi'];
const ARCHETYPES = Object.freeze([
  { type: 'climber', ftp: [235, 300], sprint: [0.82, 1.03], endurance: [0.86, 1.04], attack: [0.35, 0.65], mass: [54, 67], cda: [0.30, 0.34] },
  { type: 'sprinter', ftp: [245, 315], sprint: [1.08, 1.34], endurance: [0.72, 0.91], attack: [0.45, 0.78], mass: [67, 84], cda: [0.31, 0.36] },
  { type: 'rouleur', ftp: [260, 325], sprint: [0.91, 1.12], endurance: [0.93, 1.10], attack: [0.42, 0.73], mass: [63, 78], cda: [0.28, 0.33] },
  { type: 'puncheur', ftp: [250, 315], sprint: [1.01, 1.23], endurance: [0.82, 1.00], attack: [0.62, 0.92], mass: [59, 75], cda: [0.29, 0.34] }
]);

function clamp(value, minimum, maximum) { return Math.max(minimum, Math.min(maximum, value)); }
function finite(value, fallback) { return Number.isFinite(Number(value)) ? Number(value) : fallback; }
function makeRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function between(random, range) { return range[0] + random() * (range[1] - range[0]); }
function copyRider(rider) { return { ...rider, profile: rider.profile ? { ...rider.profile } : undefined, packMotion: null }; }
function raceDistance(rider) { return rider.distanceMeters; }

const RIDER_TYPE_EMPHASES = new Set(['balanced', ...ARCHETYPES.map(archetype => archetype.type)]);

function generatedProfile(random, index, riderTypeEmphasis = 'balanced') {
  const focused = ARCHETYPES.find(archetype => archetype.type === riderTypeEmphasis);
  const archetype = focused && random() < 0.7 ? focused : ARCHETYPES[index % ARCHETYPES.length];
  return {
    type: archetype.type,
    ftpWatts: Math.round(between(random, archetype.ftp)),
    sprintFactor: between(random, archetype.sprint),
    enduranceFactor: between(random, archetype.endurance),
    attackFactor: between(random, archetype.attack),
    massKg: between(random, archetype.mass),
    cda: between(random, archetype.cda),
    aggressiveness: between(random, [0.25, 0.9]),
    recoveryPerSecond: between(random, [0.00045, 0.00085])
  };
}

/** Build a reproducible field: one player followed by up to 29 individually profiled AI riders. */
export function createRaceField({ seed = 1, playerName = 'Player', aiCount = 29, playerProfile = {}, predictability = 0.5, riderTypeEmphasis = 'balanced' } = {}) {
  const random = makeRandom(seed);
  const predictable = clamp(finite(predictability, 0.5), 0, 1);
  const typeEmphasis = RIDER_TYPE_EMPHASES.has(riderTypeEmphasis) ? riderTypeEmphasis : 'balanced';
  const playerDefaults = {
    type: 'player', ftpWatts: 250, sprintFactor: 1.05, enduranceFactor: 1,
    attackFactor: 0.65, massKg: 72, cda: 0.32, aggressiveness: 0.5,
    recoveryPerSecond: 0.0006
  };
  const playerLateral = (random() - 0.5) * 0.45;
  const player = makeRider({ id: 'player', name: playerName, isPlayer: true, profile: { ...playerDefaults, ...playerProfile }, startDistanceMeters: 0, lane: 0, lateralMeters: playerLateral }, random);
  const riders = [player];
  const count = clamp(Math.floor(finite(aiCount, 29)), 0, RIDER_NAMES.length);
  for (let index = 0; index < count; index++) {
    // Sample the whole start area rather than assigning geometric grid slots.
    // Keep the same clearance used by the live collision solver, including
    // around the authoritative player position.
    let startDistanceMeters = 0, lateralMeters = 0, foundSpace = false;
    let rearLimitMeters = 25;
    for (let attempt = 0; attempt < 4000; attempt++) {
      startDistanceMeters = 1.8 + random() * (rearLimitMeters - 1.8);
      lateralMeters = (random() * 2 - 1) * (ROAD_HALF_WIDTH_METERS - 0.12);
      const clear = riders.every(other => {
        const longitudinalGap = Math.abs(startDistanceMeters - other.distanceMeters);
        const lateralGap = Math.abs(lateralMeters - other.lateralMeters);
        const collisionClear = longitudinalGap >= MIN_GAP_METERS || lateralGap >= LATERAL_COLLISION_THRESHOLD_METERS;
        const playerBufferClear = !other.isPlayer || longitudinalGap >= PASS_LOOKAHEAD_METERS || lateralGap >= LATERAL_COLLISION_THRESHOLD_METERS;
        return collisionClear && playerBufferClear;
      });
      if (clear) { foundSpace = true; break; }
      // A deliberately crowded/custom field still gets a bounded, reproducible
      // placement search without silently putting riders on top of one another.
      if (attempt === 1999) rearLimitMeters += 10;
    }
    if (!foundSpace) throw new Error('Could not place the starting field without rider overlap');
    riders.push(makeRider({
      id: `ai-${String(index + 1).padStart(2, '0')}`,
      name: RIDER_NAMES[index % RIDER_NAMES.length],
      isPlayer: false,
      profile: generatedProfile(random, index, typeEmphasis),
      startDistanceMeters,
      lane: Math.round(lateralMeters / LANE_WIDTH_METERS),
      lateralMeters
    }, random, predictable));
  }
  return riders;
}

function makeRider({ id, name, isPlayer, profile, startDistanceMeters, lane, lateralMeters = lane * LANE_WIDTH_METERS }, random = null, predictability = 0.5) {
  const formVariance = 0.08 * (1 - clamp(finite(predictability, 0.5), 0, 1));
  const dayForm = isPlayer ? 1 : 1 - formVariance / 2 + (random ? random() : 0.5) * formVariance;
  return {
    id, name, isPlayer, profile: { ...profile }, distanceMeters: startDistanceMeters,
    speedMps: 0, powerWatts: 0, roadGradeRatio: 0, energy: 1, dayForm, lane, lateralMeters,
    attacking: false, attackSecondsRemaining: 0, finishSprintUsed: false, totalWorkJoules: 0, place: 0,
    finished: false, finishTimeSeconds: null, draftFactor: 1, attackCooldownSeconds: 0,
    chaseCooldownSeconds: 0, chaseSecondsRemaining: 0, chasing: false, followingAttackId: null,
    attackProgress: 0, attackThreshold: 0,
    preferredLateralMeters: lateralMeters, packMotion: null
  };
}

function validateRiders(riders) {
  if (!Array.isArray(riders) || riders.length < 2) throw new Error('At least a player and one AI rider are required');
  if (riders.filter(rider => rider.isPlayer).length !== 1) throw new Error('Exactly one player rider is required');
  const ids = new Set();
  for (const rider of riders) {
    if (!rider?.id || ids.has(rider.id)) throw new Error(`Rider ids must be present and unique: "${rider?.id ?? ''}"`);
    ids.add(rider.id);
    const profile = rider.profile;
    if (!profile || !(finite(profile.ftpWatts, 0) > 0) || !(finite(profile.massKg, 0) > 0)) throw new Error(`Rider "${rider.id}" needs positive FTP and mass`);
    if (!Number.isFinite(rider.distanceMeters)) throw new Error(`Rider "${rider.id}" needs a finite cumulative distance`);
  }
}

function wrappedDistance(distanceMeters, courseLengthMeters) {
  return ((distanceMeters % courseLengthMeters) + courseLengthMeters) % courseLengthMeters;
}

function cyclicDelta(fromMeters, toMeters, courseLengthMeters) {
  let delta = wrappedDistance(toMeters - fromMeters, courseLengthMeters);
  if (delta > courseLengthMeters / 2) delta -= courseLengthMeters;
  return delta;
}

const leeOffset = windFromRight => clamp(finite(windFromRight, 0) * -.060, -.48, .48);
const passing = motion => motion?.mode === 'move-out' || motion?.mode === 'pass';

function draftStateFor(rider, riders, courseLengthMeters, laneOverrides = null, draftingStrength = 1, windFromRight = 0) {
  // The wake weakens sideways and fades continuously with the gap. A passing
  // rider progressively loses shelter instead of hitting a binary watts step.
  let shelter = 0, riderId = null, gapMeters = null;
  for (const other of riders) {
    if (other.id === rider.id || other.finished) continue;
    const lateral = laneOverrides?.get(other.id) ?? other.lateralMeters;
    const sideGap = Math.abs(lateral + leeOffset(windFromRight) - rider.lateralMeters);
    if (sideGap >= 1.08) continue;
    const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
    if (gap <= 0.5 || gap >= 16) continue;
    const longitudinal = gap < 4 ? .42 - .04 * (gap - .5) / 3.5
      : gap < 8 ? .38 - .09 * (gap - 4) / 4 : .29 * (16 - gap) / 8;
    const lateralShelter = 1 - (sideGap / 1.08) ** 2;
    const candidate = longitudinal * lateralShelter;
    if (candidate > shelter || (candidate === shelter && candidate > 0 && gap < gapMeters)) {
      shelter = candidate; riderId = other.id; gapMeters = gap;
    }
  }
  const strength = clamp(finite(draftingStrength, 1), 0.75, 1.25);
  return { factor: clamp(1 - shelter * strength, 0.4, 1), riderId, gapMeters };
}

function draftFactorFor(...args) {
  return draftStateFor(...args).factor;
}

function powerForSpeed(speedMps, rider, grade, draftFactor, windAlongMps = 0) {
  const slope = clamp(finite(grade, 0), -0.18, 0.18);
  const wind = clamp(finite(windAlongMps, 0), -30, 30);
  const resistingForce = rider.profile.massKg * GRAVITY_M_S2 * (slope + ROLLING_RESISTANCE);
  const dragCoefficient = 0.5 * AIR_DENSITY_KG_M3 * rider.profile.cda * draftFactor;
  const speed = Math.max(0, finite(speedMps, 0));
  const relativeAirSpeed = Math.max(0, speed + wind);
  return Math.max(0, resistingForce * speed + dragCoefficient * relativeAirSpeed ** 2 * speed);
}

function speedForPower(powerWatts, rider, grade, draftFactor, windAlongMps = 0) {
  const watts = Math.max(0, powerWatts);
  let low = 0, high = 30;
  for (let index = 0; index < 28; index++) {
    const middle = (low + high) / 2;
    if (powerForSpeed(middle, rider, grade, draftFactor, windAlongMps) <= watts) low = middle;
    else high = middle;
  }
  return low;
}

function chooseAiPower(rider, simulation, dtSeconds, grade, windAlongMps, draft) {
  const { riders, courseLengthMeters, finishDistanceMeters, random } = simulation;
  const neutralized = simulation.neutralized;
  const profile = rider.profile;
  const distanceLeft = finishDistanceMeters > 0 ? Math.max(0, finishDistanceMeters - raceDistance(rider)) : Infinity;
  const ftp = profile.ftpWatts * clamp(finite(rider.dayForm, 1), 0.92, 1.08);
  const positionFactor = rider.energy > 0.3 ? 0.70 + profile.enduranceFactor * 0.11 : 0.48 + rider.energy * 0.42;
  const place = simulation.positionById?.get(rider.id) ?? riders.length;
  const gapAhead = riders.reduce((nearest, other) => {
    if (other.id === rider.id || other.finished) return nearest;
    const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
    return gap > 0 ? Math.min(nearest, gap) : nearest;
  }, Infinity);
  const nearFinish = distanceLeft < 600;
  const finishSprintWindow = distanceLeft <= FINISH_SPRINT_DISTANCE_METERS;
  rider.attackCooldownSeconds = Math.max(0, finite(rider.attackCooldownSeconds, 0) - dtSeconds);
  rider.chaseCooldownSeconds = Math.max(0, finite(rider.chaseCooldownSeconds, 0) - dtSeconds);
  rider.chaseSecondsRemaining = Math.max(0, finite(rider.chaseSecondsRemaining, 0) - dtSeconds);
  rider.chasing = rider.chaseSecondsRemaining > 0;
  let attackerAheadGap = Infinity, attackerAhead = null;
  if (!rider.attacking && !finishSprintWindow) {
    for (const other of riders) {
      if (other.id === rider.id || other.isPlayer || other.finished || !other.attacking || other.finishSprintUsed) continue;
      const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
      if (gap >= 4 && gap <= 75 && gap < attackerAheadGap) { attackerAheadGap = gap; attackerAhead = other; }
    }
  }
  if (rider.chasing && !attackerAhead) {
    rider.chasing = false;
    rider.chaseSecondsRemaining = 0;
    rider.followingAttackId = null;
  }
  const existingFollowers = attackerAhead ? riders.reduce((count, other) => count + (other.chasing && other.followingAttackId === attackerAhead.id ? 1 : 0), 0) : 0;
  if (!rider.chasing && attackerAhead && existingFollowers < 2 && rider.chaseCooldownSeconds <= 0 && rider.energy > 0.42 && random() < dtSeconds * (0.35 + profile.aggressiveness * 0.4)) {
    // A rider can decide to bridge to a nearby attack, but the boost is brief,
    // costly, and never moves the rider onto a scripted position.
    rider.chasing = true;
    rider.chaseSecondsRemaining = 6 + random() * 8;
    rider.chaseCooldownSeconds = 18 + random() * 24;
    rider.followingAttackId = attackerAhead.id;
  }
  if (!neutralized && finishSprintWindow && !rider.finishSprintUsed && rider.energy > 0.22) {
    rider.attacking = true;
    rider.finishSprintUsed = true;
    rider.attackSecondsRemaining = Math.min(FINISH_SPRINT_SECONDS, distanceLeft / Math.max(rider.speedMps, 6));
  } else if (!neutralized && !rider.attacking && rider.attackCooldownSeconds <= 0 && rider.energy > 0.48 && distanceLeft > FINISH_SPRINT_DISTANCE_METERS && simulation.activeAttackerCount < 2) {
    const positionOpportunity = place <= 3 ? 0.35 : place <= 22 ? 1 : 0.62;
    const energyOpportunity = clamp((rider.energy - 0.38) / 0.5, 0, 1);
    const attackRate = 0.024 * simulation.attackIntensity * profile.aggressiveness * positionOpportunity * energyOpportunity;
    const thresholdVariation = (1 - simulation.predictability) * 0.75;
    if (!(rider.attackThreshold > 0)) rider.attackThreshold = 1 + (random() * 2 - 1) * thresholdVariation;
    rider.attackProgress = finite(rider.attackProgress, 0) + dtSeconds * attackRate;
    if (rider.attackProgress < rider.attackThreshold) {
      rider.totalAttackWaitSeconds = finite(rider.totalAttackWaitSeconds, 0) + dtSeconds;
    } else {
      rider.attacking = true;
      rider.attackSecondsRemaining = 9 + random() * 13;
      rider.attackCooldownSeconds = 58 + random() * 62;
      rider.chasing = false;
      rider.totalAttackWaitSeconds = 0;
      rider.attackProgress = 0;
      rider.attackThreshold = 1 + (random() * 2 - 1) * thresholdVariation;
      simulation.activeAttackerCount++;
    }
  }
  if (rider.attacking && rider.attackSecondsRemaining <= 0) {
    rider.attacking = false;
    rider.attackCooldownSeconds = Math.max(rider.attackCooldownSeconds, 18);
  }
  const attackFactor = rider.attacking ? profile.attackFactor : 0;
  const chaseFactor = rider.chasing ? 0.16 + profile.attackFactor * 0.18 : 0;
  const targetWatts = ftp * (positionFactor + attackFactor * 0.38 + chaseFactor);
  const energyScale = rider.energy < 0.12 ? 0.68 + rider.energy * 2.66 : 1;
  if (rider.finishSprintUsed && rider.attacking && profile.type === 'sprinter') {
    // Sprint capacity is an FTP-relative peak, reduced as the rider's energy runs out.
    const sprintFactor = Math.max(0, finite(profile.sprintFactor, 1));
    const sprintEnergy = clamp(finite(rider.energy, 1), 0, 1);
    const sprintPower = ftp * sprintFactor * (0.45 + 0.55 * sprintEnergy);
    return { powerWatts: neutralized ? Math.min(sprintPower, ftp * 0.82) : sprintPower, draftFactor: draft, grade };
  }
  let effort = clamp(targetWatts * energyScale, ftp * 0.32, ftp * (rider.attacking || nearFinish ? 1.28 : 1.04));
  if (neutralized) {
    // Match the measured player pace and make small position corrections. If
    // the required effort exceeds the neutralized cap, the rider loses contact.
    const player = riders.find(item => item.isPlayer);
    const playerSpeed = Math.max(0, player?.speedMps || 0);
    const paceSpeed = playerSpeed < 0.2 ? 0 : Math.max(0, playerSpeed + clamp(((player?.distanceMeters || 0) - rider.distanceMeters) * 0.04, -1, 1));
    effort = Math.min(ftp * 0.82, powerForSpeed(paceSpeed, rider, grade, draft, windAlongMps));
  } else if (draft < 0.999) {
    // Hold the same target speed with less power in the draft. The energy
    // model sees this reduced actual power once, with no separate draft bonus.
    const soloSpeed = speedForPower(effort, rider, grade, 1, windAlongMps);
    effort = Math.min(effort, powerForSpeed(soloSpeed, rider, grade, draft, windAlongMps));
  }
  return { powerWatts: effort, draftFactor: draft, grade };
}

function lateralAt(rider, targetLane, elapsedSeconds) {
  const limit = LANE_CHANGE_SPEED_MPS * elapsedSeconds;
  return rider.lateralMeters + clamp(targetLane - rider.lateralMeters, -limit, limit);
}

function laneChangePathIsClear(rider, targetLane, riders, courseLengthMeters, laneOverrides) {
  const travelSeconds = Math.abs(targetLane - rider.lateralMeters) / LANE_CHANGE_SPEED_MPS;
  if (travelSeconds < .02) return true;
  const samples = Math.max(1, Math.ceil(travelSeconds / TRAJECTORY_SAMPLE_SECONDS));
  for (const other of riders) {
    if (other.id === rider.id || other.finished) continue;
    const otherTargetLane = laneOverrides.get(other.id) ?? other.lateralMeters;
    const gap0 = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
    const relative = other.speedMps - rider.speedMps;
    const nearestT = relative ? clamp(-gap0 / relative, 0, travelSeconds) : 0;
    if (Math.abs(gap0 + relative * nearestT) > MIN_GAP_METERS + .40) continue;
    for (let index = 0; index <= samples; index++) {
      const elapsedSeconds = travelSeconds * index / samples;
      if (Math.abs(gap0 + relative * elapsedSeconds) > MIN_GAP_METERS + .32) continue;
      const lateralGap = Math.abs(lateralAt(rider, targetLane, elapsedSeconds)
        - lateralAt(other, otherTargetLane, elapsedSeconds));
      if (lateralGap < LATERAL_COLLISION_THRESHOLD_METERS + PACK_LATERAL_MARGIN) return false;
    }
  }
  return true;
}

function packState(rider, now) {
  if (!rider.packMotion) rider.packMotion = {
    mode: 'free', targetId: null, targetLateralMeters: rider.lateralMeters,
    startedAt: now, commitUntil: now, nextDecisionAt: now, pressure: 0, lastCommitAt: -Infinity
  };
  return rider.packMotion;
}
function setPackMode(state, mode, target, targetLateralMeters, now, duration = 0) {
  if (state.mode !== mode || state.targetId !== (target?.id ?? null)) {
    state.startedAt = now;
    state.mode = mode;
    state.targetId = target?.id ?? null;
  }
  state.targetLateralMeters = targetLateralMeters;
  if (duration) state.commitUntil = now + duration;
}
const slot = x => clamp(x, -ROAD_HALF_WIDTH_METERS, ROAD_HALF_WIDTH_METERS);
const preferredSide = rider => rider.passSide || (rider.isPlayer ? 1 : ((Number(String(rider.id).replace(/\D/g, '')) || 0) % 2 ? 1 : -1));

function passCorridor(rider, blocker, riders, length, plans) {
  const side = preferredSide(rider);
  let best = null, bestScore = -Infinity;
  for (const direction of [side, -side]) {
    const blockingLine = plans.get(blocker.id) ?? blocker.lateralMeters;
    for (const width of [1.32, 1.65]) {
      const x = slot(blockingLine + direction * width);
      if (Math.abs(x - blockingLine) < LATERAL_COLLISION_THRESHOLD_METERS + .30 ||
          Math.abs(x - blocker.lateralMeters) < LATERAL_COLLISION_THRESHOLD_METERS + .17 ||
          Math.abs(x - rider.lateralMeters) < .20) continue;
      const speed = rider.speedMps;
      let trafficPenalty = 0, blocked = false;
      for (const other of riders) {
        if (other === rider || other === blocker || other.finished) continue;
        const ot = plans.get(other.id) ?? other.lateralMeters;
        if (Math.min(Math.abs(ot - x), Math.abs(other.lateralMeters - x)) >= 1.1) continue;
        const g = cyclicDelta(rider.distanceMeters, other.distanceMeters, length);
        if (g > -PASS_LOOKBEHIND_METERS && g < PASS_LOOKAHEAD_METERS) {
          const predict = g + 1.75 * (other.speedMps - speed);
          if (Math.abs(predict) < 3.8 || (g >= 0 && g < 6 && other.speedMps <= speed + .25)) { blocked = true; break; }
          trafficPenalty += 0.23 * (1 - Math.min(1, Math.abs(g) / PASS_LOOKAHEAD_METERS));
        }
      }
      if (blocked || !laneChangePathIsClear(rider, x, riders, length, plans)) continue;
      const score = -.32 * Math.abs(x - rider.lateralMeters) - .14 * Math.max(0, Math.abs(x) - 2.65)
        - trafficPenalty + (direction === side ? .10 : 0);
      if (score > bestScore) { best = { x, direction }; bestScore = score; }
    }
  }
  return best;
}

/** Choose a committed wheel or passing corridor, not a lane swap on every close neighbour. */
function chooseLanes(simulation, dt) {
  const { riders, courseLengthMeters: length, elapsedSeconds: now } = simulation;
  const live = riders.filter(r => !r.finished);
  const plans = new Map(riders.map(r => [r.id, packState(r, now).targetLateralMeters]));
  const byId = new Map(live.map(r => [r.id, r]));
  // Front-to-back lets followers follow a chosen line. A runner making a pass
  // then reserves its own corridor against the updated decisions of neighbours.
  live.sort((a, b) => b.distanceMeters - a.distanceMeters || a.id.localeCompare(b.id));
  const player = live.find(rider => rider.isPlayer);
  for (const rider of live) {
    const st = packState(rider, now), ix = rider.lateralMeters;
    if (rider.isPlayer && simulation.playerLaneRequest !== null) {
      const requested = simulation.playerLaneRequest;
      const safe = laneChangePathIsClear(rider, requested, live, length, plans);
      setPackMode(st, 'manual', null, requested, now);
      st.waitingForSpace = !safe;
      plans.set(rider.id, safe ? requested : ix);
      continue;
    }
    st.waitingForSpace = false;
    const oldTarget = byId.get(st.targetId);
    const oldGap = oldTarget && cyclicDelta(rider.distanceMeters, oldTarget.distanceMeters, length);
    const blockedAhead = live.reduce((nearest, other) => {
      if (other === rider || Math.abs(other.lateralMeters - ix) >= 1.08) return nearest;
      const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, length);
      return gap > .25 && gap < 21 && (!nearest || gap < nearest.gap) ? { other, gap } : nearest;
    }, null);
    const closing = blockedAhead ? rider.speedMps - blockedAhead.other.speedMps : 0;
    st.pressure = blockedAhead && closing > .58 && blockedAhead.gap < 11
      ? Math.min(3, st.pressure + dt) : Math.max(0, st.pressure - dt * .64);
    if (passing(st) && oldTarget && oldGap > -PACK_CLEAR_PAST && now < st.commitUntil + 8) {
      if (st.mode === 'move-out' && Math.abs(ix - oldTarget.lateralMeters) >= 1.10) st.mode = 'pass';
      // Stay outside the overtaken rider until the entire bike is past,
      // including while speed briefly plateaus in the same line.
      if (laneChangePathIsClear(rider, st.targetLateralMeters, live, length, plans)) {
        plans.set(rider.id, st.targetLateralMeters);
        continue;
      }
      plans.set(rider.id, ix);
      continue;
    }
    if ((passing(st) || st.mode === 'yield') && now >= st.commitUntil) {
      setPackMode(st, 'return', null, ix, now);
      st.nextDecisionAt = now;
    }
    if (now < st.nextDecisionAt || (st.mode === 'yield' && now < st.commitUntil)) {
      if (laneChangePathIsClear(rider, st.targetLateralMeters, live, length, plans)) plans.set(rider.id, st.targetLateralMeters);
      else plans.set(rider.id, ix);
      continue;
    }
    st.nextDecisionAt = now + PACK_REPLAN_SECONDS;
    const wasHolding = (st.mode === 'hold' || st.mode === 'seek') && oldTarget && oldGap > 1.5 && oldGap < PACK_WHEEL_LOOKAHEAD + 4
      && Math.abs(oldTarget.lateralMeters - ix) < PACK_ALIGN_MAX_METERS + .25;
    const playerBehind = !rider.isPlayer && player ? cyclicDelta(player.distanceMeters, rider.distanceMeters, length) : -1;
    const imminentPlayer = playerBehind > .2 && playerBehind < 14 && player.speedMps - rider.speedMps > Math.max(.80, playerBehind * .083)
      && Math.abs(player.lateralMeters - ix) < 1.04 && !passing(player.packMotion);
    const tacticalPass = blockedAhead && now - st.lastCommitAt > (rider.isPlayer ? 1.6 : 2.7)
      && ((rider.attacking && blockedAhead.gap < 19)
        || (rider.isPlayer && closing > .55 && blockedAhead.gap < clamp(6 + closing * 3, 8, 20))
        || (st.pressure > (rider.profile.aggressiveness > .65 ? .63 : 1.4) && !simulation.neutralized));
    const passed = tacticalPass && passCorridor(rider, blockedAhead.other, live, length, plans);
    if (passed) {
      rider.passSide = passed.direction;
      st.lastCommitAt = now;
      setPackMode(st, 'move-out', blockedAhead.other, passed.x, now, PACK_MIN_COMMIT_SECONDS);
    } else if (imminentPlayer && now - st.lastCommitAt > 2.4) {
      // A faster automatic rider behind is responsible for moving out. If a
      // safe pass exists, don't have the lead rider swerve into that same
      // corridor on this front-to-back planning step. Manual steering and
      // boxed approaches still use the existing swept-path yield check.
      const playerCanPass = simulation.playerLaneRequest === null &&
        passCorridor(player, rider, live, length, plans);
      const evade = playerCanPass ? null : passCorridor(rider, player, live, length, plans);
      if (evade) {
        st.lastCommitAt = now;
        setPackMode(st, 'yield', player, evade.x, now, 2.4);
      }
    }
    if (!passing(st) && st.mode !== 'yield') {
      let wheel = wasHolding ? oldTarget : null;
      let bestScore = Infinity;
      if (!wheel && !rider.attacking) for (const other of live) {
        if (other === rider || passing(other.packMotion)) continue;
        const lateralGap = Math.abs(other.lateralMeters - ix);
        if (lateralGap > PACK_ALIGN_MAX_METERS) continue;
        const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, length);
        if (gap < 2.45 || gap > PACK_WHEEL_LOOKAHEAD ||
            other.speedMps > rider.speedMps + 2.7 || other.speedMps < rider.speedMps - 2.3) continue;
        const score = gap + lateralGap * 4 + Math.abs(other.speedMps - rider.speedMps) * 2;
        if (score < bestScore) { wheel = other; bestScore = score; }
      }
      if (wheel && !rider.attacking) {
        const wheelIsPassing = passing(wheel.packMotion) || wheel.packMotion?.mode === 'yield';
        const lookAhead = wheelIsPassing ? wheel.lateralMeters : lateralAt(wheel, plans.get(wheel.id) ?? wheel.lateralMeters, .3);
        // Slight offsets keep successive rows from riding on a single painted line.
        const wind = leeOffset(simulation.crosswindById.get(rider.id));
        const target = slot(lookAhead + (Math.abs(wind) > .05 ? wind : preferredSide(rider) * .13));
        const aligned = Math.abs(ix - target) < .30;
        const mode = aligned ? 'hold' : 'seek';
        if (laneChangePathIsClear(rider, target, live, length, plans)) setPackMode(st, mode, wheel, target, now);
        else if (wasHolding) setPackMode(st, 'hold', wheel, ix, now);
        else setPackMode(st, 'free', null, ix, now);
      } else {
        // Don't drift back to the random grid start after each decision. Keep
        // the earned line, or drift gently inward when really on the shoulder.
        const returning = st.mode === 'return' && now - st.startedAt < 3.2;
        const preferred = returning ? clamp((rider.preferredLateralMeters ?? 0), ix - .6, ix + .6)
          : Math.abs(ix) > 2.75 ? clamp(ix, -2.75, 2.75) : ix;
        setPackMode(st, returning ? 'return' : 'free', null,
          laneChangePathIsClear(rider, preferred, live, length, plans) ? preferred : ix, now);
      }
    }
    plans.set(rider.id, st.targetLateralMeters);
  }
  return plans;
}

function holdWheelPower(rider, simulation, desiredWatts, grade, draft, wind) {
  const pack = rider.packMotion;
  if (rider.isPlayer || rider.attacking || rider.chasing || simulation.neutralized ||
      pack?.mode !== 'hold' || simulation.elapsedSeconds - pack.startedAt < .45) return desiredWatts;
  const wheel = simulation.riders.find(other => other.id === pack.targetId && !other.finished);
  if (!wheel || Math.abs(rider.lateralMeters - wheel.lateralMeters) > .84) return desiredWatts;
  const gap = cyclicDelta(rider.distanceMeters, wheel.distanceMeters, simulation.courseLengthMeters);
  if (!(gap > 1.5 && gap < PACK_WHEEL_LOOKAHEAD + 2) || wheel.speedMps < 1.3) return desiredWatts;
  const targetGap = PACK_GAP_IDEAL + (1 - rider.profile.aggressiveness) * .65;
  const target = Math.max(0, wheel.speedMps + clamp((gap - targetGap) * .23, -1.05, 1.24));
  // A strong rider can sit in, but a weaker rider can't get a free tow beyond
  // its fitness. Keep energy and actual watts coupled to this physical effort.
  const needed = powerForSpeed(target, rider, grade, draft, wind);
  const bound = rider.profile.ftpWatts * (rider.energy > .40 ? .97 : .88);
  return Math.min(bound, needed, desiredWatts * 1.14 + 10);
}

/** Before the hard clearance constraint, anticipate the wheel in front and stage attack watts. */
function trafficPace(rider, simulation, desiredWatts, grade, draft, wind) {
  if (rider.isPlayer || simulation.neutralized || rider.speedMps < 1.5) return desiredWatts;
  const moveOutTarget = rider.packMotion?.mode === 'move-out' ? rider.packMotion.targetId : null;
  let front = null, gap = Infinity;
  for (const other of simulation.riders) {
    if (other === rider || other.finished || (other.id !== moveOutTarget && Math.abs(other.lateralMeters - rider.lateralMeters) >= 1.06)) continue;
    const d = cyclicDelta(rider.distanceMeters, other.distanceMeters, simulation.courseLengthMeters);
    if (d > .45 && d < gap) { front = other; gap = d; }
  }
  if (!front) return desiredWatts;
  const closing = rider.speedMps - front.speedMps;
  const boxedAttack = rider.attacking && (moveOutTarget || gap < 12);
  if (!boxedAttack && (gap > 4 + Math.max(0, closing) * 2.4 || closing < .18)) return desiredWatts;
  const poisedSpeed = Math.max(0, front.speedMps + clamp((gap - 3.15) * .44, -.72, 1.4));
  return Math.min(desiredWatts, powerForSpeed(poisedSpeed, rider, grade, draft, wind));
}

function forbiddenInterval(start, end, clearance) {
  const change = end - start;
  if (Math.abs(change) < EPSILON) return Math.abs(start) < clearance ? [0, 1] : null;
  const a = (-clearance - start) / change, b = (clearance - start) / change;
  const lo = Math.max(0, Math.min(a, b)), hi = Math.min(1, Math.max(a, b));
  return hi > lo ? [lo, hi] : null;
}

function reserveSweptLateralRoom(active, length, dt, startDistance, startLateral) {
  const change = entry => entry.external
    ? cyclicDelta(startDistance.get(entry.rider.id), entry.rider.distanceMeters, length)
    : entry.speedMps * dt;
  let any = false;
  for (let pass = 0; pass < active.length; pass++) {
    let corrected = false;
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const first = active[i], second = active[j], ar = first.rider, br = second.rider;
      const xa = startLateral.get(ar.id), xb = startLateral.get(br.id);
      if (Math.abs(xa - xb) < LATERAL_COLLISION_THRESHOLD_METERS) continue;
      const overlapX = forbiddenInterval(xa - xb, ar.lateralMeters - br.lateralMeters, LATERAL_COLLISION_THRESHOLD_METERS + .000001);
      if (!overlapX) continue;
      const d = cyclicDelta(startDistance.get(ar.id), startDistance.get(br.id), length);
      const overlapD = forbiddenInterval(d, d + change(second) - change(first), MIN_GAP_METERS + .000001);
      if (!overlapD || Math.min(overlapX[1], overlapD[1]) <= Math.max(overlapX[0], overlapD[0])) continue;
      // Try keeping one contender in its old line before cancelling both.
      const clearWith = (x, y) => {
        const overlap = forbiddenInterval(xa - xb, x - y, LATERAL_COLLISION_THRESHOLD_METERS + .000001);
        return !overlap || Math.min(overlap[1], overlapD[1]) <= Math.max(overlap[0], overlapD[0]);
      };
      if (ar.lateralMeters !== xa && clearWith(xa, br.lateralMeters)) {
        ar.lateralMeters = xa;
        if (ar.isPlayer && ar.packMotion?.mode === 'manual') ar.packMotion.waitingForSpace = true;
      } else if (br.lateralMeters !== xb && clearWith(ar.lateralMeters, xb)) {
        br.lateralMeters = xb;
        if (br.isPlayer && br.packMotion?.mode === 'manual') br.packMotion.waitingForSpace = true;
      } else {
        ar.lateralMeters = xa; br.lateralMeters = xb;
        if (ar.isPlayer && ar.packMotion?.mode === 'manual') ar.packMotion.waitingForSpace = true;
        if (br.isPlayer && br.packMotion?.mode === 'manual') br.packMotion.waitingForSpace = true;
      }
      corrected = true;
    }
    any ||= corrected;
    if (!corrected) break;
  }
  return any;
}

function constrainRaceMotion(pending, length, dt, startDistance, startLateral) {
  if (!(dt > 0)) return;
  const active = pending.filter(entry => !entry.frozen);
  const externalSpeed = entry => Math.max(0, cyclicDelta(startDistance.get(entry.rider.id), entry.rider.distanceMeters, length) / dt);
  // Represent each shared corridor by v_follower <= v_leader + slack.
  // Propagate fixed player speed through the row BEFORE capping followers.
  // Alternately pushing and capping the same AI (the old solver) oscillates
  // if the measured player and multiple waiting bikes share one line.
  const solve = () => {
    const edges = [], lower = active.map(entry => entry.external ? externalSpeed(entry) : 0);
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const ar = active[i].rider, br = active[j].rider;
      const acrossStart = startLateral.get(ar.id) - startLateral.get(br.id);
      const acrossEnd = ar.lateralMeters - br.lateralMeters;
      const acrossSwept = acrossStart * acrossEnd <= 0 ? 0 : Math.min(Math.abs(acrossStart), Math.abs(acrossEnd));
      if (acrossSwept >= LATERAL_COLLISION_THRESHOLD_METERS) continue;
      const d = cyclicDelta(startDistance.get(ar.id), startDistance.get(br.id), length);
      if (Math.abs(d) < 1e-6 || Math.abs(d) > MIN_GAP_METERS + dt * 30 + .2) continue;
      const slack = Math.max(0, Math.abs(d) - MIN_GAP_METERS) / dt;
      edges.push(d > 0 ? [i, j, slack] : [j, i, slack]);
    }
    for (let pass = 0; pass < active.length; pass++) {
      let changed = false;
      for (const [f, l, w] of edges) {
        const floor = Math.min(30, Math.max(0, lower[f] - w));
        if (!active[l].external && floor > lower[l] + 1e-9) { lower[l] = floor; changed = true; }
      }
      if (!changed) break;
    }
    const v = active.map((entry, i) => entry.external ? lower[i] : Math.max(entry.speedMps, lower[i]));
    for (let pass = 0; pass < active.length; pass++) {
      let changed = false;
      for (const [f, l, w] of edges) {
        const cap = Math.max(lower[f], v[l] + w);
        if (!active[f].external && v[f] > cap + 1e-9) { v[f] = cap; changed = true; }
      }
      if (!changed) break;
    }
    for (let i = 0; i < active.length; i++) {
      const entry = active[i];
      if (entry.external || Math.abs(v[i] - entry.speedMps) < 1e-7) continue;
      entry.speedMps = v[i];
      entry.powerWatts = powerForSpeed(v[i], entry.rider, entry.grade, entry.draftFactor ?? 1, entry.windAlongMps);
    }
  };
  reserveSweptLateralRoom(active, length, dt, startDistance, startLateral);
  solve();
  if (reserveSweptLateralRoom(active, length, dt, startDistance, startLateral)) solve();
}

/**
 * Create a standalone, closed-circuit race state. `distanceMeters` is cumulative
 * race progress; displayed lap and within-lap progress are derived from it.
 */
export function createRaceSimulation({
  seed = 1,
  riders = null,
  aiCount = 29,
  predictability = 0.5,
  riderTypeEmphasis = 'balanced',
  draftingStrength = 1,
  attackIntensity = 0.5,
  playerName = 'Player',
  playerProfile = {},
  courseLengthMeters = DEFAULT_COURSE_LENGTH_METERS,
  laps = 1
} = {}) {
  const length = finite(courseLengthMeters, DEFAULT_COURSE_LENGTH_METERS);
  if (!(length > 0)) throw new Error('courseLengthMeters must be positive');
  const settings = {
    predictability: clamp(finite(predictability, 0.5), 0, 1),
    riderTypeEmphasis: RIDER_TYPE_EMPHASES.has(riderTypeEmphasis) ? riderTypeEmphasis : 'balanced',
    draftingStrength: clamp(finite(draftingStrength, 1), 0.75, 1.25),
    attackIntensity: clamp(finite(attackIntensity, 0.5), 0, 1)
  };
  const raceRiders = riders ? riders.map(copyRider) : createRaceField({ seed, aiCount, playerName, playerProfile, predictability: settings.predictability, riderTypeEmphasis: settings.riderTypeEmphasis });
  validateRiders(raceRiders);
  const formRandom = makeRandom((Number(seed) ^ 0xa511e9b3) >>> 0);
  for (const rider of raceRiders) {
    if (!Number.isFinite(rider.dayForm)) {
      const formVariance = 0.08 * (1 - settings.predictability);
      rider.dayForm = rider.isPlayer ? 1 : 1 - formVariance / 2 + formRandom() * formVariance;
    }
    if (!Number.isFinite(rider.preferredLateralMeters)) rider.preferredLateralMeters = finite(rider.lateralMeters, finite(rider.lane, 0) * LANE_WIDTH_METERS);
    if (!Number.isFinite(rider.attackCooldownSeconds)) rider.attackCooldownSeconds = 0;
    if (!Number.isFinite(rider.chaseCooldownSeconds)) rider.chaseCooldownSeconds = 0;
    if (!Number.isFinite(rider.chaseSecondsRemaining)) rider.chaseSecondsRemaining = 0;
    rider.lateralMeters = clamp(finite(rider.lateralMeters, finite(rider.lane, 0) * LANE_WIDTH_METERS), -ROAD_HALF_WIDTH_METERS, ROAD_HALF_WIDTH_METERS);
  }
  return {
    riders: raceRiders,
    seed: Number(seed) >>> 0,
    courseLengthMeters: length,
    laps: Math.max(1, Math.floor(finite(laps, 1))),
    finishDistanceMeters: Math.max(1, Math.floor(finite(laps, 1))) * length,
    elapsedSeconds: 0,
    paused: false,
    finished: false,
    playerDraftFactor: 1,
    playerDraft: { factor: 1, riderId: null, gapMeters: null },
    ...settings,
    activeAttackerCount: 0,
    positionById: new Map(),
    random: makeRandom(seed)
  };
}

/**
 * Advance one fixed simulation step. Supply `playerState: { distanceMeters,
 * speedMps, powerWatts, targetLateralMeters? }` to use the ride's measured progress, speed and power.
 * The optional lateral request is a target, never authoritative placement.
 * `crosswindMps` follows the callback/constant convention, positive from the right.
 * The player remains simulation-controlled if `playerState` is omitted. `grade`
 * and `windAlongMps` (positive headwind, negative tailwind) may be constants or
 * per-rider callbacks `(distanceMeters, rider)`.
 * Player power is retained verbatim. Race settings can tune AI behavior, archetypes,
 * and draft effect without changing this authoritative player input.
 */
export function stepRaceSimulation(simulation, {
  dtSeconds = 0.05,
  playerPowerWatts = null,
  playerState = null,
  grade = 0,
  gradeAt = null,
  cornerSpeedAt = null,
  windAlongMps = 0,
  crosswindMps = 0,
  paused = simulation?.paused ?? false
} = {}) {
  if (!simulation?.riders) throw new Error('A race simulation is required');
  const dt = finite(dtSeconds, 0);
  if (dt < 0 || dt > 1) throw new Error('dtSeconds must be between 0 and 1');
  if (paused || dt === 0 || simulation.finished) return simulation;
  const player = simulation.riders.find(rider => rider.isPlayer);
  const startDistanceById = new Map(simulation.riders.map(rider => [rider.id, rider.distanceMeters]));
  const startLateralById = new Map(simulation.riders.map(rider => [rider.id, rider.lateralMeters]));
  if (playerState) {
    const distanceMeters = Number(playerState.distanceMeters), speedMps = Number(playerState.speedMps), powerWatts = Number(playerState.powerWatts);
    if (![distanceMeters, speedMps, powerWatts].every(Number.isFinite) || speedMps < 0 || powerWatts < 0) {
      throw new Error('playerState requires finite distanceMeters and non-negative speedMps/powerWatts');
    }
    player.distanceMeters = distanceMeters;
    player.speedMps = speedMps;
    player.powerWatts = powerWatts;
  }
  simulation.playerLaneRequest = Number.isFinite(playerState?.targetLateralMeters) ? slot(playerState.targetLateralMeters) : null;
  simulation.crosswindById = new Map(simulation.riders.map(rider => [rider.id, clamp(finite(
    typeof crosswindMps === 'function' ? crosswindMps(rider.distanceMeters, rider) : crosswindMps, 0), -22, 22)]));
  simulation.neutralized = Boolean(playerState) && player.distanceMeters < NEUTRALIZED_DISTANCE_METERS;
  const laneOverrides = chooseLanes(simulation, dt);
  for (const rider of simulation.riders) {
    const targetLateralMeters = laneOverrides.get(rider.id);
    rider.lateralMeters += clamp(targetLateralMeters - rider.lateralMeters, -LANE_CHANGE_SPEED_MPS * dt, LANE_CHANGE_SPEED_MPS * dt);
    rider.lateralMeters = clamp(rider.lateralMeters, -ROAD_HALF_WIDTH_METERS, ROAD_HALF_WIDTH_METERS);
    // Preserve the legacy lane field for consumers while it no longer constrains movement.
    rider.lane = Math.round(rider.lateralMeters / LANE_WIDTH_METERS);
  }
  simulation.positionById = new Map([...simulation.riders]
    .filter(rider => !rider.finished)
    .sort((a, b) => raceDistance(b) - raceDistance(a))
    .map((rider, index) => [rider.id, index + 1]));
  simulation.activeAttackerCount = simulation.riders.filter(rider => !rider.finished && rider.attacking && !rider.finishSprintUsed).length;
  const pending = simulation.riders.map(rider => {
    if (rider.finished) return { rider, powerWatts: 0, speedMps: 0, frozen: true };
    if (rider.isPlayer && playerState) return { rider, powerWatts: playerState.powerWatts, speedMps: playerState.speedMps, external: true };
    const riderGrade = typeof gradeAt === 'function' ? finite(gradeAt(rider.distanceMeters, rider), grade) : finite(grade, 0);
    const riderWind = typeof windAlongMps === 'function' ? finite(windAlongMps(rider.distanceMeters, rider), 0) : finite(windAlongMps, 0);
    const draftFactor = draftFactorFor(rider, simulation.riders, simulation.courseLengthMeters, null, simulation.draftingStrength, simulation.crosswindById.get(rider.id));
    const nominalWatts = rider.isPlayer
      ? Math.max(0, finite(playerPowerWatts, rider.profile.ftpWatts * 0.72))
      : chooseAiPower(rider, simulation, dt, riderGrade, riderWind, draftFactor).powerWatts;
    const wheelWatts = holdWheelPower(rider, simulation, nominalWatts, riderGrade, draftFactor, riderWind);
    const powerWatts = trafficPace(rider, simulation, wheelWatts, riderGrade, draftFactor, riderWind);
    const targetSpeedMps = speedForPower(powerWatts, rider, riderGrade, draftFactor, riderWind);
    const acceleration = clamp((targetSpeedMps - rider.speedMps) / Math.max(dt, 0.05), -1.8, 1.2);
    const freeSpeed = Math.max(0, rider.speedMps + acceleration * dt);
    const cornerLimit = typeof cornerSpeedAt === 'function' ? cornerSpeedAt(rider.distanceMeters, rider) : Infinity;
    const speedMps = trimRideCornerSpeed(freeSpeed, cornerLimit, dt, (freeSpeed - rider.speedMps) / dt);
    rider.cornerBraking = speedMps < freeSpeed;
    return { rider, powerWatts, draftFactor, speedMps, grade: riderGrade, windAlongMps: riderWind };
  });
  constrainRaceMotion(pending, simulation.courseLengthMeters, dt, startDistanceById, startLateralById);
  for (const rider of simulation.riders) rider.lane = Math.round(rider.lateralMeters / LANE_WIDTH_METERS);
  for (const entry of pending) {
    const { rider, powerWatts, speedMps } = entry;
    if (entry.frozen) continue;
    rider.powerWatts = powerWatts;
    rider.speedMps = speedMps;
    rider.draftFactor = entry.draftFactor ?? 1;
    if(Number.isFinite(entry.grade))rider.roadGradeRatio=entry.grade;
    if (!entry.external) rider.distanceMeters += speedMps * dt;
    rider.totalWorkJoules += powerWatts * dt;
    const normalizedEffort = powerWatts / rider.profile.ftpWatts;
    const fatigue = Math.max(0, normalizedEffort - 1) * dt * 0.011;
    const recovery = normalizedEffort < 1
      ? rider.profile.recoveryPerSecond * dt * clamp((1 - normalizedEffort) / 0.52, 0, 1)
      : 0;
    rider.energy = clamp(rider.energy - fatigue + recovery, 0, 1);
    if (rider.attacking) rider.attackSecondsRemaining = Math.max(0, rider.attackSecondsRemaining - dt * (rider.packMotion?.mode === 'move-out' && !rider.finishSprintUsed ? .45 : 1));
    if (raceDistance(rider) >= simulation.finishDistanceMeters) {
      rider.finished = true;
      rider.finishTimeSeconds = simulation.elapsedSeconds + dt;
      if (!entry.external) rider.distanceMeters = finite(rider.gridOffsetMeters, 0) + simulation.finishDistanceMeters;
    }
  }
  // Recover from an invalid overlapping starting position or a lateral merge.
  // Keep externally measured player progress authoritative and move AI only.
  const live = pending.filter(entry => !entry.frozen && !entry.rider.finished);
  for (let pass = 0; pass < live.length * 8; pass++) {
    let corrected = false;
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const first = live[i], second = live[j];
      if (Math.abs(first.rider.lateralMeters - second.rider.lateralMeters) >= LATERAL_COLLISION_THRESHOLD_METERS) continue;
      const gap = cyclicDelta(first.rider.distanceMeters, second.rider.distanceMeters, simulation.courseLengthMeters);
      if (Math.abs(gap) >= MIN_GAP_METERS - 1e-6 || (first.external && second.external)) continue;
      const direction = gap < 0 ? -1 : 1;
      const correction = MIN_GAP_METERS + 0.05 - Math.abs(gap);
      if (first.external) second.rider.distanceMeters += direction * correction;
      else if (second.external) first.rider.distanceMeters -= direction * correction;
      else if (direction > 0) first.rider.distanceMeters -= correction;
      else second.rider.distanceMeters -= correction;
      corrected = true;
    }
    if (!corrected) break;
  }
  // Publish one authoritative post-motion wake snapshot: the same current cyclist
  // and physical gap drive the HUD and next resistance/speed step.
  simulation.playerDraft = player.finished ? { factor: 1, riderId: null, gapMeters: null }
    : draftStateFor(player, simulation.riders, simulation.courseLengthMeters, null, simulation.draftingStrength, simulation.crosswindById.get(player.id));
  simulation.playerDraftFactor = player.draftFactor = simulation.playerDraft.factor;
  simulation.elapsedSeconds += dt;
  simulation.finished = player.finished;
  simulation.paused = false;
  return simulation;
}

/** Return standings sorted by cumulative distance with lap/progress display values. */
export function getRaceStandings(simulation) {
  return [...simulation.riders]
    .sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTimeSeconds - b.finishTimeSeconds || a.id.localeCompare(b.id);
      return raceDistance(b) - raceDistance(a) || a.id.localeCompare(b.id);
    })
    .map((rider, index) => {
      const distanceMeters = raceDistance(rider);
      return {
      ...rider, physicalDistanceMeters: rider.distanceMeters, distanceMeters,
      place: index + 1,
      lap: rider.finished ? simulation.laps : Math.min(simulation.laps, Math.floor(Math.max(0, distanceMeters) / simulation.courseLengthMeters) + 1),
      lapProgressMeters: rider.finished ? simulation.courseLengthMeters : wrappedDistance(Math.max(0, distanceMeters), simulation.courseLengthMeters)
    }; });
}

/** Public drag helper for inspection and deterministic behavior checks. */
export function getRaceDraftFactor(rider, riders, courseLengthMeters = DEFAULT_COURSE_LENGTH_METERS, draftingStrength = 1, windFromRight = 0) {
  return draftFactorFor(rider, riders, courseLengthMeters, null, draftingStrength, windFromRight);
}

/** Estimate speed from entered power with the same drag model used by every rider. */
export function getRaceSpeedForPower(rider, powerWatts, { grade = 0, draftFactor = 1, windAlongMps = 0 } = {}) {
  if (!rider?.profile || !(finite(rider.profile.massKg, 0) > 0) || !(finite(rider.profile.cda, 0) > 0)) {
    throw new Error('A rider with positive massKg and cda is required');
  }
  return speedForPower(Math.max(0, finite(powerWatts, 0)), rider, grade, clamp(finite(draftFactor, 1), 0.4, 1), windAlongMps);
}

