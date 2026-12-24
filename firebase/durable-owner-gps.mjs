import {projectOwnerRideGeometry} from '../assets/explore-owner-geometry.mjs';
export const GPS_SOURCE='user-supplied-original-gps';
const MAX_POINTS=80000,MAX_CHUNK=192*1024,MAX_BYTES=8*1024*1024,MAX_CHUNKS=44,STAGE=5;
const idOk=id=>typeof id==='string'&&/^strava-export-[1-9]\d{0,29}$/.test(id),hashOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const enc=new TextEncoder(),size=s=>enc.encode(s).length;
const fail=m=>{throw Error(m)};
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');}
const same=(a,b)=>a&&Object.keys(b).every(k=>a[k]===b[k]);
function generation(h){const g=h?.gpsEraseGeneration??0;if(!Number.isInteger(g)||g<0||g>2147483647)fail('Invalid GPS erase generation');return g;}
function validHeader(h,id){if(!h||!['user-supplied-strava-bulk-export','strava-api'].includes(h.source)||h.rideType!=='outdoor'||!hashOk(h.payloadHash)||id!=='strava-export-'+h.externalId)fail('Own durable outdoor archive ride required.');const a=JSON.parse(h.summaryJson),expected=h.source==='strava-api'?'strava-api':'strava-export';if(a.id!==id||a.rideType!=='outdoor'||a.source!==expected||!Number.isFinite(Date.parse(a.startedAt)))fail('Archive summary mismatch.');return a;}
export async function planDurableOwnerGps({decoded,owner,header,persistOwnGpsConfirmed=false}={}){
 const ride=decoded?.ride;if(persistOwnGpsConfirmed!==true||decoded?.sourceKind!==GPS_SOURCE||decoded?.persistence!=='none'||!ride||ride.ownerId!==owner||!owner||!idOk(ride.id)||!['gpx','tcx','fit'].includes(decoded.format)||ride.source!=='user-original-'+decoded.format||ride.rideType!=='outdoor'||ride.virtual===true)fail('Explicit own original GPS persistence confirmation required.');
 const a=validHeader(header,ride.id);if(!decoded.validation||!Number.isFinite(decoded.validation.startDifferenceSeconds)||decoded.validation.startDifferenceSeconds<0||decoded.validation.startDifferenceSeconds>120||!Number.isFinite(decoded.validation.durationDifferenceSeconds)||decoded.validation.durationDifferenceSeconds<0||decoded.validation.durationDifferenceSeconds>120)fail('Original file matching evidence required.');
 // Validate actual recorded points, only measured usable segments. No inferred
 // coordinates, no render-only antimeridian vertices, no source metadata.
 const p=projectOwnerRideGeometry(ride,{ownerId:owner,sourceKind:GPS_SOURCE,ownerDataConfirmed:true});if(p.status!=='available')fail('No usable recorded outdoor GPS.');const total=p.segments.reduce((n,s)=>n+s.length,0);if(total<2||total>MAX_POINTS)fail('GPS point limit.');
 const first=p.segments[0][0].recordedAt,last=p.segments.at(-1).at(-1).recordedAt,durations=[a.elapsedSeconds,a.movingSeconds,a.durationSeconds].filter(n=>Number.isFinite(n)&&n>0);
 if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||last<=first||Math.abs(first-Date.parse(a.startedAt))>120000||!durations.some(n=>Math.abs(n-(last-first)/1000)<=Math.max(10,Math.min(120,n*.05))))fail('Recorded GPS start/duration differs from durable archive. Partial route not saved automatically.');
 const chunks=[];let current=[],currentBytes=2,byteLength=0,previous=-Infinity;
 function flush(){if(!current.length)return;const value='['+current.join(',')+']';byteLength+=size(value);chunks.push({index:chunks.length,value,pointCount:current.length});current=[];currentBytes=2;}
 for(let i=0;i<p.segments.length;i++)for(const q of p.segments[i]){
  if(!Number.isFinite(q.lat)||Math.abs(q.lat)>85.0511287798066||!Number.isFinite(q.lon)||Math.abs(q.lon)>180||!Number.isSafeInteger(q.recordedAt)||q.recordedAt<=previous)fail('Invalid original GPS chronology.');
  previous=q.recordedAt;const row=JSON.stringify([i,q.lat,q.lon,q.recordedAt]),cost=size(row)+1;if(currentBytes+cost>MAX_CHUNK)flush();current.push(row);currentBytes+=cost;
 }flush();if(byteLength>MAX_BYTES||chunks.length>MAX_CHUNKS)fail('GPS payload limit');
 const hashes=await Promise.all(chunks.map(c=>digest(c.value))),gpsHash=await digest(header.payloadHash+'\n'+decoded.format+'\n'+hashes.join('\n'));
 return {id:ride.id,manifest:{schemaVersion:1,source:GPS_SOURCE,format:decoded.format,pointCount:total,segmentCount:p.segments.length,chunkCount:chunks.length,byteLength,basePayloadHash:header.payloadHash,baseGpsGeneration:generation(header),gpsHash,firstRecordedMs:first,lastRecordedMs:last},chunks:chunks.map((c,i)=>({...c,sha256:hashes[i]}))};
}
export function createDurableOwnerGpsArchive({db,sdk,owner,getOwner}={}){
 const {doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,limit,startAfter,runTransaction,serverTimestamp}=sdk;
 const assertOwner=()=>{if(!owner||typeof getOwner!=='function'||getOwner()!==owner)fail('Account changed; GPS operation stopped.');};
 const root=id=>doc(db,'users',owner,'rideArchive',id),tomb=id=>doc(db,'users',owner,'rideArchiveDeleted',id),manifest=id=>doc(db,'users',owner,'rideArchive',id,'gpsManifests','original'),chunk=(id,i)=>doc(db,'users',owner,'rideArchive',id,'gpsChunks',String(i));
 const migration=id=>doc(db,'users',owner,'rideArchiveMigrations',id);
 function baseCheck(current,deleted,h,id){assertOwner();if(deleted.exists()||!current.exists()||current.data().payloadHash!==h.payloadHash||generation(current.data())!==generation(h))fail('Archive ride changed/deleted.');const v=current.data();validHeader(v,id);return v;}
 function stateCheck(v,s,p){if(!s.exists()||!same(s.data(),p.manifest))fail('Different GPS already saved or pending. Nothing overwritten.');const m=s.data();if(m.state==='ready'){if(v.gpsPointCount!==m.pointCount||v.gpsHash!==m.gpsHash)fail('GPS activation state incomplete.');}else if(m.state!=='staging'||'gpsHash'in v||'gpsPointCount'in v)fail('GPS staging state invalid.');return m.state;}
 function chunksEqual(snaps,group){return snaps.every((s,i)=>s.exists()&&same(s.data(),group[i]));}
 async function attachOriginalGps(decoded,{persistOwnGpsConfirmed=false,onProgress=()=>{},signal}={}){
  assertOwner();if(signal?.aborted)fail('GPS operation cancelled.');const id=decoded?.ride?.id;if(!idOk(id))fail('Invalid archive ride ID');const snap=await getDocFromServer(root(id));assertOwner();if(!snap.exists())fail('Archive ride unavailable.');const h=snap.data();if(h.migrationId&&!(await getDocFromServer(migration(h.migrationId))).exists())fail('Archive ride not yet visible.');
  const p=await planDurableOwnerGps({decoded,owner,header:h,persistOwnGpsConfirmed});
  const guard=()=>{assertOwner();if(signal?.aborted)fail('GPS operation cancelled; staged points not published.');};
  guard();
  async function reconcile(group,{readyOnly=false}={}){guard();const [a,b,c]=await Promise.all([getDocFromServer(root(id)),getDocFromServer(tomb(id)),getDocFromServer(manifest(id))]);const state=stateCheck(baseCheck(a,b,h,id),c,p);if(readyOnly&&state!=='ready')fail('GPS remains staged.');const snaps=await Promise.all(group.map(x=>getDocFromServer(chunk(id,x.index))));guard();if(!chunksEqual(snaps,group))fail('GPS chunks incomplete.');return state;}
  try{await runTransaction(db,async tx=>{const [a,b,c]=await Promise.all([tx.get(root(id)),tx.get(tomb(id)),tx.get(manifest(id))]);const v=baseCheck(a,b,h,id);guard();if(v.migrationId&&!(await tx.get(migration(v.migrationId))).exists())fail('Archive migration not committed.');if(c.exists()){stateCheck(v,c,p);return;}if('gpsHash'in v||'gpsPointCount'in v)fail('GPS activation exists without manifest.');tx.set(manifest(id),{...p.manifest,state:'staging',createdAt:serverTimestamp()});});}catch(e){try{await reconcile([]);}catch{throw e;}}
  for(let offset=0;offset<p.chunks.length;offset+=STAGE){guard();const group=p.chunks.slice(offset,offset+STAGE);try{await runTransaction(db,async tx=>{const [a,b,c]=await Promise.all([tx.get(root(id)),tx.get(tomb(id)),tx.get(manifest(id))]);const state=stateCheck(baseCheck(a,b,h,id),c,p);const prior=await Promise.all(group.map(x=>tx.get(chunk(id,x.index))));guard();for(let i=0;i<group.length;i++){if(prior[i].exists()){if(!same(prior[i].data(),group[i]))fail('Different staged GPS chunk.');}else{if(state==='ready')fail('Activated GPS incomplete.');tx.set(chunk(id,group[i].index),group[i]);}}});}catch(e){try{await reconcile(group);}catch{throw e;}}onProgress({done:Math.min(offset+STAGE,p.chunks.length),total:p.chunks.length});}
  guard();let result;try{result=await runTransaction(db,async tx=>{const [a,b,c]=await Promise.all([tx.get(root(id)),tx.get(tomb(id)),tx.get(manifest(id))]);const state=stateCheck(baseCheck(a,b,h,id),c,p);const all=await Promise.all(p.chunks.map(x=>tx.get(chunk(id,x.index))));guard();if(!chunksEqual(all,p.chunks))fail('GPS incomplete; not activated.');if(state==='ready')return {alreadyAttached:true,points:p.manifest.pointCount};tx.update(root(id),{gpsPointCount:p.manifest.pointCount,gpsHash:p.manifest.gpsHash});tx.update(manifest(id),{state:'ready'});return {alreadyAttached:false,points:p.manifest.pointCount};});}catch(e){try{await reconcile(p.chunks,{readyOnly:true});result={alreadyAttached:true,points:p.manifest.pointCount};}catch{throw e;}}
  assertOwner();return result;
 }
 async function readOriginalGpsIdentity(id){
  assertOwner();if(!idOk(id))fail('Invalid archive ID');
  const snap=await getDocFromServer(root(id));assertOwner();if(!snap.exists())return null;
  const h=snap.data();if(!h.gpsHash)return null;validHeader(h,id);
  if(h.migrationId&&!(await getDocFromServer(migration(h.migrationId))).exists())return null;
  const ms=await getDocFromServer(manifest(id));assertOwner();if(!ms.exists())return null;
  const m=ms.data();if(m.state!=='ready'||m.source!==GPS_SOURCE||!['gpx','tcx','fit'].includes(m.format)||
   m.basePayloadHash!==h.payloadHash||m.baseGpsGeneration!==generation(h)||m.gpsHash!==h.gpsHash||
   !hashOk(h.gpsHash)||m.pointCount!==h.gpsPointCount||!Number.isInteger(m.pointCount)||m.pointCount<2||m.pointCount>MAX_POINTS)return null;
  return h.gpsHash;
 }
 async function readOriginalGps(id){assertOwner();if(!idOk(id))fail('Invalid archive ID');const hSnap=await getDocFromServer(root(id));assertOwner();if(!hSnap.exists())return null;const h=hSnap.data();if(!h.gpsHash)return null;const mSnap=await getDocFromServer(manifest(id));assertOwner();if(!mSnap.exists())fail('Missing GPS manifest');const m=mSnap.data();validHeader(h,id);if(m.state!=='ready'||m.source!==GPS_SOURCE||!['gpx','tcx','fit'].includes(m.format)||m.basePayloadHash!==h.payloadHash||m.baseGpsGeneration!==generation(h)||m.gpsHash!==h.gpsHash||m.pointCount!==h.gpsPointCount||!Number.isInteger(m.chunkCount)||m.chunkCount<1||m.chunkCount>MAX_CHUNKS||!Number.isInteger(m.pointCount)||m.pointCount<2||m.pointCount>MAX_POINTS)fail('GPS manifest integrity failed.');
  if(h.migrationId&&!(await getDocFromServer(migration(h.migrationId))).exists())return null;
  let points=0,bytes=0,prior=-Infinity,previousSegment=-1;const segments=[],hashes=[];for(let i=0;i<m.chunkCount;i++){const snap=await getDocFromServer(chunk(id,i));assertOwner();if(!snap.exists())fail('GPS chunk unavailable');const c=snap.data();if(c.index!==i||typeof c.value!=='string'||size(c.value)>MAX_CHUNK||await digest(c.value)!==c.sha256)fail('GPS chunk integrity failed');const rows=JSON.parse(c.value);if(!Array.isArray(rows)||rows.length!==c.pointCount)fail('GPS count mismatch');hashes.push(c.sha256);bytes+=size(c.value);for(const q of rows){if(!Array.isArray(q)||q.length!==4||!Number.isInteger(q[0])||q[0]<0||q[0]>previousSegment+1||q[0]<previousSegment||typeof q[1]!=='number'||!Number.isFinite(q[1])||Math.abs(q[1])>85.0511287798066||typeof q[2]!=='number'||!Number.isFinite(q[2])||Math.abs(q[2])>180||!Number.isSafeInteger(q[3])||q[3]<=prior||++points>MAX_POINTS)fail('GPS row integrity failed');if(q[0]>previousSegment)segments.push([]);segments.at(-1).push({lat:q[1],lon:q[2],recordedAt:q[3]});previousSegment=q[0];prior=q[3];}}
  if(points!==m.pointCount||bytes!==m.byteLength||bytes>MAX_BYTES||segments.length!==m.segmentCount||segments.some(x=>x.length<2)||segments[0][0].recordedAt!==m.firstRecordedMs||prior!==m.lastRecordedMs||await digest(h.payloadHash+'\n'+m.format+'\n'+hashes.join('\n'))!==m.gpsHash)fail('GPS manifest payload mismatch');
  // Re-read activation after chunks, so concurrent erasure/owner change cannot
  // return stale geometry into the current private map.
  const final=await getDocFromServer(root(id));assertOwner();if(!final.exists()||final.data().gpsHash!==h.gpsHash||generation(final.data())!==generation(h))return null;
  return {id,ownerId:owner,source:'user-original-'+m.format,rideType:'outdoor',sourceGpsHash:h.gpsHash,segments};
 }
 async function listYear(year,{pageSize=100,cursor=null}={}){assertOwner();if(!Number.isInteger(year)||year<1900||year>9999||!Number.isInteger(pageSize)||pageSize<1||pageSize>250||cursor&&(!Number.isFinite(cursor.startEpochMs)||!idOk(cursor.id)))fail('Invalid GPS archive page');const cols=[where('calendarYear','==',year),orderBy('startEpochMs','desc'),orderBy(documentId(),'desc'),limit(pageSize)];if(cursor)cols.push(startAfter(cursor.startEpochMs,cursor.id));const page=await getDocsFromServer(query(collection(db,'users',owner,'rideArchive'),...cols));assertOwner();const rows=[];for(const snap of page.docs){const h=snap.data();if(!h.gpsHash||!h.gpsPointCount)continue;if(h.migrationId&&!(await getDocFromServer(migration(h.migrationId))).exists())continue;assertOwner();rows.push({id:snap.id,startEpochMs:h.startEpochMs,calendarYear:h.calendarYear,gpsPointCount:h.gpsPointCount,sourceGpsHash:h.gpsHash});}const last=page.docs.at(-1);return {rides:rows,cursor:page.docs.length===pageSize&&last?{id:last.id,startEpochMs:last.data().startEpochMs}:null};}
 return Object.freeze({attachOriginalGps,readOriginalGps,readOriginalGpsIdentity,listYear});
}
