import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged as subscribeAuthState, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, getIdTokenResult,
  setPersistence, browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocFromServer, setDoc, deleteDoc, collection, getDocsFromServer, query, where, orderBy, documentId, limit, startAfter,
  runTransaction, serverTimestamp as firestoreTimestamp, getCountFromServer,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  getDatabase, ref, onValue, onChildAdded, onChildChanged, onChildRemoved,
  set, remove, onDisconnect,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { firebaseConfig } from './config.js';
import { createDurableRideArchive } from './durable-ride-archive.mjs';
import { createDurableOwnerGpsArchive } from './durable-owner-gps.mjs';
import { createDurableDerivedGpsIndex } from './durable-derived-gps.mjs';
import { createOwnerFtpHistoryStore } from './owner-ftp-history.mjs';
import { createOwnerTrainingPlanStore } from './owner-training-plan.mjs';
import { createOwnerNativeEvidenceStore } from './owner-native-measured-evidence.mjs';
import { nextRevision, planStartupSync } from './storage-policy.mjs';
import { createCloudStorageWatcher, cloudStatusAfterOperation } from './cloud-storage-watcher.mjs';
import { MAX_LOGIN_AGE_MS, loginSessionExpiresAt } from './session-policy.mjs';

export const SDK_VERSION = '13.4.0';
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const firestore = getFirestore(app);
export function getOwnerTrainingPlan(uid = auth.currentUser?.uid) {
  if(!uid||uid!==auth.currentUser?.uid||auth.currentUser?.isAnonymous)throw Error('Own signed-in account required for training plan.');
  return createOwnerTrainingPlanStore({db:firestore,sdk:{doc,getDocFromServer,runTransaction,serverTimestamp:firestoreTimestamp},owner:uid,getOwner:()=>auth.currentUser?.uid});
}

export function getOwnerFtpHistory(uid = auth.currentUser?.uid) {
  if(!uid||uid!==auth.currentUser?.uid||auth.currentUser?.isAnonymous)throw Error('Own signed-in account required for FTP history.');
  return createOwnerFtpHistoryStore({db:firestore,sdk:{doc,collection,query,orderBy,documentId,limit,getDocsFromServer,runTransaction,serverTimestamp:firestoreTimestamp},owner:uid,getOwner:()=>auth.currentUser?.isAnonymous?null:auth.currentUser?.uid});
}

