import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildPresenceRecord, projectPresenceSnapshot, createRealtimePresence } from '../firebase/realtime-presence.mjs';

test('presence records keep route fields bounded and only include world coordinates on world routes', () => {
  assert.deepEqual(buildPresenceRecord('user_1', {
    active: true, route: 'watopia', position: 120, length: 100, loop: true, ignored: 'private',
  }), { route: 'watopia', position: 100, length: 100, loop: true });
  assert.deepEqual(buildPresenceRecord('user_1', {
    active: true, route: 'world', road: 'road-1', position: 8, length: 90, loop: false,
    x: 1, y: 2, z: 3, heading: 0.4,
  }), { route: 'world', road: 'road-1', position: 8, length: 90, loop: false, x: 1, y: 2, z: 3, heading: 0.4 });
  assert.equal(buildPresenceRecord('bad.uid', { active: true, route: 'road', position: 1, length: 2, loop: false }), null);
  assert.equal(buildPresenceRecord('user_1', { active: true, route: 'world', position: 1, length: 2, loop: false }), null);
  assert.equal(buildPresenceRecord('user_1', { active: true, route: 'road', position: 3, length: 2, loop: false }).position, 2);
  assert.equal(buildPresenceRecord('user_1', { active: false }), null);
});

test('snapshot projection excludes self and rejects malformed riders', () => {
  const riders = projectPresenceSnapshot({
    me: { local: { route: 'loop', position: 10, length: 100, loop: true } },
    other: { laptop: { route: 'loop', position: 30, length: 100, loop: true } },
    malformed: { phone: { route: 'loop', position: -4, length: 100, loop: true } },
  }, 'me');
  assert.deepEqual(riders, [{
    id: 'other:laptop', name: 'Rider other', route: 'loop', position: 30, length: 100, loop: true,
  }]);
});

test('service registers disconnect cleanup, publishes current ride state, and removes own presence on stop', async () => {
  const callbacks = new Map();
  const writes = [];
  let disconnectRegistered = false, disconnectCancelled = false;
  const database = {};
  const subscribe = (kind, node, callback) => {
    const key = `${kind}:${node.path}`;
    callbacks.set(key, callback);
    return () => callbacks.delete(key);
  };
  const databaseSdk = {
    ref: (_database, path) => ({ path }),
    onValue: (node, callback) => subscribe('value', node, callback),
    onChildAdded: (node, callback) => subscribe('added', node, callback),
    onChildChanged: (node, callback) => subscribe('changed', node, callback),
    onChildRemoved: (node, callback) => subscribe('removed', node, callback),
    onDisconnect: () => ({
      remove: async () => { disconnectRegistered = true; },
      cancel: async () => { disconnectCancelled = true; },
    }),
    set: async (node, value) => writes.push({ op: 'set', path: node.path, value }),
    remove: async node => writes.push({ op: 'remove', path: node.path }),
  };
  const service = createRealtimePresence({ database, auth: { currentUser: { uid: 'me' } }, databaseSdk });
  const state = { active: true, route: 'loop', position: 12, length: 80, loop: true };
  const received = [];
  const stop = service.start({ getRideState: () => state, isSharingEnabled: () => true, onRiders: value => received.push(value) });
  callbacks.get('value:.info/connected')({ val: () => true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disconnectRegistered, true);
  const sessionPath = writes.find(write => write.op === 'set')?.path;
  assert.match(sessionPath || '', /^presence\/me\/[a-z0-9]+$/);
  assert.equal(writes.find(write => write.op === 'set').value.position, 12);
  callbacks.get('added:presence')({ key: 'peer', val: () => ({ phone: { route: 'loop', position: 4, length: 80, loop: true } }) });
  assert.equal(received.at(-1)[0].id, 'peer:phone');
  callbacks.get('changed:presence')({ key: 'peer', val: () => ({ phone: { route: 'loop', position: 8, length: 80, loop: true } }) });
  assert.equal(received.at(-1)[0].position, 8);
  callbacks.get('removed:presence')({ key: 'peer', val: () => null });
  assert.deepEqual(received.at(-1), []);
  stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disconnectCancelled, true);
  assert.ok(writes.some(write => write.op === 'remove' && write.path === sessionPath));
});

