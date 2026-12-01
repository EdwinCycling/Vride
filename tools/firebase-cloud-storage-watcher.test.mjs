import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudStorageWatcher } from '../firebase/cloud-storage-watcher.mjs';

function createHarness({ writeValue, conflictKeys = [] } = {}) {
  const key = 'vride-settings-v1';
  const local = new Map([[key, 'initial']]);
  const cloud = new Map([[key, 'initial']]);
  const revisions = new Map([[key, 3]]);
  const conflicts = new Set(conflictKeys);
  const events = [];
  const timers = new Map();
  let nextTimer = 0;
  let listener = null;
  let subscribed = true;
  const watcher = createCloudStorageWatcher({
    keys: [key, 'icsa-export-preferences'],
    readValue: item => local.get(item) ?? null,
    readRevision: item => revisions.has(item) ? revisions.get(item) : null,
    isConflict: item => conflicts.has(item),
    setConflict: item => conflicts.add(item),
    writeValue: async (item, value, expectedRevision) => {
      if (writeValue) return writeValue({ item, value, expectedRevision, cloud, revisions });
      assert.equal(expectedRevision, revisions.get(item));
      cloud.set(item, value);
      return expectedRevision + 1;
    },
    saveRevision: (item, revision) => revisions.set(item, revision),
    dispatch: detail => events.push(detail),
    subscribe: callback => { listener = callback; subscribed = true; },
    unsubscribe: callback => { if (listener === callback) listener = null; subscribed = false; },
    schedule: callback => { const id = ++nextTimer; timers.set(id, callback); return id; },
    cancel: id => timers.delete(id),
  });
  return {
    key, local, cloud, revisions, conflicts, events, timers,
    watcher,
    change(value) {
      local.set(key, value);
      listener?.({ detail: { key } });
    },
    get subscribed() { return subscribed; },
  };
}

test('Done-style flush writes a pending preference immediately and leaves the watcher active', async () => {
  const harness = createHarness();
  harness.change('updated once');

  const first = await harness.watcher.flush([harness.key]);
  assert.deepEqual(first, { ok: true, saved: [harness.key], errors: [] });
  assert.equal(harness.cloud.get(harness.key), 'updated once');
  assert.equal(harness.revisions.get(harness.key), 4);
  assert.equal(harness.timers.size, 0);
  assert.equal(harness.subscribed, true);

  harness.change('updated twice');
  const second = await harness.watcher.flush([harness.key]);
  assert.equal(second.ok, true);
  assert.equal(harness.cloud.get(harness.key), 'updated twice');
  assert.equal(harness.revisions.get(harness.key), 5);
});

test('flush reports cloud failures and a later retry can save the retained local value', async () => {
  let fail = true;
  const harness = createHarness({
    writeValue: async ({ item, value, expectedRevision, cloud, revisions }) => {
      if (fail) throw new Error('offline');
      assert.equal(expectedRevision, revisions.get(item));
      cloud.set(item, value);
      return expectedRevision + 1;
    },
  });
  harness.change('kept locally');

  const failed = await harness.watcher.flush([harness.key]);
  assert.equal(failed.ok, false);
  assert.equal(failed.errors[0].message, 'offline');
  assert.equal(harness.local.get(harness.key), 'kept locally');
  assert.equal(harness.cloud.get(harness.key), 'initial');
  assert.equal(harness.events.at(-1).state, 'error');

  fail = false;
  const retried = await harness.watcher.flush([harness.key]);
  assert.equal(retried.ok, true);
  assert.equal(harness.cloud.get(harness.key), 'kept locally');
});

test('flush serializes a newer preference changed while an earlier cloud write is in flight', async () => {
  let releaseFirst;
  const firstWrite = new Promise(resolve => { releaseFirst = resolve; });
  const saved = [];
  const harness = createHarness({
    writeValue: async ({ item, value, expectedRevision, cloud, revisions }) => {
      if (!saved.length) await firstWrite;
      assert.equal(expectedRevision, revisions.get(item));
      cloud.set(item, value);
      saved.push(value);
      return expectedRevision + 1;
    },
  });

  harness.change('first edit');
  const pendingFlush = harness.watcher.flush([harness.key]);
  await Promise.resolve();
  harness.change('latest edit');
  releaseFirst();

  const result = await pendingFlush;
  assert.equal(result.ok, true);
  assert.deepEqual(saved, ['first edit', 'latest edit']);
  assert.equal(harness.cloud.get(harness.key), 'latest edit');
});

test('settings flush reports a conflict so the interface can keep the editor open', async () => {
  const harness = createHarness({ conflictKeys: ['vride-settings-v1'] });
  const result = await harness.watcher.flush([harness.key]);

  assert.equal(result.ok, false);
  assert.equal(result.errors[0].conflict, true);
  assert.equal(harness.cloud.get(harness.key), 'initial');
});

test('stopping drains pending writes and unsubscribes from local changes', async () => {
  const harness = createHarness();
  harness.change('before sign-out');
  const result = await harness.watcher.stop();

  assert.equal(result.ok, true);
  assert.equal(harness.cloud.get(harness.key), 'before sign-out');
  assert.equal(harness.subscribed, false);
  assert.equal(harness.timers.size, 0);
});
