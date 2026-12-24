import {REVERSE_GEO_VERSION} from './history-reverse-geo.mjs?v=1';

const hashOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const idOk=x=>typeof x==='string'&&/^strava-export-[1-9]\d{0,29}$/.test(x);
const sources=['user-original-gpx','user-original-tcx','user-original-fit'];

/** Select actual recorded points, retaining no timestamps or coordinates in
 * the output cache. Never reconstruct a missing route or interpolate a point. */
export function reverseGeoCheckpoints(route,{owner,id,sourceGpsHash}){
 if(!owner||!idOk(id)||!hashOk(sourceGpsHash)||route?.ownerId!==owner||route.id!==id||
  route.sourceGpsHash!==sourceGpsHash||route.rideType!=='outdoor'||!sources.includes(route.source)||
  !Array.isArray(route.segments))throw Error('Verified own original GPS required');
 let first=null,last=null,previous=-Infinity,count=0;
 for(const segment of route.segments){
  if(!Array.isArray(segment)||segment.length<2)throw Error('Invalid original GPS segment');
  for(const p of segment){
   if(!Number.isFinite(p.lat)||Math.abs(p.lat)>85.05112878||!Number.isFinite(p.lon)||Math.abs(p.lon)>180||
    !Number.isSafeInteger(p.recordedAt)||p.recordedAt<=previous||++count>80000)throw Error('Invalid original GPS point');
   first??=p;last=p;previous=p.recordedAt;
  }
 }
 if(count<2)throw Error('Original GPS points missing');
 const mid=first.recordedAt+(last.recordedAt-first.recordedAt)/2;let middle=null;
 for(const segment of route.segments)for(const p of segment){
  if(p!==first&&p!==last&&(!middle||Math.abs(p.recordedAt-mid)<Math.abs(middle.recordedAt-mid)))middle=p;
 }
 return [['start',first],...(middle?[['midpoint',middle]]:[]),['end',last]].map(([kind,p])=>
  ({kind,latitude:p.lat,longitude:p.lon,sourceKind:'user-original-file'}));
}

/** Scan only owner-scoped GPS metadata. A missing original is not geocoded
 * from a Strava summary, route name or API polyline. */
export async function listReverseGeoCandidates({rows,years,owner,getOwner,service,alive=()=>true}){
 const guard=()=>{if(!owner||getOwner()!==owner||!alive())throw Error('Account or view changed');};
 guard();if(typeof service?.listYear!=='function')throw Error('Own GPS archive unavailable');
 const eligible=new Map(rows.filter(r=>r.type==='outdoor'&&['strava-export','strava-api'].includes(r.source)&&idOk(r.id)).map(r=>[r.id,r]));
 if(!eligible.size)return [];
 const result=[],seen=new Set();let pages=0;
 for(const year of [...new Set(years)].filter(y=>Number.isInteger(y)&&y>=1900&&y<=9999).sort((a,b)=>b-a)){
  let cursor=null;const cursors=new Set();
  do{
   guard();if(++pages>500)throw Error('GPS archive scan exceeds limit');
   const page=await service.listYear(year,{pageSize:250,cursor});guard();
   if(!Array.isArray(page?.rides))throw Error('GPS archive page unavailable');
   for(const g of page.rides){const row=eligible.get(g.id);if(!row||!hashOk(g.sourceGpsHash)||seen.has(g.id))continue;
    seen.add(g.id);result.push({id:g.id,day:row.day,routeName:row.routeName,sourceGpsHash:g.sourceGpsHash});}
   cursor=page.cursor;if(cursor){const key=JSON.stringify(cursor);if(cursors.has(key))throw Error('Repeated GPS cursor');cursors.add(key);}
  }while(cursor);
 }
 guard();return result.sort((a,b)=>b.day.localeCompare(a.day)||a.id.localeCompare(b.id));
}

