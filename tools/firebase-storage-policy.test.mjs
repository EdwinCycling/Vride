import test from 'node:test';
import assert from 'node:assert/strict';
import { nextRevision, planStartupSync } from '../firebase/storage-policy.mjs';

test('hydrates cloud data only when local data was absent before and during startup', () => {
  assert.deepEqual(planStartupSync({ initialValue: null, currentValue: null, valueBeforeCloudRead: null,
    cloudEntry: { value: 'cloud', revision: 2 } }), { action: 'hydrate', value: 'cloud', expectedRevision: 2 });
});

test('does not replace app writes made before a cloud read finishes', () => {
  const result = planStartupSync({ initialValue: null, currentValue: 'boot-write', valueBeforeCloudRead: null,
    cloudEntry: { value: 'cloud', revision: 1 } });
  assert.deepEqual(result, { action: 'conflict' });
});

test('does not replace boot writes that happened before the cloud read began', () => {
  const result = planStartupSync({ initialValue: null, currentValue: 'boot-write', valueBeforeCloudRead: 'boot-write',
    cloudEntry: { value: 'cloud', revision: 1 } });
  assert.deepEqual(result, { action: 'conflict' });
});

test('uploads the captured local value only when the cloud copy is absent', () => {
  assert.deepEqual(planStartupSync({ initialValue: 'local', currentValue: 'local', valueBeforeCloudRead: 'local', cloudEntry: null }),
    { action: 'upload', value: 'local', expectedRevision: null });
});

test('keeps a cloud copy when it differs from a pre-existing local copy', () => {
  assert.deepEqual(planStartupSync({ initialValue: 'local', currentValue: 'local', valueBeforeCloudRead: 'local',
    cloudEntry: { value: 'cloud', revision: 4 } }), { action: 'conflict' });
});

test('compare-and-set rejects a second device with an old revision', () => {
  assert.equal(nextRevision(1, 1), 2);
  assert.throws(() => nextRevision(2, 1), error => error.code === 'vride/cloud-conflict');
  assert.throws(() => nextRevision(1, null), error => error.code === 'vride/cloud-conflict');
});
