import {measuredEvidenceToActivity} from './measured-power-evidence.mjs';
import {analyseMeasuredPower,bestMeasuredEfforts} from './training-power-core.mjs';
import {attachStravaLiveStreams} from './strava-live-details.mjs';
import {bestRecordedPower} from './analytics-efforts.mjs';
import {INSIGHT_DURATIONS} from './training-insights-model.mjs';
import {nextStravaWindow} from './strava-stream-analysis.mjs?v=2';
import {buildSummaryIndex,localDateKey,nextDay} from './analytics-summary.mjs';
import {stravaInsightActivities,stravaResultMap} from './training-strava-enrichment.mjs';

const finite=x=>typeof x==='number'&&Number.isFinite(x);
function detailKind(row,readEvidence,requestStravaStreams){
 if(typeof readEvidence==='function'&&row.type==='vride'&&/^ride-\d{13}$/.test(row.id))return 'native';
 if(typeof requestStravaStreams==='function'&&['strava-api','strava-export'].includes(row.source)&&/^strava-export-[1-9]\d{0,29}$/.test(row.id)&&row.distanceMeters>0&&row.movingSeconds>0)return 'strava';
 return null;
}
function histogram(values){const bins=new Map();for(const {value,seconds=1} of values){if(!finite(value)||!finite(seconds)||seconds<=0)continue;const key=Math.round(value);bins.set(key,(bins.get(key)||0)+seconds);}return [...bins].map(([value,seconds])=>({value,seconds}));}

/** Summarize only adjacent stream intervals with evidence of movement. Strava
 * streams may be downsampled, so these zone durations are explicitly estimates.
 * Gaps, missing values and stationary intervals are never filled. */
export function stravaInsightActivity(row,response){
 const ride=attachStravaLiveStreams({...row,rideType:row.type,stravaActivityId:row.id.slice(14),durationSeconds:row.movingSeconds},response);
 const hr=[],power=[];let covered=0;
 for(let i=1;i<ride.samples.length;i++){
  const a=ride.samples[i-1],b=ride.samples[i],dt=b.elapsed-a.elapsed;
  if(a.segment!==b.segment||dt<=0||dt>15||!finite(a.distanceMeters)||!finite(b.distanceMeters)||b.distanceMeters<=a.distanceMeters)continue;
  const seconds=Math.min(dt,Math.max(0,row.movingSeconds-covered));if(!seconds)break;covered+=seconds;
  if(finite(a.heartRate)&&finite(b.heartRate)&&a.heartRate>=25&&b.heartRate>=25&&a.heartRate<=250&&b.heartRate<=250)hr.push({value:(a.heartRate+b.heartRate)/2,seconds});
  if(finite(a.power)&&finite(b.power)&&a.power>=0&&b.power>=0)power.push({value:(a.power+b.power)/2,seconds});
 }
 const powerEfforts=bestRecordedPower(ride.samples,INSIGHT_DURATIONS).efforts.map(e=>({durationSeconds:e.durationSeconds,watts:e.best?.averageWatts??null}));
 return {startedAt:row.startedAt,activeDurationSeconds:row.movingSeconds,zoneBasis:'stream-interval-estimate',heartRateSamples:histogram(hr),powerSamples:histogram(power),powerEfforts};
}
export function nativeInsightActivity(evidence,row){
 const activity=measuredEvidenceToActivity(evidence,{expectedStartedAt:row.startedAt});
 const analysis=analyseMeasuredPower(activity),power=[];
 for(const s of activity.segments)if(['power-meter','smart-trainer-measured','original-file-measured'].includes(s.source))for(const value of s.watts)if(finite(value))power.push({value});
 const heart=(evidence.sensors?.heartRate??[]).map(r=>({value:r[2]}));
 return {startedAt:activity.startedAt,activeDurationSeconds:activity.activeDurationSeconds,zoneBasis:'observed-second',
  heartRateSamples:histogram(heart),powerSamples:histogram(power),normalizedPowerWatts:analysis.normalizedPowerWatts,
  powerEfforts:bestMeasuredEfforts(activity,INSIGHT_DURATIONS)};
}

/** Owner-scoped, bounded detail reads. Raw streams stay in memory only during
 * conversion. The caller can continue in batches and cancel on view changes. */
