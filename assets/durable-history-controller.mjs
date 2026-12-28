/** Owner-scoped in-memory history cache; never stored locally, no API preview. */
export function createArchiveHistory({getOwner,getArchive,deleteArchive,onChange=()=>{},onMutation=()=>{},now=()=>new Date(),getEarliestYear=()=>null,metadataTtlMs=60000}){
 let owner=null,generation=0,archiveFirstYear=null,firstReadAt=null,deletedReadAt=null,firstPending=null,deletedPending=null;const years=new Map(),pending=new Map(),deletedIds=new Set(),attachedCounts=new Map(),pendingCleanup=new Map();
 function reset(){owner=getOwner();generation++;archiveFirstYear=null;firstReadAt=null;deletedReadAt=null;firstPending=null;deletedPending=null;years.clear();pending.clear();deletedIds.clear();attachedCounts.clear();pendingCleanup.clear();}
 function sync(){if(owner!==getOwner())reset();}
 const currentYear=()=>now().getFullYear();
 const supportedYears=()=>{sync();const year=currentYear(),first=Math.min(...[getEarliestYear(),archiveFirstYear].filter(y=>Number.isInteger(y)&&y>=1900&&y<=year)),count=Number.isFinite(first)?Math.max(10,year-first+1):10;return Array.from({length:count},(_,i)=>year-i);};
 function assertOwner(uid,gen){if(!uid||uid!==getOwner()||gen!==generation)throw Error('Account changed while loading history.');}
 const fresh=at=>at!==null&&Number(now())>=at&&Number(now())-at<metadataTtlMs;
 async function discoverYears(){sync();const uid=owner,gen=generation;assertOwner(uid,gen);if(fresh(firstReadAt))return supportedYears();if(firstPending)return firstPending;
  const job=(async()=>{const store=await getArchive(uid);assertOwner(uid,gen);const first=await store.earliestYear();assertOwner(uid,gen);archiveFirstYear=first;firstReadAt=Number(now());return supportedYears();})();firstPending=job;try{return await job;}finally{if(generation===gen&&firstPending===job)firstPending=null;}
 }
 async function loadYear(year,{force=false}={}){
  sync();const uid=owner,gen=generation;if(!uid)return [];
  if(!Number.isInteger(year)||year<1900||year>9999)throw Error('Invalid archive year.');
  if(!force&&years.has(year))return years.get(year);if(pending.has(year)){if(!force)return pending.get(year);await pending.get(year);assertOwner(uid,gen);}
  const promise=(async()=>{const store=await getArchive(uid);assertOwner(uid,gen);let cursor=null;const list=[],seen=new Set();
   do{const page=await store.listYear(year,{pageSize:150,cursor});assertOwner(uid,gen);
    for(const ride of page.rides){if(!ride?.id||seen.has(ride.id))throw Error('Duplicate archive page ID.');seen.add(ride.id);list.push({...ride,archiveStored:true});}
    if(page.cursor&&cursor?.id===page.cursor.id&&cursor?.startEpochMs===page.cursor.startEpochMs)throw Error('Archive pagination did not advance.');cursor=page.cursor;
   }while(cursor);
   assertOwner(uid,gen);years.set(year,list);onChange();return list;
  })();pending.set(year,promise);try{return await promise;}finally{if(generation===gen&&pending.get(year)===promise)pending.delete(year);}
 }
 async function loadYears(values,{force=false}={}){sync();const uid=owner,gen=generation;if(!uid)return [];const unique=[...new Set(values.filter(Number.isInteger))];let failure=null;
  for(let i=0;i<unique.length;i+=2){assertOwner(uid,gen);const results=await Promise.allSettled(unique.slice(i,i+2).map(y=>loadYear(y,{force})));failure??=results.find(r=>r.status==='rejected')?.reason||null;}
  assertOwner(uid,gen);try{await refreshDeleted({force});}catch(error){failure??=error;}assertOwner(uid,gen);if(failure)throw failure;return rows();}
 async function refreshLoadedYears(values){sync();const loaded=values.filter(y=>years.has(y));if(loaded.length)await loadYears(loaded,{force:true});}
 async function refreshDeleted({force=false}={}){sync();const uid=owner,gen=generation;if(!uid)return [];if(!force&&fresh(deletedReadAt))return [...deletedIds];if(deletedPending){if(!force)return deletedPending;await deletedPending;assertOwner(uid,gen);}
  const job=(async()=>{const store=await getArchive(uid);assertOwner(uid,gen);if(typeof store.listDeletedIds!=='function')return [];const ids=await store.listDeletedIds();assertOwner(uid,gen);for(const id of ids)deletedIds.add(id);deletedReadAt=Number(now());return ids;})();deletedPending=job;try{return await job;}finally{if(generation===gen&&deletedPending===job)deletedPending=null;}
 }
 function deletedComparisonRows(){sync();return [...deletedIds].map(id=>({id,stravaActivityId:id.slice('strava-export-'.length),source:'archive-deleted'}));}
 function rows(){sync();return [...years.values()].flat().filter(r=>!deletedIds.has(r.id)).map(r=>attachedCounts.has(r.id)?{...r,archiveDetailCount:attachedCounts.get(r.id)}:r);}
 function merged(native){
  sync();const result=new Map(native.filter(a=>a?.id).map(a=>[a.id,deletedIds.has(a.id)&&a.source==='strava-export'?{...a,archiveDeletedPending:true}:a]));
  for(const a of rows()){const n=result.get(a.id);
   // A previous local detailed record may be richer than immutable archived summary.
   // Preserve it for viewing; no legacy data is altered or automatically deleted.
   result.set(a.id,{...a,...(n?.samples?.length>a.archiveDetailCount?{legacyDetailsAvailable:true}:{}),legacyDuplicate:!!n});
  }
  for(const [id,ride] of pendingCleanup)if(!result.has(id))result.set(id,{...ride,archiveStored:false,archiveDeletedPending:true,archiveDeleteRetryOnly:true,samples:[]});
  return [...result.values()];
 }
 async function readRide(ride,native=[]){sync();if(ride.archiveDeleteRetryOnly)throw Error('Archive was deleted; only previous-copy cleanup remains.');if(!ride.archiveStored)return ride;const uid=owner,gen=generation;const local=native.find(x=>x.id===ride.id);
  if(ride.legacyDetailsAvailable&&local?.samples?.length)return {...local,archiveStored:true,legacyDuplicate:true,legacyDetailsAvailable:true};
  const store=await getArchive(uid);assertOwner(uid,gen);const data=await store.readRide(ride.id);assertOwner(uid,gen);if(!data)throw Error('Archived ride is unavailable.');return {...data,archiveStored:true,legacyDuplicate:ride.legacyDuplicate};
 }
 async function saveRides(rides,uid){sync();const gen=generation;assertOwner(uid,gen);const store=await getArchive(uid);assertOwner(uid,gen);const result=await store.saveRides(rides,{ownDataConfirmed:true});assertOwner(uid,gen);firstReadAt=null;for(const r of rides){const year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:r.stravaExport.calendarTimezone}).format(new Date(r.startedAt)));years.delete(year);}if(result.added>0)onMutation();return result;}
 function markPendingCleanup(ride){sync();if(ride?.id&&deletedIds.has(ride.id))pendingCleanup.set(ride.id,{id:ride.id,routeName:ride.routeName,startedAt:ride.startedAt,source:ride.source,rideType:ride.rideType,stravaActivityId:ride.stravaActivityId});}
 function completeCleanup(id){sync();pendingCleanup.delete(id);}
 async function deleteRide(id,uid){sync();const gen=generation;assertOwner(uid,gen);if(typeof deleteArchive!=='function')throw Error('Account archive deletion service unavailable.');const result=await deleteArchive(id,uid);assertOwner(uid,gen);if(result?.deleted!==true)throw Error('Account archive deletion could not be confirmed.');deletedIds.add(id);deletedReadAt=null;firstReadAt=null;attachedCounts.delete(id);for(const [year,rides] of years)years.set(year,rides.filter(r=>r.id!==id));onMutation();return result;}
 async function attachOriginalDetails(id,plan,uid){sync();const gen=generation;assertOwner(uid,gen);const store=await getArchive(uid);assertOwner(uid,gen);const result=await store.attachOriginalDetails(id,plan,{ownDataConfirmed:true});assertOwner(uid,gen);attachedCounts.set(id,result.samples);const activity=await store.readRide(id);assertOwner(uid,gen);if(!activity)throw Error('Archive was changed after attachment.');return {activity:{...activity,archiveStored:true},samples:result.samples,cloudConfirmed:true};}
 return {reset,loadYear,loadYears,discoverYears,refreshLoadedYears,rows,merged,readRide,saveRides,deleteRide,markPendingCleanup,completeCleanup,attachOriginalDetails,deletedComparisonRows,supportedYears,currentYear};
}
