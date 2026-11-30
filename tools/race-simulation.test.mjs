import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  createRaceSimulation,
  getRaceDraftFactor,
  getRaceSpeedForPower,
  getRaceStandings,
  stepRaceSimulation
} from '../assets/race-simulation.js';

function makeRace(options = {}) {
  return createRaceSimulation({ seed: 417, aiCount: 29, courseLengthMeters: 1000, laps: 2, ...options });
}

test('creates the player plus 29 reproducible, distinct AI profiles', () => {
  const first = makeRace(), second = makeRace();
  assert.equal(first.riders.length, 30);
  assert.equal(first.riders.filter(rider => rider.isPlayer).length, 1);
  assert.deepEqual(first.riders.map(rider => rider.profile), second.riders.map(rider => rider.profile));
  assert.ok(first.riders.slice(1).every(rider => /^\p{L}+$/u.test(rider.name)), 'AI rider names should be first names only');
  assert.equal(new Set(first.riders.slice(1).map(rider => rider.name)).size, 29, 'all AI first names should be unique');
  assert.equal(new Set(first.riders.slice(1).map(rider => rider.profile.ftpWatts)).size > 1, true);
});

test('supports configurable field sizes from five to thirty riders', () => {
  for (const aiCount of [4, 9, 19, 29]) {
    const race = createRaceSimulation({ seed: 11, aiCount });
    assert.equal(race.riders.length, aiCount + 1, 'aiCount excludes the player');
    assert.equal(race.riders[0].id, 'player');
    assert.equal(race.riders.at(-1).id, `ai-${String(aiCount).padStart(2, '0')}`);
    for (let index = 0; index < race.riders.length; index++) {
      for (let otherIndex = index + 1; otherIndex < race.riders.length; otherIndex++) {
        const first = race.riders[index], second = race.riders[otherIndex];
        assert.ok(Math.abs(first.distanceMeters - second.distanceMeters) >= 2.199 || Math.abs(first.lateralMeters - second.lateralMeters) >= 0.95,
          `unsafe start at field size ${aiCount + 1}`);
      }
    }
  }
});

test('predictability changes behavior variation, while attack intensity independently controls attack frequency', () => {
  const predictable = createRaceSimulation({ seed: 200, aiCount: 12, predictability: 1, attackIntensity: 0 });
  const variable = createRaceSimulation({ seed: 200, aiCount: 12, predictability: 0, attackIntensity: 0 });
  assert.ok(predictable.riders.slice(1).every(rider => rider.dayForm === 1), 'predictable mode removes day-form variation');
  assert.ok(new Set(variable.riders.slice(1).map(rider => rider.dayForm)).size > 1, 'unpredictable mode varies day form');
  stepRaceSimulation(predictable, { dtSeconds: 0.1, playerPowerWatts: 250 });
  stepRaceSimulation(variable, { dtSeconds: 0.1, playerPowerWatts: 250 });
  assert.ok(predictable.riders.slice(1).every(rider => rider.attackThreshold === 1));
  assert.ok(new Set(variable.riders.slice(1).map(rider => rider.attackThreshold)).size > 1, 'attack timing threshold varies independently of attack rate');

  const noAttacks = createRaceSimulation({ seed: 201, aiCount: 12, attackIntensity: 0, courseLengthMeters: 10000 });
  const activeAttacks = createRaceSimulation({ seed: 201, aiCount: 12, attackIntensity: 1, courseLengthMeters: 10000 });
  for (let tick = 0; tick < 4000; tick++) {
    stepRaceSimulation(noAttacks, { dtSeconds: 0.1, playerPowerWatts: 250 });
    stepRaceSimulation(activeAttacks, { dtSeconds: 0.1, playerPowerWatts: 250 });
  }
  assert.ok(noAttacks.riders.slice(1).every(rider => !rider.attacking));
  assert.ok(activeAttacks.riders.slice(1).some(rider => rider.attackCooldownSeconds > 0 || rider.attacking),
    'higher attack intensity produces attacks instead of only changing timing variance');
});

