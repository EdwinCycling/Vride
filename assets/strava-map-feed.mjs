import {decodeStravaPolyline} from './strava-map-geometry.mjs';
export const STRAVA_MAP_CONSENT='strava-own-route-map-v1';
const validId=id=>typeof id==='string'&&/^strava-export-[1-9]\d{0,29}$/.test(id);
const eligible=r=>r?.rideType==='outdoor'&&validId(r.id)&&['strava-api','strava-export'].includes(r.source)&&!r.archiveDeleteRetryOnly;

/** Owner-scoped, memory-only cache. The server verifies Strava ownership and
 * consent on every page. Only rides still present in the vRide archive are shown. */
export function createStravaMapFeed({getOwner,request,getArchiveRows,now=Date.now,
  sleep=ms=>new Promise(r=>setTimeout(r,ms)),setTimer=setTimeout,clearTimer=clearTimeout,autoRefresh=true}={}){
  let owner=null,status=null,phase='checking',rides=new Map(),allowed=new Set(),listeners=new Set();
  let generation=0,running=null,job=null,lastBefore=null,timer=null,pending=false,message='',retryAt=null,revision=0;
  const active=(uid,g)=>!!uid&&uid===getOwner()&&uid===owner&&g===generation;
  function snapshot(){return {phase,message,retryAt,revision,loaded:rides.size,
    archiveCount:allowed.size,rides:[...rides.values()],canEnable:!!status?.syncEnabled,enabled:status?.mapEnabled===true&&status?.syncEnabled===true,
    configured:status?.configured===true,syncEnabled:status?.syncEnabled===true,localRuntime:status?.localRuntime===true};}
  function emit(){const s=snapshot();for(const listener of listeners)listener(s);}
  function stop(){generation++;if(timer!==null)clearTimer(timer);timer=null;running=null;job=null;pending=false;
    rides.clear();allowed.clear();lastBefore=null;retryAt=null;message='';revision++;}
  function reset(){stop();owner=null;status=null;phase='checking';emit();}
  function configure(next){
    const uid=getOwner();
    if(!uid){reset();return;}
    if(owner!==uid){stop();owner=uid;status=null;}
    const wasEnabled=status?.mapEnabled===true&&status?.syncEnabled===true;
    status=next;
    if(!next?.mapEnabled||!next?.syncEnabled){
      if(wasEnabled||running||rides.size)stop();
      phase=!next?'unavailable':!next.configured?'unavailable':!next.syncEnabled?'connect':'consent';
      message='';emit();return;
    }
    if(!wasEnabled){phase='idle';emit();if(autoRefresh)void refresh();}
  }
  async function reconcile(){
    const uid=owner,g=generation;if(!active(uid,g)||!status?.mapEnabled)return false;
    const rows=await getArchiveRows();if(!active(uid,g))return false;
    if(!Array.isArray(rows))throw Error('Archive unavailable');
    allowed=new Set(rows.filter(eligible).map(r=>r.id));
    for(const id of rides.keys())if(!allowed.has(id)){rides.delete(id);revision++;}
    return true;
  }
  async function refreshArchive(){
    try{if(await reconcile())emit();}catch{/* Keep the last confirmed archive until it can be read again. */}
  }
  function waitUntil(at){
    if(timer!==null)clearTimer(timer);
    const uid=owner,g=generation;retryAt=at;phase='waiting';message=autoRefresh?'Aanvraaglimiet bereikt. De kaart gaat automatisch verder.':'Aanvraaglimiet bereikt. Vernieuw de kaart later zelf.';emit();
    if(!autoRefresh)return;
    timer=setTimer(async()=>{
      timer=null;const task=running;if(task)await task;
      if(active(uid,g)){if(running===task)running=null;void refresh();}
    },Math.min(2147483647,Math.max(1000,at-now())));
  }
  async function refresh({full=false,queueIfRunning=true}={}){
    const uid=owner,g=generation;
    if(!active(uid,g)||!status?.mapEnabled||!status.syncEnabled)return;
    if(running){if(queueIfRunning)pending=true;return running;}
    if(retryAt&&now()<retryAt){waitUntil(retryAt);return;}
    if(timer!==null)clearTimer(timer);timer=null;retryAt=null;
    const task=(async()=>{
      try{
        phase='loading';message='Eigen Strava-ritten ophalen…';emit();
        if(!await reconcile()||!active(uid,g))return;
        if(full){rides.clear();lastBefore=null;job=null;revision++;}
        if(!job)job={page:1,before:Math.floor(now()/1000),after:lastBefore===null?null:Math.max(0,lastBefore-172800)};
        for(let n=0;n<10000;n++){
          if(!active(uid,g))return;
          const q=new URLSearchParams({page:String(job.page),before:String(job.before)});
          if(job.after!==null)q.set('after',String(job.after));
          const response=await request('/api/strava/map-page?'+q);
          if(!active(uid,g))return;
          let data;try{data=await response.json();}catch{data={};}if(!active(uid,g))return;
          if(response.status===429){
            const header=response.headers?.get('Retry-After'),seconds=Number(header),date=Date.parse(header||'');
            const fallback=Number.isFinite(seconds)&&seconds>0?now()+seconds*1000:Number.isFinite(date)?date:now()+60000;
            waitUntil(Number.isFinite(data?.retryAt)&&data.retryAt>now()?data.retryAt:Math.max(now()+1000,fallback));return;
          }
          if(response.status===401||response.status===403){stop();status={...status,mapEnabled:false};phase='access';
            message='Strava-toegang is gewijzigd. Controleer de koppeling.';emit();return;}
          if(!response.ok||!Array.isArray(data.rides)||typeof data.hasMore!=='boolean')throw Error('Strava routegegevens niet beschikbaar.');
          for(const row of data.rides){
            if(!validId(row?.id))continue;
            if(!allowed.has(row.id)||!Number.isFinite(Date.parse(row.startedAt))||!decodeStravaPolyline(row.polyline).length){if(rides.delete(row.id))revision++;continue;}
            rides.set(row.id,{id:row.id,startedAt:row.startedAt,name:String(row.name||'Strava-rit').slice(0,200),polyline:row.polyline,
              ...(Number.isSafeInteger(row.groupSize)&&row.groupSize>0?{groupSize:row.groupSize}:{})});
            revision++;
          }
          message='Strava-pagina '+job.page+' verwerkt';emit();
          if(!data.hasMore){lastBefore=job.before;job=null;phase='ready';message='Kaart bijgewerkt';emit();return;}
          job.page++;
          if(Number.isFinite(data.retryAt)){waitUntil(data.retryAt);return;}
          await sleep(600);
        }
        throw Error('Strava-paginering overschrijdt de limiet.');
      }catch(error){if(active(uid,g)){phase='error';message=error?.message||'Kaart kon niet worden bijgewerkt.';emit();}}
    })();
    running=task;
    try{await task;}finally{if(running===task){running=null;if(pending){pending=false;if(phase==='ready')void refresh();}}}
  }
  async function setEnabled(enabled){
    const uid=getOwner(),g=generation;if(!uid||uid!==owner||!status?.syncEnabled)throw Error('Koppel eerst Strava.');
    const response=await request('/api/strava/'+(enabled?'enable-map':'disable-map'),{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({consentVersion:STRAVA_MAP_CONSENT})});
    const data=await response.json();if(!active(uid,g))return;
    if(!response.ok||data.mapEnabled!==enabled)throw Error('Toestemming kon niet worden gewijzigd.');
    configure({...status,mapEnabled:enabled});if(enabled&&!autoRefresh)void refresh();
  }
  function resume(){
    if(autoRefresh&&phase==='ready'&&lastBefore!==null&&Math.floor(now()/1000)-lastBefore>=900)void refresh();
  }
  function subscribe(listener){listeners.add(listener);listener(snapshot());return()=>listeners.delete(listener);}
  return {configure,reset,refresh,refreshArchive,resume,setEnabled,subscribe,snapshot,
    getRidesForOwner:uid=>uid&&owner===uid&&getOwner()===uid&&status?.mapEnabled?[...rides.values()]:[]};
}

