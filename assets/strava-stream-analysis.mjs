import {attachStravaLiveStreams} from './strava-live-details.mjs?v=1';
import {recordedClimbs} from './analysis-recorded-climbs.mjs?v=2';
import {analyzeRecordedEfforts} from './analytics-efforts.mjs';
import {summarizeTrainingSensors} from './strava-training-sensors.mjs';

export const STRAVA_ANALYSIS_BATCH_LIMIT=25;
export const STRAVA_POWER_DURATIONS=Object.freeze([5,15,30,60,300,1200,3600]);
// Analysis index rows carry `type`; raw archive rows (Firestore rideArchive via
// archiveHistory, as used by the home-page background sync) carry `rideType`.
export const stravaRideType=r=>!r?undefined:['indoor','outdoor'].includes(r.type)?r.type:r.rideType;
export const stravaAnalysisCandidate=r=>!!r&&['strava-export','strava-api'].includes(r.source)&&
 /^strava-export-[1-9]\d{0,29}$/.test(r.id)&&['indoor','outdoor'].includes(stravaRideType(r))&&
 Number.isFinite(r.distanceMeters)&&r.distanceMeters>0&&Number.isFinite(r.movingSeconds)&&r.movingSeconds>0;
/** Same row with the analysis `type` filled in from `rideType` when needed. */
export const stravaAnalysisRow=r=>r&&r.type!==stravaRideType(r)?{...r,type:stravaRideType(r)}:r;

/** Time-weighted observed sensor values within an actual recorded climb.
 * Missing channels and recording gaps do not contribute to the denominator. */
export function summarizeClimbSensors(samples,climb){
 const keys=['power','heartRate','speed'],sum={power:0,heartRate:0,speed:0},seconds={power:0,heartRate:0,speed:0};
 let lo=0,hi=samples.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(samples[mid].elapsed<climb.start)lo=mid+1;else hi=mid;}
 for(let i=Math.max(1,lo+1);i<samples.length;i++){
  const a=samples[i-1],b=samples[i],dt=b.elapsed-a.elapsed;
  if(a.elapsed>=climb.end)break;
  if(a.elapsed<climb.start||b.elapsed>climb.end||dt<=0||dt>15||a.segment!==b.segment)continue;
  for(const key of keys)if(Number.isFinite(a[key])&&a[key]>=0&&(key!=='heartRate'||a[key]>0)){
   sum[key]+=a[key]*dt;seconds[key]+=dt;
  }
 }
 return {averagePower:seconds.power?sum.power/seconds.power:null,
  averageHeartRate:seconds.heartRate?sum.heartRate/seconds.heartRate:null,
  averageSpeedKmh:seconds.speed?sum.speed/seconds.speed:null,sensorSeconds:seconds};
}

/** Reuse the same verified stream adapter and recorded-effort algorithms as
 * the single-ride view. The returned model contains derived values only. */
export function summarizeStravaStreams(row,response){
 if(!stravaAnalysisCandidate(row))throw Error('Own Strava ride required');
 const ride=attachStravaLiveStreams({...row,rideType:stravaRideType(row),stravaActivityId:row.id.slice(14),
  durationSeconds:row.movingSeconds},response);
 const efforts=analyzeRecordedEfforts(ride.samples,{powerDurations:STRAVA_POWER_DURATIONS});
 const allClimbs=stravaRideType(row)==='outdoor'?recordedClimbs(ride).map(c=>({...c,...summarizeClimbSensors(ride.samples,c)})):[];
 // Preserve the best candidates for each ranking, including climbs that
 // would fall outside the gain-only top 20.
 const chosen=new Set();
 for(const key of ['gain','grade','averagePower','averageHeartRate']){
  for(const c of allClimbs.filter(c=>Number.isFinite(c[key])).sort((a,b)=>b[key]-a[key]).slice(0,20))chosen.add(c);
 }
 const climbs=allClimbs.filter(c=>chosen.has(c));
 return {id:row.id,day:row.day,routeName:row.routeName,type:stravaRideType(row),
  source:'strava-owner-streams',sampleCount:ride.samples.length,coverage:ride.stravaLiveDetails.coverage,
  trainingSensors:summarizeTrainingSensors(ride.samples,row.movingSeconds,{indoor:stravaRideType(row)==='indoor'}),
  power:efforts.power.efforts.map(e=>({durationSeconds:e.durationSeconds,watts:e.best?.averageWatts??null})),
  distance:efforts.distance.efforts.map(e=>({distanceMeters:e.distanceMeters,seconds:e.best?.timeSeconds??null})),
  climbs:climbs.map(c=>({distance:c.distance,gain:c.gain,grade:c.grade,start:c.start,end:c.end,
   averagePower:c.averagePower,averageHeartRate:c.averageHeartRate,averageSpeedKmh:c.averageSpeedKmh,sensorSeconds:c.sensorSeconds}))};
}

/** Stop on rate limits or authentication errors. One ride at a time; raw
 * streams are passed directly to the calculation and never stored. */
export async function runStravaAnalysisBatch({rows,completed,owner,getOwner,request,analyze,confirmed,signal,
 onProgress=()=>{},wait=()=>new Promise(r=>setTimeout(r,750)),now=Date.now}){
 if(confirmed!==true||!owner||typeof request!=='function'||typeof analyze!=='function')throw Error('Strava analysis consent required');
 const guard=()=>{if(signal?.aborted||getOwner()!==owner)throw Error('Account changed or analysis stopped');};
 guard();const pending=rows.filter(stravaAnalysisCandidate).filter(r=>!completed.has(r.id));
 const batch=pending.slice(0,STRAVA_ANALYSIS_BATCH_LIMIT);let done=0,unavailable=0;
 const progress=()=>onProgress({done,total:batch.length,remaining:pending.length-done,unavailable});
 progress();
 for(const row of batch){
  guard();const response=await request(row.id.slice(14),signal);guard();
  if(response.status===429)return {reason:'rate-limit',retryAt:response.retryAt??nextStravaWindow(now()),done,remaining:pending.length-done};
  if(response.status===401||response.status===403)return {reason:'authorization',done,remaining:pending.length-done};
  if(!response.ok&&response.status!==404)throw Error('Strava request failed');
  if(response.status===404||!response.data?.activity||!response.data?.streams){
   completed.set(row.id,{id:row.id,day:row.day,routeName:row.routeName,type:row.type,unavailable:true});unavailable++;
  }else{
   try{const result=await analyze(row,response.data);guard();completed.set(row.id,result);}
   catch(error){guard();if(error?.fatal)throw error;completed.set(row.id,{id:row.id,day:row.day,routeName:row.routeName,type:row.type,unavailable:true});unavailable++;}
  }
  done++;progress();
  const rate=response.data?.rateLimit;
  if(Number.isFinite(rate?.readLimit15Min)&&Number.isFinite(rate?.readUsage15Min)&&rate.readUsage15Min>=rate.readLimit15Min-4||
   Number.isFinite(rate?.readLimitDaily)&&Number.isFinite(rate?.readUsageDaily)&&rate.readUsageDaily>=rate.readLimitDaily-4){
   const daily=Number.isFinite(rate?.readLimitDaily)&&rate.readUsageDaily>=rate.readLimitDaily-4;
   return {reason:'rate-limit',retryAt:nextStravaWindow(now(),daily),done,remaining:pending.length-done};
  }
  if(done<batch.length)await wait();
 }
 guard();return {reason:pending.length>done?'batch-complete':'complete',done,remaining:pending.length-done};
}
export function nextStravaWindow(ms,daily=false){
 const span=daily?86400000:900000;return (Math.floor(ms/span)+1)*span+1000;
}
