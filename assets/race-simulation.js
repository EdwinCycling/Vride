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
const FINISH_SPRINT_DISTANCE_METERS = 220;
const FINISH_SPRINT_SECONDS = 12;
const NEUTRALIZED_DISTANCE_METERS = 400;
const EPSILON = 1e-9;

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
function copyRider(rider) { return { ...rider, profile: rider.profile ? { ...rider.profile } : undefined }; }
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
    speedMps: 0, powerWatts: 0, energy: 1, dayForm, lane, lateralMeters,
    attacking: false, attackSecondsRemaining: 0, finishSprintUsed: false, totalWorkJoules: 0, place: 0,
    finished: false, finishTimeSeconds: null, draftFactor: 1, attackCooldownSeconds: 0,
    chaseCooldownSeconds: 0, chaseSecondsRemaining: 0, chasing: false, followingAttackId: null,
    attackProgress: 0, attackThreshold: 0,
    preferredLateralMeters: lateralMeters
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

function draftFactorFor(rider, riders, courseLengthMeters, laneOverrides = null, draftingStrength = 1) {
  // Drafting follows a narrow moving line, not one of a few fixed lanes.
  let nearestGap = Infinity;
  for (const other of riders) {
    if (other.id === rider.id || other.finished) continue;
    const lateral = laneOverrides?.get(other.id) ?? other.lateralMeters;
    if (Math.abs(lateral - rider.lateralMeters) > 1.05) continue;
    const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
    if (gap > 0.5 && gap < nearestGap) nearestGap = gap;
  }
  let baseline = 1;
  if (nearestGap < 1.5) baseline = 0.58;
  else if (nearestGap < 4) baseline = 0.64;
  else if (nearestGap < 8) baseline = 0.72;
  else if (nearestGap < 15) baseline = 0.83;
  const strength = clamp(finite(draftingStrength, 1), 0.75, 1.25);
  return clamp(1 - (1 - baseline) * strength, 0.4, 1);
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

function chooseAiPower(rider, simulation, dtSeconds, grade, windAlongMps) {
  const { riders, courseLengthMeters, finishDistanceMeters, random } = simulation;
  const neutralized = simulation.neutralized;
  const profile = rider.profile;
  const draft = draftFactorFor(rider, riders, courseLengthMeters, null, simulation.draftingStrength);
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

function canUseLane(rider, targetLane, riders, courseLengthMeters, laneOverrides) {
  const targetLateral = targetLane;
  for (const other of riders) {
    if (other.id === rider.id || other.finished) continue;
    const lateral = laneOverrides.get(other.id) ?? other.lateralMeters;
    if (Math.abs(lateral - targetLateral) >= LATERAL_COLLISION_THRESHOLD_METERS) continue;
    const gap = cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters);
    if (gap > 0 && gap < PASS_LOOKAHEAD_METERS) return false;
    if (gap < 0 && gap > -PASS_LOOKBEHIND_METERS) return false;
  }
  return true;
}

function lateralAt(rider, targetLane, elapsedSeconds) {
  const target = targetLane;
  const limit = LANE_CHANGE_SPEED_MPS * elapsedSeconds;
  return rider.lateralMeters + clamp(target - rider.lateralMeters, -limit, limit);
}

function laneChangePathIsClear(rider, targetLane, riders, courseLengthMeters, laneOverrides) {
  const travelSeconds = Math.abs(targetLane - rider.lateralMeters) / LANE_CHANGE_SPEED_MPS;
  const samples = Math.max(1, Math.ceil(travelSeconds / TRAJECTORY_SAMPLE_SECONDS));
  for (let index = 0; index <= samples; index++) {
    const elapsedSeconds = travelSeconds * index / samples;
    const distance = rider.distanceMeters + rider.speedMps * elapsedSeconds;
    const lateral = lateralAt(rider, targetLane, elapsedSeconds);
    for (const other of riders) {
      if (other.id === rider.id || other.finished) continue;
      const otherTargetLane = laneOverrides.get(other.id) ?? other.lateralMeters;
      const otherDistance = other.distanceMeters + other.speedMps * elapsedSeconds;
      const longitudinalGap = Math.abs(cyclicDelta(distance, otherDistance, courseLengthMeters));
      if (longitudinalGap >= MIN_GAP_METERS) continue;
      const lateralGap = Math.abs(lateral - lateralAt(other, otherTargetLane, elapsedSeconds));
      if (lateralGap < LATERAL_COLLISION_THRESHOLD_METERS) return false;
    }
  }
  return true;
}

function chooseLanes(riders, courseLengthMeters) {
  const laneOverrides = new Map(riders.map(rider => [rider.id, rider.lateralMeters]));
  for (const rider of [...riders].filter(item => !item.finished).sort((a, b) => a.distanceMeters - b.distanceMeters)) {
    const ahead = riders
      .filter(other => !other.finished && other.id !== rider.id && Math.abs(other.lateralMeters - rider.lateralMeters) < 1.05)
      .map(other => ({ other, gap: cyclicDelta(rider.distanceMeters, other.distanceMeters, courseLengthMeters) }))
      .filter(entry => entry.gap > 0.5 && entry.gap < PASS_LOOKAHEAD_METERS)
      .sort((a, b) => a.gap - b.gap)[0];
    const playerBehindGap = riders
      .filter(other => other.isPlayer && other.id !== rider.id && !other.finished)
      .map(player => ({ player, gap: cyclicDelta(player.distanceMeters, rider.distanceMeters, courseLengthMeters) }))
      .filter(entry => entry.gap > 0.5 && entry.gap < PASS_LOOKAHEAD_METERS && entry.player.speedMps > rider.speedMps + 0.5)
      .sort((a, b) => a.gap - b.gap)[0];
    const blocked = Boolean((ahead && ahead.gap < PASS_LOOKAHEAD_METERS) || rider.attacking || playerBehindGap);
    let target = rider.preferredLateralMeters ?? 0;
    if (blocked) {
      const preference = rider.passSide || (rider.isPlayer ? 1 : ((Number(String(rider.id).replace(/\D/g, '')) || 0) % 2 ? 1 : -1));
      const offsets = [1.65 * preference, -1.65 * preference];
      for (const offset of offsets) {
        const candidate = clamp((rider.preferredLateralMeters ?? 0) + offset, -ROAD_HALF_WIDTH_METERS, ROAD_HALF_WIDTH_METERS);
        if (Math.abs(candidate - rider.lateralMeters) < 0.2) continue;
        if (!canUseLane(rider, candidate, riders, courseLengthMeters, laneOverrides)) continue;
        if (!laneChangePathIsClear(rider, candidate, riders, courseLengthMeters, laneOverrides)) continue;
        target = candidate;
        rider.passSide = Math.sign(offset);
        break;
      }
    } else {
      // Return gently to the rider's natural line after a pass, forming a draft line.
      target = rider.preferredLateralMeters ?? 0;
      if (ahead && ahead.gap < 18) target = clamp(rider.lateralMeters, -ROAD_HALF_WIDTH_METERS, ROAD_HALF_WIDTH_METERS);
    }
    laneOverrides.set(rider.id, target);
  }
  return laneOverrides;
}

function constrainRaceMotion(pending, courseLengthMeters, dtSeconds, startDistanceById) {
  if (!(dtSeconds > 0)) return;
  const active = pending.filter(entry => !entry.frozen);
  const startDistance = entry => startDistanceById.get(entry.rider.id) ?? entry.rider.distanceMeters;
  const advance = entry => entry.external
    ? Math.max(0, cyclicDelta(startDistance(entry), entry.rider.distanceMeters, courseLengthMeters))
    : entry.speedMps * dtSeconds;
  const setSpeed = (entry, value) => {
    if (entry.external || entry.frozen) return false;
    const speedMps = clamp(finite(value, 0), 0, 30);
    if (Math.abs(speedMps - entry.speedMps) < 1e-6) return false;
    entry.speedMps = speedMps;
    entry.powerWatts = powerForSpeed(speedMps, entry.rider, entry.grade, entry.draftFactor ?? 1, entry.windAlongMps);
    return true;
  };

  // Reserve longitudinal space before movement is committed. The old post-step
  // projection moved a follower backwards when the player passed it, which
  // rendered as an impossible teleport. Here the follower yields speed instead;
  // an AI leader holds pace if the player is closing from behind.
  for (let pass = 0; pass < active.length * 2; pass++) {
    let changed = false;
    for (let firstIndex = 0; firstIndex < active.length; firstIndex++) {
      for (let secondIndex = firstIndex + 1; secondIndex < active.length; secondIndex++) {
        const first = active[firstIndex], second = active[secondIndex];
        if (Math.abs(first.rider.lateralMeters - second.rider.lateralMeters) >= LATERAL_COLLISION_THRESHOLD_METERS) continue;
        const signedStartGap = cyclicDelta(startDistance(first), startDistance(second), courseLengthMeters);
        if (Math.abs(signedStartGap) < 1e-6) continue;
        const follower = signedStartGap > 0 ? first : second;
        const leader = follower === first ? second : first;
        const followerStart = startDistance(follower);
        const leaderStart = followerStart + Math.abs(signedStartGap);
        const preservedGap = Math.min(MIN_GAP_METERS, Math.abs(signedStartGap));
        const nextGap = leaderStart + advance(leader) - followerStart - advance(follower);
        if (nextGap >= preservedGap - 1e-6) continue;

        if (follower.external) {
          if (leader.external) continue;
          const requiredLeaderSpeed = (followerStart + advance(follower) + preservedGap - leaderStart) / dtSeconds;
          changed = setSpeed(leader, Math.max(leader.speedMps, requiredLeaderSpeed)) || changed;
        } else {
          const maxFollowerSpeed = (leaderStart + advance(leader) - preservedGap - followerStart) / dtSeconds;
          changed = setSpeed(follower, Math.min(follower.speedMps, maxFollowerSpeed)) || changed;
        }
      }
    }
    if (!changed) break;
  }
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
    ...settings,
    activeAttackerCount: 0,
    positionById: new Map(),
    random: makeRandom(seed)
  };
}

