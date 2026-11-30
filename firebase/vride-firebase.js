import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged as subscribeAuthState, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, getIdTokenResult,
  setPersistence, browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc,
  runTransaction, serverTimestamp as firestoreTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  getDatabase, ref, onValue, onChildAdded, onChildChanged, onChildRemoved,
  set, remove, onDisconnect,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { firebaseConfig } from './config.js';
import { nextRevision, planStartupSync } from './storage-policy.mjs';
import { MAX_LOGIN_AGE_MS, loginSessionExpiresAt } from './session-policy.mjs';

export const SDK_VERSION = '13.4.0';
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const firestore = getFirestore(app);
export const database = getDatabase(app);
export const databaseSdk = Object.freeze({ ref, onValue, onChildAdded, onChildChanged, onChildRemoved, set, remove, onDisconnect });

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGooglePopup() {
  await setPersistence(auth, browserLocalPersistence);
  return signInWithPopup(auth, provider);
}

export async function signInWithGoogle() {
  await setPersistence(auth, browserLocalPersistence);
  const preferRedirect = matchMedia('(max-width: 700px)').matches || /iPad|iPhone|iPod|Android/i.test(navigator.userAgent);
  return preferRedirect ? signInWithRedirect(auth, provider) : signInWithPopup(auth, provider);
}

export function completeRedirectSignIn() { return getRedirectResult(auth); }
export function signOutUser() { return signOut(auth); }
export { MAX_LOGIN_AGE_MS, loginSessionExpiresAt };
export function onAuthStateChanged(targetAuth, listener, onError) {
  let generation = 0;
  let expiryTimer = null;
  let closed = false;
  const clearExpiry = () => { if (expiryTimer !== null) clearTimeout(expiryTimer); expiryTimer = null; };
  const unsubscribe = subscribeAuthState(targetAuth, async user => {
    const currentGeneration = ++generation;
    clearExpiry();
    if (!user) { if (!closed) listener(null); return; }
    try {
      const token = await getIdTokenResult(user);
      if (closed || currentGeneration !== generation || targetAuth.currentUser?.uid !== user.uid) return;
      const expiresAt = loginSessionExpiresAt(token.claims.auth_time);
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) { await signOut(targetAuth); return; }
      expiryTimer = setTimeout(() => {
        if (targetAuth.currentUser?.uid === user.uid) signOut(targetAuth).catch(reason => { if (!closed) onError?.(reason); });
      }, remaining);
      listener(user);
    } catch (reason) {
      if (!closed && currentGeneration === generation) onError?.(reason);
    }
  }, reason => { if (!closed) onError?.(reason); });
  return () => { closed = true; generation++; clearExpiry(); unsubscribe(); };
}
export async function getIdToken(forceRefresh = false) {
  if (!auth.currentUser) throw new Error('Sign in with Google first.');
  return auth.currentUser.getIdToken(forceRefresh);
}
export async function authorizedFetch(path, options = {}) {
  const token = await getIdToken();
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(path, { cache: 'no-store', ...options, headers });
}

const profileRef = uid => doc(firestore, 'users', uid, 'profile', 'preferences');
const KIT_IDS = new Set(['visma-2026', 'uae-2026', 'lidl-trek-2026', 'soudal-2026', 'ef-2026', 'picnic-2026']);
const LANGUAGES = new Set(['en', 'nl', 'de']);
export async function getUserProfile(uid = auth.currentUser?.uid) {
  if (!safeId(uid)) return {};
  const snapshot = await getDoc(profileRef(uid));
  return snapshot.exists() ? snapshot.data() : {};
}
export async function saveUserProfile(patch, uid = auth.currentUser?.uid) {
  const keys = patch && Object.keys(patch);
  const validKit = keys?.length === 1 && keys[0] === 'kit' && KIT_IDS.has(patch.kit);
  const validLanguage = keys?.length === 1 && keys[0] === 'language' && LANGUAGES.has(patch.language);
  if (!safeId(uid) || (!validKit && !validLanguage)) throw new TypeError('Invalid account profile update.');
  await setDoc(profileRef(uid), { ...patch, updatedAt: firestoreTimestamp() }, { merge: true });
}

// The local app and server use a common token provider. Do not persist or log ID tokens.
if (typeof window !== 'undefined') {
  window.vrideFirebaseAuth = Object.freeze({ auth, getIdToken, authorizedFetch, getUserProfile, saveUserProfile, onAuthStateChanged, signOutUser });
}

