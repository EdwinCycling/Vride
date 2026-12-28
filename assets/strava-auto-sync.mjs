import {stravaAnalysisCandidate,stravaAnalysisRow,stravaRideType,summarizeStravaStreams,nextStravaWindow} from './strava-stream-analysis.mjs?v=3';
import {stravaCheckpointColumns} from './strava-enrichment-columns.mjs';
import {TRAINING_SENSOR_VERSION,readTrainingSensors} from './strava-training-sensors.mjs';
export const TRAINING_SENSOR_UPGRADE_BATCH=25;

/**
 * Fully automatic Strava processing while the app is open and Strava sync is on.
 * The single Strava sync toggle covers indexing, ride details, streams, places and weather.
 *
 * One cycle = three visible phases:
 *  1. indexeren   – incremental index check (new rides + recently changed rides)
 *  2. details     – fetch missing/expired ride details and streams, one ride at a time
 *  3. berekenen   – derive efforts/climbs, local place labels and station weather
 * Cycles run at startup/sign-in and on explicit sync; timed resumes only finish an incomplete run, independent of the map feature,
 * and keep running on every page of the open app. Progress is owner-scoped: a logout
 * or account switch aborts work and clears the published state.
 *
 * Storage: per-ride derived results are kept permanently under the owner's key, locally
 * (IndexedDB, fast cache) and durably in Firestore (users/{uid}/stravaEnrichment) through
 * the authenticated /api/strava/enrichment endpoints. There is no time-based expiry: an
 * entry stays valid until the ride fingerprint changes, the ride disappears from the
 * archive, or Strava is disconnected. Rides that disappear from the archive are purged.
 * Raw streams and coordinates are never stored. Tokens stay on the server; this module
 * only calls the authenticated app endpoints.
 */
export const AUTO_SYNC_INTERVAL_MS=15*60*1000;
/** @deprecated No expiry any more; kept only so older imports do not break. */
export const DETAIL_CACHE_TTL_MS=Infinity;
export const MAX_NETWORK_RETRIES=3;
export const AUTO_PHASES=Object.freeze(['idle','indexing','details','calculating','waiting','done','error','disabled']);
const RATE_MARGIN=4;
// Firestore daily free quota resets around midnight Pacific time. 08:30 UTC
// allows margin in winter and summer; no request loop before the reset.
export function firestoreQuotaRetryAt(now=Date.now()) { const reset=Math.floor(now/86400000)*86400000+8.5*3600000;return reset>now+30*60000?reset:reset+86400000; }
export function isFirestoreQuotaError(value){return value?.errorCode==='firestore-quota'||value?.code===8||value?.code==='resource-exhausted'||/RESOURCE[_-]EXHAUSTED|firestore-quota|Firebase.*quota|Firestore.*quota|^8.*Quota exceeded/i.test(String(value?.debug?.error?.message||value?.message||value?.error||''));}
const quotaKey=owner=>'vride-strava-db-quota:'+owner;
export function storedFirestoreQuota(owner,storage=globalThis.localStorage,now=Date.now()){try{const at=Number(storage?.getItem(quotaKey(owner)));return Number.isFinite(at)&&at>now?at:0;}catch{return 0;}}
export function rememberFirestoreQuota(owner,storage=globalThis.localStorage,now=Date.now()){const at=firestoreQuotaRetryAt(now);try{storage?.setItem(quotaKey(owner),String(at));}catch{}return at;}


/** Fingerprint of the summary fields that make a cached result belong to this ride version. */
export function rideFingerprint(r){
  return [r?.id,r?.startedAt,Math.round(Number(r?.distanceMeters)||0),Number(r?.movingSeconds)||0,Number(r?.elapsedSeconds)||0].join('|');
}
const clip=(v,n=200)=>String(v??'').slice(0,n);

/** Per checkpoint (start/middle/finish) place and weather columns, without coordinates.
 * Values the source does not provide stay null; nothing is estimated here. */
export function compactCheckpoints(points,labels,observations){
  if(!Array.isArray(points)||!points.length)return null;
  // lookupWeather resolves to {kind:'nearest-station-observations',checkpoints:[...]}, not a bare array.
  const obsList=Array.isArray(observations)?observations:(Array.isArray(observations?.checkpoints)?observations.checkpoints:null);
  return points.slice(0,3).map(p=>{
    const kind=clip(p?.kind,20)||null;
    const columns=stravaCheckpointColumns(Array.isArray(labels)?labels.find(l=>l?.kind===p?.kind):null,
      obsList?obsList.find(o=>o?.kind===p?.kind):null,null);
    delete columns.latitude;delete columns.longitude;
    // Keep the checkpoint time with its derived weather, without coordinates.
    const ridePointAt=Number.isSafeInteger(p?.at)&&p.at>0&&p.at<=8640000000000000
      ?new Date(p.at).toISOString():null;
    return {kind,ridePointAt,...columns};
  });
}

const hasText=v=>typeof v==='string'&&v.trim()!=='';
/** A stored checkpoint set has a place label (kaart/geo) when any checkpoint names a place. */
export const checkpointsHavePlace=cps=>Array.isArray(cps)&&cps.some(c=>c&&(hasText(c.geoPlace)||hasText(c.geoCity)||hasText(c.geoCountry)));
/** A stored checkpoint set has weather when any checkpoint carries a station observation. */
export const checkpointsHaveWeather=cps=>Array.isArray(cps)&&cps.some(c=>c&&(Number.isFinite(c.temperatureC)||Number.isFinite(c.windSpeedKmh)||hasText(c.weatherStationId)||hasText(c.weatherObservedAt)||c.precipitationTrace===true||Number.isFinite(c.precipitationMm)));

/**
 * Real enrichment coverage of the loaded archive, counted from the owner's detail cache.
 * Only cache entries that the processor itself would reuse count as checked: same owner,
 * ride still in the archive and same ride fingerprint (no time-based expiry).
 * - total: Strava rides eligible for details (same rule as the processor)
 * - checked: eligible rides with a reusable cache entry (details fetched)
 * - details: checked rides with usable streams/analysis
 * - unavailable: checked rides without usable streams (kept; checked again only when the ride changes)
 * - pending: eligible rides not checked yet (still queued)
 * - outdoor: eligible outdoor rides (only these can have GPS, places and weather)
 * - geo / weather: rides whose stored checkpoints have a place label / station weather
 * - geoMissing / weatherMissing: checked outdoor rides without a place / weather
 * Returns null when the archive rows are unknown, so the UI never shows invented numbers.
 */
