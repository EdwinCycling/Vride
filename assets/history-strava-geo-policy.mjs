import {coordinatePair} from './history-enrichment-policy.mjs';

// Separate from original GPS and historical weather. These points may be
// processed for the selected owner's current ride only, without persistence.
export function stravaOwnerLocation(point,approval){
 if(approval?.stravaOwnerPlaceUse!==true||point?.sourceKind!=='strava-owner-api')throw Error('Strava place consent required');
 if(!['start','midpoint','end'].includes(point.kind))throw Error('Invalid Strava checkpoint');
 const p=coordinatePair(point);
 if(p.latitude===0&&p.longitude===0)throw Error('Missing Strava checkpoint');
 const at=Number.isSafeInteger(point.at)&&point.at>0?{at:point.at}:{};
 return {...p,kind:point.kind,sourceKind:point.sourceKind,...at};
}

/** Only returned locations are used. A midpoint requires a nearby timed sample. */
export function stravaActivityCheckpoints(raw,streams=null){
 const result=[];
 const start=Date.parse(raw?.start_date),duration=raw?.elapsed_time;
 const timed=Number.isSafeInteger(start)&&start>0&&Number.isFinite(duration)&&duration>0&&duration<=14*86400;
 for(const [kind,key] of [['start','start_latlng'],['end','end_latlng']]){
  const pair=raw?.[key];if(!Array.isArray(pair)||pair.length!==2)continue;
  try{result.push(stravaOwnerLocation({kind,latitude:pair[0],longitude:pair[1],sourceKind:'strava-owner-api',
   ...(timed?{at:start+(kind==='end'?Math.round(duration*1000):0)}:{})},
   {stravaOwnerPlaceUse:true}));}catch{}
 }
 const times=streams?.time?.data,locations=streams?.latlng?.data;
 if(timed&&Array.isArray(times)&&Array.isArray(locations)&&times.length===locations.length&&times.length>=3&&times.length<=80000){
  let best=null,previous=-1;
  for(let i=0;i<times.length;i++){
   const seconds=times[i],pair=locations[i];
   if(!Number.isFinite(seconds)||seconds<=previous||seconds<0||seconds>duration){best=null;break;}
   previous=seconds;
   if(seconds<=0||seconds>=duration||!Array.isArray(pair)||pair.length!==2)continue;
   const error=Math.abs(seconds-duration/2);
   if(error>Math.max(60,Math.min(900,duration*.1))||best&&error>=best.error)continue;
   try{best={error,point:stravaOwnerLocation({kind:'midpoint',latitude:pair[0],longitude:pair[1],
    sourceKind:'strava-owner-api',at:start+Math.round(seconds*1000)},{stravaOwnerPlaceUse:true})};}catch{}
  }
  if(best)result.push(best.point);
 }
 return result.sort((a,b)=>['start','midpoint','end'].indexOf(a.kind)-['start','midpoint','end'].indexOf(b.kind));
}

export function matchedStravaCheckpoints(ride,response){
 const id=typeof ride?.stravaActivityId==='string'?ride.stravaActivityId:ride?.id?.slice(14);
 const remote=response?.activity;
 if(!['strava-api','strava-export'].includes(ride?.source)||ride.rideType!=='outdoor'||
  !/^[1-9]\d{0,29}$/.test(id??'')||ride.id!=='strava-export-'+id||
  remote?.source!=='strava-api'||remote.id!==ride.id||String(remote.stravaActivityId)!==id||
  remote.rideType!=='outdoor'||!Array.isArray(response.locations)||response.locations.length>3)throw Error('Strava activity does not match');
 const start=Date.parse(ride.startedAt),other=Date.parse(remote.startedAt),distance=ride.distanceMeters,remoteDistance=remote.distanceMeters;
 if(![start,other,distance,remoteDistance].every(Number.isFinite)||Math.abs(start-other)>120000||
  Math.abs(distance-remoteDistance)>Math.max(50,Math.min(500,distance*.03)))throw Error('Strava summary differs');
 const seen=new Set();
 return response.locations.map(p=>{const point=stravaOwnerLocation(p,{stravaOwnerPlaceUse:true});
  if(seen.has(point.kind))throw Error('Duplicate Strava checkpoint');seen.add(point.kind);return point;});
}