test('archetype emphasis shifts the roster and drafting strength changes drag relief', () => {
  const balanced = createRaceSimulation({ seed: 244, aiCount: 29 });
  const climbers = createRaceSimulation({ seed: 244, aiCount: 29, riderTypeEmphasis: 'climber' });
  assert.ok(climbers.riders.filter(rider => rider.profile.type === 'climber').length > balanced.riders.filter(rider => rider.profile.type === 'climber').length);

  const follower = { id: 'follower', distanceMeters: 0, lateralMeters: 0 };
  const leader = { id: 'leader', distanceMeters: 5, lateralMeters: 0 };
  const weak = getRaceDraftFactor(follower, [follower, leader], 1000, 0.75);
  const normal = getRaceDraftFactor(follower, [follower, leader], 1000, 1);
  const strong = getRaceDraftFactor(follower, [follower, leader], 1000, 1.25);
  assert.ok(weak > normal && normal > strong, `${weak.toFixed(2)} > ${normal.toFixed(2)} > ${strong.toFixed(2)}`);
});

test('race setting defaults and invalid inputs stay within the supported API ranges', () => {
  const defaults = createRaceSimulation({ seed: 15, aiCount: 4 });
  assert.equal(defaults.predictability, 0.5);
  assert.equal(defaults.riderTypeEmphasis, 'balanced');
  assert.equal(defaults.draftingStrength, 1);
  assert.equal(defaults.attackIntensity, 0.5);

  const clamped = createRaceSimulation({
    seed: 15,
    aiCount: 4,
    predictability: 2,
    riderTypeEmphasis: 'unknown',
    draftingStrength: 2,
    attackIntensity: -1
  });
  assert.equal(clamped.predictability, 1);
  assert.equal(clamped.riderTypeEmphasis, 'balanced');
  assert.equal(clamped.draftingStrength, 1.25);
  assert.equal(clamped.attackIntensity, 0);
});

test('start field uses reproducible natural positions with safe compact spacing', () => {
  const race = makeRace({ seed: 81, courseLengthMeters: 1000 });
  const standings = getRaceStandings(race);
  assert.equal(race.riders[0].distanceMeters, 0, 'player starts on the first row');
  assert.equal(Math.min(...race.riders.map(rider => rider.distanceMeters)), 0);
  assert.ok(Math.max(...race.riders.map(rider => rider.distanceMeters)) <= 25);
  assert.ok(standings.every(rider => rider.distanceMeters >= 0 && rider.distanceMeters <= 25));
  assert.ok(new Set(race.riders.map(rider => rider.lateralMeters)).size > 20, 'riders do not start in three fixed columns');
  assert.ok(new Set(race.riders.map(rider => rider.distanceMeters)).size > 20, 'riders do not start in fixed rows');
  for (let firstIndex = 0; firstIndex < race.riders.length; firstIndex++) {
    for (let secondIndex = firstIndex + 1; secondIndex < race.riders.length; secondIndex++) {
      const first = race.riders[firstIndex], second = race.riders[secondIndex];
      const longitudinalGap = Math.abs(first.distanceMeters - second.distanceMeters);
      const lateralGap = Math.abs(first.lateralMeters - second.lateralMeters);
      assert.ok(longitudinalGap >= 2.199 || lateralGap >= 0.95,
        `unsafe starting grid ${longitudinalGap.toFixed(2)}m × ${lateralGap.toFixed(2)}m`);
    }
  }
  const ai29 = makeRace({ seed: 82 }).riders.find(rider => rider.id === 'ai-29');
  assert.notEqual(ai29.distanceMeters, race.riders.find(rider => rider.id === 'ai-29').distanceMeters,
    'a rider index does not lock an AI to the same grid advantage');
});

test('finishing sprinter peak power scales with FTP, sprint factor, and remaining energy', () => {
  const makeFinishingSprinter = (energy, sprintFactor) => {
    const race = makeRace({ aiCount: 1, courseLengthMeters: 1000, laps: 1 });
    const sprinter = race.riders[1];
    Object.assign(sprinter, {
      distanceMeters: 800,
      speedMps: 8,
      energy,
      lane: 1,
      profile: { ...sprinter.profile, type: 'sprinter', ftpWatts: 300, sprintFactor, aggressiveness: 0 }
    });
    stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400, speedMps: 0, powerWatts: 0 } });
    return sprinter;
  };

  for (const [sprintFactor, energy] of [[1.08, 1], [1.25, 0.3], [1.34, 0.23]]) {
    const sprinter = makeFinishingSprinter(energy, sprintFactor);
    assert.equal(sprinter.attacking, true);
    assert.equal(sprinter.finishSprintUsed, true);
    assert.ok(Math.abs(sprinter.powerWatts - 300 * sprinter.dayForm * sprintFactor * (0.45 + 0.55 * energy)) < 1e-9);
  }
  const exhausted = makeFinishingSprinter(0.1, 1.34);
  assert.equal(exhausted.attacking, false, 'exhausted riders cannot start the finish sprint');
  assert.equal(exhausted.finishSprintUsed, false);
  assert.ok(exhausted.powerWatts < 300, 'exhausted rider remains below FTP');
});

