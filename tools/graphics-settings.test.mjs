import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  clampGraphicsDetail,
  defaultGraphicsDetail,
  migrateGraphicsDetail,
  graphicsTierLabel,
  graphicsProfile
} from '../assets/graphics-settings.js';

test('legacy worldGraphics values migrate cleanly without losing user intent', () => {
  assert.equal(migrateGraphicsDetail({ worldGraphics: 'performance' }, { cores: 8, memory: 8 }), 30);
  assert.equal(migrateGraphicsDetail({ worldGraphics: 'quality' }, { cores: 2, memory: 2 }), 85);
  assert.equal(migrateGraphicsDetail({ worldGraphics: 'quality', graphicsDetail: 45 }, { cores: 8, memory: 8 }), 45);
});

test('defaultGraphicsDetail picks safe defaults on slower hardware', () => {
  assert.ok(defaultGraphicsDetail({ cores: 2, memory: 2 }) <= 40);
  assert.ok(defaultGraphicsDetail({ cores: 4, memory: 4 }) <= 40);
  assert.ok(defaultGraphicsDetail({ cores: 8, memory: 8 }) >= 55);
});

test('graphicsProfile scales real rendering controls monotonically across 0–100', () => {
  const low = graphicsProfile(0, { devicePixelRatio: 2, worldRoute: true });
  const mid = graphicsProfile(55, { devicePixelRatio: 2, worldRoute: true });
  const high = graphicsProfile(100, { devicePixelRatio: 2, worldRoute: true });

  assert.equal(low.shadowsEnabled, false);
  assert.equal(low.composerEnabled, false);
  assert.equal(mid.shadowsEnabled, true);
  assert.equal(mid.composerEnabled, true);
  assert.equal(high.shadowMapSize, 2048);
  assert.ok(low.pixelRatio < mid.pixelRatio && mid.pixelRatio < high.pixelRatio);
  assert.ok(low.sceneryDensity < mid.sceneryDensity && mid.sceneryDensity < high.sceneryDensity);
  assert.ok(low.cameraFar < mid.cameraFar && mid.cameraFar < high.cameraFar);
  assert.equal(clampGraphicsDetail(-12), 0);
  assert.equal(clampGraphicsDetail(145), 100);
  assert.equal(graphicsTierLabel(10), 'Highest FPS');
  assert.equal(graphicsTierLabel(90), 'High detail');
});

test('graphics startup can update online rider shadows', () => {
  const ridePage = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const riderMapDeclaration = ridePage.indexOf('const onlineRiderModels = new Map();');
  const startupApply = ridePage.indexOf('applyGraphicsDetail(settings.graphicsDetail, { commitShadowMap: true });');
  assert.notEqual(riderMapDeclaration, -1);
  assert.notEqual(startupApply, -1);
  assert.ok(riderMapDeclaration < startupApply, 'the online rider map must exist before the initial graphics profile is applied');
});

test('FPS is an optional performance metric and preserves the legacy counter preference', () => {
  const ridePage = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
  const metricsPanelStart = ridePage.indexOf('id="panelMetrics"');
  const exportPanelStart = ridePage.indexOf('id="panelExport"', metricsPanelStart);
  assert.ok(metricsPanelStart >= 0 && exportPanelStart > metricsPanelStart, 'FPS choices belong to the Metrics settings panel');
  assert.match(ridePage, /\['fps', 'FPS', 'fps', 'basic'\]/);
  assert.match(ridePage, /const performanceSection = performance \?/);
  assert.match(ridePage, /if \(key === 'fps'\) return currentFps;/);
  assert.match(ridePage, /const migrateLegacyFpsMetric = settings\.showFps === true;/);
  assert.match(ridePage, /if \(migrateLegacyFpsMetric && !settings\.metrics\.includes\('fps'\)\) settings\.metrics\.push\('fps'\);/);
  assert.doesNotMatch(ridePage, /showFpsSetting|fpsBadge/);
});
