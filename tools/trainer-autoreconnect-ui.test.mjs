import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const ride = (await readFile(new URL('../ride.html', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const locales = JSON.parse(await readFile(new URL('../locales.json', import.meta.url), 'utf8'));

test('trainer auto-reconnect is available from route setup and device settings', () => {
  const devicesPanelStart = ride.indexOf('<section class="settings-tab-panel active" id="panelDevices"');
  const devicesPanelEnd = ride.indexOf('</section>', devicesPanelStart);
  assert.notEqual(devicesPanelStart, -1, 'device settings panel exists');
  const devicesPanel = ride.slice(devicesPanelStart, devicesPanelEnd);

  assert.match(ride, /<input id="autoReconnectTrainer" type="checkbox"><span data-i18n="Automatically reconnect to last trainer">/);
  assert.match(devicesPanel, /<input id="autoReconnectTrainerSettings" type="checkbox" aria-describedby="trainerAutoReconnectSettingsNote"><span data-i18n="Automatically reconnect to last trainer">/);
  assert.match(devicesPanel, /<p class="device-note" id="trainerAutoReconnectSettingsNote"><\/p>/);
  assert.match(ride, /\.settings-panel \.settings-group label\.trainer-auto-connect input\[type="checkbox"\] \{ width:18px; height:18px;/);
  assert.match(ride, /#landing \.ride-actions label\.trainer-auto-connect \{ display:flex;/);
});

test('trainer auto-reconnect controls share and persist one preference', () => {
  assert.match(ride, /const autoReconnectTrainerToggles = \[autoReconnectTrainerToggle, \$\('autoReconnectTrainerSettings'\)\]\.filter\(Boolean\);/);
  assert.match(ride, /const syncTrainerAutoReconnectControls = \(\) => autoReconnectTrainerToggles\.forEach\(toggle => \{ toggle\.checked = autoReconnectTrainerEnabled; \}\);/);
  assert.match(ride, /const autoReconnectEnabled = \(\) => autoReconnectTrainerEnabled;/);
  assert.match(ride, /autoReconnectTrainerToggles\.forEach\(toggle => toggle\.addEventListener\('change'/);
  assert.match(ride, /localStorage\.setItem\(TRAINER_AUTO_RECONNECT_KEY, autoReconnectTrainerEnabled \? '1' : '0'\)/);
  assert.match(ride, /\$\('trainerAutoReconnectSettingsNote'\)\.textContent = note;/);

  for (const language of ['nl', 'de']) {
    assert.ok(locales[language]['Automatically reconnect to last trainer'], `${language} has the auto-reconnect label`);
  }
});
