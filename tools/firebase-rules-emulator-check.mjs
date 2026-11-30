import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

// Test-only Firebase SDK dependencies live in firebase/tests; app dependencies
// and production code are unchanged. Start the RTDB emulator before this script.
const testRequire = createRequire(new URL('../firebase/tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertFails, assertSucceeds } = testRequire('@firebase/rules-unit-testing');
const { get, ref, remove, set } = testRequire('firebase/database');
const hostPort = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000';
const [host, portText] = hostPort.split(':');
const rules = await readFile(new URL('../firebase/database.rules.json', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({
  projectId: process.env.GCLOUD_PROJECT || 'demo-vride-a18fa',
  database: { host, port: Number(portText || 9000), rules },
});

try {
  await env.clearDatabase();
  const alice = env.authenticatedContext('alice').database();
  const bob = env.authenticatedContext('bob').database();
  const unauthenticated = env.unauthenticatedContext().database();
  const session = 'browser_session_1';
  const path = uid => `presence/${uid}/${session}`;
  const route = { route: 'loop', position: 12, length: 80, loop: true };

  await assertSucceeds(set(ref(alice, path('alice')), route));
  await assertFails(set(ref(alice, path('bob')), route));
  await assertFails(get(ref(unauthenticated, 'presence')));
  await assertSucceeds(get(ref(bob, 'presence')));
  await assertSucceeds(get(ref(bob, path('alice'))), 'signed-in riders can read the intentionally shared live position');
  await assertFails(set(ref(bob, path('alice')), route), 'another rider cannot overwrite Alice\'s live position');
  await assertFails(remove(ref(bob, path('alice'))), 'another rider cannot delete Alice\'s live position');
  await assertFails(set(ref(alice, path('alice')), { route: 'world', position: 12, length: 80, loop: false }));
  await assertFails(set(ref(alice, path('alice')), { ...route, email: 'private@example.test' }));
  await assertFails(set(ref(alice, path('alice')), { ...route, x: 1, y: 2, z: 3, heading: 0 }));
  await assertFails(set(ref(alice, path('alice')), { ...route, position: 81 }));

  const world = { route: 'world', road: 'segment-1', position: 12, length: 80, loop: false, x: 1, y: 2, z: 3, heading: 0.2 };
  await assertSucceeds(set(ref(alice, path('alice')), world));
  await assertSucceeds(remove(ref(alice, path('alice'))));
  console.log('RTDB Security Rules checks passed (13 allow/deny assertions).');
} finally {
  await env.cleanup();
}