test('finish sprint is limited to the last 220 m and never restarts after its timer expires', () => {
  const race = makeRace({ aiCount: 1, courseLengthMeters: 1000, laps: 1 });
  const [player, sprinter] = race.riders;
  Object.assign(player, { distanceMeters: 0, speedMps: 0 });
  Object.assign(sprinter, {
    distanceMeters: 700,
    speedMps: 8,
    profile: { ...sprinter.profile, type: 'sprinter', ftpWatts: 300, sprintFactor: 1.25, aggressiveness: 0 }
  });
  stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400, speedMps: 0, powerWatts: 0 } });
  assert.equal(sprinter.attacking, false, 'no finishing sprint begins 300 m from the line');
  assert.equal(sprinter.finishSprintUsed, false);

  sprinter.distanceMeters = 800;
  stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400, speedMps: 0, powerWatts: 0 } });
  assert.equal(sprinter.attacking, true, 'sprint begins inside the final 220 m');
  assert.equal(sprinter.finishSprintUsed, true);
  assert.equal(sprinter.attackSecondsRemaining, 11.9);
  assert.ok(Math.abs(sprinter.powerWatts - 375 * sprinter.dayForm) < 0.01);

  sprinter.attackSecondsRemaining = 0;
  stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400, speedMps: 0, powerWatts: 0 } });
  assert.equal(sprinter.attacking, false);
  assert.equal(sprinter.finishSprintUsed, true, 'the one-shot finish sprint stays consumed');
  assert.ok(sprinter.powerWatts < 375, 'expired finish sprint does not restart');
});

test('drafting reduces drag for the player without changing entered power', () => {
  const race = makeRace({ aiCount: 3 });
  const [player, bot, leftBlocker, rightBlocker] = race.riders;
  Object.assign(player, { distanceMeters: 0, lane: 0, lateralMeters: 0 });
  Object.assign(bot, { distanceMeters: 8, lane: 0, lateralMeters: 0 });
  Object.assign(leftBlocker, { distanceMeters: 4, lane: -1, lateralMeters: -2.4 });
  Object.assign(rightBlocker, { distanceMeters: 4, lane: 1, lateralMeters: 2.4 });
  assert.ok(getRaceDraftFactor(player, race.riders, race.courseLengthMeters) < 1);
  const draft = getRaceDraftFactor(player, race.riders, race.courseLengthMeters);
  assert.ok(getRaceSpeedForPower(player, 260, { draftFactor: draft }) > getRaceSpeedForPower(player, 260));
  stepRaceSimulation(race, { dtSeconds: 0.1, playerPowerWatts: 260 });
  assert.equal(player.powerWatts, 260);
  const solo = makeRace({ aiCount: 3 });
  Object.assign(solo.riders[0], { distanceMeters: 0, lane: 0, lateralMeters: 0 });
  Object.assign(solo.riders[1], { distanceMeters: 8, lane: 1, lateralMeters: 2.4 });
  Object.assign(solo.riders[2], { distanceMeters: 4, lane: -1, lateralMeters: -2.4 });
  Object.assign(solo.riders[3], { distanceMeters: 4, lane: 1, lateralMeters: 2.4 });
  stepRaceSimulation(solo, { dtSeconds: 0.1, playerPowerWatts: 260 });
  assert.equal(solo.riders[0].powerWatts, 260);
});

test('AI drafting lowers watts at the same target speed', () => {
  const makeDraftCase = lateral => {
    const race = makeRace({ seed: 44, aiCount: 1, courseLengthMeters: 1000 });
    const [player, ai] = race.riders;
    Object.assign(player, { distanceMeters: 408, speedMps: 6, lateralMeters: lateral });
    Object.assign(ai, { distanceMeters: 400, speedMps: 6, lateralMeters: 0 });
    stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 408, speedMps: 6, powerWatts: 200 } });
    return ai;
  };
  const sheltered = makeDraftCase(0), solo = makeDraftCase(2.4);
  assert.ok(sheltered.draftFactor < 1);
  assert.ok(sheltered.powerWatts < solo.powerWatts, `${sheltered.powerWatts.toFixed(1)}W in draft vs ${solo.powerWatts.toFixed(1)}W alone`);
  assert.ok(Math.abs(sheltered.speedMps - solo.speedMps) < 0.03, 'draft reduces effort without adding a second energy bonus');
});

