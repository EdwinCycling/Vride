import {randomUUID} from 'node:crypto';
import {FieldPath} from 'firebase-admin/firestore';
import {ENV_VERSION,HASH,RIDE_ID,UID,originalEnvironmentPoints} from './model.mjs';
import {validateOrangeStatsAnnotation} from '../../../assets/orangestats-environment-import.mjs';

const LEASE=60000,DAY=86400000;
const validUid=uid=>typeof uid==='string'&&UID.test(uid);
const validId=id=>typeof id==='string'&&RIDE_ID.test(id);
const freshCounts=()=>({checked:0,outdoor:0,withGps:0,ready:0,partial:0,pending:0,unavailable:0,invalid:0});
const off=()=>({enabled:false,phase:'off',counts:freshCounts(),lastRunAt:null,nextRunAt:null});
const cleanCounts=c=>Object.fromEntries(Object.keys(freshCounts()).map(k=>[k,Number.isSafeInteger(c?.[k])&&c[k]>=0?c[k]:0]));
export function publicJob(j){return {enabled:j?.enabled===true,phase:j?.phase||'off',counts:cleanCounts(j?.counts),
 lastRunAt:j?.lastRunAt??null,nextRunAt:j?.nextRunAt??null,version:ENV_VERSION};}

/** All job and result documents are server-only. Clients can read through the
 * authenticated owner-scoped endpoint. A lease prevents overlapping workers. */
