import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the actual desktop reservation/revocation functions without DOM,
// network or any real Firebase account. The separate emulator suite checks
// that the corresponding server rules accept only authorized transitions.
const source = await readFile(new URL('../firebase/companion-desktop.js', import.meta.url), 'utf8');
const functions = source.slice(source.indexOf('function isPermissionDenied('), source.indexOf('function updateButton('));
assert.ok(functions.includes('async function reserveSession('));
const now = 1_000_000;

function harness({ reservation, remote, readError } = {}) {
  const user = { uid: 'owner' };
  const pointer = 'companionControllers/owner';
  const writes = [], removals = [];
  let value = reservation || null;
  const snapshot = data => ({ exists: () => data != null, val: () => data });
  const ctx = {
    auth: { currentUser: user }, database: {},
    ref: (_db, path) => path,
    get: async path => {
      if (path === pointer) return snapshot(value);
      if (readError) throw readError;
      return snapshot(remote || null);
    },
    runTransaction: async (path, fn) => {
      assert.equal(path, pointer);
      const next = fn(value);
      if (next === undefined) return { committed: false };
      writes.push(next); value = next;
      return { committed: true };
    },
    remove: async path => { removals.push(path); },
  };
  vm.runInNewContext(functions, ctx);
  return { reserve: () => ctx.reserveSession(user, 'new-session', now + 60_000, now),
    revoke: () => ctx.revokeSession('old-session'), writes, removals };
}
const reservation = { sessionId: 'old-session', createdAt: now - 1000, expiresAt: now + 60_000 };

test('closed session permission denial allows a new reservation without deleting by pointer', async () => {
  const h = harness({ reservation, readError: Error('Permission denied') });
  assert.equal((await h.reserve()).expiredSessionId, '');
  assert.equal(h.writes[0].sessionId, 'new-session');
  assert.deepEqual(h.removals, []);
});

test('active reservation of the same owner stays locked', async () => {
  const h = harness({ reservation, remote: { controllerUid: 'owner', status: 'paired', expiresAt: now + 60_000 } });
  await assert.rejects(h.reserve(), /telefoonsessie open/i);
  assert.equal(h.writes.length, 0);
});

test('a foreign session visible to a paired participant is never chosen for deletion', async () => {
  const h = harness({ reservation, remote: { controllerUid: 'other', companionUid: 'owner', status: 'paired', expiresAt: now + 60_000 } });
  assert.equal((await h.reserve()).expiredSessionId, '');
  assert.equal(h.writes[0].sessionId, 'new-session');
  assert.deepEqual(h.removals, []);
});

test('stale revocation can clear its own discovery reservation without reading closed data', async () => {
  const error = Object.assign(Error('Closed'), { code: 'database/permission-denied' });
  const h = harness({ reservation, readError: error });
  await h.revoke();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0], null);
  assert.deepEqual(h.removals, []);
});

test('connection failures are not mistaken for closed-session permissions', async () => {
  const h = harness({ reservation, readError: Error('Network failed') });
  await assert.rejects(h.reserve(), /Network failed/);
  assert.equal(h.writes.length, 0);
});