export function currentReverseGeoRecord(record,candidate,owner){
 return !!record&&record.owner===owner&&record.id===candidate.id&&record.sourceGpsHash===candidate.sourceGpsHash&&
  record.version===REVERSE_GEO_VERSION&&Array.isArray(record.labels);
}
function safeLabels(labels,points){
 const text=x=>typeof x==='string'&&x.length>0&&x.length<=200&&!/[\x00-\x1f]/.test(x)?x:null;
 return labels.map((x,i)=>{
  if(x?.kind!==points[i].kind||!['bag-boundary','approximate-boundary','unknown'].includes(x.countryStatus))throw Error('Invalid geo result');
  const code=x.countryCode===null?null:/^[A-Z]{2}$/.test(x.countryCode)?x.countryCode:null,p=x.place;
  const place=p&&text(p.name)&&['BAG','GeoNames'].includes(p.source)&&/^[A-Z]{2}$/.test(p.countryCode)?
   {name:text(p.name),countryCode:p.countryCode,region:text(p.region),municipality:text(p.municipality),
    distanceKm:Number.isFinite(p.distanceKm)&&p.distanceKm>=0&&p.distanceKm<=30?p.distanceKm:null,source:p.source}:null;
  return {kind:x.kind,countryCode:code,countryStatus:x.countryStatus,place};
 });
}

/** One original at a time. Store only labels and source identity, never GPS.
 * The caller supplies owner guards and explicit local-processing consent. */
export async function runReverseGeoBatch({owner,getOwner,candidates,service,store,lookup,confirmed,signal,onProgress=()=>{},yieldTask=()=>new Promise(r=>setTimeout(r,0))}){
 if(confirmed!==true||!owner||typeof getOwner!=='function'||typeof lookup!=='function')throw Error('Local geo consent required');
 const guard=()=>{if(getOwner()!==owner||signal?.aborted)throw Error('Reverse geo cancelled or account changed');};
 guard();const saved=new Map((await store.list(owner)).map(r=>[r.id,r]));guard();
 const progress={total:candidates.length,done:0,skipped:0,failed:0};
 onProgress({...progress});
 for(const c of candidates){
  guard();
  if(currentReverseGeoRecord(saved.get(c.id),c,owner))progress.skipped++;
  else try{
   const route=await service.readOriginalGps(c.id);guard();
   const points=reverseGeoCheckpoints(route,{owner,id:c.id,sourceGpsHash:c.sourceGpsHash});
   const labels=await lookup(points);guard();
   if(!Array.isArray(labels)||labels.length!==points.length)throw Error('Invalid geo labels');
   try{await store.put({owner,id:c.id,sourceGpsHash:c.sourceGpsHash,version:REVERSE_GEO_VERSION,labels:safeLabels(labels,points)});}
   catch(error){error.fatal=true;throw error;}guard();
  }catch(error){guard();if(error?.fatal)throw error;progress.failed++;}
  progress.done++;onProgress({...progress});await yieldTask();
 }
 guard();return progress;
}

/** Worker keeps the public index and original points off the UI thread. */
export function createReverseGeoWorkerClient({WorkerClass=Worker}={}){
 const worker=new WorkerClass(new URL('./history-reverse-geo-worker.mjs?v=1',import.meta.url),{type:'module'});
 let serial=0,closed=false;const pending=new Map();
 const unavailable=()=>Object.assign(Error('Geo worker unavailable'),{fatal:true});
 const rejectAll=()=>{for(const p of pending.values())p.reject(unavailable());pending.clear();};
 worker.onmessage=({data})=>{const p=pending.get(data?.requestId);if(!p)return;pending.delete(data.requestId);
  if(data.error){const error=Error('Public geographic data could not be loaded or checked');error.fatal=data.fatal===true;p.reject(error);}else p.resolve(data.labels);};
 worker.onerror=()=>{closed=true;rejectAll();worker.terminate();};
 const lookup=(points,mode)=>{if(closed)return Promise.reject(unavailable());return new Promise((resolve,reject)=>{
  const requestId=++serial;pending.set(requestId,{resolve,reject});try{worker.postMessage({requestId,points,mode});}catch{pending.delete(requestId);reject(unavailable());}
 });};
 return {lookup:points=>lookup(points,'original'),lookupStravaOwner:points=>lookup(points,'strava-owner'),
  close(){closed=true;worker.terminate();rejectAll();}};
}