export function getOwnerNativeEvidence(uid = auth.currentUser?.uid) {
  return createOwnerNativeEvidenceStore({db:firestore,sdk:{doc,collection,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp:firestoreTimestamp},owner:uid,getOwner:()=>auth.currentUser?.uid});
}
export function getDurableRideArchive(uid = auth.currentUser?.uid) {
  return createDurableRideArchive({db:firestore,owner:uid,getOwner:()=>auth.currentUser?.uid,sdk:{doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,limit,startAfter,runTransaction,serverTimestamp:firestoreTimestamp}});
}
/** Owner archive ride counts (aggregation queries; no ride documents are downloaded). */
export async function countDurableArchiveRides(uid = auth.currentUser?.uid) {
  if(!uid||uid!==auth.currentUser?.uid)throw Error('Own signed-in account required.');
  const rides=collection(firestore,'users',uid,'rideArchive');
  const [total,strava]=await Promise.all([getCountFromServer(rides),getCountFromServer(query(rides,where('source','==','strava-api')))]);
  if(uid!==auth.currentUser?.uid)throw Error('Account changed.');
  return {total:total.data().count,strava:strava.data().count};
}
export function getDurableGpsServices(uid=auth.currentUser?.uid) {
  if(!uid||uid!==auth.currentUser?.uid||auth.currentUser?.isAnonymous)throw Error('Own signed-in account required for GPS archive.');
  const scope={db:firestore,owner:uid,getOwner:()=>auth.currentUser?.uid,sdk:{doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,limit,startAfter,runTransaction,serverTimestamp:firestoreTimestamp}};
  return Object.freeze({gps:createDurableOwnerGpsArchive(scope),derived:createDurableDerivedGpsIndex(scope),erase:(id,options)=>deleteDurableOriginalGps(id,uid,options)});
}
export async function deleteDurableOriginalGps(id,uid=auth.currentUser?.uid,{confirmed=false}={}) {
  if(confirmed!==true||!uid||uid!==auth.currentUser?.uid||auth.currentUser?.isAnonymous||!/^strava-export-[1-9]\d{0,29}$/.test(id))throw Error('Explicit own original GPS erasure confirmation required.');
  const response=await authorizedFetch('/api/ride-archive/gps-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,confirmed:true})});
  if(uid!==auth.currentUser?.uid)throw Error('Account changed while deleting GPS.');
  const result=await response.json();if(!response.ok||result.deleted!==true)throw Error('Original GPS erasure could not be confirmed.');
  return result;
}
export async function deleteDurableArchiveRide(id,uid=auth.currentUser?.uid) {
  if(!uid||uid!==auth.currentUser?.uid||!/^strava-export-[1-9]\d{0,29}$/.test(id))throw Error('Account or selected archive ride changed.');
  const response=await authorizedFetch('/api/ride-archive/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,confirmed:true})});
  if(uid!==auth.currentUser?.uid)throw Error('Account changed while deleting.');
  const result=await response.json();if(!response.ok||result.deleted!==true)throw Error('Account archive deletion could not be confirmed. Retry safely.');
  return result;
}
export const database = getDatabase(app);
export const databaseSdk = Object.freeze({ ref, onValue, onChildAdded, onChildChanged, onChildRemoved, set, remove, onDisconnect });

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

// Invoke directly from a click so mobile browsers retain the user gesture.
export function signInWithGooglePopup() { return signInWithPopup(auth, provider); }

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
const profileReads=new Map();
export async function getUserProfile(uid = auth.currentUser?.uid) {
  if (!safeId(uid)) return {};
  if(uid!==auth.currentUser?.uid)throw Error('Own account profile required.');
  let pending=profileReads.get(uid);if(!pending){pending=(async()=>{const snapshot=await getDoc(profileRef(uid));if(uid!==auth.currentUser?.uid)throw Error('Account changed while loading profile.');return snapshot.exists()?snapshot.data():{};})();profileReads.set(uid,pending);}
  try{return await pending;}finally{if(profileReads.get(uid)===pending)profileReads.delete(uid);}
}
export async function saveUserProfile(patch, uid = auth.currentUser?.uid) {
  const keys = patch && Object.keys(patch);
  const validKit = keys?.length === 1 && keys[0] === 'kit' && KIT_IDS.has(patch.kit);
  const validLanguage = keys?.length === 1 && keys[0] === 'language' && LANGUAGES.has(patch.language);
  if (!safeId(uid) || uid!==auth.currentUser?.uid || (!validKit && !validLanguage)) throw new TypeError('Invalid account profile update.');
  profileReads.delete(uid);
  await setDoc(profileRef(uid), { ...patch, updatedAt: firestoreTimestamp() }, { merge: true });
}

// The local app and server use a common token provider. Do not persist or log ID tokens.
if (typeof window !== 'undefined') {
  window.vrideFirebaseAuth = Object.freeze({ auth, getIdToken, authorizedFetch, getUserProfile, saveUserProfile, onAuthStateChanged, signOutUser, hasCloudRide, getOwnerRideHistory, getDurableRideArchive, countDurableArchiveRides, deleteDurableArchiveRide, getOwnerTrainingPlan, getOwnerFtpHistory, getOwnerNativeEvidence, getDurableGpsServices, deleteDurableOriginalGps });
}

const LEGACY_KEYS = Object.freeze([
  'vride-settings-v1', 'vride-world-map-setup', 'vride-gpx-library-v1', 'vride-custom-route',
  'icsa-activities-v1', 'golden-hour-ride-log', 'icsa-export-preferences', 'golden-hour-ride-hills',
  'vride-live-sharing-consent-v1',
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

async function getOwnerRideHistory(uid) {
  if (!safeId(uid) || auth.currentUser?.uid !== uid) throw new Error('Account gewijzigd.');
  const entry = await readCloudEntry(uid, 'icsa-activities-v1', 0, getDocFromServer);
  if (auth.currentUser?.uid !== uid) throw new Error('Account gewijzigd.');
  const rides = entry ? JSON.parse(entry.value) : [];
  if (!Array.isArray(rides)) throw new Error('Accountgeschiedenis is onleesbaar.');
  return rides;
}

async function hasCloudRide(id) {
  const uid = auth.currentUser?.uid;
  if (!safeId(uid) || !safeId(id)) return false;
  const entry = await readCloudEntry(uid, 'icsa-activities-v1', 0, getDocFromServer);
  const rides = entry ? JSON.parse(entry.value) : [];
  return auth.currentUser?.uid === uid && Array.isArray(rides) && rides.some(ride => ride?.id === id);
}
async function readCloudEntry(uid, key, attempt = 0, read = getDoc) {
  const snapshot = await read(privateKeyRef(uid, key));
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
  const parts = await Promise.all(Array.from({ length: metadata.chunkCount }, (_, index) => read(chunkRef(uid, key, metadata.versionId, index))));
  const latest = await read(privateKeyRef(uid, key));
  if (!latest.exists() || latest.data().revision !== metadata.revision) {
    if (attempt >= 2) throw new Error(`Cloud copy of ${key} changed while it was loading. Try again.`);
    return readCloudEntry(uid, key, attempt + 1, read);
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
  if (!safeId(uid)) throw new TypeError('Invalid Firebase user ID.');
  return createCloudStorageWatcher({
    keys: LEGACY_KEYS,
    readValue: key => localStorage.getItem(`account:${uid}:${key}`),
    readRevision: key => readRevision(uid, key),
    isConflict: key => localStorage.getItem(conflictMarker(uid, key)) === 'pending',
    setConflict: key => rawStorageSet(conflictMarker(uid, key), 'pending'),
    writeValue: (key, value, expectedRevision) => writeCloudValue(uid, key, value, { expectedRevision }),
    saveRevision: (key, revision) => saveRevision(uid, key, revision),
    dispatch: detail => {
      window.vrideCloudStatus = cloudStatusAfterOperation(window.vrideCloudStatus, detail);
      window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail }));
    },
    subscribe: listener => window.addEventListener('vride-local-storage-changed', listener),
    unsubscribe: listener => window.removeEventListener('vride-local-storage-changed', listener),
  });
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
