import {PROFILE_SECONDS} from './analysis-parity-model.mjs';
import {bestRecordedPower} from './analytics-efforts.mjs';
import {recordedEffortSource} from './analysis-advanced-model.mjs?v=3';
import {attachStravaLiveStreams} from './strava-live-details.mjs?v=1';
import {stravaAnalysisCandidate,nextStravaWindow} from './strava-stream-analysis.mjs?v=1';

/** Process a bounded batch of the current owner's rides. Raw streams never leave memory. */
export async function runPowerProfileBatch({rows,results,owner,getOwner,hasLocalDetails,readRide,
  requestStravaStreams,signal,onProgress=()=>{},retryFailed=false,wait=ms=>new Promise(r=>setTimeout(r,ms))}){
  const guard=()=>{if(!owner||getOwner()!==owner||signal?.aborted)throw Error('Berekening gestopt.');};
  guard();
  const local=new Set(rows.filter(r=>hasLocalDetails?.(r.id)).map(r=>r.id));
  const eligible=[...new Map(rows.filter(r=>local.has(r.id)||typeof requestStravaStreams==='function'&&stravaAnalysisCandidate(r))
    .map(r=>[r.id,r])).values()].sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)));
  if(retryFailed)for(const r of eligible)if(results.get(r.id)?.unavailable)results.delete(r.id);
  let rateLimited=false,authRequired=false,retryAt=null;
  const status=()=>({completed:eligible.filter(r=>results.has(r.id)).length,total:eligible.length,
    failed:eligible.filter(r=>results.get(r.id)?.unavailable).length,rateLimited,authRequired,retryAt});
  onProgress(status());
  for(const row of eligible.filter(r=>!results.has(r.id)).slice(0,25)){
    guard();
    try{
      let ride;
      if(local.has(row.id)){
        if(typeof readRide!=='function')throw Error('Ritdetails ontbreken.');
        ride=await readRide(row.id,owner);
      }else{
        let response;
        try{response=await requestStravaStreams(row.id.slice(14),owner,signal);}
        catch{guard();authRequired=true;break;}
        guard();
        if(response?.status===429){rateLimited=true;retryAt=response.retryAt??nextStravaWindow(Date.now());break;}
        if([401,403].includes(response?.status)){authRequired=true;break;}
        if(!response?.ok)throw Error('Meetreeks niet beschikbaar.');
        ride=attachStravaLiveStreams({...row,rideType:row.type,stravaActivityId:row.id.slice(14),durationSeconds:row.movingSeconds},response.data);
        const rate=response.data?.rateLimit;
        const daily=Number.isFinite(rate?.readLimitDaily)&&Number.isFinite(rate?.readUsageDaily)&&rate.readUsageDaily>=rate.readLimitDaily-4;
        const short=Number.isFinite(rate?.readLimit15Min)&&Number.isFinite(rate?.readUsage15Min)&&rate.readUsage15Min>=rate.readLimit15Min-4;
        if(daily||short){rateLimited=true;retryAt=nextStravaWindow(Date.now(),daily);}
      }
      guard();
      if(ride?.id!==row.id)throw Error('Rit komt niet overeen.');
      recordedEffortSource(ride);
      const power=bestRecordedPower(ride.samples,PROFILE_SECONDS).efforts.map(e=>({durationSeconds:e.durationSeconds,watts:e.best?.averageWatts??null}));
      results.set(row.id,{id:row.id,day:row.day,routeName:row.routeName,power,unavailable:!power.some(p=>p.watts!==null)});
    }catch(error){
      guard();
      results.set(row.id,{id:row.id,day:row.day,routeName:row.routeName,power:[],unavailable:true});
    }
    onProgress(status());
    if(rateLimited&&eligible.some(r=>!results.has(r.id)))break;
    rateLimited=false;retryAt=null;
    // Yield to the interface and space out remote requests.
    await wait(local.has(row.id)?0:750);
  }
  guard();
  const result=status();onProgress(result);return result;
}