test('neutralized opening follows the player, caps AI effort, and releases the whole field together', () => {
  const race = makeRace({ seed: 140, courseLengthMeters: 1000, laps: 1 });
  const [player, ...aiRiders] = race.riders;
  for (let tick = 1; tick <= 615; tick++) {
    stepRaceSimulation(race, {
      dtSeconds: 0.1,
      playerState: { distanceMeters: tick * 0.65, speedMps: 6.5, powerWatts: 180 }
    });
    if (tick === 615) {
      assert.ok(aiRiders.every(rider => !rider.attacking), 'attacks remain disabled before player reaches 400 m');
      assert.ok(aiRiders.every(rider => rider.powerWatts <= rider.profile.ftpWatts * rider.dayForm * 0.82 + 1e-8));
      const spread = Math.max(...race.riders.map(rider => rider.distanceMeters)) - Math.min(...race.riders.map(rider => rider.distanceMeters));
      assert.ok(spread < 45, `neutral group remains compact (${spread.toFixed(1)}m)`);
    }
  }
  assert.equal(player.distanceMeters, 399.75);
  stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400.4, speedMps: 6.5, powerWatts: 180 } });
  assert.equal(race.neutralized, false, 'all riders are released when player crosses the shared neutral distance');
  for (let tick = 0; tick < 1500 && !race.riders.some(rider => rider.attacking); tick++) {
    stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 400.4 + (tick + 1) * 0.65, speedMps: 6.5, powerWatts: 180 } });
  }
  assert.ok(aiRiders.some(rider => rider.attacking), 'AI attacks can happen after the neutral release');
});

test('AI remains neutralized when the measured player is stopped', () => {
  const race = makeRace({ seed: 141, courseLengthMeters: 1000 });
  const aiStart = race.riders.slice(1).map(rider => rider.distanceMeters);
  for (let tick = 0; tick < 100; tick++) {
    stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 0, speedMps: 0, powerWatts: 0 } });
  }
  assert.equal(race.neutralized, true);
  assert.ok(race.riders.slice(1).every(rider => !rider.attacking));
  assert.ok(race.riders.slice(1).every((rider, index) => Math.abs(rider.distanceMeters - aiStart[index]) < 0.2),
    'zero player speed does not let AI riders roll away');
});

test('energy drains above FTP and recovers below FTP', () => {
  const race = makeRace({ aiCount: 1, courseLengthMeters: 1000 });
  const player = race.riders[0];
  player.energy = 0.5;
  stepRaceSimulation(race, { dtSeconds: 1, playerState: { distanceMeters: 500, speedMps: 7, powerWatts: 300 } });
  assert.ok(player.energy < 0.5, 'effort above FTP consumes energy');
  const fatigued = player.energy;
  stepRaceSimulation(race, { dtSeconds: 1, playerState: { distanceMeters: 507, speedMps: 7, powerWatts: 200 } });
  assert.ok(player.energy > fatigued, 'effort below FTP restores energy');
});

test('downhill gravity, wind, and per-rider grade samples affect speed', () => {
  const rider = makeRace({ aiCount: 1 }).riders[0];
  const flat = getRaceSpeedForPower(rider, 0);
  const shallowDescent = getRaceSpeedForPower(rider, 0, { grade: -0.06 });
  const steepDescent = getRaceSpeedForPower(rider, 0, { grade: -0.12 });
  assert.equal(flat, 0);
  assert.ok(shallowDescent > 0);
  assert.ok(steepDescent > shallowDescent);
  assert.ok(getRaceSpeedForPower(rider, 260, { windAlongMps: -6 }) > getRaceSpeedForPower(rider, 260));
  assert.ok(getRaceSpeedForPower(rider, 260, { windAlongMps: 6 }) < getRaceSpeedForPower(rider, 260));

  const race = makeRace({ aiCount: 1 });
  const aiStartDistance = race.riders[1].distanceMeters;
  const grades = [];
  stepRaceSimulation(race, {
    dtSeconds: 0.1,
    playerState: { distanceMeters: 20, speedMps: 6, powerWatts: 220 },
    gradeAt: (distance, sampleRider) => { grades.push([distance, sampleRider.id]); return -0.03; },
    windAlongMps: (distance, sampleRider) => sampleRider.id === 'ai-01' ? -3 : 0
  });
  assert.deepEqual(grades, [[aiStartDistance, 'ai-01']]);
});

