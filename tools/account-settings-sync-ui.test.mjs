import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ride = await readFile(new URL('../ride.html', import.meta.url), 'utf8');
const bootstrap = await readFile(new URL('../account-bootstrap.js', import.meta.url), 'utf8');
const accountUi = await readFile(new URL('../account-ui.js', import.meta.url), 'utf8');
const locales = JSON.parse(await readFile(new URL('../locales.json', import.meta.url), 'utf8'));

test('settings completion waits for the account write and leaves the editor open on failure', () => {
  const start = ride.indexOf('const closeSettings = async');
  const end = ride.indexOf("const stravaSettingsT", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const closeHandler = ride.slice(start, end);

  assert.match(closeHandler, /await window\.vrideFlushSettingsStorage\(\)/);
  assert.match(closeHandler, /if \(!result\?\.ok\)/);
  assert.ok(closeHandler.indexOf('if (!result?.ok)') < closeHandler.indexOf("settingsOverlay.classList.remove('open')"));
  assert.match(ride, /id="settingsCloudStatus" role="status" aria-live="polite"/);
  assert.match(ride, /id="reviewCloudConflicts"/);
});

test('account settings expose a choice path for conflicts and flush account data before sign-out', () => {
  assert.match(bootstrap, /window\.vrideFlushSettingsStorage = \(\) => cloudWatch\.flush/);
  assert.match(accountUi, /window\.vrideOpenCloudSync =/);
  const openSyncStart = accountUi.indexOf('window.vrideOpenCloudSync = () => {');
  const openSyncEnd = accountUi.indexOf('\n  };', openSyncStart);
  const openSync = accountUi.slice(openSyncStart, openSyncEnd);
  assert.match(openSync, /getElementById\('settingsOverlay'\)\?\.classList\.remove\('open'\)/);
  assert.ok(openSync.indexOf("classList.remove('open')") < openSync.indexOf('accountDetails.open = true'));
  assert.match(accountUi, /await window\.vrideFlushCloudStorage\?\.\(\)/);
});

test('settings sync feedback has Dutch and German translations', () => {
  const sources = [
    'Settings sync automatically with your account.',
    'Saving preferences to your account…',
    'Settings saved to your account.',
    'Could not sync settings. Your changes remain in this browser; try again.',
    'Settings conflict detected. Choose a copy before saving again.',
    'Review sync choices',
    'Account sync is not ready yet. Please wait and try again.',
  ];
  for (const language of ['nl', 'de']) {
    for (const source of sources) assert.ok(locales[language][source], `${language} is missing: ${source}`);
  }
});
