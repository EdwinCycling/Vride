import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createAutoGraphicsDetail, autoGraphicsDetailCopy } from '../assets/auto-graphics-detail.mjs';
import { atlasStandaloneSearch, readAtlasStandalone } from '../assets/world-atlas-picker.js';

function simulation(initial = 60) {
  const controller = createAutoGraphicsDetail();
  let now = 0, detail = initial;
  const changes = [];
  return {
    changes, controller,
    get detail() { return detail; },
    frame(deltaMs, options = {}) {
      now += deltaMs;
      const result = controller.sample({ now, deltaMs, detail, active: true, canAdjust: true, ...options });
      if (result.changed) { detail = result.detail; changes.push({ now, detail }); }
      return result;
    },
    run(seconds, fps, options) {
      for (let i = 0; i < Math.round(seconds * fps); i++) this.frame(1000 / fps, options);
    }
  };
}

test('sustained low FPS reduces detail in steps after two windows', () => {
  const sim = simulation();
  sim.run(7, 20);
  assert.equal(sim.detail, 60);
  sim.run(6, 20);
  assert.equal(sim.detail, 55);
  sim.run(7, 20);
  assert.equal(sim.detail, 50);
  assert.ok(sim.changes[1].now - sim.changes[0].now >= 6000);
});

test('healthy FPS raises detail slowly, with hysteresis and bounds', () => {
  const sim = simulation(95);
  sim.run(7, 60);
  assert.equal(sim.detail, 95);
  sim.run(7, 60);
  assert.equal(sim.detail, 100);
  sim.run(20, 60);
  assert.equal(sim.detail, 100);
  const floor = simulation(5);
  floor.run(25, 10);
  assert.equal(floor.detail, 0);
  const target = simulation(50);
  target.run(30, 30);
  assert.equal(target.detail, 50);
});

test('a single long frame does not change detail and FPS uses elapsed time', () => {
  const sim = simulation();
  sim.run(5, 30);
  const spike = sim.frame(700);
  assert.ok(spike.averageFps < 30);
  sim.run(15, 30);
  assert.equal(sim.detail, 60);
});

test('paused, hidden and suspended frames cannot drive adjustments', () => {
  const sim = simulation();
  sim.run(20, 15, { canAdjust: false });
  assert.equal(sim.detail, 60);
  sim.frame(2000);
  sim.run(7, 15);
  assert.equal(sim.detail, 60);
  sim.frame(16, { active: false });
  sim.run(7, 15);
  assert.equal(sim.detail, 60);
  sim.run(6, 15);
  assert.equal(sim.detail, 55);
});

test('the real settings handlers preserve the manual choice and restore it on disable', () => {
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const start = html.indexOf("$('graphicsAutoDetailSetting').onchange =");
  const end = html.indexOf("$('detailLevel').onchange", start);
  assert.ok(start >= 0 && end > start);
  const nodes = new Map(), saved = [];
  const $ = id => { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); };
  const ctx = {
    $, settings: { graphicsAutoDetail: false, graphicsDetail: 70 }, manualGraphicsDetail: 70,
    window: { icsaActivity: { paused: false } }, SETTINGS_KEY: 'test',
    localStorage: { setItem(key, value) { saved.push(JSON.parse(value)); } },
    autoGraphicsDetail: createAutoGraphicsDetail(), currentFps: null, fpsFrameCount: 0, fpsAccumTime: 0,
    clampGraphicsDetail: value => Math.max(0, Math.min(100, Number(value))),
    applyGraphicsDetail(value) { ctx.settings.graphicsDetail = value; },
    updateGraphicsSliderUi() {}, syncAutoDetailHud() {}, renderMetrics() {}
  };
  const save = html.match(/^const saveSettings = .*;$/m)?.[0];
  assert.ok(save);
  runInNewContext(save + '\n' + html.slice(start, end), ctx);
  $('graphicsAutoDetailSetting').onchange({ target: { checked: true } });
  ctx.settings.graphicsDetail = 35;
  runInNewContext('saveSettings()', ctx);
  assert.equal(saved.at(-1).graphicsDetail, 70);
  assert.equal(saved.at(-1).worldGraphics, 'quality');
  $('graphicsDetailSetting').oninput({ target: { value: 10 } });
  assert.equal(ctx.manualGraphicsDetail, 70);
  $('graphicsAutoDetailSetting').onchange({ target: { checked: false } });
  assert.equal(ctx.settings.graphicsDetail, 70);
  $('graphicsDetailSetting').onchange({ target: { value: 45 } });
  assert.equal(ctx.manualGraphicsDetail, 45);
  assert.equal(saved.at(-1).graphicsDetail, 45);
  assert.match(html, /graphicsAutoDetail: false/);
  assert.match(html, /graphicsDetail: manualGraphicsDetail/);
  assert.match(html, /\['fps', 'graphicsDetail', \.\.\.preferred\]/);
});

test('settings copy supports Dutch, German and English', () => {
  assert.match(autoGraphicsDetailCopy('nl-NL').label, /Automatisch/);
  assert.match(autoGraphicsDetailCopy('de').help, /30 FPS/);
  assert.match(autoGraphicsDetailCopy('unknown').label, /Automatic/);
});