test('pause freezes positions, energy, clocks, and attacks', () => {
  const race = makeRace();
  stepRaceSimulation(race, { dtSeconds: 0.1, playerPowerWatts: 270 });
  const before = race.riders.map(rider => [rider.distanceMeters, rider.energy, rider.attackSecondsRemaining]);
  const elapsedBefore = race.elapsedSeconds;
  stepRaceSimulation(race, { dtSeconds: 0.5, playerPowerWatts: 900, paused: true });
  assert.deepEqual(race.riders.map(rider => [rider.distanceMeters, rider.energy, rider.attackSecondsRemaining]), before);
  assert.equal(race.elapsedSeconds, elapsedBefore);
});

test('keeps same-lane riders separated across the finish and lap boundary', () => {
  const race = makeRace({ aiCount: 2, courseLengthMeters: 1000 });
  const [player, firstBot, secondBot] = race.riders;
  player.distanceMeters = 999;
  firstBot.distanceMeters = 1000.2;
  secondBot.distanceMeters = 1011;
  for (const rider of race.riders) { rider.lane = 0; rider.speedMps = 5; }
  stepRaceSimulation(race, { dtSeconds: 0.1, playerPowerWatts: 250 });
  for (const lane of [-1, 0, 1]) {
    const sorted = race.riders.filter(rider => rider.lane === lane).sort((a, b) => ((a.distanceMeters % 1000) + 1000) % 1000 - ((b.distanceMeters % 1000) + 1000) % 1000);
    for (let index = 0; index < sorted.length; index++) {
      const here = ((sorted[index].distanceMeters % 1000) + 1000) % 1000;
      const next = ((sorted[(index + 1) % sorted.length].distanceMeters % 1000) + 1000) % 1000;
      const gap = (next - here + 1000) % 1000;
      if (sorted.length > 1 && gap < 2.19) assert.fail(`same-lane gap ${gap.toFixed(3)}m in lane ${lane}`);
    }
  }
  assert.ok(getRaceStandings(race).some(rider => rider.lap >= 2));
});

test('resolves an opposing player/AI lane transition by their swept lateral positions', () => {
  const race = makeRace({ aiCount: 1, courseLengthMeters: 1000 });
  const [player, ai] = race.riders;
  Object.assign(player, { distanceMeters: 100, speedMps: 4, lane: 1, lateralMeters: 0 });
  Object.assign(ai, { distanceMeters: 100.5, speedMps: 4, lane: 0, lateralMeters: 1.35 });
  for (let tick = 0; tick < 20; tick++) {
    const expectedPlayerDistance = 100 + tick * 0.4;
    stepRaceSimulation(race, {
      dtSeconds: 0.1,
      playerState: { distanceMeters: expectedPlayerDistance, speedMps: 4, powerWatts: 250 }
    });
    assert.equal(player.distanceMeters, expectedPlayerDistance, `authoritative player progress at tick ${tick}`);
    const longitudinalGap = Math.abs(((ai.distanceMeters - player.distanceMeters + 500) % 1000 + 1000) % 1000 - 500);
    const lateralGap = Math.abs(ai.lateralMeters - player.lateralMeters);
    assert.ok(longitudinalGap >= 2.199 || lateralGap >= 0.95, `overlapping trajectories at tick ${tick}`);
  }
});

test('keeps authoritative player progress fixed and moves overlapping AI away on either side', () => {
  for (const initialGap of [-0.5, 0.5]) {
    const race = makeRace({ aiCount: 1, courseLengthMeters: 1000 });
    const [player, ai] = race.riders;
    Object.assign(player, { distanceMeters: 100, speedMps: 4, lane: 0, lateralMeters: 0 });
    Object.assign(ai, { distanceMeters: 100 + initialGap, speedMps: 4, lane: 0, lateralMeters: 0 });
    stepRaceSimulation(race, {
      dtSeconds: 0.1,
      playerState: { distanceMeters: 100, speedMps: 4, powerWatts: 250 }
    });
    const signedGap = ((ai.distanceMeters - player.distanceMeters + 500) % 1000 + 1000) % 1000 - 500;
    assert.equal(player.distanceMeters, 100, 'external player progress remains authoritative');
    assert.equal(Math.sign(signedGap), Math.sign(initialGap), 'AI remains on its original side of the player');
    assert.ok(Math.abs(signedGap) >= 2.199, `AI clearance ${signedGap.toFixed(3)}m`);
  }
});

