import {coordinatePair} from './history-enrichment-policy.mjs';

// Separate from original GPS and historical weather. These points may be
// processed for the selected owner's current ride only, without persistence.
export function stravaOwnerLocation(point,approval){
 if(approval?.stravaOwnerPlaceUse!==true||point?.sourceKind!=='strava-owner-api')throw Error('Strava place consent required');
 if(!['start','end'].includes(point.kind))throw Error('Invalid Strava checkpoint');
 const p=coordinatePair(point);
 if(p.latitude===0&&p.longitude===0)throw Error('Missing Strava checkpoint');
 return {...p,kind:point.kind,sourceKind:point.sourceKind};
}

/** Only explicit start/end coordinates from the authenticated activity detail. */
export function stravaActivityCheckpoints(raw){
 const result=[];
 for(const [kind,key] of [['start','start_latlng'],['end','end_latlng']]){
  const pair=raw?.[key];if(!Array.isArray(pair)||pair.length!==2)continue;
  try{result.push(stravaOwnerLocation({kind,latitude:pair[0],longitude:pair[1],sourceKind:'strava-owner-api'},
   {stravaOwnerPlaceUse:true}));}catch{}
 }
 return result;
}

export function matchedStravaCheckpoints(ride,response){
 const id=typeof ride?.stravaActivityId==='string'?ride.stravaActivityId:ride?.id?.slice(14);
 const remote=response?.activity;
 if(!['strava-api','strava-export'].includes(ride?.source)||ride.rideType!=='outdoor'||
  !/^[1-9]\d{0,29}$/.test(id??'')||ride.id!=='strava-export-'+id||
  remote?.source!=='strava-api'||remote.id!==ride.id||String(remote.stravaActivityId)!==id||
  remote.rideType!=='outdoor'||!Array.isArray(response.locations)||response.locations.length>2)throw Error('Strava activity does not match');
 const start=Date.parse(ride.startedAt),other=Date.parse(remote.startedAt),distance=ride.distanceMeters,remoteDistance=remote.distanceMeters;
 if(![start,other,distance,remoteDistance].every(Number.isFinite)||Math.abs(start-other)>120000||
  Math.abs(distance-remoteDistance)>Math.max(50,Math.min(500,distance*.03)))throw Error('Strava summary differs');
 const seen=new Set();
 return response.locations.map(p=>{const point=stravaOwnerLocation(p,{stravaOwnerPlaceUse:true});
  if(seen.has(point.kind))throw Error('Duplicate Strava checkpoint');seen.add(point.kind);return point;});
}
