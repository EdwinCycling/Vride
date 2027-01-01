import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

// Test-only Firebase SDK dependencies live in firebase/tests; app dependencies
// and production code are unchanged. Start the RTDB emulator before this script.
const testRequire = createRequire(new URL('../firebase/tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertFails, assertSucceeds } = testRequire('@firebase/rules-unit-testing');
const { get, ref, remove, set, update } = testRequire('firebase/database');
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
  const signedInAnonymous = env.authenticatedContext('anonymous', {
    firebase: { sign_in_provider: 'anonymous' },
  }).database();
  const unauthenticated = env.unauthenticatedContext().database();
  const session = 'browser_session_1';
  const path = uid => `presence/${uid}/${session}`;
  const route = { route: 'loop', position: 12, length: 80, loop: true };

  await assertSucceeds(set(ref(alice, path('alice')), route));
  await assertFails(set(ref(alice, 'presence/alice'), { session_2: route }),
    'a user can write only validated individual presence records');
  await assertFails(set(ref(alice, path('bob')), route));
  await assertFails(get(ref(unauthenticated, 'presence')));
  await assertFails(get(ref(signedInAnonymous, 'presence')),
    'Firebase anonymous accounts cannot download riders’ live position data');
  await assertFails(set(ref(signedInAnonymous, 'presence/anonymous/session_1'), route),
    'Firebase anonymous accounts cannot publish rider presence');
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

  await assertFails(set(ref(alice, `presence/alice/${'x'.repeat(65)}`), route),
    'session identifiers are length-limited');

  const now = Date.now();
  const companionId = '12345678-1234-4234-8234-123456789abc';
  const pairToken = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
  const companionPath = `companionSessions/${companionId}`;
  const snapshot = {
    v: 1, phase: 'riding', updatedAt: now, elapsedSeconds: 125, distanceMeters: 4800,
    speedKph: 32, powerW: 180, heartRateBpm: 140, cadenceRpm: 84, routeName: 'Alpine Valley',
    junctionId: 'fork-1', junctionName: 'Fork One', junctionDistanceMeters: 80,
    leftLabel: 'Left Road', straightLabel: '', rightLabel: '', canStart: false,
  };
  const sessionRef = uid => ref(uid, companionPath);
  const eve = env.authenticatedContext('eve').database();
  const aliceSession = sessionRef(alice), bobSession = sessionRef(bob), eveSession = sessionRef(eve);
  const pairingSession = {
    controllerUid: 'alice', pairToken, status: 'pending', createdAt: now,
    pairExpiresAt: now + 90_000, expiresAt: now + 21_600_000,
    controllerOnline: true, companionOnline: false,
  };
  await assertFails(set(ref(signedInAnonymous, 'companionSessions/72345678-1234-4234-8234-123456789abc'), {
    ...pairingSession, controllerUid: 'anonymous',
  }), 'anonymous accounts cannot create companion sessions');
  await assertSucceeds(set(aliceSession, pairingSession), 'the signed-in controller can create its pairing session');
  await assertFails(set(ref(signedInAnonymous, 'companionSessions/' + companionId + '/claims/' + pairToken), 'anonymous'),
    'anonymous accounts cannot claim a QR session');
  const unrelatedSessionId = '32345678-1234-4234-8234-123456789abc';
  const unrelatedPath = 'companionSessions/' + unrelatedSessionId;
  await assertSucceeds(set(ref(bob, unrelatedPath), { ...pairingSession, controllerUid: 'bob' }),
    'another owner can create an unrelated pending session');
  await assertSucceeds(set(ref(eve, 'companionControllers/eve'), {
    sessionId: unrelatedSessionId, createdAt: now, expiresAt: now + 21_600_000,
  }), 'a controller pointer can be written for local discovery');
  await assertFails(get(ref(eve, unrelatedPath)),
    'a self-written controller pointer cannot authorize reading another owner\'s session');
  await assertFails(get(ref(eve, unrelatedPath + '/pairToken')), 'a discovery pointer grants no access to nested session data');
  await assertSucceeds(set(ref(eve, 'companionControllers/eve'), {
    sessionId: '83345678-1234-4234-8234-123456789abc', createdAt: now, expiresAt: now + 21_600_000,
  }), 'an inconsistent discovery reservation can be replaced without reading another owner session');
  await assertFails(get(ref(signedInAnonymous, unrelatedPath)),
    'anonymous accounts cannot read a session even when they know its id');
  await assertFails(set(ref(signedInAnonymous, 'companionControllers/anonymous'), {
    sessionId: unrelatedSessionId, createdAt: now, expiresAt: now + 21_600_000,
  }), 'anonymous accounts cannot create discovery pointers');
  const controllerSlot = ref(alice, 'companionControllers/alice');
  await assertSucceeds(set(controllerSlot, { sessionId: companionId, createdAt: now, expiresAt: now + 21_600_000 }));
  await assertFails(get(ref(bob, 'companionControllers/alice')), 'another user cannot read the controller reservation');
  await assertFails(set(controllerSlot, { sessionId: unrelatedSessionId, createdAt: now, expiresAt: now + 21_600_000 }),
    'a second browser cannot replace an active reservation of its own account');
  await assertFails(update(aliceSession, { companionUid: 'bob', status: 'paired', pairedAt: now, pairToken: null }),
    'a pending session cannot be approved without a valid submitted QR claim');
  await assertSucceeds(set(ref(bob, `${companionPath}/claims/${pairToken}`), 'bob'), 'a phone can submit the QR token once');
  await assertFails(get(bobSession), 'the phone cannot read session data before the controller confirms its claim');
  await assertFails(update(aliceSession, { companionUid: 'eve', status: 'paired', pairedAt: now, pairToken: null, claims: null }),
    'the controller cannot pair an identity different from the submitted QR claim');
  await assertFails(set(ref(eve, `${companionPath}/claims/wrong-token`), 'eve'), 'a different token cannot claim a session');
  await assertFails(set(ref(unauthenticated, `${companionPath}/claims/${pairToken}`), 'guest'), 'a QR token does not bypass Google sign-in');
  await assertSucceeds(get(aliceSession), 'the controller can read its pending session and claim');
  await update(aliceSession, { companionUid: 'bob', status: 'paired', pairedAt: now + 20, pairToken: null, claims: null });
  await assertSucceeds(get(bobSession), 'the claimed phone can read the paired session');
  await assertFails(update(aliceSession, { companionUid: 'eve' }), 'a paired identity cannot be replaced without a fresh QR session');
  await assertFails(update(aliceSession, { expiresAt: now + 21_599_999 }), 'an existing session cannot silently extend or change its validity');
  await assertFails(get(eveSession), 'another signed-in user cannot read the session');
  await assertFails(get(ref(unauthenticated, companionPath)), 'unauthenticated visitors cannot read the session');
  await assertFails(set(ref(bob, `${companionPath}/claims/${pairToken}`), 'bob'), 'a used QR token cannot be replayed');
  await assertFails(set(ref(bob, `${companionPath}/snapshot`), snapshot), 'the phone cannot publish desktop telemetry');
  await assertFails(set(ref(alice, `${companionPath}/controllerUid`), 'bob'), 'participants cannot change session ownership');
  await assertFails(set(ref(alice, `${companionPath}/snapshot`), { ...snapshot, private: 'field' }), 'snapshots reject extra fields');
  await assertSucceeds(set(ref(alice, `${companionPath}/snapshot`), snapshot), 'the controller publishes the initial ride snapshot');
  await assertFails(set(ref(bob, `${companionPath}/command`), {
    id: 'bad-direction', sequence: 1, sentAt: Date.now(), type: 'direction', direction: 'right', junctionId: 'fork-1',
  }), 'the phone cannot choose an unoffered branch');

  const commandRef = ref(bob, `${companionPath}/command`);
  const pause = { id: 'pause-1', sequence: 1, sentAt: Date.now(), type: 'pause' };
  await assertSucceeds(set(commandRef, pause), 'the paired phone can send an allowed pause command');
  await assertFails(set(commandRef, { ...pause, id: 'pause-2', sequence: 2 }), 'the phone cannot replace an unprocessed command');
  await assertFails(remove(commandRef), 'the phone cannot clear its own command');
  await assertSucceeds(remove(ref(alice, `${companionPath}/command`)), 'the desktop can clear a processed command');
  await assertSucceeds(set(ref(alice, `${companionPath}/ack`), {
    id: pause.id, sequence: pause.sequence, accepted: true, message: 'Paused.', processedAt: Date.now(),
  }), 'the desktop can acknowledge a command');

  const rightSnapshot = { ...snapshot, rightLabel: 'Right Road' };
  await assertSucceeds(set(ref(alice, `${companionPath}/snapshot`), rightSnapshot));
  const right = { id: 'right-2', sequence: 2, sentAt: Date.now(), type: 'direction', direction: 'right', junctionId: 'fork-1' };
  await assertSucceeds(set(commandRef, right), 'the phone can select a branch currently offered by the desktop');

  const readySnapshot = { ...snapshot, phase: 'ready', junctionId: '', junctionName: '', junctionDistanceMeters: 0 };
  await assertSucceeds(set(ref(alice, `${companionPath}/snapshot`), readySnapshot));
  await assertSucceeds(remove(ref(alice, `${companionPath}/command`)));
  await assertSucceeds(set(ref(alice, `${companionPath}/ack`), {
    id: right.id, sequence: right.sequence, accepted: true, message: 'Route selected.', processedAt: Date.now(),
  }));
  const start = { id: 'start-3', sequence: 3, sentAt: Date.now(), type: 'start' };
  await assertSucceeds(set(commandRef, start), 'the phone can start a ready ride');
  await assertFails(set(ref(bob, `${companionPath}/controllerOnline`), false), 'the phone cannot impersonate the computer');
  await assertSucceeds(remove(bobSession), 'the paired phone can revoke and remove its transient session');
  await assertFails(get(bobSession), 'the phone loses access when the session is revoked');
  await assertFails(get(aliceSession), 'a removed session is no longer readable by the former controller');
  const nextSessionId = '22345678-1234-4234-8234-123456789abc';
  await assertSucceeds(set(controllerSlot, { sessionId: nextSessionId, createdAt: now + 1, expiresAt: now + 21_600_001 }),
    'the controller can replace its orphaned reservation after the phone disconnects');
  await assertFails(set(ref(alice, `${companionPath}/claims/${pairToken}`), 'eve'), 'revoked sessions cannot be claimed');
  const expiredId = '42345678-1234-4234-8234-123456789abc';
  const revokedId = '52345678-1234-4234-8234-123456789abc';
  const anonymousMemberId = '62345678-1234-4234-8234-123456789abc';
  const pairExpiredId = '92345678-1234-4234-8234-123456789abc';
  const pairExpiredPath = 'companionSessions/' + pairExpiredId;
  const expiredPath = 'companionSessions/' + expiredId;
  const revokedPath = 'companionSessions/' + revokedId;
  const anonymousMemberPath = 'companionSessions/' + anonymousMemberId;
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.database();
    const sevenHoursAgo = now - 7 * 60 * 60 * 1000;
    await set(ref(admin, expiredPath), {
      controllerUid: 'alice', companionUid: 'bob', status: 'paired', createdAt: sevenHoursAgo,
      pairExpiresAt: sevenHoursAgo + 90_000, expiresAt: now - 1,
      pairedAt: sevenHoursAgo + 10_000, controllerOnline: false, companionOnline: false,
    });
    await set(ref(admin, revokedPath), {
      controllerUid: 'alice', companionUid: 'bob', status: 'revoked', createdAt: now - 10_000,
      pairExpiresAt: now - 9_000, expiresAt: now + 100_000, pairedAt: now - 8_000,
      revokedAt: now - 1_000, controllerOnline: false, companionOnline: false,
    });
    await set(ref(admin, pairExpiredPath), {
      ...pairingSession, controllerUid: 'eve', createdAt: now - 120_000,
      pairExpiresAt: now - 30_000, expiresAt: now + 100_000,
    });
    await set(ref(admin, anonymousMemberPath), {
      controllerUid: 'alice', companionUid: 'anonymous', status: 'paired', createdAt: now - 1_000,
      pairExpiresAt: now + 89_000, expiresAt: now + 100_000, pairedAt: now,
      controllerOnline: false, companionOnline: false,
    });
  });
  await assertFails(get(ref(alice, expiredPath)), 'owners cannot read expired sessions');
  await assertFails(get(ref(bob, expiredPath)), 'paired companions cannot read expired sessions');
  await assertFails(get(ref(alice, revokedPath)), 'owners cannot read revoked sessions');
  await assertFails(get(ref(bob, revokedPath)), 'paired companions cannot read revoked sessions');
  await assertFails(get(ref(signedInAnonymous, anonymousMemberPath)),
    'anonymous accounts cannot read even when listed as the paired companion');
  await assertFails(get(ref(eve, pairExpiredPath)), 'an expired pending QR is no longer readable');
  await assertFails(set(ref(bob, pairExpiredPath + '/claims/' + pairToken), 'bob'), 'an expired pending QR cannot be claimed');
  await assertSucceeds(set(ref(eve, 'companionControllers/eve'), {
    sessionId: pairExpiredId, createdAt: now - 120_000, expiresAt: now + 100_000,
  }), 'an owner discovery reservation can refer to an expired pending QR');
  await assertSucceeds(set(ref(eve, 'companionControllers/eve'), {
    sessionId: 'a2345678-1234-4234-8234-123456789abc', createdAt: now, expiresAt: now + 21_600_000,
  }), 'an expired pending QR reservation can be replaced by a fresh reservation despite read denial');
  const sameAccount = env.authenticatedContext('google-owner', { firebase: { sign_in_provider: 'google.com' } }).database();
  const sameAccountId = 'b2345678-1234-4234-8234-123456789abc';
  const sameAccountRef = ref(sameAccount, 'companionSessions/' + sameAccountId);
  await assertSucceeds(set(sameAccountRef, { ...pairingSession, controllerUid: 'google-owner' }));
  await assertSucceeds(set(ref(sameAccount, 'companionSessions/' + sameAccountId + '/claims/' + pairToken), 'google-owner'));
  await assertSucceeds(update(sameAccountRef, { companionUid: 'google-owner', status: 'paired', pairedAt: now + 20, pairToken: null, claims: null }),
    'Google sign-in on both devices with the same account can complete QR pairing');
  await assertSucceeds(get(sameAccountRef));
  await assertSucceeds(remove(sameAccountRef));
  await assertFails(get(sameAccountRef));
  console.log('RTDB rules checks passed for shared presence and private companion sessions.');
} finally {
  await env.cleanup();
}
