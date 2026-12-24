import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { createHash, randomUUID } from 'node:crypto';
import { createStravaHandler, uploadPreviewActivityId } from './strava/core.mjs';

let appPromise;
const FIREBASE_PROJECT_ID = 'vride-a18fa';
function getAdminApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const raw = Netlify.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
      if (!raw) throw new Error('Missing Firebase server credentials.');
      const serviceAccount = JSON.parse(raw);
      if (serviceAccount.project_id !== FIREBASE_PROJECT_ID) throw new Error('Firebase project configuration does not match Vride.');
      const app = getApps().find(candidate => candidate.options.projectId === FIREBASE_PROJECT_ID)
        || initializeApp({ credential: cert(serviceAccount), projectId: FIREBASE_PROJECT_ID }, 'vride-strava-admin');
      return app;
    })();
  }
  return appPromise;
}

const stateCollection = 'stravaOAuthStates';
const connectionCollection = 'stravaConnections';
const uploadCollection = 'stravaUploads';

function createStore(db) {
  const stateRef = id => db.collection(stateCollection).doc(id);
  const connectionRef = uid => db.collection(connectionCollection).doc(uid);
  const uploadRef = (uid, id) => db.collection(uploadCollection).doc(
    createHash('sha256').update(`${uid}\0${id}`).digest('hex'));
  return {
    async getState(id) {
      const snapshot = await stateRef(id).get();
      if (!snapshot.exists) return null;
      const value = snapshot.data();
      return { ...value, expiresAt: value.expiresAt.toMillis() };
    },
    async createState(id, value) {
      await stateRef(id).create({ ...value, expiresAt: new Date(value.expiresAt) });
    },
    async setCallback(id, callback) {
      return db.runTransaction(async transaction => {
        const ref = stateRef(id);
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) return false;
        const current = snapshot.data();
        if (current.callbackReceived || current.consumed || current.expiresAt.toMillis() <= callback.receivedAt) return false;
        transaction.update(ref, { callbackReceived: true, callbackCode: callback.code,
          callbackScope: callback.scope, denied: callback.denied, callbackAt: new Date(callback.receivedAt) });
        return true;
      });
    },
    async consumeState(id, uid, now) {
      return db.runTransaction(async transaction => {
        const ref = stateRef(id);
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) return null;
        const value = snapshot.data();
        if (value.uid !== uid || !value.callbackReceived || value.expiresAt.toMillis() <= now || value.consumed) return null;
        transaction.update(ref, { consumed: true, callbackCode: null });
        return { code: value.callbackCode, scope: value.callbackScope || '', denied: Boolean(value.denied),previewOptIn:Boolean(value.previewOptIn),expectedAthleteId:value.expectedAthleteId||null };
      });
    },
    async getConnection(uid) {
      const snapshot = await connectionRef(uid).get();
      return snapshot.exists ? snapshot.data() : null;
    },
    async saveConnection(uid, value) { await connectionRef(uid).set(value); },
    async refreshConnection(uid, refresh, now) {
      const ref = connectionRef(uid);
      const lockId = randomUUID();
      const lock = await db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) throw new Error('Strava is not connected.');
        const value = snapshot.data();
        if (value.expiresAt > now / 1000 + 60) return { kind: 'ready', accessToken: value.accessToken };
        if (value.refreshLockUntil > now) return { kind: 'busy' };
        transaction.update(ref, { refreshLockId: lockId, refreshLockUntil: now + 30_000 });
        return { kind: 'owner', refreshToken: value.refreshToken };
      });
      if (lock.kind === 'ready') return lock.accessToken;
      if (lock.kind === 'busy') throw new Error('Strava token refresh is already in progress. Try again shortly.');
      try {
        const next = await refresh(lock.refreshToken);
        return db.runTransaction(async transaction => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists) throw new Error('Strava connection was removed.');
          const current = snapshot.data();
          if (current.refreshLockId !== lockId) {
            if (current.expiresAt > now / 1000) return current.accessToken;
            throw new Error('Strava token refresh lost its lease. Try again.');
          }
          transaction.set(ref, { ...current, ...next, refreshLockId: FieldValue.delete(),
            refreshLockUntil: FieldValue.delete() }, { merge: true });
          return next.accessToken;
        });
      } catch (error) {
        await db.runTransaction(async transaction => {
          const snapshot = await transaction.get(ref);
          if (snapshot.exists && snapshot.data().refreshLockId === lockId) {
            transaction.update(ref, { refreshLockId: FieldValue.delete(), refreshLockUntil: FieldValue.delete() });
          }
        });
        throw error;
      }
    },
    async reservePreview(uid, now, consentAt) {
      const ref=connectionRef(uid);
      return db.runTransaction(async tx=>{
        const snapshot=await tx.get(ref);if(!snapshot.exists)return {allowed:false,retryAfter:900};
        const data=snapshot.data();if(data.previewConsentAt!==consentAt)return {allowed:false,retryAfter:900};
        if(data.previewNotBefore>now)return {allowed:false,retryAfter:Math.ceil((data.previewNotBefore-now)/1000)};
        tx.update(ref,{previewNotBefore:now+900000});return {allowed:true};
      });
    },
    async deferPreview(uid, notBefore, consentAt) {
      const ref=connectionRef(uid);
      await db.runTransaction(async tx=>{const snapshot=await tx.get(ref);if(snapshot.exists&&snapshot.data().previewConsentAt===consentAt)tx.update(ref,{previewNotBefore:Math.max(snapshot.data().previewNotBefore||0,notBefore)});});
    },
    async recordPreviewSuccess(uid, finishedAt, expectedConsentAt) {
      const ref=connectionRef(uid);
      return db.runTransaction(async tx=>{const snapshot=await tx.get(ref);if(!snapshot.exists||snapshot.data().previewConsentAt!==expectedConsentAt)return false;tx.update(ref,{previewLastSuccessfulAt:finishedAt});return true;});
    },
    async disablePreview(uid, expectedConsentAt) {
      const ref=connectionRef(uid);
      await db.runTransaction(async tx=>{const snapshot=await tx.get(ref);if(snapshot.exists&&(expectedConsentAt===undefined||snapshot.data().previewConsentAt===expectedConsentAt))tx.update(ref,{previewConsentAt:FieldValue.delete(),previewConsentVersion:FieldValue.delete(),previewNotBefore:FieldValue.delete(),previewLastSuccessfulAt:FieldValue.delete()});});
    },
    async deleteConnection(uid) {
      await connectionRef(uid).delete();
      while (true) {
        const uploads = await db.collection(uploadCollection).where('uid', '==', uid).limit(450).get();
        if (uploads.empty) break;
        const batch = db.batch();
        uploads.docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
      }
    },
    async getUploadedActivityIds(uid, rideIds) {
      const mapped=new Set();
      // Direct hashed document paths only, never query other owners or expose raw records.
      for(let offset=0;offset<rideIds.length;offset+=200){
        const ids=rideIds.slice(offset,offset+200),refs=ids.map(id=>uploadRef(uid,id));
        const snapshots=await db.getAll(...refs),byPath=new Map(snapshots.map(s=>[s.ref.path,s]));
        for(const [i,id] of ids.entries()){
          const snap=byPath.get(refs[i].path);if(!snap?.exists)continue;
          const activityId=uploadPreviewActivityId(snap.data(),uid,id);if(activityId)mapped.add(activityId);
        }
      }
      return [...mapped];
    },
    async getUpload(uid, id) {
      const snapshot = await uploadRef(uid, id).get();
      return snapshot.exists ? snapshot.data().value : null;
    },
    async reserveUpload(uid, id, value) {
      return db.runTransaction(async transaction => {
        const ref = uploadRef(uid, id);
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) return { created: false, upload: snapshot.data().value };
        transaction.create(ref, { uid, rideId: id, value });
        return { created: true, upload: value };
      });
    },
    async saveUpload(uid, id, value) { await uploadRef(uid, id).set({ uid, rideId: id, value }); },
    async deleteUpload(uid, id) { await uploadRef(uid, id).delete(); },
  };
}

