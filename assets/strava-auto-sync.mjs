import {stravaAnalysisCandidate,summarizeStravaStreams,nextStravaWindow} from './strava-stream-analysis.mjs?v=1';
import {stravaCheckpointColumns} from './strava-enrichment-columns.mjs';

/**
 * Fully automatic Strava processing while the app is open and Strava sync is on.
 * The single Strava sync toggle covers indexing, ride details, streams, places and weather.
 *
 * One cycle = three visible phases:
 *  1. indexeren   – incremental index check (new rides + recently changed rides)
 *  2. details     – fetch missing/expired ride details and streams, one ride at a time
 *  3. berekenen   – derive efforts/climbs, local place labels and station weather
 * Cycles run at startup/sign-in and every 15 minutes, independent of the map feature,
 * and keep running on every page of the open app. Progress is owner-scoped: a logout
 * or account switch aborts work and clears the published state.
 *
 * Storage follows the Strava cache rule: per-ride detail results are kept under the
 * owner's key for at most DETAIL_CACHE_TTL_MS (7 days) and then refreshed; rides that
 * disappear from the archive are purged. Raw streams and coordinates are never stored.
 * Tokens stay on the server; this module only calls the authenticated app endpoints.
 */
export const AUTO_SYNC_INTERVAL_MS=15*60*1000;
export const DETAIL_CACHE_TTL_MS=7*24*60*60*1000;
export const MAX_NETWORK_RETRIES=3;
export const AUTO_PHASES=Object.freeze(['idle','indexing','details','calculating','waiting','done','error','disabled']);
const RATE_MARGIN=4;

/** Fingerprint of the summary fields that make a cached result belong to this ride version. */
export function rideFingerprint(r){
  return [r?.id,r?.startedAt,Math.round(Number(r?.distanceMeters)||0),Number(r?.movingSeconds)||0,Number(r?.elapsedSeconds)||0].join('|');
}
const clip=(v,n=200)=>String(v??'').slice(0,n);

/** Per checkpoint (start/middle/finish) place and weather columns, without coordinates.
 * Values the source does not provide stay null; nothing is estimated here. */
