import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

const projectId = 'demo-vride-a18fa';
const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
const environment = await initializeTestEnvironment({ projectId, firestore: { rules } });

try {
  const owner = environment.authenticatedContext('rider-a').firestore();
  const other = environment.authenticatedContext('rider-b').firestore();
  const anonymous = environment.unauthenticatedContext().firestore();
  const signedInAnonymous = environment.authenticatedContext('rider-anonymous', {
    firebase: { sign_in_provider: 'anonymous' },
  }).firestore();
  const ref = doc(owner, 'users/rider-a/privateData/vride-settings-v1');
  const initial = { key: 'vride-settings-v1', value: '{"sound":false}', byteLength: 15,
    chunkCount: 0, revision: 1, updatedAt: serverTimestamp() };

  await assertSucceeds(setDoc(ref, initial), 'owner can create a private settings record');
  await assertSucceeds(getDoc(ref), 'owner can read their settings');
  const sharingRef = doc(owner, 'users/rider-a/privateData/vride-live-sharing-consent-v1');
  await assertSucceeds(setDoc(sharingRef, {
    key: 'vride-live-sharing-consent-v1', value: '1', byteLength: 1,
    chunkCount: 0, revision: 1, updatedAt: serverTimestamp(),
  }), 'owner can store the live-sharing preference');
  await assertSucceeds(getDoc(sharingRef), 'owner can restore the live-sharing preference');
  await assertFails(getDoc(doc(other, 'users/rider-a/privateData/vride-live-sharing-consent-v1')),
    'a second user cannot read another account live-sharing preference');
  await assertFails(getDoc(doc(other, 'users/rider-a/privateData/vride-settings-v1')),
    'a second user cannot read another account');
  await assertFails(setDoc(doc(other, 'users/rider-a/privateData/vride-settings-v1'), initial),
    'a second user cannot write another account');
  await assertFails(getDoc(doc(anonymous, 'users/rider-a/privateData/vride-settings-v1')),
    'anonymous users cannot read personal records');
  await assertFails(getDoc(doc(signedInAnonymous, 'users/rider-anonymous/privateData/vride-settings-v1')),
    'Firebase anonymous accounts cannot use personal cloud storage');

  await assertSucceeds(setDoc(doc(owner, 'users/rider-a/privateData/vride-gpx-library-v1/versions/ver1/chunks/0'),
    { value: 'route chunk' }), 'an owner can write an immutable route chunk');
  await assertSucceeds(setDoc(doc(owner, 'users/rider-a/privateData/vride-gpx-library-v1/versions/ver1/chunks/20'),
    { value: 'last supported route chunk' }), 'the final supported chunk index is allowed');
  await assertFails(setDoc(doc(owner, 'users/rider-a/privateData/vride-gpx-library-v1/versions/ver1/chunks/21'),
    { value: 'extra route chunk' }), 'chunk indexes cannot exceed the 8 MiB client limit');
  await assertFails(setDoc(doc(owner, 'users/rider-a/privateData/vride-gpx-library-v1'), {
    key: 'vride-gpx-library-v1', byteLength: 8 * 1024 * 1024, chunkCount: 22,
    versionId: 'ver2', revision: 1, updatedAt: serverTimestamp(),
  }), 'chunk metadata cannot advertise more than 21 chunks');
  await assertFails(setDoc(doc(owner, 'users/rider-a/privateData/vride-gpx-library-v1'), {
    key: 'vride-gpx-library-v1', value: 'unexpected inline data', byteLength: 8 * 1024 * 1024,
    chunkCount: 1, versionId: 'ver2', revision: 1, updatedAt: serverTimestamp(),
  }), 'chunk metadata cannot include a second inline payload');
  await assertFails(setDoc(doc(other, 'users/rider-a/privateData/vride-gpx-library-v1/versions/ver1/chunks/0'),
    { value: 'changed by other user' }), 'another user cannot replace a route chunk');
  await assertFails(setDoc(doc(owner, 'users/rider-a/privateData/unknown-key'), {
    key: 'unknown-key', value: 'x', byteLength: 1, chunkCount: 0, revision: 1, updatedAt: serverTimestamp(),
  }), 'unknown client storage keys are denied');
  await assertFails(setDoc(doc(owner, 'stravaConnections/rider-a'), { refreshToken: 'server-only' }),
    'Strava credentials remain server-only');

  const profile = doc(owner, 'users/rider-a/profile/preferences');
  await assertSucceeds(setDoc(profile, { language: 'nl', updatedAt: serverTimestamp() }),
    'owner can store an approved account language');
  await assertFails(setDoc(profile, { language: 'fr', updatedAt: serverTimestamp() }, { merge: true }),
    'unsupported account languages are denied');
  await assertFails(setDoc(profile, { language: 'nl', lastLogin: 'not-needed', updatedAt: serverTimestamp() }, { merge: true }),
    'unapproved profile data such as app login history is denied');
  await assertFails(setDoc(doc(other, 'users/rider-a/profile/preferences'), { language: 'de', updatedAt: serverTimestamp() }),
    'a second user cannot change another account language');
  await assertSucceeds(setDoc(profile, { kit: 'visma-2026', updatedAt: serverTimestamp() }, { merge: true }),
    'owner can store an approved private kit choice');
  await assertFails(setDoc(profile, { kit: 'unknown-kit', updatedAt: serverTimestamp() }),
    'unknown kit identifiers are denied');
  await assertFails(getDoc(doc(other, 'users/rider-a/profile/preferences')),
    'a second user cannot read another account profile');

  await assertSucceeds(updateDoc(ref, { revision: 2, updatedAt: serverTimestamp() }), 'revision advances by one');
  await assertFails(updateDoc(ref, { revision: 4, updatedAt: serverTimestamp() }),
    'stale or skipped revision writes are rejected');

  console.log('Firestore security rules tests passed (owner, cross-user, live sharing, anonymous, chunks, revisions, language, Strava).');
} finally {
  await environment.cleanup();
}
