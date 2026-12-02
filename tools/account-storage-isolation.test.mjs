import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const bootstrap = await readFile(new URL('../account-bootstrap.js', import.meta.url), 'utf8');

function openAccountStorage(data, uid) {
  data.set('vride-firebase-uid', uid);
  class TestStorage {
    getItem(key) { return data.has(String(key)) ? data.get(String(key)) : null; }
    setItem(key, value) { data.set(String(key), String(value)); }
    removeItem(key) { data.delete(String(key)); }
  }
  const localStorage = new TestStorage();
  const window = { dispatchEvent() {} };
  vm.runInNewContext(bootstrap, {
    Storage: TestStorage,
    localStorage,
    window,
    document: { documentElement: { style: {} } },
    location: { pathname: '/account.html' },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  });
  return localStorage;
}

test('local account data remains isolated when two users share a browser profile', () => {
  const data = new Map([
    ['account:alice:vride-settings-v1', 'alice-settings'],
    ['account:bob:vride-settings-v1', 'bob-settings'],
    ['account:alice:vride-language-v1', 'nl'],
    ['account:bob:vride-language-v1', 'de'],
    ['account:alice:icsa-active-ride-v1', 'alice-active-ride'],
    ['account:alice:vride-heart-rate-device', 'alice-sensor'],
    ['account:alice:vride-live-sharing-consent-v1', '1'],
    ['account:bob:vride-live-sharing-consent-v1', '0'],
  ]);
  const alice = openAccountStorage(data, 'alice');
  assert.equal(alice.getItem('vride-settings-v1'), 'alice-settings');
  assert.equal(alice.getItem('vride-language-v1'), 'nl');
  assert.equal(alice.getItem('icsa-active-ride-v1'), 'alice-active-ride');
  assert.equal(alice.getItem('vride-heart-rate-device'), 'alice-sensor');
  assert.equal(alice.getItem('vride-live-sharing-consent-v1'), '1');
  alice.setItem('vride-settings-v1', 'alice-updated');
  assert.equal(data.get('account:alice:vride-settings-v1'), 'alice-updated');

  const bob = openAccountStorage(data, 'bob');
  assert.equal(bob.getItem('vride-settings-v1'), 'bob-settings');
  assert.equal(bob.getItem('vride-language-v1'), 'de');
  assert.equal(bob.getItem('icsa-active-ride-v1'), null);
  assert.equal(bob.getItem('vride-heart-rate-device'), null);
  assert.equal(bob.getItem('vride-live-sharing-consent-v1'), '0');
  bob.setItem('vride-settings-v1', 'bob-updated');
  assert.equal(data.get('account:bob:vride-settings-v1'), 'bob-updated');
  assert.equal(data.get('account:alice:vride-settings-v1'), 'alice-updated');
});
