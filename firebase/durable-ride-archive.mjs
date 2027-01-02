import {toStoredStravaActivity} from '../assets/strava-export-import.mjs';
import {addOriginalDetailToRide} from '../assets/strava-original-detail-store.mjs';
export const ARCHIVE_SOURCE='user-supplied-strava-bulk-export',DETAIL_SOURCE='user-supplied-strava-original-file';
const MAX_SUMMARY=64*1024,MAX_CHUNK=192*1024,MAX_DETAILS=8*1024*1024,MAX_SAMPLES=80000,BATCH=15,STAGE_BATCH=5,MAX_INITIAL_ATOMIC_BYTES=3*1024*1024;
const enc=new TextEncoder(), size=s=>enc.encode(s).length;
const fail=m=>{throw Error(m)};
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
const channels={distanceMeters:[0,1e7],power:[0,5000],speed:[0,216],cadence:[0,300],heartRate:[1,300],elevation:[-1000,10000]};
const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const validId=id=>typeof id==='string'&&/^strava-export-[1-9]\d{0,29}$/.test(id);
async function digest(s){const bytes=await crypto.subtle.digest('SHA-256',enc.encode(s));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');}
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const stable=x=>JSON.stringify(canonical(x));
function safeScalar(v){if(v!==null&&typeof v!=='number'&&typeof v!=='string'&&typeof v!=='boolean')fail('Unexpected private data in normalized field.');if(typeof v==='number'&&!Number.isFinite(v))fail('Invalid numeric field.');if(typeof v==='string'&&v.length>4096)fail('Normalized text exceeds limit.');return v;}
function safeMap(o){for(const [k,v] of Object.entries(o)){if(v&&typeof v==='object'&&!Array.isArray(v))safeMap(v);else if(Array.isArray(v)){if(v.length>100)fail('Unexpected array in summary.');v.forEach(safeScalar);}else safeScalar(v);}return o;}
function encodeRecordedSamples(samples){
 const chunks=[];let current=[],currentBytes=2,total=0,prior=-Infinity,previousSegment=-1,first=Date.parse(samples[0]?.recordedAt);
 for(const row of samples){
  const t=Date.parse(row?.recordedAt),elapsed=row?.elapsed,segment=row?.segment;
  if(!iso.test(row?.recordedAt)||!Number.isFinite(t)||t<=prior||!Number.isFinite(elapsed)||elapsed<0||Math.abs(elapsed-(t-first)/1000)>.001||!Number.isSafeInteger(segment)||segment<0||segment<previousSegment)fail('Invalid original recorded timestamp; no archive write.');
  prior=t;previousSegment=segment;const sample={recordedAt:new Date(t).toISOString(),elapsed,segment};
  for(const [k,[min,max]] of Object.entries(channels)){const v=row[k];if(v!=null&&(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max))fail('Invalid original recorded metric; no archive write.');sample[k]=v??null;}
  const json=stable(sample),bytes=size(json)+1;
  if(currentBytes+bytes>MAX_CHUNK){const value='['+current.join(',')+']';chunks.push({index:chunks.length,value,sampleCount:current.length});total+=size(value);current=[];currentBytes=2;}
  current.push(json);currentBytes+=bytes;
 }
 if(current.length){const value='['+current.join(',')+']';chunks.push({index:chunks.length,value,sampleCount:current.length});total+=size(value);}
 if(total>MAX_DETAILS||chunks.length>44||samples.length>MAX_SAMPLES)fail('Original recorded details exceed safe atomic limit; legacy unchanged.');
 return chunks;
}
export async function planDurableRide(activity,{ownDataConfirmed=false,migrationId=''}={}){
 if(!ownDataConfirmed||activity?.source!=='strava-export'||activity.stravaExport?.sourceKind!==ARCHIVE_SOURCE||!validId(activity.id)||activity.id!==`strava-export-${activity.stravaActivityId}`||typeof activity.stravaActivityId!=='string'||!Array.isArray(activity.samples))fail('Only explicitly confirmed own archive exports can be saved.');
 if(migrationId!==''&&!/^[a-f0-9]{64}$/.test(migrationId))fail('Invalid migration ID.');
 const started=Date.parse(activity.startedAt);if(!iso.test(activity.startedAt)||!Number.isFinite(started))fail('Missing valid export start.');
 const zone=activity.stravaExport.calendarTimezone;if(typeof zone!=='string'||zone.length>100)fail('Missing calendar timezone.');
 const calendarYear=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:zone}).format(new Date(started)));if(calendarYear<1900||calendarYear>9999)fail('Invalid calendar year.');
 const hasDetails=activity.samples.length>0;
 if(activity.samples.length>MAX_SAMPLES)fail('Recorded detail exceeds supported point limit; legacy unchanged.');
 const summary=toStoredStravaActivity({...activity,samples:[],stravaExport:{...activity.stravaExport,detailsAvailable:false,summaryOnly:true}});
 if(hasDetails){
  const d=activity.stravaOriginalDetails;if(!d||d.sourceKind!==DETAIL_SOURCE||!['gpx','tcx','fit'].includes(d.format)||d.geometryRetained!==false||d.summaryPreserved!==true||d.sampleCount!==activity.samples.length||activity.samples.length<2)fail('Unverified original file details; no archive write.');
  summary.stravaExport.detailsAvailable=true;summary.stravaExport.summaryOnly=false;
  summary.stravaOriginalDetails=pick(d,['format','sourceKind','recordedStart','recordedEnd','fileStart','sampleClock','sampleCount','recordedDurationSeconds','fileDistanceMeters','distanceBasis','gpxDistanceDerived','geometryRetained','summaryPreserved']);
  summary.stravaOriginalDetails.coverage=Object.fromEntries(Object.keys(channels).map(k=>[k,activity.samples.filter(s=>s[k]!=null).length]));
  summary.stravaOriginalDetails.validation=pick(d.validation,['startDifferenceSeconds','durationDifferenceSeconds','distanceDifferenceMeters']);
 }else if(activity.stravaOriginalDetails||activity.stravaExport.detailsAvailable===true||activity.stravaExport.summaryOnly!==true)fail('Incomplete original detail; legacy unchanged.');
 delete summary.samples;
 for(const [k,v] of Object.entries(summary)){
  if(['summaryMetrics','stravaExport','stravaOriginalDetails'].includes(k))continue;
  if(['id','source','stravaActivityId','rideType','startedAt','endedAt','routeName'].includes(k)){if(v!==null&&typeof v!=='string')fail('Invalid export field.');}
  else if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)))fail('Invalid export metric.');
 }
 if(!(summary.distanceMeters>=0)||!(summary.durationSeconds>0))fail('Missing valid export metrics.');
 for(const v of Object.values(summary.summaryMetrics))if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)))fail('Invalid export metric.');
 for(const [k,v] of Object.entries(summary.stravaExport))if(!['units','effectiveUnits'].includes(k))safeScalar(v);
 for(const [k,v] of Object.entries(summary.stravaExport.units)){if(k==='distance'&&v&&typeof v==='object'&&!Array.isArray(v)){if(Object.keys(v).some(k=>!['single','display','detail'].includes(k)))fail('Unexpected distance-unit provenance.');Object.values(v).forEach(safeScalar);}else safeScalar(v);}
 for(const v of Object.values(summary.stravaExport.effectiveUnits))v.forEach(safeScalar);
 if(summary.stravaOriginalDetails){for(const [k,v] of Object.entries(summary.stravaOriginalDetails))if(!['coverage','validation'].includes(k))safeScalar(v);Object.values(summary.stravaOriginalDetails.coverage).forEach(safeScalar);Object.values(summary.stravaOriginalDetails.validation).forEach(safeScalar);}
 safeMap(summary);
 const summaryJson=stable(summary);if(size(summaryJson)>MAX_SUMMARY)fail('Summary exceeds archive size limit.');
 const chunks=encodeRecordedSamples(activity.samples);
 const chunkHashes=await Promise.all(chunks.map(c=>digest(c.value))),payloadHash=await digest(summaryJson+'\n'+chunkHashes.join('\n'));
 return {id:activity.id,header:{schemaVersion:1,source:ARCHIVE_SOURCE,externalId:activity.stravaActivityId,rideType:activity.rideType,calendarYear,startEpochMs:started,summaryJson,sampleCount:activity.samples.length,chunkCount:chunks.length,payloadHash,migrationId},chunks:chunks.map((c,i)=>({...c,sha256:chunkHashes[i]}))};
}
export async function planOriginalDetailAttachment(activity){
 if(activity?.source!=='strava-api'){
  const prepared=await planDurableRide(activity,{ownDataConfirmed:true});
  return {...prepared,detail:JSON.parse(prepared.header.summaryJson).stravaOriginalDetails};
 }
 const d=activity.stravaOriginalDetails;
 if(!validId(activity.id)||activity.id!==`strava-export-${activity.stravaActivityId}`||typeof activity.stravaActivityId!=='string'||
    !Array.isArray(activity.samples)||activity.samples.length<2||!d||d.sourceKind!==DETAIL_SOURCE||
    !['gpx','tcx','fit'].includes(d.format)||d.geometryRetained!==false||d.summaryPreserved!==true||d.sampleCount!==activity.samples.length)
  fail('Unverified original file details; no archive write.');
 const chunks=encodeRecordedSamples(activity.samples);
 const detail=pick(d,['format','sourceKind','recordedStart','recordedEnd','fileStart','sampleClock','sampleCount','recordedDurationSeconds','fileDistanceMeters','distanceBasis','gpxDistanceDerived','geometryRetained','summaryPreserved']);
 detail.coverage=Object.fromEntries(Object.keys(channels).map(k=>[k,activity.samples.filter(s=>s[k]!=null).length]));
 detail.validation=pick(d.validation,['startDifferenceSeconds','durationDifferenceSeconds','distanceDifferenceMeters']);
 safeMap(detail);
 return {chunks:await Promise.all(chunks.map(async c=>({...c,sha256:await digest(c.value)}))),header:{sampleCount:activity.samples.length,chunkCount:chunks.length},detail};
}
export function createDurableRideArchive({db,sdk,owner,getOwner}){
 const {doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,limit,startAfter,runTransaction,serverTimestamp}=sdk;
 const assertOwner=()=>{if(typeof owner!=='string'||!owner||owner.includes('/')||getOwner()!==owner)fail('Account changed; no further archive write.');};
 const refs=id=>{assertOwner();if(!validId(id))fail('Invalid archive ID.');return doc(db,'users',owner,'rideArchive',id);};
 const migrationRef=id=>{assertOwner();if(!/^[a-f0-9]{64}$/.test(id))fail('Invalid migration ID.');return doc(db,'users',owner,'rideArchiveMigrations',id);};
 const chunkRef=(id,index)=>doc(db,'users',owner,'rideArchive',id,'rideArchiveChunks',String(index));
 const markerRef=id=>{refs(id);return doc(db,'users',owner,'rideArchiveDeleted',id);};
 const manifestRef=id=>doc(db,'users',owner,'rideArchive',id,'detailManifests','original');
 const detailChunkRef=(id,index)=>doc(db,'users',owner,'rideArchive',id,'rideArchiveDetailChunks',String(index));
 function conflict(existing,expected){return Object.keys(expected).filter(k=>k!=='migrationId').some(k=>existing[k]!==expected[k]);}
 async function savePlans(plans,{skipConflicts=false}={}){
  assertOwner();if(plans.length>BATCH)fail('Archive batch exceeds safe limit.');if(plans.some(p=>p.chunks.reduce((n,c)=>n+size(c.value),0)>MAX_INITIAL_ATOMIC_BYTES))fail('Large original details require saving the summary then attaching separately. Legacy history remains unchanged.');
  const result=await runTransaction(db,async tx=>{
   assertOwner();const [snapshots,tombstones]=await Promise.all([Promise.all(plans.map(p=>tx.get(refs(p.id)))),Promise.all(plans.map(p=>tx.get(markerRef(p.id))))]);assertOwner();
   const deleted=plans.filter((p,i)=>tombstones[i].exists()).map(p=>p.id);if(deleted.length&&!skipConflicts)fail('This archive ride was intentionally deleted; it will not be reimported.');
   const existing=snapshots.map((s,i)=>s.exists()?({plan:plans[i],data:s.data()}):null);
   const conflicts=[];
   for(const e of existing)if(e&&conflict(e.data,e.plan.header)){if(!skipConflicts)fail('Existing archive ID differs; review required. Nothing overwritten.');conflicts.push(e.plan.id);}
   const priorIds=[...new Set(existing.filter(e=>e&&e.data.migrationId&&e.data.migrationId!==e.plan.header.migrationId).map(e=>e.data.migrationId))];
   const markers=await Promise.all(priorIds.map(id=>tx.get(migrationRef(id))));assertOwner();
   for(let i=0;i<markers.length;i++)if(!markers[i].exists()){const pending=existing.filter(e=>e?.data.migrationId===priorIds[i]);if(!skipConflicts)fail('Existing archive ID belongs to another pending migration; resume its exact legacy snapshot or review. Nothing overwritten.');for(const e of pending)if(!conflicts.includes(e.plan.id))conflicts.push(e.plan.id);}
   // A previous duplicate is not proof of intact detail storage. Verify all
   // expected chunks before allowing a strict migration cutover.
   for(const e of existing)if(e&&!conflicts.includes(e.plan.id)&&e.plan.chunks.length){const previousChunks=await Promise.all(e.plan.chunks.map(c=>tx.get(chunkRef(e.plan.id,c.index))));assertOwner();const intact=previousChunks.every((snap,i)=>snap.exists()&&Object.keys(e.plan.chunks[i]).every(k=>snap.data()[k]===e.plan.chunks[i][k]));if(!intact){if(!skipConflicts)fail('Existing archive detail incomplete or corrupt. Legacy retained.');conflicts.push(e.plan.id);}}
   let added=0;
   for(let i=0;i<plans.length;i++){if(snapshots[i].exists()||tombstones[i].exists())continue;const p=plans[i];tx.set(refs(p.id),{...p.header,createdAt:serverTimestamp()});for(const c of p.chunks)tx.set(chunkRef(p.id,c.index),c);added++;}
   assertOwner();return {added,duplicates:plans.length-added-conflicts.length-deleted.length,conflicts,deleted};
  });assertOwner();return result;
 }
 async function saveRide(activity,{ownDataConfirmed=false}={}){assertOwner();const plan=await planDurableRide(activity,{ownDataConfirmed});return savePlans([plan]);}
 // Direct database import from normalized owner-approved activity objects. No file,
 // CSV, API cache or legacy storage is required. Validate the entire input before
 // first write; bounded transactions are idempotent and can resume after failure.
 async function saveRides(activities,{ownDataConfirmed=false,onProgress=()=>{}}={}){
  assertOwner();if(!ownDataConfirmed||!Array.isArray(activities))fail('Explicit own activity objects required.');
  const plans=[],seen=new Map();let duplicates=0;
  for(const a of activities){const p=await planDurableRide(a,{ownDataConfirmed:true});const old=seen.get(p.id);if(old){if(old.header.payloadHash!==p.header.payloadHash)fail('Conflicting IDs in supplied archive. No writes made.');duplicates++;continue;}seen.set(p.id,p);plans.push(p);}
  let added=0,done=0,group=[],conflicts=[],deleted=[];
  const flush=async()=>{if(!group.length)return;assertOwner();const r=await savePlans(group,{skipConflicts:true});added+=r.added;duplicates+=r.duplicates;conflicts.push(...r.conflicts);deleted.push(...r.deleted);done+=group.length;group=[];onProgress({done,total:plans.length,added,duplicates,conflicts:conflicts.length});};
  for(const p of plans){if(p.chunks.length){await flush();group=[p];await flush();}else{group.push(p);if(group.length===BATCH)await flush();}}await flush();return {added,duplicates,conflicts,deleted,processed:activities.length};
 }
 const visible=async(data,cache)=>{if(!data.migrationId)return true;if(!cache.has(data.migrationId))cache.set(data.migrationId,(await getDocFromServer(migrationRef(data.migrationId))).exists());assertOwner();return cache.get(data.migrationId);};
 async function listYear(year,{pageSize=100,cursor=null}={}){
  assertOwner();if(!Number.isInteger(year)||year<1900||year>9999||!Number.isInteger(pageSize)||pageSize<1||pageSize>250)fail('Invalid archive page request.');
  if(cursor&&(!Number.isFinite(cursor.startEpochMs)||!validId(cursor.id)))fail('Invalid pagination cursor.');
  const rows=[],cache=new Map();let next=cursor,exhausted=false;
  while(rows.length<pageSize&&!exhausted){
   assertOwner();const parts=[where('calendarYear','==',year),orderBy('startEpochMs','desc'),orderBy(documentId(),'desc'),limit(pageSize)];
   if(next)parts.push(startAfter(next.startEpochMs,next.id));
   const page=await getDocsFromServer(query(collection(db,'users',owner,'rideArchive'),...parts));assertOwner();exhausted=page.docs.length<pageSize;
   for(let i=0;i<page.docs.length;i++){const snap=page.docs[i],v=snap.data();next={startEpochMs:v.startEpochMs,id:snap.id};if(await visible(v,cache)){rows.push({...JSON.parse(v.summaryJson),samples:[],archiveDetailCount:v.attachedSampleCount||v.sampleCount});if(rows.length===pageSize){exhausted=exhausted&&i===page.docs.length-1;break;}}}
  }
  return {rides:rows,cursor:exhausted?null:next};
 }
 async function latestRide(){
  const cache=new Map();let cursor=null;
  for(let pageNumber=0;pageNumber<2;pageNumber++){
   assertOwner();const parts=[orderBy('startEpochMs','desc'),orderBy(documentId(),'desc'),limit(10)];
   if(cursor)parts.push(startAfter(cursor.startEpochMs,cursor.id));
   const page=await getDocsFromServer(query(collection(db,'users',owner,'rideArchive'),...parts));assertOwner();
   for(const snap of page.docs){const value=snap.data();cursor={startEpochMs:value.startEpochMs,id:snap.id};
    if(await visible(value,cache))return {...JSON.parse(value.summaryJson),samples:[],archiveDetailCount:value.attachedSampleCount||value.sampleCount,archiveStored:true};
   }
   if(page.docs.length<10)return null;
  }
  throw Object.assign(Error('Latest archive ride could not be determined within the read limit.'),{code:'archive-latest-partial'});
 }
 async function readChunks(refFor,count){
  if(!Number.isInteger(count)||count<0||count>44)fail('Archive chunk count invalid.');
  const chunks=await Promise.all(Array.from({length:count},(_,i)=>getDocFromServer(refFor(i))));assertOwner();const values=[],hashes=[];
  for(let i=0;i<chunks.length;i++){const chunk=chunks[i];if(!chunk.exists())fail('Archive details incomplete. No synthetic data returned.');const c=chunk.data(),hash=await digest(c.value);if(hash!==c.sha256||c.index!==i)fail('Archive details integrity check failed.');hashes.push(hash);const parsed=JSON.parse(c.value);if(!Array.isArray(parsed)||parsed.length!==c.sampleCount)fail('Archive details count mismatch.');values.push(...parsed);}
  return {values,hashes};
 }
 async function readRide(id){
  const snap=await getDocFromServer(refs(id));assertOwner();if(!snap.exists()||!(await visible(snap.data(),new Map())))return null;
  const h=snap.data(),initial=await readChunks(i=>chunkRef(id,i),h.chunkCount);
  if(initial.values.length!==h.sampleCount||await digest(h.summaryJson+'\n'+initial.hashes.join('\n'))!==h.payloadHash)fail('Archive payload integrity failed.');
  const base=JSON.parse(h.summaryJson);
  if(h.attachedSampleCount){
   if(h.sampleCount!==0||h.chunkCount!==0)fail('Archive attachment state invalid.');
   const docSnap=await getDocFromServer(manifestRef(id));assertOwner();if(!docSnap.exists())fail('Archive attachment manifest incomplete.');
   const m=docSnap.data(),details=await readChunks(i=>detailChunkRef(id,i),m.chunkCount);
   if(m.state!=='ready'||m.source!==DETAIL_SOURCE||m.basePayloadHash!==h.payloadHash||m.sampleCount!==h.attachedSampleCount||details.values.length!==m.sampleCount||m.detailHash!==h.attachedDetailHash||await digest(h.payloadHash+'\n'+m.detailJson+'\n'+details.hashes.join('\n'))!==m.detailHash)fail('Archive attachment integrity failed.');
   return {...base,...(base.source==='strava-api'?{stravaApi:{...base.stravaApi,summaryOnly:false}}:{stravaExport:{...base.stravaExport,detailsAvailable:true,summaryOnly:false}}),stravaOriginalDetails:JSON.parse(m.detailJson),samples:details.values};
  }
  return {...base,samples:initial.values};
 }
 async function listDeletedIds(){
  assertOwner();const page=await getDocsFromServer(collection(db,'users',owner,'rideArchiveDeleted'));assertOwner();return page.docs.map(x=>x.id).filter(validId);
 }
 async function attachOriginalDetails(id,plan,{ownDataConfirmed=false}={}){
  assertOwner();if(!ownDataConfirmed||!validId(id))fail('Explicit own original detail confirmation required.');
  const snapshot=await getDocFromServer(refs(id));assertOwner();if(!snapshot.exists()||!(await visible(snapshot.data(),new Map())))fail('Archive ride is unavailable.');
  const h=snapshot.data();if(h.sampleCount!==0||h.chunkCount!==0)fail('Archive ride already has original details.');
  if(await digest(h.summaryJson+'\n')!==h.payloadHash)fail('Archive base summary integrity failed.');
  const base={...JSON.parse(h.summaryJson),samples:[]};
  const updated=addOriginalDetailToRide(base,plan),d=updated.stravaOriginalDetails,first=Date.parse(updated.samples[0]?.recordedAt),last=Date.parse(updated.samples.at(-1)?.recordedAt),fileStart=Date.parse(d.fileStart),storedStart=Date.parse(base.startedAt),span=(last-first)/1000;
  // Repeat actual file/summary match in the database adapter, not only UI.
  if(![first,last,fileStart,storedStart,span].every(Number.isFinite)||Math.abs(fileStart-storedStart)>120000||span<=0||Math.abs(span-d.recordedDurationSeconds)>.001)fail('Original recorded start or duration differs from selected archive ride.');
  const durations=[base.elapsedSeconds,base.movingSeconds,base.durationSeconds].filter(n=>Number.isFinite(n)&&n>0);
  if(!durations.some(n=>Math.abs(n-span)<=Math.max(10,Math.min(120,n*.05))))fail('Original recorded duration differs from selected archive ride.');
  if(d.fileDistanceMeters!=null&&(!Number.isFinite(d.fileDistanceMeters)||Math.abs(d.fileDistanceMeters-base.distanceMeters)>Math.max(50,Math.min(500,base.distanceMeters*.03))))fail('Original recorded distance differs from selected archive ride.');
  const prepared=await planOriginalDetailAttachment(updated),detail=prepared.detail;
  const detailJson=stable(detail),hashes=prepared.chunks.map(c=>c.sha256),detailHash=await digest(h.payloadHash+'\n'+detailJson+'\n'+hashes.join('\n'));
  const manifest={schemaVersion:1,source:DETAIL_SOURCE,format:detail.format,detailJson,sampleCount:prepared.header.sampleCount,chunkCount:prepared.header.chunkCount,basePayloadHash:h.payloadHash,detailHash};
  const sameManifest=m=>!!m&&Object.keys(manifest).every(k=>m[k]===manifest[k]);
  const sameChunks=(snaps,group)=>snaps.every((snap,i)=>snap.exists()&&Object.keys(group[i]).every(k=>snap.data()[k]===group[i][k]));
  function validateHeader(current,tombstone){
   assertOwner();if(tombstone.exists()||!current.exists())fail('Archive ride was deleted. No details added.');
   const v=current.data();if(v.payloadHash!==h.payloadHash||v.sampleCount!==0||v.chunkCount!==0)fail('Archive ride changed. No details added.');
   return v;
  }
  function validateManifest(v,existing){
   if(!existing.exists())fail('Archive attachment staging manifest missing.');
   const m=existing.data();if(!sameManifest(m))fail('Different original detail already attached or pending; reselect the same original file to resume. Nothing overwritten.');
   if(m.state==='ready'){if(v.attachedDetailHash!==detailHash||v.attachedSampleCount!==manifest.sampleCount)fail('Archive attachment state incomplete.');}
   else if(m.state!=='staging'||v.attachedSampleCount||v.attachedDetailHash)fail('Archive attachment state incomplete.');
   return m.state;
  }
  async function reconcile(group,{readyOnly=false}={}){
   assertOwner();const [current,tombstone,existing]=await Promise.all([getDocFromServer(refs(id)),getDocFromServer(markerRef(id)),getDocFromServer(manifestRef(id))]);const state=validateManifest(validateHeader(current,tombstone),existing);
   if(readyOnly&&state!=='ready')fail('Archive detail remains staged, not published.');
   const chunks=await Promise.all(group.map(c=>getDocFromServer(detailChunkRef(id,c.index))));assertOwner();if(!sameChunks(chunks,group))fail('Previously staged archive detail not complete.');
   return state;
  }
  // Start a deterministic invisible staging manifest. Same file retries resume;
  // no different attachment can overwrite this manifest.
  try{await runTransaction(db,async tx=>{
   assertOwner();const [current,tombstone,existing]=await Promise.all([tx.get(refs(id)),tx.get(markerRef(id)),tx.get(manifestRef(id))]);const v=validateHeader(current,tombstone);
   if(v.migrationId){const m=await tx.get(migrationRef(v.migrationId));if(!m.exists())fail('Archive ride is not yet committed.');}
   if(existing.exists()){validateManifest(v,existing);return;}
   if(v.attachedSampleCount||v.attachedDetailHash)fail('Archive attachment state incomplete.');
   tx.set(manifestRef(id),{...manifest,state:'staging',createdAt:serverTimestamp()});assertOwner();
  });}catch(error){try{await reconcile([]);}catch{throw error;}}
  // Only actual measurements in bounded write transactions (<1 MiB each).
  // Pending chunks never appear in readRide/listYear until the final activation.
  for(let offset=0;offset<prepared.chunks.length;offset+=STAGE_BATCH){
   const group=prepared.chunks.slice(offset,offset+STAGE_BATCH);
   try{await runTransaction(db,async tx=>{
    const [current,tombstone,existing]=await Promise.all([tx.get(refs(id)),tx.get(markerRef(id)),tx.get(manifestRef(id))]);const state=validateManifest(validateHeader(current,tombstone),existing);
    const previous=await Promise.all(group.map(c=>tx.get(detailChunkRef(id,c.index))));assertOwner();
    for(let i=0;i<group.length;i++){const c=group[i],snap=previous[i];if(snap.exists()){if(!Object.keys(c).every(k=>snap.data()[k]===c[k]))fail('Existing staged detail differs. Nothing overwritten.');continue;}if(state==='ready')fail('Published detail is incomplete.');tx.set(detailChunkRef(id,c.index),c);}
   });}catch(error){try{await reconcile(group);}catch{throw error;}}
  }
  // Single atomic visibility switch, after reading and verifying each expected
  // original chunk. No multi-MiB commit request; header/base summary unchanged.
  let result;try{result=await runTransaction(db,async tx=>{
   assertOwner();const [current,tombstone,existing]=await Promise.all([tx.get(refs(id)),tx.get(markerRef(id)),tx.get(manifestRef(id))]);const state=validateManifest(validateHeader(current,tombstone),existing);
   const chunks=await Promise.all(prepared.chunks.map(c=>tx.get(detailChunkRef(id,c.index))));assertOwner();if(!sameChunks(chunks,prepared.chunks))fail('Original detail incomplete; not published.');
   if(state==='ready')return {alreadyAttached:true,samples:manifest.sampleCount};
   tx.update(refs(id),{attachedSampleCount:manifest.sampleCount,attachedDetailHash:detailHash});tx.update(manifestRef(id),{state:'ready'});assertOwner();return {alreadyAttached:false,samples:manifest.sampleCount};
  });}catch(error){try{await reconcile(prepared.chunks,{readyOnly:true});result={alreadyAttached:true,samples:manifest.sampleCount};}catch{throw error;}}
  assertOwner();return result;
 }
 async function migrateLegacy({legacyRaw,ownDataConfirmed=false,getLegacyRaw,onProgress=()=>{}}){
  assertOwner();if(!ownDataConfirmed||typeof legacyRaw!=='string'||typeof getLegacyRaw!=='function'||getLegacyRaw()!==legacyRaw)fail('Legacy history changed or not confirmed; no migration.');
  let entries;try{entries=JSON.parse(legacyRaw)}catch{fail('Legacy history unreadable; no migration.');}if(!Array.isArray(entries))fail('Legacy history unreadable; no migration.');
  const imported=entries.filter(a=>a?.source==='strava-export');const prepared=[];const ids=new Set();
  for(const a of imported){const p=await planDurableRide(a,{ownDataConfirmed:true});if(ids.has(p.id))fail('Duplicate legacy archive ID; review to avoid data loss.');ids.add(p.id);prepared.push(p);}
  prepared.sort((a,b)=>a.id.localeCompare(b.id));const migrationId=await digest(prepared.map(p=>p.id+':'+p.header.payloadHash).join('\n'));assertOwner();
  const marker=await getDocFromServer(migrationRef(migrationId));assertOwner();if(marker.exists())return {migrationId,visible:true,imported:prepared.length,added:0,legacyUntouched:true,alreadyComplete:true};
  let added=0,done=0,group=[];
  const flush=async()=>{if(!group.length)return;assertOwner();if(getLegacyRaw()!==legacyRaw)fail('Legacy history changed during migration; pending archive hidden, original untouched.');const r=await savePlans(group);added+=r.added;done+=group.length;group=[];onProgress({done,total:prepared.length,added});};
  for(const p of prepared){p.header.migrationId=migrationId;if(p.chunks.length){await flush();group=[p];await flush();}else{group.push(p);if(group.length===BATCH)await flush();}}
  await flush();assertOwner();if(getLegacyRaw()!==legacyRaw)fail('Legacy history changed before cutover; pending archive hidden, original untouched.');
  // The committed marker is the single logical visibility switch. No legacy deletion.
  await runTransaction(db,async tx=>{assertOwner();const ref=migrationRef(migrationId),existing=await tx.get(ref);assertOwner();if(getLegacyRaw()!==legacyRaw)fail('Legacy history changed before cutover.');if(!existing.exists())tx.set(ref,{schemaVersion:1,migrationId,recordCount:prepared.length,committedAt:serverTimestamp()});});
  assertOwner();return {migrationId,visible:true,imported:prepared.length,added,legacyUntouched:true,alreadyComplete:false};
 }
 async function earliestYear(){
  assertOwner();const page=await getDocsFromServer(query(collection(db,'users',owner,'rideArchive'),orderBy('calendarYear','asc'),limit(1)));assertOwner();
  const year=page.docs[0]?.data().calendarYear;return Number.isInteger(year)&&year>=1900&&year<=9999?year:null;
 }
 return Object.freeze({saveRide,saveRides,listYear,latestRide,readRide,migrateLegacy,listDeletedIds,attachOriginalDetails,earliestYear});
}
