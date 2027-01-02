// Calculate personalized ETA summaries without holding the route picker UI busy.
import {estimateRideEta} from './route-eta.mjs?v=4';
export function estimateRouteSummary(route,rider){
 const {estimatedSeconds,estimateQuality,estimateBasis}=estimateRideEta({
  profile:route.etaProfile??route.profile,distanceMeters:route.distanceMeters,surface:route.surface,
  direction:1,laps:1,routeType:route.routeType,routeId:route.id,recordKey:route.etaRecordKey??route.recordKey,courseRevision:route.etaCourseRevision??route.courseRevision,routeAscentMeters:route.ascentMeters,...rider
 });
 return {estimatedSeconds,estimateQuality,estimateBasis:estimateBasis??'unknown'};
}
export async function estimateCatalogueRows(rows,rider,{WorkerClass=globalThis.Worker}={}){
 const personal=Number.isFinite(rider.targetPowerW)||Number.isFinite(rider.riderMassKg)||!!rider.completedRoutes?.length;
 const result=rows.slice(),jobs=[];
 for(let i=0;i<rows.length;i++){
  const route=rows[i];
  if(route.originKey==='beta-preview'||(!personal&&Object.hasOwn(route,'estimateQuality')&&Object.hasOwn(route,'estimateBasis')))continue;
  jobs.push({index:i,route});
 }
 if(!jobs.length)return result;
 let worker=null;
 try{
  if(typeof WorkerClass!=='function')throw Error('Geen ETA-worker');
  worker=new WorkerClass(new URL('./route-eta-worker.mjs?v=4',import.meta.url),{type:'module'});
  const request=batch=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('ETA-berekening duurde te lang')),25000);
   worker.onmessage=({data})=>{clearTimeout(timer);data?.error?reject(Error(data.error)):resolve(data.summaries);};
   worker.onerror=()=>{clearTimeout(timer);reject(Error('ETA-worker niet beschikbaar'));};
   try{worker.postMessage({routes:batch.map(({route:r})=>({profile:r.etaProfile??r.profile,distanceMeters:r.distanceMeters,surface:r.surface,routeType:r.routeType,id:r.id,recordKey:r.etaRecordKey??r.recordKey,courseRevision:r.etaCourseRevision??r.courseRevision,ascentMeters:r.ascentMeters})),rider});}
   catch(error){clearTimeout(timer);reject(error);}
  });
  for(let i=0;i<jobs.length;i+=12){
   const batch=jobs.slice(i,i+12),summaries=await request(batch);
   if(!Array.isArray(summaries)||summaries.length!==batch.length)throw Error('Ongeldige ETA-berekening');
   batch.forEach(({index,route},j)=>{result[index]={...route,...summaries[j]};});
  }
  return result;
 }catch{
  // A blocked worker must never block the page. Yield between individual routes.
  for(const {index,route} of jobs){
   result[index]={...route,...estimateRouteSummary(route,rider)};
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  return result;
 }finally{worker?.terminate();}
}