export function enrichmentCoverage(rows,entries,{owner=null,now=Date.now()}={}){
  if(!Array.isArray(rows))return null;
  const candidates=[...new Map(rows.filter(stravaAnalysisCandidate).map(stravaAnalysisRow).map(r=>[r.id,r])).values()];
  const byId=new Map(candidates.map(r=>[r.id,r]));
  const fresh=new Map();
  for(const e of Array.isArray(entries)?entries:[]){
    if(!e||(owner!==null&&e.owner!==owner))continue;
    const row=byId.get(e.id);
    if(!row||e.fingerprint!==rideFingerprint(row))continue;
    fresh.set(e.id,e);
  }
  const c={known:true,total:candidates.length,outdoor:0,checked:0,details:0,unavailable:0,pending:0,
    geo:0,weather:0,geoMissing:0,weatherMissing:0,outdoorPending:0,indoor:0,computedAt:now};
  for(const row of candidates){
    const outdoor=stravaRideType(row)==='outdoor';
    if(outdoor)c.outdoor++;else c.indoor++;
    const e=fresh.get(row.id);
    if(!e){c.pending++;if(outdoor)c.outdoorPending++;continue;}
    c.checked++;
    if(e.analysis&&!e.unavailable)c.details++;else c.unavailable++;
    const place=checkpointsHavePlace(e.checkpoints),weather=checkpointsHaveWeather(e.checkpoints);
    if(place)c.geo++;
    if(weather)c.weather++;
    if(outdoor&&!place)c.geoMissing++;
    if(outdoor&&!weather)c.weatherMissing++;
  }
  return c;
}

const fmtCount=(n,nl)=>Number(n||0).toLocaleString(nl?'nl-NL':'en-GB');

/** Compact single line for the Strava home tile. Empty when coverage is unknown. */
export function enrichmentTileLine(c,phase='idle',nl=true){
  if(!c?.known)return '';
  const t=(a,b)=>nl?a:b,n=v=>fmtCount(v,nl),busy=['indexing','details','calculating','waiting'].includes(phase);
  const details=busy&&c.pending>0
    ?t('Details & streams: '+n(c.details)+' klaar ('+n(c.pending)+' te gaan)','Details & streams: '+n(c.details)+' done ('+n(c.pending)+' to go)')
    :t('Details & streams: '+n(c.details)+'/'+n(c.total),'Details & streams: '+n(c.details)+'/'+n(c.total));
  return details+' · '+t('Geo: ','Geo: ')+n(c.geo)+' · '+t('Weer: ','Weather: ')+n(c.weather);
}

/** Popup breakdown rows for Details & streams, Kaart & geo and Weer, plus an overall status line. */
export function enrichmentBreakdown(c,state={},nl=true,fmt=ms=>new Date(ms).toLocaleTimeString(nl?'nl-NL':'en-GB',{hour:'2-digit',minute:'2-digit'})){
  const t=(a,b)=>nl?a:b,n=v=>fmtCount(v,nl);
  if(state?.detailsPaused)return {known:false,status:t('Detail-, geo- en weersynchronisatie tijdelijk gepauzeerd om de databaselimiet te beschermen. Eerder opgeslagen resultaten blijven behouden.','Detail, geo and weather sync temporarily paused to protect the database quota. Previously saved results are retained.'),rows:[]};
  if(!c?.known)return {known:false,status:t('Verrijking wordt geteld zodra je ritten geladen zijn.','Enrichment is counted once your rides are loaded.'),rows:[]};
  const phase=state?.phase||'idle',pct=(a,b)=>b>0?Math.max(0,Math.min(100,Math.round(a/b*100))):0;
  const rides=(x,y)=>n(x)+' / '+n(y)+t(' ritten',' rides');
  const join=parts=>parts.filter(Boolean).join(' · ');
  const detailsNote=join([
    c.pending>0?n(c.pending)+t(' nog te gaan',' still to go'):'',
    c.unavailable>0?n(c.unavailable)+t(' zonder bruikbare meetreeks',' without usable streams'):'',
    c.pending===0&&c.unavailable===0?t('alle ritten gecontroleerd','all rides checked'):'']);
  const outdoorNote=(missing,label)=>join([
    c.outdoorPending>0?n(c.outdoorPending)+t(' buitenritten nog te controleren',' outdoor rides still to check'):'',
    missing>0?n(missing)+' '+label:'',
    c.indoor>0?n(c.indoor)+t(' binnenritten zonder GPS',' indoor rides without GPS'):'']);
  const rows=[
    {key:'details',label:t('Details & streams','Details & streams'),value:rides(c.details,c.total),note:detailsNote,percent:pct(c.details,c.total),complete:c.pending===0},
    {key:'geo',label:t('Kaart & geo','Map & geo'),value:rides(c.geo,c.outdoor),note:outdoorNote(c.geoMissing,t('gecontroleerd zonder plaats','checked without a place')),percent:pct(c.geo,c.outdoor),complete:c.outdoorPending===0},
    {key:'weather',label:t('Weer','Weather'),value:rides(c.weather,c.outdoor),note:outdoorNote(c.weatherMissing,t('gecontroleerd zonder weer','checked without weather')),percent:pct(c.weather,c.outdoor),complete:c.outdoorPending===0}
  ];
  let status,kind='idle';
  if(phase==='disabled'){status=t('Automatische Strava-sync staat uit.','Automatic Strava sync is off.');kind='warn';}
  else if(c.pending>0){
    if(phase==='waiting'){status=(state.pauseReason==='database-quota'?t('Achtergrondverrijking gepauzeerd door de Firebase-daglimiet tot ','Background enrichment paused by the Firebase daily quota until '):t('Achtergrondverrijking gepauzeerd door de Strava-limiet tot ','Background enrichment paused by the Strava limit until '))+(Number.isFinite(state?.retryAt)?fmt(state.retryAt):'–')+t(' · ',' · ')+n(c.pending)+t(' ritten te gaan. Daarna gaat het automatisch verder.',' rides to go. It continues automatically afterwards.');kind='warn';}
    else if(phase==='error'){status=t('Achtergrondverrijking tijdelijk gestopt · ','Background enrichment temporarily stopped · ')+n(c.pending)+t(' ritten te gaan. Wordt automatisch hervat.',' rides to go. It resumes automatically.');kind='warn';}
    else if(['indexing','details','calculating'].includes(phase)){status=t('Achtergrondverrijking bezig · ','Background enrichment running · ')+n(c.pending)+t(' van ',' of ')+n(c.total)+t(' ritten nog te controleren.',' rides still to check.');kind='running';}
    else {status=n(c.pending)+t(' ritten nog niet gecontroleerd op details, streams, kaart, geo en weer.',' rides not yet checked for details, streams, map, geo and weather.');kind='warn';}
  }else{
    status=t('Alle ','All ')+n(c.total)+t(' Strava-ritten zijn gecontroleerd op details, streams, kaart, geo en weer.',' Strava rides have been checked for details, streams, map, geo and weather.');
    if(c.unavailable>0)status+=' '+n(c.unavailable)+t(' zonder bruikbare meetreeks.',' without usable streams.');
    kind='ok';
  }
  return {known:true,status,kind,rows};
}

