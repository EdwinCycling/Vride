import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
const panel = html.slice(html.indexOf('id="panelDevices"'), html.indexOf('id="panelProfile"'));

test('device settings keep independent columns and all existing controls', () => {
  const columns = panel.split('<div class="device-settings-column">');
  assert.equal(columns.length, 3);
  assert.match(columns[1], /id="settingsTrainer"/);
  assert.match(columns[1], /id="settingsHeartRate"/);
  assert.match(columns[1], /id="deviceInventory"/);
  assert.match(columns[1], /id="wheelSetting"/);
  assert.match(columns[2], /id="stravaSettings"/);
  assert.match(columns[2], /id="ownerOriginalImportSettings"/);
  for (const id of ['autoReconnectTrainerSettings', 'rideDiagnosticToggle', 'connectStravaSettings',
    'disconnectStravaSettings', 'ownerOriginalImportEnabled', 'ownerOriginalImportCheck']) {
    assert.ok(panel.includes('id="' + id + '"'), id);
  }
});

test('device settings collapse to one column on narrow screens', () => {
  assert.match(html, /#panelDevices \.device-settings-layout\s*\{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(html, /@media\(max-width:700px\)\{#panelDevices \.device-settings-layout\{grid-template-columns:minmax\(0,1fr\);\}\}/);
});