export function createTrainingInsightDetailsLoader({getOwner,readEvidence,requestStravaStreams,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 if(typeof getOwner!=='function')throw TypeError('Accountprovider vereist.');
 let cacheOwner=null;const cache=new Map();
 function reset(){cacheOwner=null;cache.clear();}
 async function load({rows=[],startDay,endDay,types,signal,retryFailed=false,onProgress=()=>{}}={}){
  const owner=getOwner();if(!owner)throw Error('Eigen account vereist.');if(cacheOwner!==owner){reset();cacheOwner=owner;}
  const guard=()=>{if(signal?.aborted||getOwner()!==owner||cacheOwner!==owner)throw Error('Account of weergave gewijzigd.');};
  const allowed=new Set(types??['vride','indoor','outdoor']);
  const eligible=rows.filter(r=>r.day>=startDay&&r.day<=endDay&&allowed.has(r.type)&&detailKind(r,readEvidence,requestStravaStreams));
  const unique=[...new Map(eligible.map(r=>[r.id,r])).values()].sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  guard();if(retryFailed)for(const r of unique)if(cache.has(r.id)&&cache.get(r.id)===null)cache.delete(r.id);
  let rateLimited=false,retryAt=null,authRequired=false;
  const status=()=>({completed:unique.filter(r=>cache.has(r.id)).length,total:unique.length,failed:unique.filter(r=>cache.has(r.id)&&!cache.get(r.id)).length,rateLimited,retryAt,authRequired});
  guard();onProgress(status());
  for(const row of unique.filter(r=>!cache.has(r.id)).slice(0,25)){
   guard();let value=null,remote=row.type!=='vride';
   try{
    if(remote){let response;try{response=await requestStravaStreams(row.id.slice(14),owner,signal,'measurements');}catch{guard();authRequired=true;break;}guard();
     if(response?.status===429){rateLimited=true;retryAt=response.retryAt??nextStravaWindow(Date.now());break;}
     if([401,403].includes(response?.status)){authRequired=true;break;}
     if(!response?.ok)throw Error('Meetreeks niet beschikbaar.');value=stravaInsightActivity(row,response.data);
     const r=response.data?.rateLimit,daily=finite(r?.readLimitDaily)&&finite(r?.readUsageDaily)&&r.readUsageDaily>=r.readLimitDaily-4,short=finite(r?.readLimit15Min)&&finite(r?.readUsage15Min)&&r.readUsage15Min>=r.readLimit15Min-4;
     if(daily||short){rateLimited=true;retryAt=nextStravaWindow(Date.now(),daily);}
    }else{const evidence=await readEvidence(row.id,owner);guard();if(evidence)value=nativeInsightActivity(evidence,row);}
   }catch{guard();}
   guard();cache.set(row.id,value);onProgress(status());
   if(rateLimited&&unique.some(r=>!cache.has(r.id)))break;
   await wait(remote?750:0);
  }
  guard();const result=status();onProgress(result);
  return {...result,activities:unique.filter(r=>cache.get(r.id)).map(r=>({id:r.id,day:r.day,activity:cache.get(r.id)}))};
 }
 return {load,reset};
}

/** Shared owner-scoped snapshot for Analyse and the Training studio. Archive
 * summaries are loaded once, while detail reads remain explicit and bounded. */
export function createTrainingInsightsSource({getOwner,getRides,discoverYears,loadYears,loadFtp,readEvidence,requestStravaStreams,canAutoLoadDetails,preferenceStorage,wait,getStravaAutoResults=null,timezone=()=> 'Europe/Amsterdam',now=()=>new Date()}={}){
 if(![getOwner,getRides,discoverYears,loadYears].every(f=>typeof f==='function'))throw TypeError('Accountarchief vereist.');
 const details=createTrainingInsightDetailsLoader({getOwner,readEvidence,requestStravaStreams,wait});
 let owner=null,revision=0,pending=null,snapshot=null;const preferences=new Map();
 const preferenceKey=uid=>'vride-training-background-v1:'+uid;
 function preference(uid){if(preferences.has(uid))return preferences.get(uid);let value=null;try{const stored=preferenceStorage?.getItem(preferenceKey(uid));if(stored==='on'||stored==='off')value=stored==='on';}catch{}return value;}
 function setAutoLoad(enabled){const uid=getOwner();if(!uid||typeof enabled!=='boolean')return false;preferences.set(uid,enabled);try{preferenceStorage?.setItem(preferenceKey(uid),enabled?'on':'off');}catch{}return true;}
 function reset(){revision++;owner=null;pending=null;snapshot=null;preferences.clear();details.reset();}
 async function getSnapshot({signal}={}){
  const uid=getOwner();if(!uid)throw Error('Eigen account vereist.');if(owner!==uid){reset();owner=uid;}
  const token=revision,guard=()=>{if(uid!==getOwner()||token!==revision)throw Error('Account gewijzigd.');};
  if(!snapshot&&!pending){
   const task=(async()=>{
    let archiveComplete=true,ftpUnavailable=false,ftpTimeline=[];
    try{const years=await discoverYears();guard();if(!Array.isArray(years)||years.some(y=>!Number.isInteger(y)||y<1900||y>9998)||years.length>31)throw Error('Ongeldige archiefjaren.');await loadYears(years);}catch{guard();archiveComplete=false;}
    guard();const raw=await getRides();guard();if(!Array.isArray(raw))throw Error('Ritarchief niet beschikbaar.');
    const zone=timezone(),index=buildSummaryIndex(raw,{timezone:zone}),asOfDay=localDateKey(now().toISOString(),zone);
    if(index.coverage.conflictingIds||index.coverage.invalid)archiveComplete=false;
    if(typeof loadFtp==='function'){try{ftpTimeline=await loadFtp(uid);guard();if(!Array.isArray(ftpTimeline))throw Error();}catch{guard();ftpTimeline=[];ftpUnavailable=true;}}
    else ftpUnavailable=true;
    const first=index.rows.reduce((d,r)=>r.day<d?r.day:d,asOfDay+'');
    // Durably stored Strava enrichment (Firestore-backed) feeds the power profile right away.
    let measuredActivities=[];
    if(typeof getStravaAutoResults==='function'){try{measuredActivities=stravaInsightActivities(index.rows,getStravaAutoResults(uid));}catch{measuredActivities=[];}}
    guard();
    const result={rows:index.rows,asOfDay,ftpTimeline,ftpUnavailable,archiveComplete,measuredActivities,scope:{start:first,end:nextDay(asOfDay)}};
    guard();snapshot=result;return result;
   })();pending=task;void task.finally(()=>{if(pending===task)pending=null;}).catch(()=>{});
  }
  const value=snapshot??await pending;guard();if(signal?.aborted)throw Error('Weergave gestopt.');return value;
 }
 const storedResults=uid=>{if(typeof getStravaAutoResults!=='function')return [];try{const v=getStravaAutoResults(uid);return Array.isArray(v)?v:[];}catch{return [];}};
 async function loadDetails(options){
  const data=await getSnapshot({signal:options?.signal});
  const uid=getOwner(),stored=stravaResultMap(storedResults(uid));
  // Rides whose derived Strava result is already stored durably are not fetched live again.
  const rows=data.rows.filter(r=>!stored.has(r.id));
  const live=await details.load({...options,rows});
  if(uid!==getOwner())throw Error('Account gewijzigd.');
  const allowed=new Set(options?.types??['vride','indoor','outdoor']);
  const inScope=r=>(typeof options?.startDay!=='string'||r.day>=options.startDay)&&(typeof options?.endDay!=='string'||r.day<=options.endDay)&&allowed.has(r.type);
  const persisted=stravaInsightActivities(data.rows.filter(inScope),storedResults(uid));
  const persistedIds=new Set(persisted.map(a=>a.id));
  const skipped=(options?.rows??data.rows).filter(r=>stored.has(r.id)&&inScope(r)).length;
  return {...live,completed:(live.completed??0)+skipped,total:(live.total??0)+skipped,persisted:persisted.length,
   activities:[...persisted,...(live.activities||[]).filter(a=>!persistedIds.has(a.id))]};
 }
 async function canAutoLoad({startDay,endDay,types,signal}={}){
  const uid=getOwner(),data=await getSnapshot({signal}),allowed=new Set(types??['vride','indoor','outdoor']);
  if(!uid||getOwner()!==uid||signal?.aborted)return false;
  const optedIn=preference(uid);if(optedIn===false)return false;
  const kinds=new Set(data.rows.filter(r=>r.day>=startDay&&r.day<=endDay&&allowed.has(r.type)).map(r=>detailKind(r,readEvidence,requestStravaStreams)).filter(Boolean));
  if(!kinds.has('strava'))return kinds.has('native');
  // Strava sync on = automatic details; only an explicit stop in this view pauses it.
  if(typeof canAutoLoadDetails!=='function')return false;
  const enabled=await canAutoLoadDetails(uid,signal);
  return !!uid&&getOwner()===uid&&!signal?.aborted&&enabled===true;
 }
 return {getSnapshot,loadDetails,canAutoLoad,setAutoLoad,reset,getOwner};
}