/** Memory store (tests, fallback when IndexedDB is unavailable). */
export function createMemoryAutoStore(){
  const data=new Map();const key=(o,id)=>o+'\u0000'+id;
  return {
    async list(owner){return [...data.values()].filter(e=>e.owner===owner).map(e=>structuredClone(e));},
    async put(owner,entry){if(entry.owner!==owner)throw Error('Owner mismatch');data.set(key(owner,entry.id),structuredClone(entry));},
    async remove(owner,ids){for(const id of ids)data.delete(key(owner,id));},
    async clear(owner){for(const [k,e] of data)if(e.owner===owner)data.delete(k);}
  };
}

/** IndexedDB store, keyed by [owner,id]. Falls back to memory when IndexedDB is missing. */
export function createIdbAutoStore({indexedDB=globalThis.indexedDB,name='vride-strava-auto-v1'}={}){
  if(!indexedDB)return createMemoryAutoStore();
  let dbp=null;
  const open=()=>dbp||=new Promise((resolve,reject)=>{const req=indexedDB.open(name,1);
    req.onupgradeneeded=()=>{const s=req.result.createObjectStore('entries',{keyPath:['owner','id']});s.createIndex('owner','owner');};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>{dbp=null;reject(req.error);};});
  const tx=async(mode,fn)=>{const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('entries',mode);const s=t.objectStore('entries');
    let out;Promise.resolve(fn(s,v=>{out=v;})).catch(reject);t.oncomplete=()=>resolve(out);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});};
  return {
    list:owner=>tx('readonly',(s,set)=>{const r=s.index('owner').getAll(owner);r.onsuccess=()=>set(r.result||[]);}),
    put:(owner,entry)=>{if(entry.owner!==owner)return Promise.reject(Error('Owner mismatch'));return tx('readwrite',s=>{s.put(entry);});},
    remove:(owner,ids)=>tx('readwrite',s=>{for(const id of ids)s.delete([owner,id]);}),
    clear:owner=>tx('readwrite',s=>{const r=s.index('owner').openKeyCursor(IDBKeyRange.only(owner));r.onsuccess=()=>{const c=r.result;if(c){s.delete(c.primaryKey);c.continue();}};})
  };
}

const ENRICHMENT_ID=/^strava-export-[1-9]\d{0,29}$/;
const FORBIDDEN_KEYS=new Set(['latitude','longitude','lat','lng','lon','latlng','streams','samples','polyline','coordinates','accessToken','refreshToken']);
function stripForbidden(value,depth=0){
  if(depth>8)return null;
  if(value===null||typeof value==='string'||typeof value==='boolean')return value;
  if(typeof value==='number')return Number.isFinite(value)?value:null;
  if(Array.isArray(value))return value.slice(0,500).map(v=>stripForbidden(v,depth+1)??null);
  if(value&&typeof value==='object'){const out={};for(const [k,v] of Object.entries(value)){if(FORBIDDEN_KEYS.has(k)||v===undefined||typeof v==='function')continue;out[k]=stripForbidden(v,depth+1);}return out;}
  return null;
}
const checkedTime=e=>Number.isFinite(e?.fetchedAt)?e.fetchedAt:Number.isFinite(e?.checkedAt)?e.checkedAt:0;

/** Local cache entry -> compact Firestore payload (derived data only, no coordinates/streams/tokens). */
export function toCloudEnrichment(e){
  if(!e||!ENRICHMENT_ID.test(String(e.id??''))||typeof e.fingerprint!=='string'||!e.fingerprint)return null;
  const checkedAt=checkedTime(e);if(!(checkedAt>0))return null;
  return {id:e.id,fingerprint:e.fingerprint,checkedAt,unavailable:e.unavailable===true,reason:typeof e.reason==='string'?e.reason:null,
    result:e.analysis&&typeof e.analysis==='object'?stripForbidden(e.analysis):null,
    checkpoints:Array.isArray(e.checkpoints)?e.checkpoints.slice(0,3).map(c=>c&&typeof c==='object'?stripForbidden(c):null):null,
    metadata:e.metadata&&typeof e.metadata==='object'?stripForbidden(e.metadata):null};
}
/** Firestore payload -> local cache entry for this owner. Never carries an expiry. */
export function fromCloudEnrichment(owner,c){
  if(!owner||!c||!ENRICHMENT_ID.test(String(c.id??''))||typeof c.fingerprint!=='string'||!Number.isFinite(c.checkedAt))return null;
  return {owner,id:c.id,fingerprint:c.fingerprint,fetchedAt:c.checkedAt,unavailable:c.unavailable===true,reason:typeof c.reason==='string'?c.reason:null,
    analysis:c.result&&typeof c.result==='object'?c.result:null,checkpoints:Array.isArray(c.checkpoints)?c.checkpoints:null,
    metadata:c.metadata&&typeof c.metadata==='object'?c.metadata:null,cloud:true};
}

/**
 * Authenticated client for the durable enrichment endpoints. The server takes the
 * owner from the verified Firebase ID token; nothing here names another account.
 */
export function createCloudEnrichmentClient({authorizedFetch}={}){
  if(typeof authorizedFetch!=='function')return null;
  return {
    async list(owner,cursor){
      const q=cursor?'?cursor='+encodeURIComponent(cursor):'';
      const res=await authorizedFetch('/api/strava/enrichment'+q,{method:'GET'});
      if(!res?.ok){const data=await res?.json?.().catch(()=>null);throw Object.assign(Error(data?.error||'Enrichment load failed ('+(res?.status??'network')+').'),{errorCode:data?.errorCode});}
      const data=await res.json();
      return {entries:Array.isArray(data?.entries)?data.entries:[],nextCursor:typeof data?.nextCursor==='string'?data.nextCursor:null};
    },
    async save(owner,{entries=[],deleted=[]}={}){
      const headers={'Content-Type':'application/json'};
      const res=await authorizedFetch('/api/strava/enrichment',{method:'POST',headers,body:JSON.stringify({entries,deleted})});
      if(!res?.ok){const data=await res?.json?.().catch(()=>null);throw Object.assign(Error(data?.error||'Enrichment save failed ('+(res?.status??'network')+').'),{errorCode:data?.errorCode});}
      return res.json().catch(()=>({}));
    }
  };
}

