/** Derive actual points of a verified own original, with no interpolation or stored location output. */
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
 const eligible=new Map(rows.filter(r=>r.type==='outdoor'&&r.source==='strava-export'&&/^strava-export-[1-9]\d{0,29}$/.test(r.id)).map(r=>[r.id,r]));if(!eligible.size)return [];
 const result=[];let pages=0;for(const year of [...new Set(years)].sort((a,b)=>b-a)){if(!Number.isInteger(year)||year<1900||year>9999)continue;let cursor=null;do{guard();if(++pages>80)throw Error('GPS coverage list too large; choose a shorter period');const page=await service.listYear(year,{pageSize:250,cursor});guard();if(!Array.isArray(page?.rides))throw Error('GPS archive page missing');for(const item of page.rides){const r=eligible.get(item.id);if(r&&item.gpsPointCount>=3){result.push({id:r.id,type:'outdoor',routeName:r.routeName,day:r.day,hasActualCheckpoints:true});eligible.delete(item.id);}}const next=page.cursor;if(next&&cursor?.id===next.id&&cursor?.startEpochMs===next.startEpochMs)throw Error('Repeated GPS cursor');cursor=next;if(!eligible.size)return result;}while(cursor);}
 return result;
}
