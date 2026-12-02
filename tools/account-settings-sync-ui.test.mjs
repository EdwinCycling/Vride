import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ride = await readFile(new URL('../ride.html', import.meta.url), 'utf8');
const bootstrap = await readFile(new URL('../account-bootstrap.js', import.meta.url), 'utf8');
const accountUi = await readFile(new URL('../account-ui.js', import.meta.url), 'utf8');
const firebase = await readFile(new URL('../firebase/vride-firebase.js', import.meta.url), 'utf8');
const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
const migration = await readFile(new URL('../firebase/local-migration.mjs', import.meta.url), 'utf8');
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
  assert.ok(closeHandler.indexOf("settingsOverlay.classList.remove('open')") < closeHandler.indexOf("showAppToast('Settings saved to your account.')"));
  assert.match(closeHandler, /showAppToast\('Settings saved to your account\.'\)/);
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

test('live-sharing consent is account-scoped, synced to Firestore and restored before account UI setup', () => {
  const consentKey = 'vride-live-sharing-consent-v1';
  assert.match(bootstrap, new RegExp(`'${consentKey}'`));
  assert.match(bootstrap, /window\.vrideFlushSettingsStorage = \(\) => cloudWatch\.flush\(\[[\s\S]*?'vride-live-sharing-consent-v1'/);
  assert.match(firebase, new RegExp(`'${consentKey}'`));
  assert.match(rules, new RegExp(`'${consentKey}'`));
  assert.match(migration, new RegExp(`'${consentKey}'`));
  assert.match(accountUi, /sharing\.checked = localStorage\.getItem\(consentKey\) === '1'/);
  assert.match(accountUi, /await window\.vrideFlushSettingsStorage\?\.\(\)/);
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
    'Saving live-sharing preference to your account…',
    'Live-sharing preference saved to your account.',
    'Could not save live-sharing preference to your account.',
    'Welcome back, ready for your next ride?',
    'Let’s ride, {name}',
  ];
  for (const language of ['nl', 'de']) {
    for (const source of sources) assert.ok(locales[language][source], `${language} is missing: ${source}`);
  }
});
