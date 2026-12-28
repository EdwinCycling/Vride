// Loopback-only preview for a static development server. Production uses the
// authenticated Netlify scheduler. Nothing here writes to Firebase.
import {buildSummaryIndex} from './analytics-summary.mjs';
import {listReverseGeoCandidates} from './history-reverse-geo-job.mjs';
import {planWeatherRequest} from './ride-environment-weather.mjs';
import {validateOrangeStatsAnnotation} from './orangestats-environment-import.mjs';
import {DETAIL_DATA_PAUSED} from './detail-data-pause.mjs';

const ID=/^strava-export-[1-9]\d{0,29}$/,DAY=86400000;
const fresh=()=>({enabled:false,phase:'off',counts:{checked:0,withGps:0,ready:0,partial:0},revision:0,nextRunAt:null,lastRunAt:null});
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
let connection;
function database(){
 return connection??=new Promise((resolve,reject)=>{
  const r=indexedDB.open('vride-ride-environment-preview',1);
  r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore('jobs',{keyPath:'owner'});
   for(const name of ['results','annotations'])db.createObjectStore(name,{keyPath:['owner','id']}).createIndex('owner','owner');
   db.createObjectStore('budget',{keyPath:'day'});};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>{connection=null;reject(r.error);};
 });
}
async function transaction(names,mode,fn){
 const db=await database(),tx=db.transaction(names,mode);
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Local storage failed'));});
 try{const value=await fn(tx);await done;return value;}catch(error){try{tx.abort();}catch{}await done.catch(()=>{});throw error;}
}
const get=(store,key)=>request(store.get(key));
const read=(name,key)=>transaction([name],'readonly',tx=>get(tx.objectStore(name),key));
function removeOwner(store,owner){
 return new Promise((resolve,reject)=>{const r=store.index('owner').openKeyCursor(IDBKeyRange.only(owner));
  r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c){resolve();return;}store.delete(c.primaryKey);c.continue();};});
}
function checkpoints(route,owner,id){
 if(route?.ownerId!==owner||route.id!==id||!/^user-original-(gpx|tcx|fit)$/.test(route.source)||
  !/^[a-f0-9]{64}$/.test(route.sourceGpsHash||'')||!Array.isArray(route.segments))throw Error('Invalid original GPS');
 let first,last,prior=-Infinity,count=0;
 for(const segment of route.segments){if(!Array.isArray(segment)||segment.length<2)throw Error('Invalid GPS segment');
  for(const p of segment){if(!Number.isFinite(p.lat)||Math.abs(p.lat)>85.05112878||!Number.isFinite(p.lon)||Math.abs(p.lon)>180||
   !Number.isSafeInteger(p.recordedAt)||p.recordedAt<=prior||++count>80000)throw Error('Invalid GPS point');
   first??=p;last=p;prior=p.recordedAt;}}
 if(!first||!last||last.recordedAt-first.recordedAt>14*DAY)throw Error('Invalid GPS duration');
 const mid=(first.recordedAt+last.recordedAt)/2;let middle;
 for(const segment of route.segments)for(const p of segment)if(p!==first&&p!==last&&(!middle||Math.abs(p.recordedAt-mid)<Math.abs(middle.recordedAt-mid)))middle=p;
 if(!middle||Math.abs(middle.recordedAt-mid)>Math.max(60000,Math.min(900000,(last.recordedAt-first.recordedAt)*.1)))throw Error('GPS midpoint unavailable');
 return [first,middle,last].map((p,i)=>({kind:['start','midpoint','end'][i],latitude:p.lat,longitude:p.lon,at:p.recordedAt}));
}
export function createLocalRideEnvironment({getOwner,getRows,getGpsServices}){
 const running=new Map();let worker,sequence=0;const messages=new Map();
 const ownerOk=owner=>!!owner&&getOwner()===owner;
 const guard=owner=>{if(!ownerOk(owner))throw Error('Account changed');};
 const rows=()=>buildSummaryIndex(getRows()).rows.filter(r=>r.type==='outdoor'&&ID.test(r.id)&&['strava-api','strava-export'].includes(r.source));
 function calculate(points){
  if(!worker){worker=new Worker(new URL('./ride-environment-local-worker.mjs',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{const p=messages.get(data.id);if(!p)return;messages.delete(data.id);clearTimeout(p.timer);data.error?p.reject(Error('Local calculation failed')):p.resolve(data.value);};
   worker.onerror=()=>{for(const p of messages.values()){clearTimeout(p.timer);p.reject(Error('Local worker unavailable'));}messages.clear();worker?.terminate();worker=null;};}
  const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{messages.delete(id);reject(Error('Local calculation timed out'));},25000);
   messages.set(id,{resolve,reject,timer});worker.postMessage({id,points});});
 }
 async function job(owner){guard(owner);return await read('jobs',owner)||{owner,...fresh()};}
 function publicJob(j){return {enabled:j.enabled,phase:j.phase,counts:j.counts,lastRunAt:j.lastRunAt,nextRunAt:j.nextRunAt,localPreview:true};}
 async function update(owner,revision,patch){
  guard(owner);return transaction(['jobs'],'readwrite',async tx=>{const s=tx.objectStore('jobs'),j=await get(s,owner);guard(owner);
   if(!j||j.revision!==revision||!j.enabled)return false;s.put({...j,...patch});return true;});
 }
 async function reserve(units){
  const day=new Date().toISOString().slice(0,10);
  return transaction(['budget'],'readwrite',async tx=>{const s=tx.objectStore('budget'),old=await get(s,day),used=old?.units||0;
   if(used+units>8000)return false;s.put({day,units:used+units});return true;});
 }
 async function run(owner,revision){
  const execute=async()=>{
   try{
    const all=rows(),svc=getGpsServices(owner)?.gps;guard(owner);if(!svc)throw Error('GPS archive unavailable');
    const candidates=await listReverseGeoCandidates({rows:all,years:[...new Set(all.map(r=>Number(r.day.slice(0,4))))],
     owner,getOwner,service:svc,alive:()=>ownerOk(owner)});
    const counts={checked:all.length,withGps:candidates.length,ready:0,partial:0},candidateIds=new Set(candidates.map(x=>x.id));
    if(!await update(owner,revision,{phase:'running',counts,lastRunAt:Date.now()}))return;
    for(const c of candidates){
     guard(owner);const current=await job(owner);if(!current.enabled||current.revision!==revision)return;
     let result=await read('results',[owner,c.id]);
     if(!result||result.sourceGpsHash!==c.sourceGpsHash||result.retryAt&&result.retryAt<=Date.now()){
      const route=await svc.readOriginalGps(c.id);guard(owner);
      if(route?.sourceGpsHash!==c.sourceGpsHash)throw Error('Original GPS changed');
      const points=checkpoints(route,owner,c.id);
      const plan=planWeatherRequest(points);if(plan.status==='planned'&&!await reserve(plan.units))throw Error('Daily weather budget reached');
      const value=await calculate(points);guard(owner);
      result={owner,id:c.id,sourceGpsHash:c.sourceGpsHash,...value,retryAt:value.retryAt||(value.weatherStatus!=='ready'?Date.now()+DAY:null)};
      const saved=await transaction(['jobs','results'],'readwrite',async tx=>{const j=await get(tx.objectStore('jobs'),owner);guard(owner);
       if(!j?.enabled||j.revision!==revision)return false;tx.objectStore('results').put(result);return true;});
      if(!saved)return;
     }
     if(result.weatherStatus==='ready')counts.ready++;else if(result.weatherStatus==='partial')counts.partial++;
     if(!await update(owner,revision,{counts,lastRunAt:Date.now()}))return;
     await new Promise(resolve=>setTimeout(resolve,250));
    }
    await update(owner,revision,{phase:'complete',counts,lastRunAt:Date.now(),nextRunAt:Date.now()+6*3600000});
   }catch{if(ownerOk(owner))await update(owner,revision,{phase:'waiting',lastRunAt:Date.now(),nextRunAt:Date.now()+15*60000}).catch(()=>{});}
  };
  if(navigator.locks)await navigator.locks.request('vride-env-preview-'+owner,{ifAvailable:true},lock=>lock?execute():undefined);
  else await execute();
 }
 function schedule(owner,j){
  if(DETAIL_DATA_PAUSED||!ownerOk(owner)||!j.enabled||j.nextRunAt>Date.now()||running.has(owner))return;
  const p=run(owner,j.revision).catch(()=>{}).finally(()=>{running.delete(owner);});running.set(owner,p);
 }
 const tick=()=>{const owner=getOwner();if(owner)void job(owner).then(j=>schedule(owner,j)).catch(()=>{});};
 const timer=DETAIL_DATA_PAUSED?null:setInterval(tick,60000);
 const erased=event=>{const {ownerId,id}=event.detail||{};if(ownerId&&ID.test(id||''))void transaction(['results'],'readwrite',tx=>{tx.objectStore('results').delete([ownerId,id]);}).catch(()=>{});};
 window.addEventListener('vride-gps-erased',erased);
 window.addEventListener('pagehide',()=>{clearInterval(timer);worker?.terminate();window.removeEventListener('vride-gps-erased',erased);},{once:true});
 async function lookup(owner,ids){
  const allowed=new Map(rows().map(r=>[r.id,r]));
  const result=await transaction(['jobs','results','annotations'],'readonly',async tx=>{
   const j=await get(tx.objectStore('jobs'),owner);
   const entries=await Promise.all(ids.map(async id=>{
   if(!allowed.has(id))return {id,status:'unavailable'};
   const [r,a]=await Promise.all([get(tx.objectStore('results'),[owner,id]),get(tx.objectStore('annotations'),[owner,id])]);
   return {id,status:r?.weatherStatus||(j?.phase==='complete'?'no-gps':'queued'),raw:r?.raw||null,sourceGpsHash:r?.sourceGpsHash,
    legacy:a?.startedAt===allowed.get(id).startedAt?a.raw:null};
   }));return entries;
  });
  guard(owner);
  const svc=result.some(r=>r.raw)?getGpsServices(owner)?.gps:null;
  for(const r of result)if(r.raw){let identity=null;try{identity=await svc?.readOriginalGpsIdentity(r.id);}catch{}
   guard(owner);if(identity!==r.sourceGpsHash){r.raw=null;r.status='queued';}delete r.sourceGpsHash;}
  return result;
 }
 async function handle(path='',body=null,signal){
  const owner=getOwner();guard(owner);if(signal?.aborted)throw Error('Cancelled');
  if(!body){
   if(path.startsWith('?id=')){const id=new URLSearchParams(path.slice(1)).get('id');if(!ID.test(id||''))throw Error('Invalid ride');
    const [r]=await lookup(owner,[id]);guard(owner);return {ride:r.raw||r.legacy?r:null};}
   const j=await job(owner);schedule(owner,j);return publicJob(j);
  }
  if(body.action==='lookup'){
   if(!Array.isArray(body.ids)||body.ids.length>25||!body.ids.every(id=>ID.test(id)))throw Error('Invalid rides');
   const rides=await lookup(owner,body.ids);guard(owner);return {rides};
  }
  if(body.action==='import-legacy'){
   const allowed=new Map(rows().map(r=>[r.id,r])),records=body.rows?.map(validateOrangeStatsAnnotation);
   if(!records||records.length>25||records.some(r=>!r))throw Error('Invalid import');
   let imported=0;await transaction(['annotations'],'readwrite',tx=>{guard(owner);
    for(const r of records){const ride=allowed.get(r.id);if(!ride)continue;
     tx.objectStore('annotations').put({owner,id:r.id,startedAt:ride.startedAt,raw:r.raw});imported++;}});
   return {imported,skipped:records.length-imported};
  }
  if(!['enable','pause','refresh','erase'].includes(body.action)||body.action==='enable'&&body.usage!=='non-commercial')throw Error('Invalid action');
  if(DETAIL_DATA_PAUSED&&['enable','refresh'].includes(body.action))throw Error('Detail enrichment is temporarily paused');
  const old=await job(owner);guard(owner);
  const enabled=body.action==='enable'||body.action==='refresh'&&old.enabled;
  const next={owner,...fresh(),enabled,phase:enabled?'queued':body.action==='erase'?'off':'paused',revision:old.revision+1,nextRunAt:enabled?Date.now():null};
  await transaction(['jobs','results','annotations'],'readwrite',async tx=>{guard(owner);tx.objectStore('jobs').put(next);
   if(body.action==='erase'){await removeOwner(tx.objectStore('results'),owner);await removeOwner(tx.objectStore('annotations'),owner);}});
  guard(owner);schedule(owner,next);return publicJob(next);
 }
 return {request:handle};
}
