import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import * as views from '../assets/ride-view-controls.mjs';

const source = (await readFile(new URL('../firebase/companion-remote.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '');
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const elements = new Map(), writes = [], listeners = new Map(), recognitions = [];
  function element(id = '') {
    if (elements.has(id) && id) return elements.get(id);
    const node = {
      id, dataset: {}, style: {}, children: [], events: {}, attrs: {}, hidden: false, disabled: false,
      classList: { toggle() {} },
      setAttribute(key, value) { this.attrs[key] = value; },
      addEventListener(type, fn) { this.events[type] = fn; },
      append(child) { this.children.push(child); },
      focus() {},
      click() { if (!this.disabled) this.events.click?.({ preventDefault() {} }); }
    };
    if (id) elements.set(id, node);
    return node;
  }
  const tabs = ['ride', 'windows', 'voice', 'camera'].map(name => {
    const node = element('tab-' + name); node.dataset.remoteTab = name; return node;
  });
  const panels = ['ride', 'windows', 'voice', 'camera'].map(name => {
    const node = element('panel-' + name); node.dataset.remotePanel = name; return node;
  });
  const windows = ['false', 'true'].map(value => {
    const node = element('visibility-' + value); node.dataset.visibility = value; return node;
  });
  const storage = initial => {
    const data = new Map(Object.entries(initial || {}));
    return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)),
      removeItem: key => data.delete(key) };
  };
  const sessionId = '12345678-1234-4234-8234-123456789abc';
  const session = {
    companionUid: 'phone', controllerOnline: true, status: 'paired', expiresAt: Date.now() + 60000,
    snapshot: { phase: 'riding', updatedAt: Date.now(), cameraView: 'pov', infoVisible: true }
  };
  let interval;
  class Recognition {
    constructor() { recognitions.push(this); }
    start() {}
    stop() { this.stopped = true; }
  }
  const context = {
    ...views, auth: { currentUser: { uid: 'phone' }, authStateReady: async () => {} }, database: {},
    localStorage: storage({ 'vride-companion-mobile-session': sessionId }), sessionStorage: storage(),
    location: { hash: '', pathname: '/remote', search: '' }, history: { replaceState() {} },
    document: {
      getElementById: element, createElement: () => element(),
      querySelectorAll: selector => selector === '[data-remote-tab]' ? tabs :
        selector === '[data-remote-panel]' ? panels : selector === '[data-visibility]' ? windows : [],
      addEventListener() {}
    },
    window: { SpeechRecognition: Recognition, addEventListener() {} }, navigator: { onLine: true },
    URLSearchParams, Intl, Date, crypto: { randomUUID }, setTimeout, clearTimeout,
    setInterval: fn => { interval = fn; },
    completeRedirectSignIn: async () => {}, signInWithGooglePopup: async () => {},
    ref: (_db, path) => path,
    get: async () => ({ exists: () => true, val: () => session }),
    onValue: (path, fn) => { listeners.set(path, fn); return () => {}; },
    onDisconnect: () => ({ set: async () => {} }), remove: async () => {},
    set: async (path, value) => {
      if (!path.endsWith('/command')) return;
      writes.push(value);
      if (value.type === 'view') session.snapshot.cameraView = value.cameraView;
      if (value.type === 'visibility') session.snapshot.infoVisible = value.visible;
      session.ack = { id: value.id, sequence: value.sequence, accepted: true };
      queueMicrotask(() => listeners.get('companionSessions/' + sessionId)?.({ exists: () => true, val: () => session }));
    }
  };
  vm.runInNewContext(source, context);
  return { element, tabs, panels, windows, writes, session, recognitions, expire() {
    session.snapshot.updatedAt = 0; interval();
  } };
}

test('mobile tabs send confirmed view commands and stop voice when data is stale', async () => {
  const h = harness();
  await tick();
  h.tabs[3].click();
  assert.equal(h.panels[3].hidden, false);
  assert.equal(h.panels[0].hidden, true);
  const front = h.element('remoteCameraChoices').children.find(button => button.dataset.view === 'front');
  assert.equal(front.disabled, false);
  front.click(); await tick();
  assert.equal(h.writes[0].type, 'view');
  assert.equal(h.writes[0].cameraView, 'front');
  assert.equal(front.attrs['aria-pressed'], 'true');
  h.tabs[1].click(); h.windows[0].click(); await tick();
  assert.equal(h.writes[1].type, 'visibility');
  assert.equal(h.writes[1].visible, false);
  h.tabs[2].click(); h.element('remoteVoiceToggle').click();
  const voice = h.recognitions[0];
  voice.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'toon alle vensters' } }] });
  await tick();
  assert.equal(h.writes[2].visible, true);
  assert.equal(voice.stopped, undefined);
  h.expire();
  assert.equal(front.disabled, true);
  assert.equal(voice.stopped, true);
});
