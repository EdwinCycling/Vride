import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as race from '../assets/race-simulation.js';
import * as lap from '../assets/world-lap-plan.mjs';
import { normalizeCircuitLapGoal } from '../assets/world-circuit-lap-hud.js';
import { chooseRideWeather } from '../assets/ride-weather-selection.mjs';
import { WEATHER_OPTIONS } from '../assets/ride-weather.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ride = read('ride.html');
const library = read('assets/route-library.mjs');
function seeded(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

test('lap goals default to one and do not leak across routes', () => {
  assert.equal(normalizeCircuitLapGoal(null), 1);
  assert.equal(typeof lap.readRouteLapGoal, 'function');
  assert.equal(typeof lap.writeRouteLapGoal, 'function');
  const store = storage();
  lap.writeRouteLapGoal(store, 'route-a', 3);
  assert.equal(lap.readRouteLapGoal(store, 'route-a'), 3);
  assert.equal(lap.readRouteLapGoal(store, 'route-b'), 1);
  lap.writeRouteLapGoal(store, 'route-b', 1);
  assert.equal(lap.readRouteLapGoal(store, 'route-a'), 3);
  assert.ok(/readRouteLapGoal\(sessionStorage,/.test(ride));
  assert.ok(/laps: readLapSelection\(\).goal \?\? 1/.test(ride));
  assert.ok(ride.includes('finish.finishProgress-worldRaceOriginMeters'));
  assert.equal(lap.establishLapStop({mode:'stop',goal:1,lapLength:7300,progress:0}).finishProgress,7300);
  assert.equal(lap.establishLapStop({mode:'stop',goal:1,lapLength:7300,progress:100}).finishProgress,14600);
});

test('the easier field can keep a measured endurance pace after the opening', () => {
  const sim = race.createRaceSimulation({ seed: 417, aiCount: 29, courseLengthMeters: 7300,
    playerProfile: { ftpWatts: 170, massKg: 72, cda: .32 } });
  // Reproduce the live difficulty calculation until the shared helper is available.
  const baseline = ride.match(/const difficultyScale = (\(\{[^}]+\}\))\[window\.vrideWorldRaceConfig\.difficulty\]/);
  const scale = race.raceFieldFtpScale?.('below') ??
    (baseline ? runInNewContext(baseline[1]).below : NaN);
  assert.ok(Number.isFinite(scale));
  for (const rider of sim.riders) if (!rider.isPlayer) {
    rider.profile.ftpWatts = Math.round(170 * scale * rider.profile.ftpWatts / 280);
  }
  for (let t = 0; t < 300; t += .5) race.stepRaceSimulation(sim, {
    dtSeconds: .5, grade: .02,
    playerState: { distanceMeters: (t + .5) * 5.89, speedMps: 5.89, powerWatts: 140 }
  });
  const gaps = sim.riders.filter(r => !r.isPlayer).map(r => r.distanceMeters - sim.riders[0].distanceMeters).sort((a,b) => a-b);
  assert.ok(gaps[14] >= -50, 'median field gap ' + gaps[14].toFixed(1) + ' m');
  assert.ok(/raceFieldFtpScale\(window\.vrideWorldRaceConfig\.difficulty\)/.test(ride));
  assert.ok(race.raceFieldFtpScale('below') < race.raceFieldFtpScale('around'));
  assert.ok(race.raceFieldFtpScale('around') < race.raceFieldFtpScale('above'));
});

test('cycling weather is usually dry and includes sunny and partly cloudy conditions', () => {
  const random = seeded(417), names = WEATHER_OPTIONS.map(([id]) => id), counts = {};
  for (let i = 0; i < 12000; i++) {
    const id = chooseRideWeather(names, undefined, random);
    counts[id] = (counts[id] || 0) + 1;
  }
  const dry = ['golden','clear','partlyCloudy','lightCloud','overcast','mist','cloudRide','starry']
    .reduce((n, id) => n + (counts[id] || 0), 0);
  assert.ok(dry / 12000 > .75, 'dry share ' + dry / 12000);
  for (const id of ['golden','clear','partlyCloudy','lightCloud','overcast','drizzle','rain']) {
    assert.ok(counts[id] > 0, 'missing weather ' + id);
  }
  assert.notEqual(chooseRideWeather(names, 'golden', () => 0), 'golden');
});

test('the pre-ride library hides all standalone pacer controls while racing', () => {
  const fn = library.match(/function quickRideMarkup\([^]*?\n}/)?.[0];
  assert.ok(fn);
  const controls = library.match(/function quickPacerControls\([^]*?\n}/)?.[0];
  assert.ok(controls);
  const markup = runInNewContext('(() => {' + controls + '\n' + fn + '\nreturn quickRideMarkup;})()', {
    ROUTE_WEATHERS: {}, ROUTE_WINDS: {},
    quickOptions: () => '', quickPacerMarkup: () => '<details data-quick-pacer-editor>Pacers</details>'
  });
  const defaults = { allowPeloton: true, allowPacers: true, peloton: true, pacers: true };
  const racing = markup({}, defaults, true, {}, true);
  assert.doesNotMatch(racing, /data-rl-pacers|data-rl-pacers-note|quick-pacer|losse pacers/i);
  assert.match(markup({}, { ...defaults, peloton: false }, true, {}, true), /data-rl-pacers/);
});

test('the indoor preparation hides pacer controls and summary in a peloton', () => {
  assert.ok(ride.includes('id="indoorPacerControl"'));
  assert.ok(/indoorPacerControl'\)\.hidden=indoorRacing\(\)/.test(ride));
  const summary = ride.split('\n').find(line => line.startsWith('function updateIndoorSummarySettings')) || '';
  assert.ok(summary.includes("indoorRacing()?'':' · Pacers:"));
});