export function createEnvironmentStore(db,{clock=Date.now,uuid=randomUUID}={}){
 const jobs=db.collection('vrideEnvironmentJobs'),job=uid=>{if(!validUid(uid))throw Error('Invalid owner');return jobs.doc(uid);};
 const rides=uid=>job(uid).collection('rides'),result=(uid,id)=>{if(!validId(id))throw Error('Invalid ride');return rides(uid).doc(id);};
 const annotations=uid=>job(uid).collection('annotations'),annotation=(uid,id)=>{if(!validId(id))throw Error('Invalid ride');return annotations(uid).doc(id);};
 const archive=(uid,id)=>db.collection('users').doc(uid).collection('rideArchive').doc(id);
 const deleted=(uid,id)=>db.collection('users').doc(uid).collection('rideArchiveDeleted').doc(id);
 async function status(uid){const s=await job(uid).get();return publicJob(s.exists?s.data():off());}
 async function command(uid,action,usage){const ref=job(uid);return db.runTransaction(async tx=>{
  const snap=await tx.get(ref),old=snap.exists?snap.data():off(),now=clock();
  if(action==='enable'){
   if(usage!=='non-commercial')throw Error('Non-commercial use confirmation required');
   if(old.phase==='purging')throw Error('Deletion in progress');
   if(old.enabled)return publicJob(old);
   const next={enabled:true,phase:'queued',revision:(old.revision||0)+1,cursor:null,counts:freshCounts(),
    resetOnNext:false,lease:null,nextRunAt:now,lastRunAt:old.lastRunAt??null,usage:'non-commercial'};
   tx.set(ref,next);return publicJob(next);
  }
  if(action==='pause'){
   if(old.phase==='purging')throw Error('Deletion in progress');
   const next={...old,enabled:false,phase:'paused',revision:(old.revision||0)+1,lease:null,nextRunAt:null};
   tx.set(ref,next);return publicJob(next);
  }
  if(action==='refresh'){
   if(!old.enabled||old.phase==='purging')throw Error('Enable automatic updates first');
   if(old.lease?.until>now)return publicJob(old);
   const next={...old,phase:'queued',cursor:null,counts:freshCounts(),resetOnNext:false,lease:null,nextRunAt:now,revision:(old.revision||0)+1};
   tx.set(ref,next);return publicJob(next);
  }
  if(action==='erase'){
   const next={...old,enabled:false,phase:'purging',revision:(old.revision||0)+1,lease:null,nextRunAt:now,cursor:null,counts:freshCounts()};
   tx.set(ref,next);return publicJob(next);
  }
  throw Error('Unknown action');
 });}
 async function due(limit=4){const snap=await jobs.where('nextRunAt','<=',clock()).orderBy('nextRunAt').limit(limit).get();return snap.docs.map(d=>d.id).filter(validUid);}
 async function duePurges(limit=4){const snap=await jobs.where('phase','==','purging').limit(limit).get();const now=clock();return snap.docs.filter(d=>validUid(d.id)&&Number.isFinite(d.data().nextRunAt)&&d.data().nextRunAt<=now).map(d=>d.id);}
 async function claim(uid,{purgeOnly=false}={}){const ref=job(uid);return db.runTransaction(async tx=>{
  const s=await tx.get(ref);if(!s.exists)return null;const j=s.data(),now=clock();
  if((purgeOnly&&j.phase!=='purging')||!Number.isFinite(j.nextRunAt)||j.nextRunAt>now||(!j.enabled&&j.phase!=='purging')||j.lease?.until>now)return null;
  const lease={id:uuid(),until:now+LEASE},next={...j,lease,nextRunAt:lease.until,phase:j.phase==='purging'?'purging':'running',
   counts:j.resetOnNext?freshCounts():cleanCounts(j.counts),resetOnNext:false};
  tx.set(ref,next);return {...next,uid};
 });}
 const matches=(a,b)=>a?.lease?.id===b.lease.id&&a?.revision===b.revision;
 async function finish(lease,patch){const ref=job(lease.uid);await db.runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists||!matches(s.data(),lease))return;tx.update(ref,{...patch,lease:null,lastRunAt:clock()});});}
 async function scan(uid,cursor,limit=100){let q=db.collection('users').doc(uid).collection('rideArchive').orderBy(FieldPath.documentId()).limit(limit);
  if(cursor){if(typeof cursor!=='string'||!cursor||cursor.includes('/')||cursor==='.'||cursor==='..'||Buffer.byteLength(cursor)>1500)throw Error('Invalid cursor');q=q.startAfter(cursor);}return (await q.get()).docs.map(s=>({id:s.id,header:s.data()}));}
 async function getResult(uid,id){const s=await result(uid,id).get();return s.exists?s.data():null;}
 async function source(uid,id,header){const ref=archive(uid,id),m=await ref.collection('gpsManifests').doc('original').get();
  if(!m.exists)throw Object.assign(Error('Missing original manifest'),{invalidSource:true});const manifest=m.data();
  if(!Number.isInteger(manifest.chunkCount)||manifest.chunkCount<1||manifest.chunkCount>44)throw Object.assign(Error('Invalid original manifest'),{invalidSource:true});
  if(header.migrationId){const migration=await db.collection('users').doc(uid).collection('rideArchiveMigrations').doc(header.migrationId).get();if(!migration.exists)throw Object.assign(Error('Uncommitted original'),{invalidSource:true});}
  const refs=Array.from({length:manifest.chunkCount},(_,i)=>ref.collection('gpsChunks').doc(String(i)));
  const chunks=await db.getAll(...refs);return originalEnvironmentPoints(header,manifest,chunks.map(s=>s.exists?s.data():null));
 }
 async function save(lease,id,header,value){const r=result(lease.uid,id),a=archive(lease.uid,id),d=deleted(lease.uid,id),j=job(lease.uid);
  return db.runTransaction(async tx=>{const [js,hs,ds]=await Promise.all([tx.get(j),tx.get(a),tx.get(d)]);
   if(!js.exists||!matches(js.data(),lease)||!js.data().enabled||!hs.exists||ds.exists||hs.data().gpsHash!==header.gpsHash||
    (hs.data().gpsEraseGeneration??0)!==(header.gpsEraseGeneration??0))return false;
   tx.set(r,{...value,id,sourceGpsHash:header.gpsHash,sourceGpsGeneration:header.gpsEraseGeneration??0,
    calendarYear:header.calendarYear,startEpochMs:header.startEpochMs,version:ENV_VERSION,updatedAt:clock()});return true;
  });}
 async function reserve(units){const now=clock(),date=new Date(now).toISOString().slice(0,10),ref=db.collection('vrideEnvironmentBudget').doc(date);
  return db.runTransaction(async tx=>{const s=await tx.get(ref),used=s.exists?s.data().units||0:0;
   if(!Number.isSafeInteger(units)||units<1||used+units>8000)return false;
   tx.set(ref,{units:used+units,lastUsedAt:now});return true;});}
 async function purge(lease){const ref=job(lease.uid);
  return db.runTransaction(async tx=>{const [s,page,legacy]=await Promise.all([tx.get(ref),tx.get(rides(lease.uid).limit(50)),tx.get(annotations(lease.uid).limit(50))]);
   if(!s.exists||!matches(s.data(),lease)||s.data().phase!=='purging')return false;
   for(const d of [...page.docs,...legacy.docs])tx.delete(d.ref);
   tx.set(ref,page.size<50&&legacy.size<50?{...off(),revision:lease.revision+1}:{...s.data(),lease:null,nextRunAt:clock()});return true;});}
 async function list(uid,{cursor=null,limit=50}={}){if(!validUid(uid)||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid page');
  let q=rides(uid).orderBy('startEpochMs','desc').orderBy(FieldPath.documentId(),'desc').limit(limit);
  if(cursor){if(!Number.isSafeInteger(cursor.at)||!validId(cursor.id))throw Error('Invalid cursor');q=q.startAfter(cursor.at,cursor.id);}
  const page=await q.get(),values=page.docs.map(s=>s.data()),last=values.at(-1);
  return {rides:values,cursor:page.size===limit&&last?{at:last.startEpochMs,id:last.id}:null};}
 const currentLegacy=(s,h)=>s.exists&&s.data().sourcePayloadHash===h.payloadHash?s.data().raw:null;
 async function read(uid,id){const [s,a,d,l]=await Promise.all([result(uid,id).get(),archive(uid,id).get(),deleted(uid,id).get(),annotation(uid,id).get()]);
  if(!a.exists||d.exists)return null;const h=a.data(),legacy=currentLegacy(l,h),v=s.exists?s.data():null;
  const current=v&&v.sourceGpsHash===h.gpsHash&&v.sourceGpsGeneration===(h.gpsEraseGeneration??0)&&v.version===ENV_VERSION;
  return current?{...v,legacy}:legacy?{id,status:'legacy',legacy}:null;}
 async function lookup(uid,ids){if(!validUid(uid)||!Array.isArray(ids)||ids.length<1||ids.length>25||new Set(ids).size!==ids.length||!ids.every(validId))throw Error('Invalid rides');
  const refs=ids.flatMap(id=>[archive(uid,id),deleted(uid,id),result(uid,id),annotation(uid,id)]),snaps=await db.getAll(...refs);
  return ids.map((id,i)=>{const [a,d,r,l]=snaps.slice(i*4,i*4+4);if(!a.exists||d.exists)return {id,status:'unavailable'};
   const h=a.data(),legacy=currentLegacy(l,h),v=r.exists?r.data():null;if(!h.gpsHash)return {id,status:'no-gps',legacy};
   if(!v||v.version!==ENV_VERSION||v.sourceGpsHash!==h.gpsHash||v.sourceGpsGeneration!==(h.gpsEraseGeneration??0))return {id,status:'queued',legacy};
   return {id,status:v.weatherStatus,raw:v.raw,weatherSource:v.weatherSource,geoSource:v.geoSource,legacy};});
 }
 async function importLegacy(uid,input){
  if(!validUid(uid)||!Array.isArray(input)||input.length<1||input.length>25)throw Error('Invalid import');
  const rows=input.map(validateOrangeStatsAnnotation);if(rows.some(r=>!r)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid import');
  return db.runTransaction(async tx=>{
   const [j,...docs]=await Promise.all([tx.get(job(uid)),...rows.flatMap(r=>[tx.get(archive(uid,r.id)),tx.get(deleted(uid,r.id))])]);
   if(j.exists&&j.data().phase==='purging')throw Error('Erasure in progress');
   let imported=0;for(let i=0;i<rows.length;i++){const [a,d]=docs.slice(i*2,i*2+2);if(!a.exists||d.exists)continue;
    const h=a.data();if(h.rideType!=='outdoor'||!['strava-api','user-supplied-strava-bulk-export'].includes(h.source)||!HASH.test(h.payloadHash??''))continue;
    tx.set(annotation(uid,rows[i].id),{raw:rows[i].raw,source:'user-supplied-orangestats',sourcePayloadHash:h.payloadHash,updatedAt:clock()});imported++;
   }return {imported,skipped:rows.length-imported};
  });
 }
 return {status,command,due,duePurges,claim,finish,scan,getResult,source,save,reserve,purge,list,read,lookup,importLegacy};
}