/**
 * Durable store: IndexedDB (or memory) as fast local cache plus Firestore through
 * the cloud client. list() hydrates once per owner from Firestore and uploads local
 * entries that Firestore does not have yet (e.g. enriched before this feature, or
 * saved while offline). put()/remove() write locally first, then queue the cloud
 * write in small batches. Cloud failures never block the local cache.
 */
export function createDurableAutoStore({local=createIdbAutoStore(),cloud=null,batchSize=25,maxPages=40,storage=globalThis.localStorage,now=Date.now,retryDelayMs=60000,freshnessMs=6*3600000}={}){
  if(!cloud)return local;
  const hydrated=new Set(),hydrating=new Map();
  const pendingPuts=new Map(),pendingDeletes=new Map(); // owner -> Map(id -> entry) / Set(id)
  const flushing=new Map();
  const retryUntil=new Map();
  const dbPause=owner=>storedFirestoreQuota(owner,storage,now());
  const backedOff=owner=>dbPause(owner)>now()||(retryUntil.get(owner)||0)>now();
  function failed(owner,error){invalidateFresh(owner);if(isFirestoreQuotaError(error))rememberFirestoreQuota(owner,storage,now());else retryUntil.set(owner,now()+retryDelayMs);}

  const hydrationKey=o=>'vride-strava-enrichment-fresh:'+o;
  const pendingCount=o=>(pendingPuts.get(o)?.size||0)+(pendingDeletes.get(o)?.size||0);
  function invalidateFresh(owner){try{storage?.removeItem(hydrationKey(owner));}catch{}}
  const signature=entries=>{
    const values=entries.map(e=>[e.id,e.fingerprint,checkedTime(e)].join('|')).sort();
    let h=2166136261;for(const value of values)for(const char of value){h=Math.imul(h^char.charCodeAt(0),16777619)>>>0;}
    return {count:values.length,hash:h};
  };
  async function rememberFresh(owner){
    if(!hydrated.has(owner)||pendingCount(owner)||backedOff(owner))return;
    try{const rows=(await local.list(owner)).filter(e=>e.owner===owner);if(rows.length&&!pendingCount(owner))storage?.setItem(hydrationKey(owner),JSON.stringify({at:now(),...signature(rows)}));}catch{}
  }
  async function canUseFresh(owner){try{
    const marker=JSON.parse(storage?.getItem(hydrationKey(owner))||'null');
    if(!marker||!Number.isFinite(marker.at)||now()-marker.at>=freshnessMs||now()<marker.at||!marker.count)return false;
    const current=signature((await local.list(owner)).filter(e=>e.owner===owner));
    return current.count===marker.count&&current.hash===marker.hash;
  }catch{return false;}}
  const putsFor=o=>{if(!pendingPuts.has(o))pendingPuts.set(o,new Map());return pendingPuts.get(o);};
  const delsFor=o=>{if(!pendingDeletes.has(o))pendingDeletes.set(o,new Set());return pendingDeletes.get(o);};
  async function hydrate(owner){
    if(hydrated.has(owner)||backedOff(owner))return;
    if(hydrating.has(owner))return hydrating.get(owner);
    const job=(async()=>{
      if(await canUseFresh(owner)){hydrated.add(owner);return;}
      invalidateFresh(owner);
      const remote=[];let cursor=null;
      for(let page=0;page<maxPages;page++){
        const r=await cloud.list(owner,cursor);remote.push(...r.entries);
        cursor=r.nextCursor;if(!cursor)break;
      }
      if(cursor)throw Error("Enrichment hydration did not complete; no partial cache reconciliation.");
      const localEntries=(await local.list(owner)).filter(e=>e.owner===owner);
      const localById=new Map(localEntries.map(e=>[e.id,e]));
      const remoteIds=new Set();
      for(const c of remote){
        const entry=fromCloudEnrichment(owner,c);if(!entry)continue;
        remoteIds.add(entry.id);
        const mine=localById.get(entry.id);
        if(!mine){await local.put(owner,entry);continue;}
        if(mine.fingerprint===entry.fingerprint){
          // Same ride version: keep whichever side has the usable analysis / newer check.
          const mineSensors=mine.analysis?.trainingSensors?.version===TRAINING_SENSOR_VERSION,remoteSensors=entry.analysis?.trainingSensors?.version===TRAINING_SENSOR_VERSION;
          if((!mine.analysis&&entry.analysis)||(!mineSensors&&remoteSensors&&entry.analysis))await local.put(owner,entry);
          else if((mineSensors&&!remoteSensors)||checkedTime(mine)>checkedTime(entry)||(mine.analysis&&!entry.analysis)){const p=toCloudEnrichment(mine);if(p)putsFor(owner).set(mine.id,p);}
          continue;
        }
        if(checkedTime(mine)>checkedTime(entry)){const p=toCloudEnrichment(mine);if(p)putsFor(owner).set(mine.id,p);}
        else await local.put(owner,entry);
      }
      // Local entries not in Firestore yet: upload them so other devices get them too.
      for(const mine of localEntries){
        if(remoteIds.has(mine.id)||!ENRICHMENT_ID.test(String(mine.id??'')))continue;
        const p=toCloudEnrichment(mine);if(p)putsFor(owner).set(mine.id,p);
      }
      hydrated.add(owner);await rememberFresh(owner);
    })().catch(error=>{failed(owner,error);throw error;}).finally(()=>hydrating.delete(owner));
    hydrating.set(owner,job);
    return job;
  }
  async function flush(owner){
    if(flushing.has(owner))return flushing.get(owner);
    if(backedOff(owner))return false;
    const job=(async()=>{
      while((pendingPuts.get(owner)?.size||0)+(pendingDeletes.get(owner)?.size||0)>0){
        const puts=[...(pendingPuts.get(owner)?.values()||[])].slice(0,batchSize);
        const dels=[...(pendingDeletes.get(owner)||[])].slice(0,400);
        for(const p of puts)pendingPuts.get(owner).delete(p.id);
        for(const id of dels)pendingDeletes.get(owner).delete(id);
        try{await cloud.save(owner,{entries:puts,deleted:dels});}
        catch(error){
          failed(owner,error);
          // Keep for a later retry (next put/list/flush); local cache already has the data.
          for(const p of puts)if(!pendingPuts.get(owner).has(p.id)&&!pendingDeletes.get(owner)?.has(p.id))putsFor(owner).set(p.id,p);
          for(const id of dels)if(!pendingPuts.get(owner)?.has(id))delsFor(owner).add(id);
          return false;
        }
      }
      await rememberFresh(owner);return true;
    })().finally(()=>flushing.delete(owner));
    flushing.set(owner,job);
    return job;
  }
  return {
    async list(owner){
      try{await hydrate(owner);}catch{/* offline or endpoint unavailable: use the local cache */}
      if((pendingPuts.get(owner)?.size||0)+(pendingDeletes.get(owner)?.size||0)>0)void flush(owner);
      return local.list(owner);
    },
    async put(owner,entry){
      if(entry.owner!==owner)throw Error('Owner mismatch');
      invalidateFresh(owner);await local.put(owner,entry);
      const p=toCloudEnrichment(entry);
      if(p){putsFor(owner).set(p.id,p);pendingDeletes.get(owner)?.delete(p.id);void flush(owner);}
    },
    async remove(owner,ids){
      invalidateFresh(owner);await local.remove(owner,ids);
      for(const id of ids){if(!ENRICHMENT_ID.test(String(id)))continue;delsFor(owner).add(id);pendingPuts.get(owner)?.delete(id);}
      void flush(owner);
    },
    async clear(owner){
      // Turning automatic sync off clears this device's cache only; the durable
      // Firestore copy stays so re-enabling (or another device) does not refetch.
      invalidateFresh(owner);await local.clear(owner);hydrated.delete(owner);
    },
    /** Wait for queued cloud writes of this owner (tests, page hide). */
    flush,
    pending:owner=>(pendingPuts.get(owner)?.size||0)+(pendingDeletes.get(owner)?.size||0),
    quotaRetryAt:dbPause,
    local
  };
}

