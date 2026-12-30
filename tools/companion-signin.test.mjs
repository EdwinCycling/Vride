import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as viewControls from '../assets/ride-view-controls.mjs';

const source = (await readFile(new URL('../firebase/companion-remote.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '');
const session = '12345678-1234-1234-1234-123456789abc';
const token = 'a'.repeat(43);
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness({ signedIn = false, popupError = null, claimError = null } = {}) {
  const storage = () => {
    const data = new Map();
    return {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: key => data.delete(key),
    };
  };
  const localStorage = storage(), sessionStorage = storage(), nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, {
      hidden: ['googleSignInButton', 'retryPairButton'].includes(id),
      disabled: false, textContent: '', dataset: {}, style: {},
      classList: { toggle() {} }, listeners: {},
      setAttribute() {}, append() {},
      addEventListener(type, fn) { this.listeners[type] = fn; },
    });
    return nodes.get(id);
  };
  const auth = { currentUser: signedIn ? { uid: 'phone-user' } : null, authStateReady: async () => {} };
  const writes = [];
  let popupCount = 0, redirectResults = 0;
  const location = { hash: '#pair=' + session + '.' + token, pathname: '/remote', search: '' };
  const context = {
    auth, database: {}, localStorage, sessionStorage, location, URLSearchParams, Intl, Date,
    document: { getElementById: element, querySelectorAll: () => [], createElement: tag => element('created-' + tag), addEventListener() {} },
    window: { addEventListener() {} }, navigator: { onLine: true },
    ...viewControls,
    history: { replaceState() { location.hash = ''; } },
    setInterval() {}, setTimeout, clearTimeout,
    completeRedirectSignIn: async () => { redirectResults++; },
    signInWithGooglePopup: async () => {
      popupCount++;
      if (popupError) throw popupError;
      auth.currentUser = { uid: 'phone-user' };
    },
    ref: (_db, path) => path,
    set: async (path, value) => {
      writes.push({ path, value });
      if (path.includes('/claims/') && claimError) throw claimError;
    },
    get: async () => ({ exists: () => true, val: () => ({
      companionUid: 'phone-user', status: 'paired', expiresAt: Date.now() + 60000,
      pairExpiresAt: Date.now() + 60000,
    }) }),
    remove: async () => {}, onValue: () => () => {}, onDisconnect: () => ({ set: async () => {} }),
  };
  vm.runInNewContext(source, context);
  return { element, auth, localStorage, sessionStorage, writes, location,
    popupCount: () => popupCount, redirectResults: () => redirectResults };
}

test('QR opens a sign-in prompt and only the user click starts Google sign-in', async () => {
  const h = harness();
  await tick();
  assert.equal(h.popupCount(), 0);
  assert.equal(h.element('googleSignInButton').hidden, false);
  assert.equal(h.location.hash, '');
  await h.element('googleSignInButton').listeners.click();
  assert.equal(h.popupCount(), 1);
  assert.equal(h.writes[0].path, 'companionSessions/' + session + '/claims/' + token);
  assert.equal(h.writes[0].value, 'phone-user');
  assert.equal(h.sessionStorage.getItem('vride-companion-pending-pair'), null);
  assert.equal(h.localStorage.getItem('vride-companion-mobile-session'), session);
});

test('a blocked popup does not redirect or lose the pending QR', async () => {
  const h = harness({ popupError: { code: 'auth/popup-blocked' } });
  await tick();
  await h.element('googleSignInButton').listeners.click();
  assert.equal(h.popupCount(), 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.element('googleSignInButton').hidden, false);
  assert.match(h.element('connectionMessage').textContent, /geblokkeerd/);
  assert.ok(h.sessionStorage.getItem('vride-companion-pending-pair'));
});

test('an already signed-in phone pairs without opening Google again', async () => {
  const h = harness({ signedIn: true });
  await tick();
  assert.equal(h.popupCount(), 0);
  assert.equal(h.writes[0].value, 'phone-user');
  assert.equal(h.localStorage.getItem('vride-companion-mobile-session'), session);
});

test('a rejected claim keeps the QR available for a deliberate retry', async () => {
  const h = harness({ signedIn: true, claimError: { code: 'PERMISSION_DENIED' } });
  await tick();
  assert.match(h.element('connectionMessage').textContent, /geweigerd/);
  assert.equal(h.element('retryPairButton').hidden, false);
  assert.ok(h.sessionStorage.getItem('vride-companion-pending-pair'));
});