/** Check for new rides while the app is open, only after map consent. */
export function createStravaMapUpdater({feed,getOwner,syncArchive,isOnline=()=>true,now=Date.now,
  setTimer=setTimeout,clearTimer=clearTimeout,interval=900000}){
  let owner=null,due=0,timer=null,running=false,closed=false;
  const active=uid=>!closed&&!!uid&&uid===getOwner()&&uid===owner&&feed.snapshot().enabled;
  function arm(){
    const uid=getOwner(),enabled=feed.snapshot().enabled;
    if(closed||!uid||!enabled){if(timer!==null)clearTimer(timer);timer=null;owner=null;due=0;return;}
    if(uid!==owner){if(timer!==null)clearTimer(timer);timer=null;owner=uid;due=now()+interval;}
    if(timer===null&&!running)timer=setTimer(()=>{timer=null;void resume();},Math.max(1000,due-now()));
  }
  async function resume(){
    const uid=owner;if(!active(uid)||running)return;
    if(now()<due){arm();return;}
    if(timer!==null)clearTimer(timer);timer=null;
    const phase=feed.snapshot().phase;
    if(!isOnline()||!['ready','error'].includes(phase)){due=now()+interval;arm();return;}
    running=true;
    try{await syncArchive();if(active(uid))await feed.refresh({queueIfRunning:false});}
    catch{/* Retry at the next interval while the app remains open. */}
    finally{running=false;if(active(uid))due=now()+interval;arm();}
  }
  const unsubscribe=feed.subscribe(arm);
  return {resume,destroy(){closed=true;unsubscribe();arm();}};
}