/**
 * Advance one fixed simulation step. Supply `playerState: { distanceMeters,
 * speedMps, powerWatts }` to use the ride's measured progress, speed and power.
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
  windAlongMps = 0,
  paused = simulation?.paused ?? false
} = {}) {
  if (!simulation?.riders) throw new Error('A race simulation is required');
  const dt = finite(dtSeconds, 0);
  if (dt < 0 || dt > 1) throw new Error('dtSeconds must be between 0 and 1');
  if (paused || dt === 0 || simulation.finished) return simulation;
  const player = simulation.riders.find(rider => rider.isPlayer);
  const startDistanceById = new Map(simulation.riders.map(rider => [rider.id, rider.distanceMeters]));
  if (playerState) {
    const distanceMeters = Number(playerState.distanceMeters), speedMps = Number(playerState.speedMps), powerWatts = Number(playerState.powerWatts);
    if (![distanceMeters, speedMps, powerWatts].every(Number.isFinite) || speedMps < 0 || powerWatts < 0) {
      throw new Error('playerState requires finite distanceMeters and non-negative speedMps/powerWatts');
    }
    player.distanceMeters = distanceMeters;
    player.speedMps = speedMps;
    player.powerWatts = powerWatts;
  }
  simulation.neutralized = Boolean(playerState) && player.distanceMeters < NEUTRALIZED_DISTANCE_METERS;
  const laneOverrides = chooseLanes(simulation.riders, simulation.courseLengthMeters);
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
  simulation.playerDraftFactor = draftFactorFor(player, simulation.riders, simulation.courseLengthMeters, null, simulation.draftingStrength);
  const pending = simulation.riders.map(rider => {
    if (rider.finished) return { rider, powerWatts: 0, speedMps: 0, frozen: true };
    if (rider.isPlayer && playerState) return { rider, powerWatts: playerState.powerWatts, speedMps: playerState.speedMps, external: true };
    const riderGrade = typeof gradeAt === 'function' ? finite(gradeAt(rider.distanceMeters, rider), grade) : finite(grade, 0);
    const riderWind = typeof windAlongMps === 'function' ? finite(windAlongMps(rider.distanceMeters, rider), 0) : finite(windAlongMps, 0);
    const draftFactor = draftFactorFor(rider, simulation.riders, simulation.courseLengthMeters, null, simulation.draftingStrength);
    const powerWatts = rider.isPlayer
      ? Math.max(0, finite(playerPowerWatts, rider.profile.ftpWatts * 0.72))
      : chooseAiPower(rider, simulation, dt, riderGrade, riderWind).powerWatts;
    const targetSpeedMps = speedForPower(powerWatts, rider, riderGrade, draftFactor, riderWind);
    const acceleration = clamp((targetSpeedMps - rider.speedMps) / Math.max(dt, 0.05), -1.8, 1.2);
    const speedMps = Math.max(0, rider.speedMps + acceleration * dt);
    return { rider, powerWatts, draftFactor, speedMps, grade: riderGrade, windAlongMps: riderWind };
  });
  constrainRaceMotion(pending, simulation.courseLengthMeters, dt, startDistanceById);
  for (const entry of pending) {
    const { rider, powerWatts, speedMps } = entry;
    if (entry.frozen) continue;
    rider.powerWatts = powerWatts;
    rider.speedMps = speedMps;
    rider.draftFactor = entry.draftFactor ?? 1;
    if (!entry.external) rider.distanceMeters += speedMps * dt;
    rider.totalWorkJoules += powerWatts * dt;
    const normalizedEffort = powerWatts / rider.profile.ftpWatts;
    const fatigue = Math.max(0, normalizedEffort - 1) * dt * 0.011;
    const recovery = normalizedEffort < 1
      ? rider.profile.recoveryPerSecond * dt * clamp((1 - normalizedEffort) / 0.52, 0, 1)
      : 0;
    rider.energy = clamp(rider.energy - fatigue + recovery, 0, 1);
    if (rider.attacking) rider.attackSecondsRemaining = Math.max(0, rider.attackSecondsRemaining - dt);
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
export function getRaceDraftFactor(rider, riders, courseLengthMeters = DEFAULT_COURSE_LENGTH_METERS, draftingStrength = 1) {
  return draftFactorFor(rider, riders, courseLengthMeters, null, draftingStrength);
}

/** Estimate speed from entered power with the same drag model used by every rider. */
export function getRaceSpeedForPower(rider, powerWatts, { grade = 0, draftFactor = 1, windAlongMps = 0 } = {}) {
  if (!rider?.profile || !(finite(rider.profile.massKg, 0) > 0) || !(finite(rider.profile.cda, 0) > 0)) {
    throw new Error('A rider with positive massKg and cda is required');
  }
  return speedForPower(Math.max(0, finite(powerWatts, 0)), rider, grade, clamp(finite(draftFactor, 1), 0.4, 1), windAlongMps);
}

