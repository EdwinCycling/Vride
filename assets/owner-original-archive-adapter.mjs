import {planDurableRide,ARCHIVE_SOURCE,DETAIL_SOURCE} from '../firebase/durable-ride-archive.mjs';
/** Bridge to existing immutable owner archive, not a provider reader.
 * The present archive schema is deliberately limited to existing user-original
 * provenance. A future adapter with another owner-original schema needs an
 * explicitly reviewed archive extension rather than mislabelling its records.
 */
export function createOwnerOriginalArchiveAdapter({getOwner,history,comparisonRows,refreshView=()=>{}}){
 let prepared=null;
 const active=uid=>{if(!uid||uid!==getOwner())throw Error('Owner changed before archive operation.');};
 async function prepare({owner,year}){active(owner);await history.loadYears([year],{force:true});active(owner);const known=comparisonRows();if(!Array.isArray(known))throw Error('Existing owner archive not available.');const nativeExternal=new Set(),nativeById=new Set(),deleted=new Set();for(const r of known){if(!r?.id)continue;if(r.source==='archive-deleted'||r.archiveDeletedPending){deleted.add(r.id);continue;}if(r.source!=='strava-export'){nativeById.add(r.id);if(typeof r.stravaActivityId==='string'&&/^[1-9]\d{0,29}$/.test(r.stravaActivityId))nativeExternal.add(r.stravaActivityId);else if(Number.isSafeInteger(r.stravaActivityId)&&r.stravaActivityId>0)nativeExternal.add(String(r.stravaActivityId));}}
  prepared={owner,year,nativeExternal,nativeById,deleted};}
 async function validate(activity,{owner,year}){active(owner);if(!prepared||prepared.owner!==owner||prepared.year!==year||activity?.stravaExport?.sourceKind!==ARCHIVE_SOURCE||activity?.source!=='strava-export'||activity?.stravaOriginalDetails&&activity.stravaOriginalDetails.sourceKind!==DETAIL_SOURCE)throw Error('Unsupported or non-owner-original archive provenance.');const p=await planDurableRide(activity,{ownDataConfirmed:true});active(owner);if(p.header.calendarYear!==year||!['indoor','outdoor'].includes(p.header.rideType))throw Error('Wrong year or non-cycling original.');return {id:p.id,fingerprint:p.header.payloadHash,activity};}
 async function save(entries,{owner,year}){active(owner);if(!prepared||prepared.owner!==owner||prepared.year!==year)throw Error('Archive comparison expired.');let skipped=0;const deleted=[],keep=[];for(const e of entries){if(prepared.deleted.has(e.id)){deleted.push(e.id);continue;}if(prepared.nativeById.has(e.id)||prepared.nativeExternal.has(e.activity.stravaActivityId)){skipped++;continue;}keep.push(e.activity);}
  const result=keep.length?await history.saveRides(keep,owner):{added:0,duplicates:0,conflicts:[],deleted:[]};active(owner);return {added:result.added,duplicates:result.duplicates+skipped,conflicts:result.conflicts,deleted:[...result.deleted,...deleted]};}
 async function refresh({owner,year}){active(owner);await history.loadYears([year],{force:true});active(owner);refreshView();}
 return {prepare,validate,save,refresh};
}