function configFromEnvironment() {
  const clientId = Netlify.env.get('STRAVA_CLIENT_ID') || '';
  const clientSecret = Netlify.env.get('STRAVA_CLIENT_SECRET') || '';
  const callbackUrl = Netlify.env.get('STRAVA_CALLBACK_URL') || '';
  const appOrigin = Netlify.env.get('APP_ORIGIN') || '';
  let callback, app;
  try { callback = new URL(callbackUrl); app = new URL(appOrigin); } catch { return { clientId, clientSecret }; }
  if (appOrigin !== app.origin || !['https:', 'http:'].includes(app.protocol) ||
      callback.origin !== app.origin || callback.protocol !== app.protocol ||
      callback.pathname !== '/api/strava/callback') return { clientId, clientSecret };
  if (app.protocol === 'http:' && app.hostname !== 'localhost' && app.hostname !== '127.0.0.1') {
    return { clientId, clientSecret };
  }
  return { clientId, clientSecret, callbackUrl: callback.toString(), appOrigin: app.origin,readPreviewEnabled:Netlify.env.get('STRAVA_READ_PREVIEW_ENABLED')==='true' };
}

export default async function handler(request) {
  try {
    const app = await getAdminApp();
    const db = getFirestore(app);
    const strava = createStravaHandler({
      verifyIdToken: (token, checkRevoked) => getAuth(app).verifyIdToken(token, checkRevoked),
      store: createStore(db), config: configFromEnvironment(),
    });
    try { return await strava(request); }
    catch { return Response.json({ error: 'Strava request could not be completed.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    }); }
  } catch {
    return Response.json({ error: 'Strava service is unavailable.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }
}

export const config = {
  path: '/api/strava/*',
  method: ['GET', 'POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 },
};