const LEGACY_KEYS = Object.freeze([
  'vride-settings-v1', 'vride-world-map-setup', 'vride-gpx-library-v1', 'vride-custom-route',
  'icsa-activities-v1', 'golden-hour-ride-log', 'icsa-export-preferences', 'golden-hour-ride-hills',
]);
const MAX_VALUE_BYTES = 8 * 1024 * 1024;
const MAX_CHUNKS = 21;
const INLINE_VALUE_BYTES = 300 * 1024;
const VALUE_CHUNK_BYTES = 400 * 1024;
const byteLength = value => new TextEncoder().encode(value).byteLength;
const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const privateKeyRef = (uid, key) => doc(firestore, 'users', uid, 'privateData', key);
const chunkRef = (uid, key, versionId, index) => doc(firestore, 'users', uid, 'privateData', key, 'versions', versionId, 'chunks', String(index));
const conflictMarker = (uid, key) => `vride-cloud-conflict:${uid}:${key}`;
const revisionMarker = (uid, key) => `vride-cloud-revision:${uid}:${key}`;
const rawStorageSet = (key, value) => {
  const setter = window.vrideStorageRaw?.set;
  if (setter) setter.call(localStorage, key, value);
  else localStorage.setItem(key, value);
};
const saveRevision = (uid, key, revision) => rawStorageSet(revisionMarker(uid, key), revision === null ? 'none' : String(revision));
const readRevision = (uid, key) => {
  const raw = localStorage.getItem(revisionMarker(uid, key));
  if (raw === 'none') return null;
  if (raw !== null && /^\d+$/.test(raw)) return Number(raw);
  return undefined;
};

async function readCloudEntry(uid, key, attempt = 0) {
  const snapshot = await getDoc(privateKeyRef(uid, key));
  if (!snapshot.exists()) return null;
  const metadata = snapshot.data();
  if (!Number.isSafeInteger(metadata.revision) || metadata.revision < 1 || !Number.isSafeInteger(metadata.byteLength) || metadata.byteLength < 0 || metadata.byteLength > MAX_VALUE_BYTES || !Number.isInteger(metadata.chunkCount) || metadata.chunkCount < 0 || metadata.chunkCount > MAX_CHUNKS) {
    throw new Error(`Cloud copy of ${key} has invalid size metadata.`);
  }
  if (metadata.chunkCount === 0) {
    if (typeof metadata.value !== 'string') throw new Error(`Cloud copy of ${key} is incomplete.`);
    if (byteLength(metadata.value) !== metadata.byteLength) throw new Error(`Cloud copy of ${key} failed its size check.`);
    return { value: metadata.value, revision: metadata.revision };
  }
  if (!safeId(metadata.versionId)) throw new Error(`Cloud copy of ${key} has no valid version.`);
  const parts = await Promise.all(Array.from({ length: metadata.chunkCount }, (_, index) => getDoc(chunkRef(uid, key, metadata.versionId, index))));
  const latest = await getDoc(privateKeyRef(uid, key));
  if (!latest.exists() || latest.data().revision !== metadata.revision) {
    if (attempt >= 2) throw new Error(`Cloud copy of ${key} changed while it was loading. Try again.`);
    return readCloudEntry(uid, key, attempt + 1);
  }
  if (parts.some(part => !part.exists() || typeof part.data().value !== 'string')) throw new Error(`Cloud copy of ${key} is incomplete.`);
  const value = parts.map(part => part.data().value).join('');
  if (byteLength(value) !== metadata.byteLength) throw new Error(`Cloud copy of ${key} failed its size check.`);
  return { value, revision: metadata.revision };
}

async function commitCloudPointer(uid, key, valueMetadata, expectedRevision) {
  return runTransaction(firestore, async transaction => {
    const reference = privateKeyRef(uid, key);
    const snapshot = await transaction.get(reference);
    const actualRevision = snapshot.exists() ? snapshot.data().revision : null;
    const revision = nextRevision(actualRevision, expectedRevision);
    transaction.set(reference, { key, ...valueMetadata, revision, updatedAt: firestoreTimestamp() });
    const previous = snapshot.exists() ? snapshot.data() : null;
    return { revision, previous: previous ? { versionId: previous.versionId, chunkCount: previous.chunkCount } : null };
  });
}