test('identical seeds produce identical attacks, energy, and progress', () => {
  const first = makeRace(), second = makeRace();
  for (let index = 0; index < 500; index++) {
    stepRaceSimulation(first, { dtSeconds: 0.1, playerPowerWatts: 275, grade: index % 180 < 90 ? 0.02 : -0.005 });
    stepRaceSimulation(second, { dtSeconds: 0.1, playerPowerWatts: 275, grade: index % 180 < 90 ? 0.02 : -0.005 });
  }
  assert.deepEqual(first.riders.map(rider => [rider.distanceMeters, rider.energy, rider.attacking]), second.riders.map(rider => [rider.distanceMeters, rider.energy, rider.attacking]));
});

test('AI bridges selectively to a nearby active attack and caps the following group', () => {
  const race = makeRace({ seed: 77, aiCount: 6, courseLengthMeters: 10000 });
  const [player, firstFollower, secondFollower, thirdFollower, attacker, ...others] = race.riders;
  Object.assign(player, { distanceMeters: 0, speedMps: 5 });
  Object.assign(firstFollower, { distanceMeters: 120, speedMps: 5, profile: { ...firstFollower.profile, aggressiveness: 0.95 } });
  Object.assign(secondFollower, { distanceMeters: 130, speedMps: 5, profile: { ...secondFollower.profile, aggressiveness: 0.95 } });
  Object.assign(thirdFollower, { distanceMeters: 140, speedMps: 5, profile: { ...thirdFollower.profile, aggressiveness: 0.95 } });
  Object.assign(attacker, { distanceMeters: 190, speedMps: 5, attacking: true, attackSecondsRemaining: 30, attackCooldownSeconds: 90 });
  for (const rider of others) Object.assign(rider, { distanceMeters: 600 + race.riders.indexOf(rider) * 20, speedMps: 5, profile: { ...rider.profile, aggressiveness: 0 } });
  const followed = new Set();
  for (let index = 0; index < 300; index++) {
    stepRaceSimulation(race, { dtSeconds: 0.1, playerState: { distanceMeters: 0, speedMps: 5, powerWatts: 200 } });
    for (const rider of [firstFollower, secondFollower, thirdFollower]) {
      if (rider.chasing && rider.followingAttackId === attacker.id) followed.add(rider.id);
    }
    const activeFollowers = [firstFollower, secondFollower, thirdFollower].filter(rider => rider.chasing && rider.followingAttackId === attacker.id);
    assert.ok(activeFollowers.length <= 2, 'an attack cannot attract the whole field');
  }
  assert.ok(followed.size > 0, 'nearby riders should sometimes respond to an active attack');
});

test('race day form varies by seed and movement uses a broad, continuous road line', () => {
  const first = makeRace({ seed: 91 }), repeat = makeRace({ seed: 91 }), other = makeRace({ seed: 92 });
  assert.deepEqual(first.riders.map(rider => rider.dayForm), repeat.riders.map(rider => rider.dayForm));
  assert.notDeepEqual(first.riders.map(rider => rider.dayForm), other.riders.map(rider => rider.dayForm));
  assert.ok(first.riders.slice(1).every(rider => rider.dayForm >= 0.96 && rider.dayForm <= 1.04));
  assert.ok(new Set(first.riders.map(rider => rider.lateralMeters)).size > 3, 'the field starts with natural lateral spread');
  for (let index = 0; index < 1200; index++) stepRaceSimulation(first, { dtSeconds: 0.1, playerPowerWatts: 250 });
  assert.ok(first.riders.some(rider => Math.abs(rider.lateralMeters) > 1.35), 'riders can move beyond the old three-lane band');
});