function nearLimit(rate){
  const f=Number.isFinite;
  const daily=f(rate?.readLimitDaily)&&f(rate?.readUsageDaily)&&rate.readUsageDaily>=rate.readLimitDaily-RATE_MARGIN;
  const short=f(rate?.readLimit15Min)&&f(rate?.readUsage15Min)&&rate.readUsage15Min>=rate.readLimit15Min-RATE_MARGIN;
  return daily?'daily':short?'short':null;
}

export function createStravaAutoSync({getOwner,getStatus,runIndex,listRides,fetchDetails,analyze=summarizeStravaStreams,
  lookupPlaces=null,lookupWeather=null,store=createMemoryAutoStore(),checkpoints=globalThis.localStorage,isOnline=()=>true,
  onResults=()=>{},onIndexed=()=>{},now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms)),setTimer=setTimeout,clearTimer=clearTimeout,
  interval=AUTO_SYNC_INTERVAL_MS,pace=1500,periodic=false,enrichmentEnabled=true}){
  let owner=null,generation=0,running=null,timer=null,due=0,controller=null,results=new Map(),weatherResults=new Map();
  const weatherEntry=e=>({...(e.analysis||{}),id:e.id,checkpoints:e.checkpoints??null,metadata:e.metadata??null});
  let state={owner:null,phase:'idle'};const listeners=new Set();
  let coverage=null,coverageRows=null;
  const ckKey=uid=>'vride-strava-auto:'+uid;
  const readCheckpoint=uid=>{try{const v=JSON.parse(checkpoints?.getItem(ckKey(uid))||'null');return v&&typeof v==='object'&&v.owner===uid?v:null;}catch{return null;}};
  const writeCheckpoint=(uid,v)=>{try{checkpoints?.setItem(ckKey(uid),JSON.stringify({...v,owner:uid,savedAt:now()}));}catch{}};
  const active=(uid,g)=>!!uid&&uid===owner&&uid===getOwner()&&g===generation;
  const view=()=>({...state,coverage:state.owner?coverage:null});
  function publish(uid,g,next){
    if(!active(uid,g))return;
    state={owner:uid,...(!enrichmentEnabled?{detailsPaused:true}:{}),...next,updatedAt:now()};
    if(['waiting','done','error','disabled'].includes(state.phase))writeCheckpoint(uid,state);
    for(const fn of listeners)fn(view());
  }
  function clearTimers(){if(timer!==null)clearTimer(timer);timer=null;}
  function pauseDatabase(uid,g,at=0){
    const retryAt=Math.max(at||0,storedFirestoreQuota(uid,checkpoints,now())||0,store.quotaRetryAt?.(uid)||0)||rememberFirestoreQuota(uid,checkpoints,now());
    try{checkpoints?.setItem(quotaKey(uid),String(retryAt));}catch{}
    publish(uid,g,{phase:'waiting',pauseReason:'database-quota',retryAt,processed:0,remaining:null});schedule(uid,g,retryAt);
  }
  const quotaAt=uid=>Math.max(storedFirestoreQuota(uid,checkpoints,now())||0,store.quotaRetryAt?.(uid)||0);

  function schedule(uid,g,at){
    clearTimers();if(!active(uid,g))return;due=at;
    timer=setTimer(()=>{timer=null;if(active(uid,g))void cycle({reason:'timer'});},Math.min(2147483647,Math.max(1000,at-now())));
  }
  function reset(){
    generation++;controller?.abort();controller=null;clearTimers();running=null;owner=null;due=0;results=new Map();weatherResults=new Map();coverage=null;coverageRows=null;
    state={owner:null,phase:'idle'};for(const fn of listeners)fn(view());
  }
  async function loadResults(uid,g,localOnly=false){
    const entries=await (localOnly&&store.local?store.local:store).list(uid);if(!active(uid,g))return;
    results=new Map(entries.filter(e=>e.owner===uid&&e.analysis&&!e.unavailable).map(e=>[e.id,{...e.analysis,checkpoints:e.checkpoints??null,metadata:e.metadata??null}]));
    weatherResults=new Map(entries.filter(e=>e.owner===uid&&(e.analysis||e.checkpoints||e.metadata)).map(e=>[e.id,weatherEntry(e)]));
    onResults(uid);
  }
  /** Recount enrichment coverage from the loaded archive and the owner's detail cache. */
  async function refreshCoverage(uid,g,rows=undefined){
    if(!enrichmentEnabled||!active(uid,g)||quotaAt(uid)>now())return;
    if(rows===undefined){try{rows=await listRides(uid);}catch(error){if(isFirestoreQuotaError(error))rememberFirestoreQuota(uid,checkpoints,now());rows=null;}}
    if(!active(uid,g))return;
    if(!Array.isArray(rows))return;
    coverageRows=rows;
    let entries=[];try{entries=await store.list(uid);}catch{entries=[];}
    if(!active(uid,g))return;
    coverage=enrichmentCoverage(rows,entries,{owner:uid,now:now()});
  }
  function publishCoverage(uid,g){if(active(uid,g))for(const fn of listeners)fn(view());}
  /** Start for the signed-in owner (startup / sign-in). Resumes a saved rate-limit pause. */
  async function start(){
    const uid=getOwner();if(!uid)return reset();
    if(owner!==uid){reset();owner=uid;}
    const g=generation;
    const status=getStatus();
    // Pausing enrichment or sync must leave this owner's saved results available.
    if(status?.syncEnabled!==true){try{await loadResults(uid,g,true);}catch{}}
    if(!active(uid,g))return;
    if(status?.syncEnabled!==true){clearTimers();publish(uid,g,{phase:'disabled'});return;}
    const saved=readCheckpoint(uid);
    if(quotaAt(uid)>now()){try{await loadResults(uid,g,true);}catch{}pauseDatabase(uid,g,quotaAt(uid));return;}
    if(saved?.phase==='waiting'&&Number.isFinite(saved.retryAt)&&saved.retryAt>now()){
      try{await loadResults(uid,g,true);}catch{}
      publish(uid,g,{phase:'waiting',pauseReason:saved.pauseReason,retryAt:saved.retryAt,processed:saved.processed??0,remaining:saved.remaining??null,resumed:true});
      schedule(uid,g,saved.retryAt);return;
    }
    try{await loadResults(uid,g,!enrichmentEnabled);}catch{}
    if(quotaAt(uid)>now()){pauseDatabase(uid,g,quotaAt(uid));return;}
    return cycle({reason:'startup'});
  }
  /** Re-check when the tab becomes visible/online again and the 15-minute interval has passed. */
  function resume(){
    const uid=getOwner();if(!uid||uid!==owner||running)return;
    if(getStatus()?.syncEnabled!==true)return;
    if(Number.isFinite(due)&&due>0&&now()>=due)void cycle({reason:'resume'});
  }
  /** Bind the signed-in owner when start() has not (yet) run or a reset cleared it. */
  function bindOwner(){
    const uid=getOwner();if(!uid)return null;
    if(owner!==uid){reset();owner=uid;}
    return uid;
  }
  async function cycle({reason='manual',force=false,index:indexRequest=null}={}){
    // A manual click must never be a silent no-op: bind the owner here instead of
    // depending on an earlier start() (which an auth event or reset may have undone).
    const uid=reason==='manual'||reason==='full-check'?bindOwner():getOwner();
    if(!uid||uid!==owner)return {status:'inactive'};
    if(running)return {status:'busy',phase:state.phase};
    const g=generation;
    const job=(async()=>{
      const status=getStatus();
      if(status?.syncEnabled!==true){clearTimers();coverage=null;coverageRows=null;publish(uid,g,{phase:'disabled'});return;}
      if(!isOnline()){publish(uid,g,{phase:'error',error:'offline',message:'Geen internetverbinding. Wordt automatisch hervat.'});schedule(uid,g,now()+60000);return;}
      if(quotaAt(uid)>now()){pauseDatabase(uid,g,quotaAt(uid));return;}
      clearTimers();due=0;controller=new AbortController();const signal=controller.signal;
      // Phase 1: index (new + recently changed rides; tombstoned rides stay deleted).
      const scan=indexRequest?.mode==='full'||indexRequest?.mode==='year'?indexRequest.mode:'incremental';
      const scanYear=scan==='year'&&Number.isInteger(indexRequest?.year)?indexRequest.year:null;
      publish(uid,g,{phase:'indexing',processed:0,remaining:null,reason,scan,scanYear});
      let index;
      try{index=await runIndex(uid,{shouldContinue:()=>active(uid,g),mode:scan,year:scanYear});}catch(error){if(isFirestoreQuotaError(error)){pauseDatabase(uid,g);return;}index={status:'error',message:clip(error?.message)};}
      if(!active(uid,g))return;
      if(index?.status==='revoked'||index?.status==='disabled'){
        publish(uid,g,{phase:index.status==='disabled'?'disabled':'error',error:index.status,
          message:index.status==='revoked'?'Strava-toegang is verlopen of ingetrokken. Koppel Strava opnieuw via Instellingen.':''});return;}
      if(index?.pauseReason==='database-quota'||isFirestoreQuotaError(index)){pauseDatabase(uid,g,index?.retryAt);return;}
      if(index?.status==='waiting'){const at=Number.isFinite(index.retryAt)&&index.retryAt>now()?index.retryAt:nextStravaWindow(now());
        publish(uid,g,{phase:'waiting',stage:'indexing',retryAt:at,processed:0,remaining:null,scan,scanYear});schedule(uid,g,at);return;}
      if(index?.status!=='done'){publish(uid,g,{phase:'error',error:'index',message:'Index niet afgerond; geen detailverrijking gestart. Probeer later opnieuw.'});schedule(uid,g,now()+interval);return;}
      const indexAdded=Number.isSafeInteger(index?.added)?index.added:0,indexUpdated=Number.isSafeInteger(index?.updated)?index.updated:0;
      if(!enrichmentEnabled){
        publish(uid,g,{phase:'done',detailsPaused:true,scan,scanYear,added:indexAdded,updated:indexUpdated,lastCompletedAt:now(),processed:0});due=0;return;
      }
      try{onIndexed(uid,index);}catch{}
      // Phase 2+3: details, then calculation per ride.
      let rows;
      try{rows=await listRides(uid);}catch(error){if(isFirestoreQuotaError(error)){pauseDatabase(uid,g);return;}rows=null;}
      if(!active(uid,g))return;
      if(!Array.isArray(rows)){coverage=null;coverageRows=null;publish(uid,g,{phase:'error',error:'archive',message:'Ritarchief kon niet worden gelezen. Wordt automatisch opnieuw geprobeerd.',added:indexAdded,updated:indexUpdated});schedule(uid,g,now()+interval);return;}
      const candidates=[...new Map(rows.filter(stravaAnalysisCandidate).map(stravaAnalysisRow).map(r=>[r.id,r])).values()];
      const byId=new Map(candidates.map(r=>[r.id,r]));
      let entries=[];try{entries=await store.list(uid);}catch(error){if(isFirestoreQuotaError(error)){pauseDatabase(uid,g);return;}}
      if(!active(uid,g))return;
      if(quotaAt(uid)>now()){pauseDatabase(uid,g,quotaAt(uid));return;}
      const t=now(),fresh=new Map();const purge=[];
      for(const e of entries){
        if(e.owner!==uid)continue;
        // Purge deleted rides; a changed ride (other fingerprint) is fetched again. No time-based expiry.
        if(!byId.has(e.id))purge.push(e.id);else if(e.fingerprint===rideFingerprint(byId.get(e.id)))fresh.set(e.id,e);else purge.push(e.id);
      }
      if(purge.length){try{await store.remove(uid,purge);}catch{}for(const id of purge){results.delete(id);weatherResults.delete(id);}}
      weatherResults=new Map([...fresh.values()].filter(e=>e.analysis||e.checkpoints||e.metadata).map(e=>[e.id,weatherEntry(e)]));
      await refreshCoverage(uid,g,rows);publishCoverage(uid,g);
      if(quotaAt(uid)>now()){pauseDatabase(uid,g);return;}
      const newest=(a,b)=>String(b.startedAt).localeCompare(String(a.startedAt));
      const missing=candidates.filter(r=>force||!fresh.has(r.id)).sort(newest);
      // Upgrade older derived results after new rides, in bounded batches under the same sync consent and rate limits.
      const upgrades=force?[]:candidates.filter(r=>{const e=fresh.get(r.id);return e?.analysis?.source==='strava-owner-streams'&&!e.unavailable&&!readTrainingSensors(e.analysis.trainingSensors,r.movingSeconds);}).sort(newest).slice(0,TRAINING_SENSOR_UPGRADE_BATCH);
      const pending=[...missing,...upgrades];
      let processed=0,unavailable=0;
      const progress=(phase,extra={})=>publish(uid,g,{phase,scan,scanYear,processed,remaining:pending.length-processed,total:pending.length,unavailable,added:indexAdded,updated:indexUpdated,cached:fresh.size,...extra});
      for(const row of pending){
        if(!active(uid,g)||signal.aborted)return;
        if(quotaAt(uid)>now()){pauseDatabase(uid,g);return;}
        progress('details',{current:row.routeName?clip(row.routeName,80):null});
        let response=null,attempt=0;
        for(;;){
          try{response=await fetchDetails(row.id.slice(14),uid,signal);break;}
          catch(error){
            if(!active(uid,g)||signal.aborted)return;
            if(isFirestoreQuotaError(error)){pauseDatabase(uid,g);return;}
            if(attempt>=MAX_NETWORK_RETRIES){progress('error',{error:'network',message:'Netwerkfout tijdens ritdetails. Wordt automatisch hervat.'});schedule(uid,g,now()+60000);return;}
            attempt++;progress('details',{retrying:attempt});await sleep(2000*attempt);
          }
        }
        if(!active(uid,g))return;
        if(isFirestoreQuotaError(response?.data)){pauseDatabase(uid,g);return;}
        if(response?.status===429){const at=Number.isFinite(response.retryAt)&&response.retryAt>now()?response.retryAt:nextStravaWindow(now());
          progress('waiting',{stage:'details',retryAt:at});schedule(uid,g,at);return;}
        if(response?.status===401||response?.status===403){progress('error',{error:'access',message:'Strava-toegang is verlopen of ingetrokken. Koppel Strava opnieuw via Instellingen.'});return;}
        if(response&&!response.ok&&response.status!==404&&response.status>=500){
          progress('error',{error:'server',message:'Strava-details tijdelijk niet beschikbaar. Wordt automatisch hervat.'});schedule(uid,g,now()+5*60000);return;}
        const base={owner:uid,id:row.id,fingerprint:rideFingerprint(row),fetchedAt:now()};
        const prior=!force?fresh.get(row.id):null;
        const hasActivity=Boolean(response?.ok&&response.data?.activity);
        let analysis=null,labels=null,observations=null;
        if(hasActivity&&response.data?.streams){
          progress('calculating',{current:row.routeName?clip(row.routeName,80):null});
          try{analysis=await analyze(row,response.data);}catch{analysis=null;}
        }
        if(!active(uid,g))return;
        const locations=hasActivity&&Array.isArray(response.data.locations)&&stravaRideType(row)==='outdoor'?response.data.locations:[];
        if(locations.length&&lookupPlaces){try{labels=await lookupPlaces(uid,locations,signal);}catch{labels=null;}}
        if(!active(uid,g))return;
        if(locations.length&&lookupWeather){try{observations=await lookupWeather(locations,signal);}catch{observations=null;}}
        if(!active(uid,g))return;
        let entry={...base,unavailable:!analysis,reason:analysis?null:response?.status===404?'not-found':hasActivity?'no-usable-streams':'no-streams',analysis,checkpoints:compactCheckpoints(locations,labels,observations),metadata:hasActivity?response.data.activity.stravaDetailMetadata??null:null};
        if(prior?.analysis){
          const trainingSensors=entry.analysis?.trainingSensors??{version:TRAINING_SENSOR_VERSION,heartRate:[],power:[],unavailable:true};
          entry={...prior,...entry,unavailable:false,reason:null,analysis:{...prior.analysis,...(entry.analysis??{}),trainingSensors},checkpoints:entry.checkpoints??prior.checkpoints,metadata:entry.metadata??prior.metadata};
        }
        if(entry.unavailable)unavailable++;
        try{await store.put(uid,entry);}catch{}
        if(!active(uid,g))return;
        if(quotaAt(uid)>now()){pauseDatabase(uid,g,quotaAt(uid));return;}
        if(entry.analysis)results.set(entry.id,{...entry.analysis,checkpoints:entry.checkpoints,metadata:entry.metadata});
        if(entry.analysis||entry.checkpoints||entry.metadata)weatherResults.set(entry.id,weatherEntry(entry));
        processed++;
        const limit=nearLimit(response?.data?.rateLimit);
        if(processed%5===0||processed===pending.length||limit){await refreshCoverage(uid,g,rows);publishCoverage(uid,g);}
        if(limit){const at=nextStravaWindow(now(),limit==='daily');progress('waiting',{stage:'details',retryAt:at});onResults(uid);schedule(uid,g,at);return;}
        if(processed%5===0)onResults(uid);
        if(processed<pending.length)await sleep(pace);
      }
      if(!active(uid,g))return;
      onResults(uid);
      await refreshCoverage(uid,g,rows);
      if(quotaAt(uid)>now()){pauseDatabase(uid,g);return;}
      progress('done',{lastCompletedAt:now()});
      if(periodic)schedule(uid,g,now()+interval);else due=0;
    })();
    running=job;
    try{await job;}finally{if(running===job){running=null;controller=null;}}
    return active(uid,g)?{status:state.phase,phase:state.phase,error:state.error??null,retryAt:state.retryAt??null,added:state.added??0,updated:state.updated??0,processed:state.processed??0}:{status:'inactive'};
  }
  async function disable(){
    const uid=owner;if(!uid)return;
    generation++;controller?.abort();clearTimers();running=null;due=0;
    // Disabling synchronization leaves previously saved enrichment intact.
    coverage=null;coverageRows=null;
    try{checkpoints?.removeItem(ckKey(uid));}catch{}
    if(uid===getOwner()){state={owner:uid,phase:'disabled',detailsPaused:true,updatedAt:now()};for(const fn of listeners)fn(view());onResults(uid);}
  }
  return {start,resume,cycle,reset,disable,
    // Accept one explicitly requested saved entry in memory. Never upload it.
    acceptSaved(uid,entry){
      if(!active(uid,generation)||entry?.owner!==uid||!ENRICHMENT_ID.test(entry.id||''))return false;
      if(entry.analysis&&!entry.unavailable)results.set(entry.id,{...entry.analysis,checkpoints:entry.checkpoints??null,metadata:entry.metadata??null});
      if(entry.analysis||entry.checkpoints||entry.metadata)weatherResults.set(entry.id,weatherEntry(entry));
      onResults(uid);return true;
    },
    isRunning:()=>Boolean(running),
    get state(){return view();},
    snapshotFor:uid=>uid&&state.owner===uid&&getOwner()===uid?view():{owner:null,phase:'idle'},
    /** Recount coverage on demand (e.g. when the popup opens). */
    async refreshCoverage(){const uid=owner;if(!uid)return null;const g=generation;await refreshCoverage(uid,g);publishCoverage(uid,g);return coverage;},
    getResults:uid=>uid&&uid===owner&&uid===getOwner()?[...results.values()]:[],
    getWeatherResults:uid=>uid&&uid===owner&&uid===getOwner()?[...weatherResults.values()]:[],
    subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn);}};
}