test('Ventoux follows host detail changes once without owning the renderer', () => {
  const scene = readFileSync(new URL('../assets/ventoux-runtime/ride-scene.mjs', import.meta.url), 'utf8');
  const block = scene.match(/if\(Number\.isFinite\(placement\?\.detail\)&&placement\.detail!==nativeWoodlandDetail\)\{[\s\S]*?\n    \}/)?.[0];
  assert.ok(block);
  const calls = [];
  const ctx = { placement: {}, nativeWoodlandDetail: 85, treeLayoutChanged: false,
    renderer: { shadowMap: { enabled: true } }, nearTrees: { setDetail(d, profile) { calls.push([d, profile.treeShadowsEnabled]); } } };
  for (const detail of [35, 35, 70, 100, 100]) {
    ctx.placement.detail = detail;
    runInNewContext(block, ctx);
  }
  assert.deepEqual(calls, [[35, true], [70, true], [100, true]]);
  assert.equal(ctx.treeLayoutChanged, true);
  assert.match(scene, /if\(!sharedRenderer\)\{\s*renderer\.setPixelRatio/);
});

test('ride frame wiring adjusts only during an active unpaused ride and recovers after load', () => {
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const start = html.indexOf('  const frameNow=performance.now();');
  const end = html.indexOf('  const recordPacing=', start);
  assert.ok(start >= 0 && end > start);
  const code = html.slice(start, end);
  let now = 0;
  const settings = { graphicsAutoDetail: true, graphicsDetail: 70, metrics: [] };
  const ctx = {
    settings, autoGraphicsDetail: createAutoGraphicsDetail(), currentFps: null,
    window: { icsaActivity: null }, document: { hidden: false, body: { classList: { contains: () => false } } },
    settingsOverlay: { classList: { contains: () => false } },
    $: () => ({ classList: { contains: () => true } }), performance: { now: () => now },
    rawDt: 0, paused: false, autoDetailHudRefreshAt: 0, fpsFrameCount: 0, fpsAccumTime: 0,
    applyGraphicsDetail(d) { settings.graphicsDetail = d; }, syncAutoDetailHud() {}
  };
  const run = (seconds, fps, paused = false) => {
    for (let i = 0; i < seconds * fps; i++) {
      now += 1000 / fps; ctx.rawDt = 1 / fps; ctx.paused = paused;
      runInNewContext('{\n' + code + '\n}', ctx);
    }
  };
  run(15, 20);
  assert.equal(settings.graphicsDetail, 70, 'no ride');
  ctx.window.icsaActivity = { paused: true };
  run(15, 20, true);
  assert.equal(settings.graphicsDetail, 70, 'paused ride');
  ctx.window.icsaActivity.paused = false;
  run(15, 20);
  assert.equal(settings.graphicsDetail, 65);
  run(15, 60);
  assert.equal(settings.graphicsDetail, 70);
  run(15, 32);
  assert.equal(settings.graphicsDetail, 70, 'hysteresis holds in the neutral band');
});

test('the legacy Valley start button can navigate away from an already loaded course', () => {
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const section = (start, end) => {
    const a = html.indexOf(start), b = html.indexOf(end, a);
    assert.ok(a >= 0 && b > a); return html.slice(a, b);
  };
  const search = '?course=valley&testTrainer=1&testSpeedKmh=25';
  const navigations = [];
  const ctx = { URLSearchParams, QA_FULL_ROUTES: false, selectedRoute: '', selectedAtlasStandalone: null,
    atlasStandaloneSearch, readAtlasStandalone, loadedRideSearch: () => search,
    keepLocalTestTrainer: () => '?testTrainer=1&testSpeedKmh=25',
    loadRideSelection: next => navigations.push(next) };
  runInNewContext(section('function sameRideSelection(', 'function loadedRideSearch(') +
    section('function selectedRideSearch()', "$('startRide').addEventListener"), ctx);
  assert.equal(ctx.loadSelectedRideBeforePairing(), true);
  assert.deepEqual(navigations, ['?testTrainer=1&testSpeedKmh=25']);
});


test('compact auto detail badge stays outside fitted KPI cards and follows the live HUD', () => {
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const layout = readFileSync(new URL('../assets/ride-hud-layout.js', import.meta.url), 'utf8');
  const media = html.match(/@media \(min-width:540px\) and \(max-width:900px\) and \(max-height:520px\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(media);
  assert.match(media, /body:not\(\.clean\):not\(\.all-metrics-open\)[^\n]*#autoDetailCompactMetric/);
  assert.match(media, /grid-column:1 \/ -1/);
  for (const key of ['fps', 'graphicsDetail']) assert.ok(media.includes(`[data-metric-card="${key}"]`));
  assert.match(html, /innerHTML = compactDetail \+ familyOrder\.map/);
  assert.match(layout, /sections\.flatMap\(s=>\[\.\.\.s\.querySelectorAll\('\.metric'\)\]\)/);
  const start = html.indexOf('function syncAutoDetailHud()');
  const end = html.indexOf('let recordingFramePacing', start);
  assert.ok(start >= 0 && end > start);
  const nodes = Object.fromEntries(['autoDetailCleanMetric', 'autoDetailCleanFps', 'autoDetailCleanPercent', 'autoDetailCompactFps', 'autoDetailCompactPercent'].map(id => [id, { hidden:true, textContent:'' }]));
  const settings = { graphicsAutoDetail:true, graphicsDetail:70 };
  const context = { settings, currentFps:42, $:id=>nodes[id] || { classList:{contains:()=>true} } };
  runInNewContext(html.slice(start, end) + '\nsyncAutoDetailHud();', context);
  assert.equal(nodes.autoDetailCompactFps.textContent, '42');
  assert.equal(nodes.autoDetailCompactPercent.textContent, '70%');
  assert.equal(nodes.autoDetailCleanMetric.hidden, false);
  settings.graphicsAutoDetail = false;
  runInNewContext('syncAutoDetailHud();', context);
  assert.equal(nodes.autoDetailCleanMetric.hidden, true);
});