export function compactCheckpoints(points,labels,observations){
  if(!Array.isArray(points)||!points.length)return null;
  return points.slice(0,3).map(p=>{
    const kind=clip(p?.kind,20)||null;
    const columns=stravaCheckpointColumns(Array.isArray(labels)?labels.find(l=>l?.kind===p?.kind):null,
      Array.isArray(observations)?observations.find(o=>o?.kind===p?.kind):null,null);
    delete columns.latitude;delete columns.longitude;
    return {kind,...columns};
  });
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

function nearLimit(rate){
  const f=Number.isFinite;
  const daily=f(rate?.readLimitDaily)&&f(rate?.readUsageDaily)&&rate.readUsageDaily>=rate.readLimitDaily-RATE_MARGIN;
  const short=f(rate?.readLimit15Min)&&f(rate?.readUsage15Min)&&rate.readUsage15Min>=rate.readLimit15Min-RATE_MARGIN;
  return daily?'daily':short?'short':null;
}

export function createStravaAutoSync({getOwner,getStatus,runIndex,listRides,fetchDetails,analyze=summarizeStravaStreams,
  lookupPlaces=null,lookupWeather=null,store=createMemoryAutoStore(),checkpoints=globalThis.localStorage,isOnline=()=>true,
  onResults=()=>{},onIndexed=()=>{},now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms)),setTimer=setTimeout,clearTimer=clearTimeout,
  interval=AUTO_SYNC_INTERVAL_MS,pace=1500,ttl=DETAIL_CACHE_TTL_MS}){
  let owner=null,generation=0,running=null,timer=null,due=0,controller=null,results=new Map();
  let state={owner:null,phase:'idle'};const listeners=new Set();
  const ckKey=uid=>'vride-strava-auto:'+uid;
  const readCheckpoint=uid=>{try{const v=JSON.parse(checkpoints?.getItem(ckKey(uid))||'null');return v&&typeof v==='object'&&v.owner===uid?v:null;}catch{return null;}};
  const writeCheckpoint=(uid,v)=>{try{checkpoints?.setItem(ckKey(uid),JSON.stringify({...v,owner:uid,savedAt:now()}));}catch{}};
  const active=(uid,g)=>!!uid&&uid===owner&&uid===getOwner()&&g===generation;
  function publish(uid,g,next){
    if(!active(uid,g))return;
    state={owner:uid,...next,updatedAt:now()};
    if(['waiting','done','error','disabled'].includes(state.phase))writeCheckpoint(uid,state);
    for(const fn of listeners)fn({...state});
  }
  function clearTimers(){if(timer!==null)clearTimer(timer);timer=null;}
  function schedule(uid,g,at){
    clearTimers();if(!active(uid,g))return;due=at;
    timer=setTimer(()=>{timer=null;if(active(uid,g))void cycle({reason:'timer'});},Math.min(2147483647,Math.max(1000,at-now())));
  }
  function reset(){
    generation++;controller?.abort();controller=null;clearTimers();running=null;owner=null;due=0;results=new Map();
    state={owner:null,phase:'idle'};for(const fn of listeners)fn({...state});
  }
  async function loadResults(uid,g){
    const entries=await store.list(uid);if(!active(uid,g))return;
    results=new Map(entries.filter(e=>e.owner===uid&&e.analysis&&!e.unavailable).map(e=>[e.id,{...e.analysis,checkpoints:e.checkpoints??null,metadata:e.metadata??null}]));
    onResults(uid);
  }
  /** Start for the signed-in owner (startup / sign-in). Resumes a saved rate-limit pause. */
  async function start(){
    const uid=getOwner();if(!uid)return reset();
    if(owner!==uid){reset();owner=uid;}
    const g=generation;
    const status=getStatus();
    if(status?.syncEnabled!==true){clearTimers();publish(uid,g,{phase:'disabled'});return;}
    try{await loadResults(uid,g);}catch{}
    const saved=readCheckpoint(uid);
    if(saved?.phase==='waiting'&&Number.isFinite(saved.retryAt)&&saved.retryAt>now()){
      publish(uid,g,{phase:'waiting',retryAt:saved.retryAt,processed:saved.processed??0,remaining:saved.remaining??null,resumed:true});
      schedule(uid,g,saved.retryAt);return;
    }
    return cycle({reason:'startup'});
  }
  /** Re-check when the tab becomes visible/online again and the 15-minute interval has passed. */
  function resume(){
    const uid=getOwner();if(!uid||uid!==owner||running)return;
    if(getStatus()?.syncEnabled!==true)return;
    if(now()>=due)void cycle({reason:'resume'});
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
      if(status?.syncEnabled!==true){clearTimers();publish(uid,g,{phase:'disabled'});return;}
      if(!isOnline()){publish(uid,g,{phase:'error',error:'offline',message:'Geen internetverbinding. Wordt automatisch hervat.'});schedule(uid,g,now()+60000);return;}
      clearTimers();controller=new AbortController();const signal=controller.signal;
      // Phase 1: index (new + recently changed rides; tombstoned rides stay deleted).
      const scan=indexRequest?.mode==='full'||indexRequest?.mode==='year'?indexRequest.mode:'incremental';
      const scanYear=scan==='year'&&Number.isInteger(indexRequest?.year)?indexRequest.year:null;
      publish(uid,g,{phase:'indexing',processed:0,remaining:null,reason,scan,scanYear});
      let index;
      try{index=await runIndex(uid,{shouldContinue:()=>active(uid,g),mode:scan,year:scanYear});}catch(error){index={status:'error',message:clip(error?.message)};}
      if(!active(uid,g))return;
      if(index?.status==='revoked'||index?.status==='disabled'){
        publish(uid,g,{phase:index.status==='disabled'?'disabled':'error',error:index.status,
          message:index.status==='revoked'?'Strava-toegang is verlopen of ingetrokken. Koppel Strava opnieuw via Instellingen.':''});return;}
      if(index?.status==='waiting'){const at=Number.isFinite(index.retryAt)&&index.retryAt>now()?index.retryAt:nextStravaWindow(now());
        publish(uid,g,{phase:'waiting',stage:'indexing',retryAt:at,processed:0,remaining:null,scan,scanYear});schedule(uid,g,at);return;}
      const indexAdded=Number.isSafeInteger(index?.added)?index.added:0,indexUpdated=Number.isSafeInteger(index?.updated)?index.updated:0;
      try{onIndexed(uid,index);}catch{}
      // Phase 2+3: details, then calculation per ride.
      let rows;
      try{rows=await listRides(uid);}catch{rows=null;}
      if(!active(uid,g))return;
      if(!Array.isArray(rows)){publish(uid,g,{phase:'error',error:'archive',message:'Ritarchief kon niet worden gelezen. Wordt automatisch opnieuw geprobeerd.',added:indexAdded,updated:indexUpdated});schedule(uid,g,now()+interval);return;}
      const candidates=[...new Map(rows.filter(stravaAnalysisCandidate).map(r=>[r.id,r])).values()];
      const byId=new Map(candidates.map(r=>[r.id,r]));
      let entries=[];try{entries=await store.list(uid);}catch{}
      if(!active(uid,g))return;
      const t=now(),fresh=new Map();const purge=[];
      for(const e of entries){
        if(e.owner!==uid)continue;
        // Purge deleted rides and expired cache entries (Strava cache rule).
        if(!byId.has(e.id)||!(e.expiresAt>t))purge.push(e.id);else if(e.fingerprint===rideFingerprint(byId.get(e.id)))fresh.set(e.id,e);else purge.push(e.id);
      }
      if(purge.length){try{await store.remove(uid,purge);}catch{}for(const id of purge)results.delete(id);}
      const pending=candidates.filter(r=>force||!fresh.has(r.id)).sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)));
      let processed=0,unavailable=0;
      const progress=(phase,extra={})=>publish(uid,g,{phase,scan,scanYear,processed,remaining:pending.length-processed,total:pending.length,unavailable,added:indexAdded,updated:indexUpdated,cached:fresh.size,...extra});
      for(const row of pending){
        if(!active(uid,g)||signal.aborted)return;
        progress('details',{current:row.routeName?clip(row.routeName,80):null});
        let response=null,attempt=0;
        for(;;){
          try{response=await fetchDetails(row.id.slice(14),uid,signal);break;}
          catch(error){
            if(!active(uid,g)||signal.aborted)return;
            if(attempt>=MAX_NETWORK_RETRIES){progress('error',{error:'network',message:'Netwerkfout tijdens ritdetails. Wordt automatisch hervat.'});schedule(uid,g,now()+60000);return;}
            attempt++;progress('details',{retrying:attempt});await sleep(2000*attempt);
          }
        }
        if(!active(uid,g))return;
        if(response?.status===429){const at=Number.isFinite(response.retryAt)&&response.retryAt>now()?response.retryAt:nextStravaWindow(now());
          progress('waiting',{stage:'details',retryAt:at});schedule(uid,g,at);return;}
        if(response?.status===401||response?.status===403){progress('error',{error:'access',message:'Strava-toegang is verlopen of ingetrokken. Koppel Strava opnieuw via Instellingen.'});return;}
        if(response&&!response.ok&&response.status!==404&&response.status>=500){
          progress('error',{error:'server',message:'Strava-details tijdelijk niet beschikbaar. Wordt automatisch hervat.'});schedule(uid,g,now()+5*60000);return;}
        const base={owner:uid,id:row.id,fingerprint:rideFingerprint(row),fetchedAt:now(),expiresAt:now()+ttl};
        let entry;
        if(!response?.ok||!response.data?.activity||!response.data?.streams){
          // Missing streams/sensors: keep the gap explicit; no endless retries before the TTL.
          entry={...base,unavailable:true,reason:response?.status===404?'not-found':'no-streams',analysis:null,checkpoints:null,
            metadata:response?.data?.activity?.stravaDetailMetadata??null};unavailable++;
        }else{
          progress('calculating',{current:row.routeName?clip(row.routeName,80):null});
          let analysis=null;
          try{analysis=await analyze(row,response.data);}catch{analysis=null;}
          if(!active(uid,g))return;
          const locations=Array.isArray(response.data.locations)&&row.type==='outdoor'?response.data.locations:[];
          let labels=null,observations=null;
          if(locations.length&&lookupPlaces){try{labels=await lookupPlaces(uid,locations,signal);}catch{labels=null;}}
          if(!active(uid,g))return;
          if(locations.length&&lookupWeather){try{observations=await lookupWeather(locations,signal);}catch{observations=null;}}
          if(!active(uid,g))return;
          const checkpoints=compactCheckpoints(locations,labels,observations);
          entry={...base,unavailable:!analysis,reason:analysis?null:'no-usable-streams',analysis,checkpoints,
            metadata:response.data.activity?.stravaDetailMetadata??null};
          if(!analysis)unavailable++;
        }
        try{await store.put(uid,entry);}catch{}
        if(!active(uid,g))return;
        if(entry.analysis)results.set(entry.id,{...entry.analysis,checkpoints:entry.checkpoints,metadata:entry.metadata});
        processed++;
        const limit=nearLimit(response?.data?.rateLimit);
        if(limit){const at=nextStravaWindow(now(),limit==='daily');progress('waiting',{stage:'details',retryAt:at});onResults(uid);schedule(uid,g,at);return;}
        if(processed%5===0)onResults(uid);
        if(processed<pending.length)await sleep(pace);
      }
      if(!active(uid,g))return;
      onResults(uid);
      progress('done',{lastCompletedAt:now()});
      schedule(uid,g,now()+interval);
    })();
    running=job;
    try{await job;}finally{if(running===job){running=null;controller=null;}}
    return active(uid,g)?{status:state.phase,phase:state.phase,error:state.error??null,retryAt:state.retryAt??null,added:state.added??0,updated:state.updated??0,processed:state.processed??0}:{status:'inactive'};
  }
  async function disable(){
    const uid=owner;if(!uid)return;
    generation++;controller?.abort();clearTimers();running=null;results=new Map();
    try{await store.clear(uid);}catch{}
    try{checkpoints?.removeItem(ckKey(uid));}catch{}
    if(uid===getOwner()){state={owner:uid,phase:'disabled',updatedAt:now()};for(const fn of listeners)fn({...state});}
  }
  return {start,resume,cycle,reset,disable,
    isRunning:()=>Boolean(running),
    get state(){return {...state};},
    snapshotFor:uid=>uid&&state.owner===uid&&getOwner()===uid?{...state}:{owner:null,phase:'idle'},
    getResults:uid=>uid&&uid===owner&&uid===getOwner()?[...results.values()]:[],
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
    case 'waiting':return {state:'waiting',badge:t('Strava-pauze','Strava pause'),when:t('API-limiet · hervat om ','API limit · resumes at ')+(Number.isFinite(s.retryAt)?fmt(s.retryAt):'–')+(counts()?' · '+counts():''),progress:pct};
    case 'done':{const extra=[];if(s.added)extra.push('+'+s.added+t(' nieuw',' new'));if(s.updated)extra.push(s.updated+t(' bijgewerkt',' updated'));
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