/** Dutch/English tile text for the automatic processor. Never invents a total.
 * `live` is the running index progress ({mode,year,added,updated,debug}) so the
 * indexing phase can show the batch/page and what was saved so far. */
export function autoSyncTileText(s,nl=true,fmt=ms=>new Date(ms).toLocaleTimeString(nl?'nl-NL':'en-GB',{hour:'2-digit',minute:'2-digit'}),live=null){
  const t=(a,b)=>nl?a:b;if(!s||!s.phase||s.phase==='idle')return null;
  const counts=()=>{const parts=[];if(Number.isSafeInteger(s.processed))parts.push(s.processed+t(' verwerkt',' processed'));
    if(Number.isSafeInteger(s.remaining))parts.push(s.remaining+t(' resterend',' remaining'));return parts.join(' · ');};
  const changes=()=>{const parts=[];if(s.added)parts.push('+'+s.added+t(' nieuw',' new'));if(s.updated)parts.push(s.updated+t(' bijgewerkt',' updated'));return parts.join(' · ');};
  const ride=()=>s.current?t('rit ','ride ')+'“'+s.current+'”':'';
  const scanText=()=>s.scan==='full'?t('volledige controle alle jaren','full check all years'):s.scan==='year'?t('controle jaar ','check year ')+(s.scanYear??''):t('nieuwe + gewijzigde ritten (14 dagen)','new + changed rides (14 days)');
  const pct=Number.isSafeInteger(s.total)&&s.total>0&&Number.isSafeInteger(s.processed)?Math.min(100,Math.round(s.processed/s.total*100)):null;
  switch(s.phase){
    case 'indexing':{const batch=live&&live.debug?(live.debug.pages||0)+(live.debug.partialBatches||0)+1:null;
      const got=[];if(live?.added)got.push('+'+live.added+t(' nieuw',' new'));if(live?.updated)got.push(live.updated+t(' bijgewerkt',' updated'));
      return {state:'running',badge:s.scan==='full'||s.scan==='year'?t('Volledige sync-check','Full sync check'):t('Indexeren','Indexing'),
        when:t('Stap 1/3 · ','Step 1/3 · ')+scanText()+(batch?t(' · batch ',' · batch ')+batch:'')+'…',fresh:got.join(' · '),progress:null};}
    case 'details':return {state:'running',badge:t('Details ophalen','Fetching details'),
      when:(s.retrying?t('Netwerk, opnieuw '+s.retrying+'/3 · ','Network, retry '+s.retrying+'/3 · '):t('Stap 2/3 · ','Step 2/3 · '))+[ride(),counts()].filter(Boolean).join(' · ')+(pct!==null?' · '+pct+'%':''),fresh:changes(),progress:pct};
    case 'calculating':return {state:'running',badge:t('Berekenen','Calculating'),
      when:t('Stap 3/3 · streams, plaats en weer','Step 3/3 · streams, places and weather')+(ride()?' · '+ride():'')+(counts()?' · '+counts():''),fresh:changes(),progress:pct};
    case 'waiting':return {state:'waiting',badge:s.pauseReason==='database-quota'?t('Databaselimiet','Database quota'):t('Strava-pauze','Strava pause'),when:(s.pauseReason==='database-quota'?t('Firebase daglimiet · hervat na ','Firebase daily quota · resumes after '):t('API-limiet · hervat om ','API limit · resumes at '))+(Number.isFinite(s.retryAt)?fmt(s.retryAt):'–')+(counts()?' · '+counts():''),progress:pct};
    case 'done':{if(s.detailsPaused)return {state:'idle',badge:t('Basisritten bijgewerkt','Basic rides updated'),when:t('Details tijdelijk gepauzeerd; opgeslagen resultaten behouden.','Details temporarily paused; stored results retained.'),fresh:changes(),progress:null};const extra=[];if(s.added)extra.push('+'+s.added+t(' nieuw',' new'));if(s.updated)extra.push(s.updated+t(' bijgewerkt',' updated'));
      if(s.unavailable)extra.push(s.unavailable+t(' zonder meetreeks',' without streams'));
      const scope=s.scan==='full'?t('volledige controle','full check'):s.scan==='year'?t('controle ','check ')+(s.scanYear??''):'';
      return {state:'idle',badge:t('Bijgewerkt','Up to date'),when:(scope?scope+' · ':'')+t('klaar om ','done at ')+(Number.isFinite(s.lastCompletedAt)?fmt(s.lastCompletedAt):'–')+(s.processed?' · '+s.processed+t(' verwerkt',' processed'):''),fresh:extra.join(' · '),progress:null};}
    case 'error':{const why={offline:t('Geen internet · wordt automatisch hervat','Offline · resumes automatically'),
      revoked:t('Strava-toegang verlopen · koppel opnieuw in Instellingen','Strava access expired · reconnect in Settings'),
      access:t('Strava-toegang verlopen · koppel opnieuw in Instellingen','Strava access expired · reconnect in Settings'),
      network:t('Netwerkfout · wordt automatisch hervat','Network error · resumes automatically'),
      server:t('Strava tijdelijk onbereikbaar · hervat over 5 min','Strava temporarily unavailable · resumes in 5 min'),
      archive:t('Ritarchief niet leesbaar · nieuwe poging over 15 min','Ride archive unavailable · retry in 15 min'),
      index:t('Index niet afgerond · nieuwe poging over 15 min','Index not finished · retry in 15 min')}[s.error];
      return {state:'error',badge:t('Gestopt','Stopped'),when:why||s.message||t('Verwerking gestopt · wordt opnieuw geprobeerd','Processing stopped · will retry'),progress:null};}
    default:return null;
  }
}