async function deleteCloudChunks(uid, key, entry) {
  if (!entry || !safeId(entry.versionId) || !Number.isInteger(entry.chunkCount) ||
      entry.chunkCount < 1 || entry.chunkCount > MAX_CHUNKS) return;
  await Promise.allSettled(Array.from({ length: entry.chunkCount }, (_, index) =>
    deleteDoc(chunkRef(uid, key, entry.versionId, index))));
}

export async function writeCloudValue(uid, key, value, { expectedRevision = undefined } = {}) {
  if (!safeId(uid) || !LEGACY_KEYS.includes(key) || typeof value !== 'string') throw new TypeError('Invalid personal data key.');
  if (expectedRevision === undefined) throw new Error(`Cloud version for ${key} is unknown; reload before syncing.`);
  const size = byteLength(value);
  if (size > MAX_VALUE_BYTES) throw new Error(`${key} is too large to sync (${Math.ceil(size / 1024)} KiB).`);
  if (size <= INLINE_VALUE_BYTES) {
    const committed = await commitCloudPointer(uid, key, { value, byteLength: size, chunkCount: 0 }, expectedRevision);
    await deleteCloudChunks(uid, key, committed.previous);
    return committed.revision;
  } else {
    const chunks = [];
    let part = '', partBytes = 0;
    for (const character of value) {
      const length = byteLength(character);
      if (partBytes + length > VALUE_CHUNK_BYTES && part) { chunks.push(part); part = ''; partBytes = 0; }
      part += character;
      partBytes += length;
    }
    if (part) chunks.push(part);
    if (chunks.length > MAX_CHUNKS) throw new Error(`${key} needs too many storage chunks; it remains available locally.`);
    const versionId = crypto.randomUUID();
    // Immutable chunks are complete before the metadata pointer changes. A failed
    // write or concurrent read can therefore only see the old complete version.
    try {
      await Promise.all(chunks.map((chunk, index) => setDoc(chunkRef(uid, key, versionId, index), { value: chunk })));
      const committed = await commitCloudPointer(uid, key, { byteLength: size, chunkCount: chunks.length, versionId }, expectedRevision);
      await deleteCloudChunks(uid, key, committed.previous);
      return committed.revision;
    } catch (error) {
      await Promise.all(chunks.map((_, index) => deleteDoc(chunkRef(uid, key, versionId, index)))).catch(() => {});
      throw error;
    }
  }
}

// Startup policy: cloud fills missing local values only. If both copies exist and
// differ, the local copy stays active and the conflict is reported for user choice.
export async function syncUserStorage(uid, { initialValues = {} } = {}) {
  if (!safeId(uid)) throw new TypeError('Invalid Firebase user ID.');
  const result = { hydrated: [], uploaded: [], conflicts: [], errors: [] };
  for (const key of LEGACY_KEYS) {
    try {
      const initial = Object.hasOwn(initialValues, key) ? initialValues[key] : null;
      const beforeRead = localStorage.getItem(`account:${uid}:${key}`);
      const cloudEntry = await readCloudEntry(uid, key);
      const current = localStorage.getItem(`account:${uid}:${key}`);
      const plan = planStartupSync({ initialValue: initial, currentValue: current, valueBeforeCloudRead: beforeRead, cloudEntry });
      if (plan.action === 'conflict') {
        result.conflicts.push(key);
        rawStorageSet(conflictMarker(uid, key), 'pending');
        saveRevision(uid, key, cloudEntry?.revision ?? null);
        continue;
      }
      saveRevision(uid, key, plan.expectedRevision);
      if (plan.action === 'upload') {
        const revision = await writeCloudValue(uid, key, plan.value, { expectedRevision: plan.expectedRevision });
        saveRevision(uid, key, revision);
        result.uploaded.push(key);
      } else if (plan.action === 'hydrate') {
        localStorage.setItem(`account:${uid}:${key}`, plan.value);
        result.hydrated.push(key);
      }
    } catch (error) {
      result.errors.push({ key, message: error?.message || 'Could not sync this item.' });
    }
  }
  return result;
}

export async function resolveStorageConflict(uid, key, choice) {
  if (!LEGACY_KEYS.includes(key) || !['local', 'cloud'].includes(choice)) throw new TypeError('Choose local or cloud data.');
  if (choice === 'cloud') {
    const cloud = await readCloudEntry(uid, key);
    if (cloud === null) localStorage.removeItem(`account:${uid}:${key}`);
    else localStorage.setItem(`account:${uid}:${key}`, cloud.value);
    saveRevision(uid, key, cloud?.revision ?? null);
  } else {
    const local = localStorage.getItem(`account:${uid}:${key}`);
    if (local === null) throw new Error('There is no local copy to keep. Choose the cloud copy instead.');
    const latest = await readCloudEntry(uid, key);
    saveRevision(uid, key, latest?.revision ?? null);
    const revision = await writeCloudValue(uid, key, local, { expectedRevision: latest?.revision ?? null });
    saveRevision(uid, key, revision);
  }
  localStorage.removeItem(conflictMarker(uid, key));
}

