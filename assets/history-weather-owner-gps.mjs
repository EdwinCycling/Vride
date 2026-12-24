/** Derive actual points of a verified own original, with no interpolation or stored location output. */
import {projectOwnerRideGeometry} from './explore-owner-geometry.mjs';

/** Summaries can identify a local file, but cannot supply GPS coordinates. */
export function weatherRideChoices(rows,saved=[]){
 const stored=new Set(saved.map(r=>r.id));
 return rows.filter(r=>r?.type==='outdoor'&&['strava-export','strava-api'].includes(r.source)&&/^strava-export-[1-9]\d{0,29}$/.test(r.id)&&typeof r.day==='string')
  .map(r=>({id:r.id,type:'outdoor',routeName:r.routeName,day:r.day,hasActualCheckpoints:stored.has(r.id)}))
  .sort((a,b)=>b.day.localeCompare(a.day)||a.id.localeCompare(b.id));
}

/** Read an explicitly selected original locally. The summary only verifies the
 * match. No API geometry, file name or original points are saved or sent. */
export async function readLocalWeatherCheckpoints({file,row,owner,getOwner,confirmed}){
 if(!owner||getOwner()!==owner||confirmed!==true||!weatherRideChoices([row]).length)throw Error('Own outdoor ride and original file confirmation required');
 const {readOwnerOriginalGpsFile}=await import('./explore-original-gps.mjs?v=2');
 if(getOwner()!==owner)throw Error('Account changed');
 const activity={id:row.id,ownerId:owner,source:row.source,rideType:'outdoor',startedAt:row.startedAt,
  distanceMeters:row.distanceMeters,movingSeconds:row.movingSeconds,durationSeconds:row.movingSeconds,elapsedSeconds:row.elapsedSeconds};
 const decoded=await readOwnerOriginalGpsFile({file,activity,ownerId:owner,getOwner,selectedActivityId:row.id,
  sourceKind:'user-supplied-original-gps',ownerDataConfirmed:true,confirmedMapping:true,localWeatherSummaryOnly:true});
 if(getOwner()!==owner)throw Error('Account changed');
 const projected=projectOwnerRideGeometry(decoded.ride,{sourceKind:decoded.sourceKind,ownerId:owner,ownerDataConfirmed:true});
 if(projected.status!=='available')throw Error('No verified original GPS segments');
 return originalWeatherCheckpoints({...decoded.ride,segments:projected.segments},{id:row.id,owner});
}

export function originalWeatherCheckpoints(route,{id,owner}={}){
 if(!owner||route?.ownerId!==owner||route.id!==id||route.rideType!=='outdoor'||!['user-original-gpx','user-original-tcx','user-original-fit'].includes(route.source)||!Array.isArray(route.segments))throw Error('Own original outdoor GPS required');
 let first=null,last=null,previous=-Infinity,count=0;for(const seg of route.segments){if(!Array.isArray(seg)||seg.length<2)throw Error('Invalid original GPS segment');for(const pt of seg){if(!Number.isFinite(pt.lat)||Math.abs(pt.lat)>85.0511287798066||!Number.isFinite(pt.lon)||Math.abs(pt.lon)>180||!Number.isSafeInteger(pt.recordedAt)||pt.recordedAt<=previous||++count>80000)throw Error('Invalid original GPS point');if(!first)first=pt;last=pt;previous=pt.recordedAt;}}
 if(count<3||last.recordedAt-first.recordedAt>14*86400000)throw Error('Three recorded samples required');const midTime=first.recordedAt+(last.recordedAt-first.recordedAt)/2;let middle=null;
 for(const seg of route.segments)for(const pt of seg)if(pt.recordedAt>first.recordedAt&&pt.recordedAt<last.recordedAt&&(!middle||Math.abs(pt.recordedAt-midTime)<Math.abs(middle.recordedAt-midTime)))middle=pt;
 if(!middle)throw Error('No recorded midpoint');return {rideId:id,rideKind:'outdoor',midpointDefinition:'elapsed-time-route-sample',checkpoints:[first,middle,last].map((p,i)=>({kind:['start','midpoint','end'][i],at:new Date(p.recordedAt).toISOString(),latitude:p.lat,longitude:p.lon,sourceKind:'user-original-file'}))};
}
/** Read only manifest/list metadata in bounded pages, never all GPS originals. */
export async function listWeatherCandidates({rows,years,owner,getOwner,service,alive=()=>true}){
 if(!owner||getOwner()!==owner||!service?.listYear)throw Error('Own durable GPS archive required');const guard=()=>{if(!alive()||getOwner()!==owner)throw Error('Owner or view changed')};
 const eligible=new Map(rows.filter(r=>r.type==='outdoor'&&['strava-export','strava-api'].includes(r.source)&&/^strava-export-[1-9]\d{0,29}$/.test(r.id)).map(r=>[r.id,r]));if(!eligible.size)return [];
 const result=[];let pages=0;for(const year of [...new Set(years)].sort((a,b)=>b-a)){if(!Number.isInteger(year)||year<1900||year>9999)continue;let cursor=null;do{guard();if(++pages>80)throw Error('GPS coverage list too large; choose a shorter period');const page=await service.listYear(year,{pageSize:250,cursor});guard();if(!Array.isArray(page?.rides))throw Error('GPS archive page missing');for(const item of page.rides){const r=eligible.get(item.id);if(r&&item.gpsPointCount>=3){result.push({id:r.id,type:'outdoor',routeName:r.routeName,day:r.day,hasActualCheckpoints:true});eligible.delete(item.id);}}const next=page.cursor;if(next&&cursor?.id===next.id&&cursor?.startEpochMs===next.startEpochMs)throw Error('Repeated GPS cursor');cursor=next;if(!eligible.size)return result;}while(cursor);}
 return result;
}
