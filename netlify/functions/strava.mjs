import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { createHash, randomUUID } from 'node:crypto';
import { createStravaHandler, uploadPreviewActivityId } from './strava/core.mjs';
import { getRedirectUri } from './strava/oauthHelpers.mjs';
import { readOwnerVirtualMapEntry } from './strava/virtual-map-owner.mjs';
import { createEnrichmentStore } from './strava/enrichment.mjs';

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
const syncCollection = 'stravaSyncProgress';
const SYNC_CONSENT = 'strava-own-ride-sync-v1';
const ARCHIVE_ID = /^strava-export-[1-9]\d{0,29}$/;
const SYNC_KEY = /^(full|incremental|year-\d{4})$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;

export function createStore(db) {
  const userRef = uid => { if (!UID.test(uid)) throw new Error('Invalid owner.'); return db.collection('users').doc(uid); };
  const syncStateRef = uid => { if (!UID.test(uid)) throw new Error('Invalid owner.'); return db.collection(syncCollection).doc(uid); };
  const stateRef = id => db.collection(stateCollection).doc(id);
  const connectionRef = uid => db.collection(connectionCollection).doc(uid);
  const uploadRef = (uid, id) => db.collection(uploadCollection).doc(
    createHash('sha256').update(`${uid}\0${id}`).digest('hex'));
  return {
    ...createEnrichmentStore(db, userRef),
    async getNativeVirtualMapTcx(uid,id){return readOwnerVirtualMapEntry(userRef,uid,id);},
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
        return { code: value.callbackCode, scope: value.callbackScope || '', denied: Boolean(value.denied),previewOptIn:Boolean(value.previewOptIn),syncOptIn:Boolean(value.syncOptIn),mapOptIn:Boolean(value.mapOptIn),routesOptIn:Boolean(value.routesOptIn),expectedAthleteId:value.expectedAthleteId||null };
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
      await this.clearSyncState(uid);
      // Strava disconnected: the derived Strava enrichment of this owner is removed too.
      await this.clearEnrichment(uid);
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
    async getAllUploadedActivityIds(uid) {
      const result = await db.collection(uploadCollection).where('uid','==',uid).get();
      return result.docs.map(s=>uploadPreviewActivityId(s.data(),uid,s.data().rideId)).filter(Boolean);
    },
    async saveSyncHeaders(uid, entries, consentAt) {
      if(!Array.isArray(entries)||entries.length>50)throw Error('Sync batch too large.');
      userRef(uid);if(!entries.length)return {added:0,review:0,existing:0,deleted:0,years:[]};
      return db.runTransaction(async tx=>{
        // All reads first (Firestore transaction rule), all paths below this owner only.
        const user=userRef(uid);
        const refs=entries.map(([id])=>{if(!ARCHIVE_ID.test(id))throw Error('Invalid archive ID.');return user.collection('rideArchive').doc(id);});
        const deleted=entries.map(([id])=>user.collection('rideArchiveDeleted').doc(id));
        const [connection,...snapshots]=await tx.getAll(connectionRef(uid),...refs,...deleted);
        if(!connection.exists||connection.data().syncConsentAt!==consentAt||
          connection.data().syncConsentVersion!==SYNC_CONSENT)throw Error('Sync permission changed.');
        const docs=new Map(snapshots.map(s=>[s.ref.path,s]));
        let added=0,updated=0,review=0,existing=0,skippedDeleted=0;const years=new Set();
        for(let i=0;i<entries.length;i++){
          const [id,next]=entries[i];
          if(next.source!=='strava-api'||id!=='strava-export-'+next.externalId)throw Error('Invalid sync header.');
          // Intentionally deleted rides stay deleted; tombstones are never cleared.
          if(docs.get(deleted[i].path)?.exists){skippedDeleted++;continue;}
          const prior=docs.get(refs[i].path);
          if(prior?.exists){
            // Strava-sourced rides are reconciled in place when Strava changed them.
            // Own exports and original vRide rides are never overwritten; changes go to review.
            existing++;
            const old=prior.data();let oldRide=null;
            try{oldRide=JSON.parse(old.summaryJson);}catch{}
            const newRide=JSON.parse(next.summaryJson);
            const changed=old.source==='strava-api'?old.payloadHash!==next.payloadHash:!oldRide||
              ['distanceMeters','movingSeconds','elapsedSeconds','ascentMeters'].some(k=>
                Number.isFinite(oldRide[k])&&Number.isFinite(newRide[k])&&Math.abs(oldRide[k]-newRide[k])>1) ||
              Math.abs(Date.parse(oldRide.startedAt)-Date.parse(newRide.startedAt))>1000;
            if(changed&&old.source==='strava-api'&&oldRide&&old.externalId===next.externalId){
              // Keep enrichment fields added later; Strava summary fields take the new values.
              const merged={...oldRide,...newRide};
              tx.update(refs[i],{rideType:next.rideType,calendarYear:next.calendarYear,startEpochMs:next.startEpochMs,
                summaryJson:JSON.stringify(merged),payloadHash:next.payloadHash,updatedAt:FieldValue.serverTimestamp()});
              tx.delete(user.collection('stravaSyncReviews').doc(id));
              updated++;existing--;years.add(next.calendarYear);if(Number.isInteger(old.calendarYear))years.add(old.calendarYear);
            }else if(changed){
              tx.set(user.collection('stravaSyncReviews').doc(id),
                {existingHash:old.payloadHash||null,observedHash:next.payloadHash,updatedAt:FieldValue.serverTimestamp()});review++;
            }
            continue;
          }
          // createdAt is the import date. Header shape matches the owner archive schema.
          tx.create(refs[i],{schemaVersion:next.schemaVersion,source:'strava-api',externalId:next.externalId,
            rideType:next.rideType,calendarYear:next.calendarYear,startEpochMs:next.startEpochMs,summaryJson:next.summaryJson,
            sampleCount:0,chunkCount:0,payloadHash:next.payloadHash,migrationId:'',createdAt:FieldValue.serverTimestamp()});
          added++;years.add(next.calendarYear);
        }
        return {added,updated,review,existing,deleted:skippedDeleted,years:[...years]};
      });
    },
    async getSyncState(uid,athleteId,consentAt) {
      const ref=syncStateRef(uid);
      return db.runTransaction(async tx=>{
        const snap=await tx.get(ref),s=snap.exists?snap.data():null;
        if(s&&String(s.athleteId)===String(athleteId)&&s.consentAt===consentAt)return {retryAt:0,firstYear:null,latestStartMs:null,completedYears:[],lastCompletedAt:null,...s};
        // Another Strava account or a new consent starts a fresh scan state.
        const initial={athleteId:String(athleteId),consentAt,retryAt:Math.max(0,s?.retryAt||0),firstYear:null,latestStartMs:null,completedYears:[],lastCompletedAt:null};
        tx.set(ref,initial);return initial;
      });
    },
    async getSyncCheckpoint(uid,key,initial) {
      if(!SYNC_KEY.test(key))throw Error('Invalid sync key.');
      const ref=syncStateRef(uid).collection('checkpoints').doc(key);
      return db.runTransaction(async tx=>{
        const snap=await tx.get(ref),c=snap.exists?snap.data():null;
        if(c&&String(c.athleteId)===String(initial.athleteId)&&c.consentAt===initial.consentAt)return {...c,key};
        const value={athleteId:String(initial.athleteId),consentAt:initial.consentAt,page:initial.page,before:initial.before,after:initial.after??null};
        tx.set(ref,value);return {...value,key};
      });
    },
    async setSyncCheckpointOffset(uid,checkpoint,offset,offsetId) {
      if(!SYNC_KEY.test(checkpoint?.key)||!Number.isSafeInteger(offset)||offset<1||!/^[1-9]\d{0,29}$/.test(String(offsetId)))throw Error('Invalid sync offset.');
      const cref=syncStateRef(uid).collection('checkpoints').doc(checkpoint.key);
      await db.runTransaction(async tx=>{
        const c=await tx.get(cref),old=c.exists?c.data():null;
        // Only the same page of the same scan may record intra-page progress.
        if(!old||old.consentAt!==checkpoint.consentAt||old.before!==checkpoint.before||old.page!==checkpoint.page)return;
        tx.update(cref,{offset,offsetId:String(offsetId)});
      });
    },
    async getArchiveCounts(uid) {
      // Aggregation queries: exact counts without reading ride documents.
      const rides=userRef(uid).collection('rideArchive');
      const [total,strava]=await Promise.all([rides.count().get(),rides.where('source','==','strava-api').count().get()]);
      return {total:total.data().count,strava:strava.data().count};
    },
    async getSyncSummary(uid) {
      const s=await syncStateRef(uid).get();
      if(!s.exists)return null;const v=s.data();
      return {firstYear:Number.isInteger(v.firstYear)?v.firstYear:null,lastCompletedAt:v.lastCompletedAt||null,
        completedYears:Array.isArray(v.completedYears)?v.completedYears.filter(Number.isInteger):[],retryAt:v.retryAt||0};
    },
    async getSyncReviews(uid) {
      const s=await userRef(uid).collection('stravaSyncReviews').limit(100).get();
      return s.docs.map(d=>({id:d.id})).filter(d=>ARCHIVE_ID.test(d.id));
    },
    async deferSync(uid,retryAt) {
      const ref=syncStateRef(uid);
      await db.runTransaction(async tx=>{
        const s=await tx.get(ref);
        tx.set(ref,{retryAt:Math.max(s.exists?s.data().retryAt||0:0,retryAt)},{merge:true});
      });
    },
    async advanceSync(uid,checkpoint,{done,firstYear,latestStartMs,mode,year,at}) {
      const ref=syncStateRef(uid),cref=ref.collection('checkpoints').doc(checkpoint.key);
      await db.runTransaction(async tx=>{
        const [s,c]=await tx.getAll(ref,cref),state=s.exists?s.data():{},old=c.exists?c.data():null;
        // A concurrent request already advanced this page: do not move twice.
        if(!old||old.consentAt!==checkpoint.consentAt||old.before!==checkpoint.before||old.page!==checkpoint.page)return;
        if(done)tx.delete(cref);else tx.update(cref,{page:checkpoint.page+1,offset:FieldValue.delete(),offsetId:FieldValue.delete()});
        const years=[state.firstYear,firstYear].filter(Number.isInteger);
        const update={retryAt:0,firstYear:years.length?Math.min(...years):null};
        if(Number.isSafeInteger(latestStartMs))update.latestStartMs=Math.max(state.latestStartMs||0,latestStartMs);
        if(done&&mode==='year'&&Number.isInteger(year))update.completedYears=[...new Set([...(state.completedYears||[]),year])].sort((x,y)=>x-y);
        if(done&&mode!=='year')update.lastCompletedAt=at;
        tx.set(ref,update,{merge:true});
      });
    },
    async disableSync(uid) {
      const ref=connectionRef(uid);
      await db.runTransaction(async tx=>{
        const snapshot=await tx.get(ref);
        if(snapshot.exists)tx.update(ref,{syncConsentAt:FieldValue.delete(),syncConsentVersion:FieldValue.delete(),
          mapConsentAt:FieldValue.delete(),mapConsentVersion:FieldValue.delete(),detailConsentAt:FieldValue.delete(),detailConsentVersion:FieldValue.delete()});
      });
    },
    async setMapConsent(uid,enabled,version,at,syncVersion) {
      const ref=connectionRef(uid);
      return db.runTransaction(async tx=>{
        const snapshot=await tx.get(ref);if(!snapshot.exists)return false;
        const c=snapshot.data();
        if(enabled&&(!c.athlete?.id||c.syncConsentVersion!==syncVersion||
          !String(c.scope||'').split(/[ ,]+/).includes('activity:read_all')))return false;
        tx.update(ref,enabled?{mapConsentAt:at,mapConsentVersion:version}:
          {mapConsentAt:FieldValue.delete(),mapConsentVersion:FieldValue.delete()});
        return true;
      });
    },
    async setDetailConsent(uid,enabled,version,at,syncVersion) {
      const ref=connectionRef(uid);
      return db.runTransaction(async tx=>{
        const snapshot=await tx.get(ref);if(!snapshot.exists)return false;
        const c=snapshot.data();
        if(enabled&&(!c.athlete?.id||c.syncConsentVersion!==syncVersion||
          !String(c.scope||'').split(/[ ,]+/).includes('activity:read_all')))return false;
        tx.update(ref,enabled?{detailConsentAt:at,detailConsentVersion:version}:
          {detailConsentAt:FieldValue.delete(),detailConsentVersion:FieldValue.delete()});
        return true;
      });
    },
    async clearSyncState(uid) {
      // Scan bookkeeping only; synced rides in the owner's archive are kept.
      const ref=syncStateRef(uid);
      while(true){const page=await ref.collection('checkpoints').limit(450).get();if(page.empty)break;const batch=db.batch();page.docs.forEach(d=>batch.delete(d.ref));await batch.commit();}
      await ref.delete();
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
  const appOrigin = Netlify.env.get('APP_ORIGIN') || (Netlify.env.get('APP_URL') || '').replace(/\/$/,'');
  let callbackUrl = Netlify.env.get('STRAVA_CALLBACK_URL') || '';
  if(!callbackUrl&&appOrigin)try{callbackUrl=getRedirectUri(appOrigin);}catch{return { clientId, clientSecret };}
  let callback, app;
  try { callback = new URL(callbackUrl); app = new URL(appOrigin); } catch { return { clientId, clientSecret }; }
  if (appOrigin !== app.origin || !['https:', 'http:'].includes(app.protocol) ||
      callback.origin !== app.origin || callback.protocol !== app.protocol ||
      !['/api/strava/callback','/auth/callback','/auth/callback/'].includes(callback.pathname)) return { clientId, clientSecret };
  if (app.protocol === 'http:' && app.hostname !== 'localhost' && app.hostname !== '127.0.0.1') {
    return { clientId, clientSecret };
  }
  return { clientId, clientSecret, callbackUrl: callback.toString(), appOrigin: app.origin,readPreviewEnabled:Netlify.env.get('STRAVA_READ_PREVIEW_ENABLED')==='true',backgroundEnrichmentPaused:true };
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
    catch (error) { if(error?.code===8||error?.code==='resource-exhausted'||/RESOURCE_EXHAUSTED|Quota exceeded/i.test(String(error?.message||'')))return Response.json({error:'Database quota exceeded. Retry after the daily reset.',errorCode:'firestore-quota'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}}); return Response.json({ error: 'Strava request could not be completed.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    }); }
  } catch {
    return Response.json({ error: 'Strava service is unavailable.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }
}

export const config = {
  path: ['/api/strava/*','/api/auth/*','/auth/callback','/auth/callback/'],
  method: ['GET', 'POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 30 },
};