export function watchUserStorage(uid) {
  const pending = new Map();
  const inFlight = new Map();
  const lastSavedValues = new Map();
  const saveKey = async key => {
    const active = inFlight.get(key);
    if (active) {
      await active;
      return saveKey(key);
    }
    const value = localStorage.getItem(`account:${uid}:${key}`);
    if (value === null) {
      window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: 'local-delete', key } }));
      return;
    }
    if (lastSavedValues.get(key) === value) return;
    const expectedRevision = readRevision(uid, key);
    if (expectedRevision === undefined) {
      window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: 'error', key, message: `Cloud version for ${key} is unknown; local changes were kept.` } }));
      return;
    }
    const task = writeCloudValue(uid, key, value, { expectedRevision }).then(revision => {
      saveRevision(uid, key, revision);
      lastSavedValues.set(key, value);
      window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: 'saved', key } }));
    }).catch(error => {
      if (error?.code === 'vride/cloud-conflict') rawStorageSet(conflictMarker(uid, key), 'pending');
      window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: error?.code === 'vride/cloud-conflict' ? 'conflict' : 'error', key, message: error?.message || 'Cloud save failed.' } }));
    });
    inFlight.set(key, task);
    try { await task; }
    finally { if (inFlight.get(key) === task) inFlight.delete(key); }
    if (localStorage.getItem(`account:${uid}:${key}`) !== value) return saveKey(key);
  };
  const listener = event => {
    const { key } = event.detail || {};
    if (!LEGACY_KEYS.includes(key) || localStorage.getItem(`vride-cloud-conflict:${uid}:${key}`) === 'pending') return;
    clearTimeout(pending.get(key));
    pending.set(key, setTimeout(async () => {
      pending.delete(key);
      await saveKey(key);
    }, 700));
  };
  window.addEventListener('vride-local-storage-changed', listener);
  return async () => {
    const keys = [...pending.keys()];
    for (const [key, timeout] of pending) clearTimeout(timeout);
    pending.clear();
    await Promise.all(keys.map(saveKey));
    await Promise.allSettled([...inFlight.values()]);
    window.removeEventListener('vride-local-storage-changed', listener);
  };
}

export function listLocalImportSources(storage = localStorage) {
  const ids = new Set();
  let legacy = false;
  for (let index = 0; index < storage.length; index++) {
    const name = storage.key(index) || '';
    if (LEGACY_KEYS.includes(name)) legacy = true;
    const match = /^account:([^:]+):(.+)$/.exec(name);
    if (match && safeId(match[1]) && LEGACY_KEYS.includes(match[2])) ids.add(match[1]);
  }
  return [...(legacy ? [{ type: 'legacy', id: null }] : []), ...[...ids].sort().map(id => ({ type: 'account', id }))];
}

export async function importLocalSource(uid, source, storage = localStorage) {
  if (!safeId(uid) || !source || !['legacy', 'account'].includes(source.type) || (source.type === 'account' && !safeId(source.id))) throw new TypeError('Choose a valid local data source.');
  const rawGet = window.vrideStorageRaw?.get;
  const get = key => rawGet ? rawGet.call(storage, key) : storage.getItem(key);
  const prefix = source.type === 'account' ? `account:${source.id}:` : '';
  const imported = [], errors = [];
  for (const key of LEGACY_KEYS) {
    const value = get(prefix + key);
    if (value === null) continue;
    if (byteLength(value) > MAX_VALUE_BYTES) { errors.push({ key, message: 'This item is too large to import.' }); continue; }
    try {
      if (await readCloudEntry(uid, key) !== null) { errors.push({ key, message: 'A cloud copy already exists; it was kept.' }); continue; }
      await writeCloudValue(uid, key, value, { expectedRevision: null });
      imported.push(key);
    }
    catch (error) { errors.push({ key, message: error?.message || 'Could not import this item.' }); }
  }
  return { imported, errors };
}

export const cloudStorageKeys = LEGACY_KEYS;