test('accepts measured player state and only finishes the race when the player finishes', () => {
  const race = makeRace({ aiCount: 1, courseLengthMeters: 1000, laps: 1 });
  const [player, ai] = race.riders;
  ai.distanceMeters = 999.9;
  ai.speedMps = 2;
  stepRaceSimulation(race, {
    dtSeconds: 0.1,
    playerState: { distanceMeters: 50, speedMps: 7.25, powerWatts: 283 }
  });
  assert.equal(player.distanceMeters, 50);
  assert.equal(player.speedMps, 7.25);
  assert.equal(player.powerWatts, 283);
  assert.equal(ai.finished, true);
  assert.equal(ai.finishTimeSeconds, 0.1);
  assert.equal(race.finished, false, 'an AI finisher does not end the race');
  assert.ok(race.playerDraftFactor >= 0.4 && race.playerDraftFactor <= 1);

  stepRaceSimulation(race, {
    dtSeconds: 0.1,
    playerState: { distanceMeters: 1000, speedMps: 8, powerWatts: 300 }
  });
  assert.equal(race.finished, true);
  assert.equal(player.finished, true);
  assert.equal(player.finishTimeSeconds, 0.2);
  assert.ok(getRaceStandings(race)[0].finished);
});

test('grid placement does not move riders onto separate finish lines', () => {
  const race = makeRace({ aiCount: 1, courseLengthMeters: 1000, laps: 1 });
  const [player, ai] = race.riders;
  player.distanceMeters = 999.9;
  ai.distanceMeters = 999.9;
  player.speedMps = 8;
  ai.speedMps = 5;
  stepRaceSimulation(race, {
    dtSeconds: 0.1,
    playerState: { distanceMeters: 1000, speedMps: 8, powerWatts: 250 }
  });
  assert.equal(player.finished, true);
  assert.equal(ai.finished, true);
  assert.equal(player.finishTimeSeconds, ai.finishTimeSeconds);
  assert.equal(ai.distanceMeters, race.finishDistanceMeters, 'AI clamps to the shared absolute finish');
});

test('stress: 30 riders complete a multi-minute lap without overlap at practical CPU cost', () => {
  const race = createRaceSimulation({ seed: 9127, courseLengthMeters: 5000, laps: 1 });
  const previousLanes = new Map(race.riders.map(rider => [rider.id, rider.lane]));
  let passes = 0, draftSamples = 0, aboveFtpSamples = 0, ticks = 0;
  const start = performance.now();
  while (!race.finished && ticks < 14000) {
    stepRaceSimulation(race, {
      dtSeconds: 0.1,
      playerPowerWatts: 220,
      gradeAt: distance => 0.04 * Math.sin(distance / race.courseLengthMeters * Math.PI * 2),
      windAlongMps: distance => 3 * Math.sin(distance / 1500)
    });
    ticks++;
    const live = race.riders.filter(rider => !rider.finished);
    for (const rider of live) {
      if (previousLanes.get(rider.id) !== rider.lane) passes++;
      previousLanes.set(rider.id, rider.lane);
      if (getRaceDraftFactor(rider, live, race.courseLengthMeters) < 1) draftSamples++;
      if (rider.powerWatts > rider.profile.ftpWatts) aboveFtpSamples++;
      assert.ok(Number.isFinite(rider.distanceMeters) && Number.isFinite(rider.energy));
    }
    for (let index = 0; index < live.length; index++) {
      for (let otherIndex = index + 1; otherIndex < live.length; otherIndex++) {
        const first = live[index], second = live[otherIndex];
        const forwardGap = ((second.distanceMeters - first.distanceMeters) % race.courseLengthMeters + race.courseLengthMeters) % race.courseLengthMeters;
        const gap = Math.min(forwardGap, race.courseLengthMeters - forwardGap);
        const lateralGap = Math.abs(first.lateralMeters - second.lateralMeters);
        assert.ok(gap >= 2.199 || lateralGap >= 0.95, `physical overlap ${gap.toFixed(3)}m × ${lateralGap.toFixed(3)}m between ${first.id} and ${second.id}`);
      }
    }
  }
  const durationMs = performance.now() - start;
  assert.ok(race.finished, 'player should finish the one-lap course');
  assert.ok(race.elapsedSeconds > 500, 'race should span several simulated minutes');
  assert.ok(race.riders.some(rider => !rider.isPlayer && rider.finished), 'AI should finish individually');
  assert.ok(passes > 0, 'field should make safe lane changes');
  assert.ok(draftSamples > 0, 'field should include draft opportunities');
  assert.ok(aboveFtpSamples > 0, 'attacks and sprints should include effort above FTP');
  assert.ok(Math.min(...race.riders.map(rider => rider.energy)) < 0.97, 'above-FTP effort should produce a measurable energy cost');
  assert.ok(durationMs < 15000, `30-rider stress run took ${durationMs.toFixed(0)}ms`);
});

