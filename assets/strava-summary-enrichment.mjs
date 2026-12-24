const known=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const nextStravaWindow=(ms,daily=false)=>{const span=daily?86400000:900000;return (Math.floor(ms/span)+1)*span+1000;};
/** Use only the same owner's matching activities. Never replace recorded values. */
export function mergeStravaSummaryMetrics(rows,metrics){
 return rows.map(row=>{
  const extra=metrics.get(row.id);if(!extra||!['strava-api','strava-export'].includes(row.source))return row;
  const start=Date.parse(row.startedAt),remote=Date.parse(extra.startedAt),a=row.distanceMeters,b=extra.distanceMeters;
  if(![start,remote,a,b].every(Number.isFinite)||Math.abs(start-remote)>120000||Math.abs(a-b)>Math.max(50,Math.min(500,a*.03)))return row;
  const result={...row};for(const key of ['sufferScore','prCount','kudosCount','groupSize'])if(!known(result[key])&&known(extra[key]))result[key]=extra[key];
  return result;
 });
}

/** Background, owner-scoped summary enrichment. Results stay in this session.
 * One Strava page supplies up to 200 activities. Respect rate-limit windows. */
export function createStravaSummaryEnrichment({getOwner,request,requestDetail,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,
 pause=()=>new Promise(resolve=>setTimeout(resolve,700))}={}){
 let owner=null,controller=null,task=null,timer=null,nextPage=1,complete=false,state={phase:'idle'},metrics=new Map();
 let detailController=null,detailTask=null,detailTimer=null,detailQueue=[],detailPosition=0,detailState={phase:'idle'},attempted=new Set();
 const listeners=new Set(),publish=s=>{state=s;for(const listener of listeners)listener({...s});};
 const publishDetail=s=>{detailState=s;for(const listener of listeners)listener({...state});};
 function reset(){controller?.abort();detailController?.abort();if(timer!==null)clearTimer(timer);if(detailTimer!==null)clearTimer(detailTimer);timer=detailTimer=null;task=detailTask=null;owner=null;nextPage=1;complete=false;metrics=new Map();detailQueue=[];detailPosition=0;attempted=new Set();detailState={phase:'idle'};publish({phase:'idle'});}
 function start(){
  const uid=getOwner();if(!uid||typeof request!=='function')return Promise.resolve();
  if(owner!==uid){reset();owner=uid;}
  if(task||complete||state.phase==='waiting'&&now()<state.retryAt)return task||Promise.resolve();
  const signal=(controller=new AbortController()).signal;
  const active=()=>!signal.aborted&&owner===uid&&getOwner()===uid;
  const waitUntil=retryAt=>{publish({phase:'waiting',page:nextPage,loaded:metrics.size,retryAt});
   timer=setTimer(()=>{timer=null;if(active()){if(task)void task.finally(()=>{if(active())void start();});else void start();}},Math.min(2147483647,Math.max(1000,retryAt-now())));};
  const run=(async()=>{
   try{
    publish({phase:'running',page:nextPage,loaded:metrics.size});
    while(active()&&nextPage<=10000){
     const response=await request(nextPage,uid,signal);if(!active())return;
     if(response.status===429){waitUntil(response.retryAt??nextStravaWindow(now()));return;}
     if(response.status===401||response.status===403){publish({phase:'authorization',loaded:metrics.size});return;}
     if(!response.ok||!Array.isArray(response.data?.activities)||typeof response.data.hasMore!=='boolean')throw Error('Summary unavailable');
     for(const a of response.data.activities){if(!/^strava-export-[1-9]\d{0,29}$/.test(a?.id)||a.source!=='strava-api')continue;
      const m=a.summaryMetrics||{};metrics.set(a.id,{startedAt:a.startedAt,distanceMeters:a.distanceMeters,
       sufferScore:m.sufferScore,prCount:m.prCount,kudosCount:m.kudosCount,groupSize:a.groupSize});}
     nextPage++;complete=!response.data.hasMore;publish({phase:complete?'complete':'running',page:nextPage-1,loaded:metrics.size});
     if(complete)return;
     const l=response.data.rateLimit;
     if(Number.isFinite(l?.readLimitDaily)&&Number.isFinite(l?.readUsageDaily)&&l.readUsageDaily>=l.readLimitDaily-2){waitUntil(nextStravaWindow(now(),true));return;}
     if(Number.isFinite(l?.readLimit15Min)&&Number.isFinite(l?.readUsage15Min)&&l.readUsage15Min>=l.readLimit15Min-2){waitUntil(nextStravaWindow(now()));return;}
    }
    if(active())publish({phase:'error',loaded:metrics.size});
   }catch{if(active())publish({phase:'error',loaded:metrics.size});}
  })();
  task=run;void run.finally(()=>{if(task===run)task=null;});return run;
 }
 /** Fetch explicitly requested missing scores. The queue stays in memory and
  * resumes after rate-limit windows while the app remains open. */
 function startDetails(rows){
  const uid=getOwner();if(!uid||typeof requestDetail!=='function'||!Array.isArray(rows))return Promise.resolve();
  if(owner!==uid){reset();owner=uid;}
  const existing=new Set(detailQueue.map(r=>r.id));
  for(const row of rows)if(/^strava-export-[1-9]\d{0,29}$/.test(row?.id)&&['strava-api','strava-export'].includes(row.source)&&
   !known(row.sufferScore)&&!known(metrics.get(row.id)?.sufferScore)&&!attempted.has(row.id)&&!existing.has(row.id)){
   detailQueue.push(row);existing.add(row.id);
  }
  if(detailTask||detailTimer!==null||detailPosition>=detailQueue.length)return detailTask||Promise.resolve();
  const signal=(detailController=new AbortController()).signal,active=()=>!signal.aborted&&owner===uid&&getOwner()===uid;
  const report=phase=>publishDetail({phase,processed:detailPosition,total:detailQueue.length});
  const waitUntil=retryAt=>{
   publishDetail({phase:'waiting',processed:detailPosition,total:detailQueue.length,retryAt});
   detailTimer=setTimer(()=>{detailTimer=null;if(active()){const running=detailTask;if(running)void running.finally(()=>{if(active())void startDetails([]);});else void startDetails([]);}},Math.min(2147483647,Math.max(1000,retryAt-now())));
  };
  const run=(async()=>{
   try{
    report('running');
    while(active()&&detailPosition<detailQueue.length){
     const row=detailQueue[detailPosition],response=await requestDetail(row.id.slice(14),uid,signal);if(!active())return;
     if(response.status===429){waitUntil(response.retryAt??nextStravaWindow(now()));return;}
     if(response.status===401||response.status===403){report('authorization');return;}
     if(!response.ok&&response.status!==404)throw Error('Strava detail unavailable');
     const a=response.data?.activity;
     if(a?.id===row.id&&a.source==='strava-api'){
      const m=a.summaryMetrics||{},entry={startedAt:a.startedAt,distanceMeters:a.distanceMeters,sufferScore:m.sufferScore,prCount:m.prCount,kudosCount:m.kudosCount,groupSize:a.groupSize};
      // Reuse the same time and distance matching guard as the list response.
      if(mergeStravaSummaryMetrics([row],new Map([[row.id,entry]]))[0]!==row){
       const old=metrics.get(row.id)||{};metrics.set(row.id,{...old,...Object.fromEntries(Object.entries(entry).filter(([,v])=>v!=null))});
      }
     }
     attempted.add(row.id);detailPosition++;report('running');
     const l=response.data?.rateLimit;
     if(detailPosition<detailQueue.length&&Number.isFinite(l?.readLimitDaily)&&Number.isFinite(l?.readUsageDaily)&&l.readUsageDaily>=l.readLimitDaily-2){waitUntil(nextStravaWindow(now(),true));return;}
     if(detailPosition<detailQueue.length&&Number.isFinite(l?.readLimit15Min)&&Number.isFinite(l?.readUsage15Min)&&l.readUsage15Min>=l.readLimit15Min-2){waitUntil(nextStravaWindow(now()));return;}
     if(detailPosition<detailQueue.length)await pause();
    }
    if(active())report('complete');
   }catch{if(active())report('error');}
  })();
  detailTask=run;void run.finally(()=>{if(detailTask===run)detailTask=null;});return run;
 }
 return {start,startDetails,reset,get canFetchDetails(){return typeof requestDetail==='function';},get state(){return {...state};},get detailState(){return {...detailState};},
  detailCandidates:rows=>rows.filter(r=>/^strava-export-[1-9]\d{0,29}$/.test(r?.id)&&['strava-api','strava-export'].includes(r.source)&&!known(r.sufferScore)&&!(owner===getOwner()&&attempted.has(r.id))),
  merge:rows=>mergeStravaSummaryMetrics(rows,owner&&getOwner()===owner?metrics:new Map()),
  subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn);}};
}
