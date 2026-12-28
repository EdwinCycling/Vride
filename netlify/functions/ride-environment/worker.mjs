import {ENV_VERSION,RIDE_ID,planWeatherRequest,fetchWeatherPlan,buildEnvironmentColumns} from './model.mjs';

const DAY=86400000,HOUR=3600000,MINUTE=60000;
/** Process a bounded slice. Progress and the lease survive browser closure and
 * server restarts. A provider failure leaves the failing ride at the cursor. */
export async function processEnvironmentLease({store,lease,loadGeo,fetchWeather=fetchWeatherPlan,clock=Date.now,deadline=clock()+22000,maxRides=6}){
 if(lease.phase==='purging'){await store.purge(lease);return;}
 const counts={checked:0,outdoor:0,withGps:0,ready:0,partial:0,pending:0,unavailable:0,invalid:0,...lease.counts};
 let cursor=lease.cursor||null,processed=0,finished=false;
 try{
  while(clock()<deadline&&processed<maxRides){
  const previousCursor=cursor,page=await store.scan(lease.uid,cursor,100);
  if(!page.length){finished=true;break;}
  for(const {id,header} of page){
   if(clock()>=deadline||processed>=maxRides)break;
   if(!RIDE_ID.test(id)||!['strava-api','user-supplied-strava-bulk-export'].includes(header.source)){cursor=id;continue;}
   if(header.rideType!=='outdoor'){counts.checked++;cursor=id;continue;}
   if(!header.gpsHash||!header.gpsPointCount){counts.checked++;counts.outdoor++;cursor=id;continue;}
   let record=await store.getResult(lease.uid,id);
   const current=record?.version===ENV_VERSION&&record.sourceGpsHash===header.gpsHash&&
    record.sourceGpsGeneration===(header.gpsEraseGeneration??0);
   if(!current||(['pending','partial','unavailable','invalid-source'].includes(record.weatherStatus)&&(!record.retryAt||record.retryAt<=clock()))){
    let points;
    try{points=await store.source(lease.uid,id,header);}catch(error){
     if(!error?.invalidSource)throw error;
     const invalid={raw:null,weatherStatus:'invalid-source',retryAt:clock()+DAY};
     if(!await store.save(lease,id,header,invalid))return;
     counts.checked++;counts.outdoor++;counts.withGps++;counts.invalid++;cursor=id;processed++;continue;
    }
    const geo=await loadGeo(),places=points.map(p=>geo.lookup({...p,sourceKind:'user-original-file'},{localLocationUse:true}));
    let plan=planWeatherRequest(points,clock()),weather=null;
    if(plan.status==='planned'){
     if(!await store.reserve(plan.units))throw Object.assign(Error('Daily weather budget reached'),{retryAfterMs:DAY});
     try{weather=await fetchWeather(plan,{signal:AbortSignal.timeout(Math.max(1000,Math.min(10000,deadline-clock())))});}
     catch(error){if(error?.retryable)throw error;plan={status:'unavailable'};}
    }
    let value;try{value=buildEnvironmentColumns(points,places,plan,weather);}
    catch(error){if(plan.status!=='planned')throw error;value=buildEnvironmentColumns(points,places,{status:'unavailable'},null);}
    if(['partial','unavailable'].includes(value.weatherStatus))value.retryAt=clock()+DAY;
    if(!await store.save(lease,id,header,value))return;
    record=value;processed++;
   }
   counts.checked++;counts.outdoor++;counts.withGps++;
   if(record.weatherStatus==='invalid-source')counts.invalid++;
   else if(record.weatherStatus==='ready')counts.ready++;else if(record.weatherStatus==='partial')counts.partial++;
   else if(record.weatherStatus==='pending')counts.pending++;else counts.unavailable++;
   cursor=id;
  }
  if(cursor===previousCursor){if(processed>=maxRides||clock()>=deadline)break;throw Error('Archive cursor did not advance');}
  if(page.length<100&&cursor===page.at(-1).id){finished=true;break;}
  }
  await store.finish(lease,finished?{phase:'complete',cursor:null,counts,resetOnNext:true,nextRunAt:clock()+6*HOUR}:
   {phase:'queued',cursor,counts,resetOnNext:false,nextRunAt:clock()+MINUTE});
 }catch(error){
  const wait=Math.max(MINUTE,Math.min(DAY,error?.retryAfterMs||15*MINUTE));
  await store.finish(lease,{phase:'waiting',cursor,counts,resetOnNext:false,nextRunAt:clock()+wait});
 }
}

export async function runEnvironmentSchedule({store,loadGeo,fetchWeather=fetchWeatherPlan,clock=Date.now,maxDuration=24000}){
 const deadline=clock()+maxDuration,owners=await store.due(4);let claimed=0;
 for(const uid of owners){if(clock()>=deadline-1000)break;
  const lease=await store.claim(uid);if(!lease)continue;claimed++;
  await processEnvironmentLease({store,lease,loadGeo,fetchWeather,clock,deadline});
 }
 return {claimed};
}

// Temporary quota protection: no archive enumeration, environment read or provider
// call from the scheduled worker. Only already-confirmed owner erase jobs continue.
export async function runEnvironmentPurgeSchedule({store,clock=Date.now,maxDuration=24000}){
 const deadline=clock()+maxDuration,owners=await store.duePurges(4);let claimed=0;
 for(const uid of owners){if(clock()>=deadline-1000)break;
  const lease=await store.claim(uid,{purgeOnly:true});if(lease?.phase!=='purging')continue;
  claimed++;await store.purge(lease);
 }
 return {claimed};
}