test('service shares no position unless the caller explicitly opts in', async () => {
  const callbacks = new Map();
  const writes = [];
  const databaseSdk = {
    ref: (_database, path) => ({ path }),
    onValue: (node, callback) => { callbacks.set(`value:${node.path}`, callback); return () => callbacks.delete(`value:${node.path}`); },
    onChildAdded: () => () => {},
    onChildChanged: () => () => {},
    onChildRemoved: () => () => {},
    onDisconnect: () => ({ remove: async () => {}, cancel: async () => {} }),
    set: async (node, value) => writes.push({ op: 'set', path: node.path, value }),
    remove: async node => writes.push({ op: 'remove', path: node.path }),
  };
  const service = createRealtimePresence({ database: {}, auth: { currentUser: { uid: 'me' } }, databaseSdk });
  service.start({ getRideState: () => ({ active: true, route: 'loop', position: 12, length: 80, loop: true }) });
  callbacks.get('value:.info/connected')({ val: () => true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes.some(write => write.op === 'set'), false);
  assert.equal(writes.some(write => write.op === 'remove'), false, 'inactive sharing does not send repeated empty deletes');
  service.stop();
  await new Promise(resolve => setImmediate(resolve));
});

test('RTDB rules restrict read/write scope and validate presence payloads', async () => {
  const rules = JSON.parse(await readFile(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
  assert.equal(rules.presence['.read'], "auth != null && auth.token.firebase.sign_in_provider != 'anonymous'");
  assert.equal(rules.presence.$uid['.write'], undefined, 'users cannot write an unvalidated presence parent');
  assert.equal(rules.presence.$uid['.validate'], undefined);
  assert.equal(rules.presence.$uid.$sessionId['.write'], "auth != null && auth.uid == $uid && auth.token.firebase.sign_in_provider != 'anonymous'");
  assert.match(rules.presence.$uid.$sessionId['.validate'], /position/);
  assert.match(rules.presence.$uid.$sessionId['.validate'], /route/);
  assert.match(rules.presence.$uid.$sessionId['.validate'], /sessionId\.matches/);
  assert.equal(rules.presence.$uid.$sessionId.$other['.validate'], false);
  for (const key of ['route', 'position', 'length', 'loop', 'road', 'x', 'y', 'z', 'heading']) {
    assert.ok(Object.hasOwn(rules.presence.$uid.$sessionId, key), `missing explicit rule child for ${key}`);
  }
});

test('rules contract simulator allows only authenticated owners and safe route records', () => {
  const allowedKeys = new Set(['route', 'position', 'length', 'loop', 'road', 'x', 'y', 'z', 'heading']);
  const canWrite = (authUid, targetUid, record) => {
    if (!authUid || authUid !== targetUid || !record || typeof record !== 'object' || Array.isArray(record)) return false;
    if (Object.keys(record).some(key => !allowedKeys.has(key))) return false;
    if (typeof record.route !== 'string' || record.route.length < 1 || record.route.length > 150 ||
        !Number.isFinite(record.position) || record.position < 0 || record.position > 1_000_000 ||
        !Number.isFinite(record.length) || record.length <= 0 || record.length > 1_000_000 ||
        record.position > record.length || typeof record.loop !== 'boolean') return false;
    const worldKeys = ['road', 'x', 'y', 'z', 'heading'];
    if (record.route !== 'world') return worldKeys.every(key => !Object.hasOwn(record, key));
    return typeof record.road === 'string' && record.road.length > 0 && record.road.length <= 150 &&
      worldKeys.slice(1).every(key => Number.isFinite(record[key]) && Math.abs(record[key]) <= 1_000_000);
  };
  assert.equal(canWrite('alice', 'alice', { route: 'loop', position: 4, length: 20, loop: true }), true);
  assert.equal(canWrite('alice', 'bob', { route: 'loop', position: 4, length: 20, loop: true }), false);
  assert.equal(canWrite('alice', 'alice', { route: 'world', position: 4, length: 20, loop: false }), false);
  assert.equal(canWrite('alice', 'alice', { route: 'loop', position: 4, length: 20, loop: true, email: 'private@example.test' }), false);
  assert.equal(canWrite('alice', 'alice', { route: 'world', road: 'r1', position: 4, length: 20, loop: false, x: 1, y: 2, z: 3, heading: 0.2 }), true);
});
