// Convert the selected owner's Strava streams into a view-only analysis model.
// No coordinates or raw response are retained in the result.
const limits={distance:[0,1e7],altitude:[-1000,10000],velocity_smooth:[0,60],heartrate:[1,300],cadence:[0,300],watts:[0,5000]};
const keys={distance:'distanceMeters',altitude:'elevation',velocity_smooth:'speed',heartrate:'heartRate',cadence:'cadence',watts:'power'};
export function attachStravaLiveStreams(ride,response){
 const id=String(ride?.stravaActivityId??''),remote=response?.activity,streams=response?.streams;
 if(!['strava-api','strava-export'].includes(ride?.source)||!/^[1-9]\d{0,29}$/.test(id)||ride.id!==`strava-export-${id}`||
    remote?.source!=='strava-api'||remote.id!==ride.id||String(remote.stravaActivityId)!==id||!streams)throw Error('Strava activity does not match this ride.');
 const start=Date.parse(ride.startedAt),remoteStart=Date.parse(remote.startedAt),distance=ride.distanceMeters,remoteDistance=remote.distanceMeters;
 const useElapsed=Number.isFinite(ride.elapsedSeconds),duration=useElapsed?ride.elapsedSeconds:(ride.movingSeconds??ride.durationSeconds),remoteDuration=useElapsed?remote.elapsedSeconds:(remote.movingSeconds??remote.durationSeconds);
 if(![start,remoteStart,distance,remoteDistance,duration,remoteDuration].every(Number.isFinite)||Math.abs(start-remoteStart)>120000||
    Math.abs(distance-remoteDistance)>Math.max(50,Math.min(500,distance*.03))||Math.abs(duration-remoteDuration)>Math.max(10,Math.min(120,duration*.05)))throw Error('Strava summary differs from the selected ride.');
 const times=streams.time;if(!Array.isArray(times)||times.length<2||times.length>80000)throw Error('No usable Strava time stream.');
 const coverage={};for(const key of Object.keys(keys))coverage[key]=Array.isArray(streams[key])&&streams[key].length===times.length;
 let prior=-1,priorDistance=-1,segment=0;const samples=[];
 for(let i=0;i<times.length;i++){
  const elapsed=times[i];if(typeof elapsed!=='number'||!Number.isFinite(elapsed)||elapsed<0||elapsed<=prior)throw Error('Invalid Strava time stream.');
  if(i&&elapsed-prior>15)segment++;prior=elapsed;
  const sample={elapsed,segment};
  for(const [key,field] of Object.entries(keys)){
   const value=coverage[key]?streams[key][i]:null,[min,max]=limits[key];
   sample[field]=typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max?(key==='velocity_smooth'?value*3.6:value):null;
  }
  if(sample.distanceMeters!==null){if(sample.distanceMeters<priorDistance)throw Error('Invalid Strava distance stream.');priorDistance=sample.distanceMeters;}
  samples.push(sample);
 }
 if(!samples.some(s=>Object.keys(keys).some(k=>s[keys[k]]!==null)))throw Error('Strava returned no usable measurements.');
 return {...ride,samples,stravaLiveDetails:{sourceKind:'strava-owner-streams',sampleCount:samples.length,coverage:Object.fromEntries(Object.entries(keys).map(([k,field])=>[field,samples.filter(s=>s[field]!==null).length]))}};
}
