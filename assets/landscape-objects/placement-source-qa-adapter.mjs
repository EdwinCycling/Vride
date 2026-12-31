import {createPlacementSourceLedger,digestPhysicalOwnerRecords} from './placement-source-readiness.mjs';
import {runSourceReservationTransaction,validSourceReservation} from './placement-source-reservations.mjs';
const id=s=>typeof s==='string'&&s.length>0;
const sortedIds=ids=>[...ids].sort();
const sameIds=(a,b)=>Array.isArray(b)&&JSON.stringify(sortedIds(a))===JSON.stringify(sortedIds(b));
const copy=v=>structuredClone(v);
const deferred=(reason)=>({ok:false,reason,items:[],decisions:[],reservations:[]});
const kinds=['road','terrain','static'];
const validBounds=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.maxX>=b.minX&&b.maxZ>=b.minZ;
const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
const validReservation=r=>validSourceReservation(r)&&id(r.reservationId)&&id(r.ownerId)&&Number.isSafeInteger(r.sourceOrder)&&r.sourceOrder>=0;
// QA-only bridge. The static registry certificate hashes the exact authored
// physical records. Each record must include an explicit ordered reservation
// list from the original source normalization (not boxes inferred from visible
// meshes). The digest MUST include these lists. No absent reservation list can
// constitute a complete collision source. The environment supplied by the
// independent terrain/road/static witness remains an external QA obligation.
export async function createCertifiedPlacementQa({planKey,groups,staticRecords,makeEnvironment,plan}){
 if(!(staticRecords instanceof Map)||typeof makeEnvironment!=='function'||typeof plan!=='function')throw Error('Missing certified QA adapters');
 // An unavailable expected manifest is not a fabricated empty owner set or
 // hash. Hold this group and all later intersecting groups for this QA plan.
 // Rebuilding a manifest is a separate controlled plan boundary.
 if(!Array.isArray(groups)||new Set(groups.map(g=>g.id)).size!==groups.length||groups.some(g=>!id(g.id)||!Number.isSafeInteger(g.order)||!validBounds(g.bounds)||!Number.isFinite(g.reservationHalo)||g.reservationHalo<0||!Array.isArray(g.requirements)||g.requirements.some(r=>!kinds.includes(r.kind))))throw Error('Invalid QA groups');
 groups=copy(groups).sort((a,b)=>a.order-b.order||(a.id<b.id?-1:a.id>b.id?1:0));
 const pending=[],eligible=[];
 for(const g of groups){
  const missing=kinds.filter(k=>!g.requirements.some(r=>r.kind===k)),prior=pending.filter(p=>intersects(p.bounds,g.bounds));
  const reasons=missing.map(kind=>({kind,reason:'manifest-unavailable'})).concat(prior.map(p=>({groupId:p.id,reason:'prior-overlap-unresolved'})));
  if(reasons.length)pending.push({id:g.id,bounds:g.bounds,reasons});else eligible.push(g);
 }
 const ledger=createPlacementSourceLedger({planKey,groups:eligible}),sourceByKey=new Map(),knownById=new Map(),knownOrders=new Map(),badKeys=new Set();
 const snapshotWithPending=s=>{
  const deferred=new Map([...s.deferred,...pending.map(({id,reasons})=>({id,reasons}))].map(x=>[x.id,x]));
  return {...s,complete:s.complete&&!pending.length,cacheable:s.cacheable&&!pending.length,deferred:copy(groups.flatMap(g=>deferred.has(g.id)?[deferred.get(g.id)]:[]))};
 };
 const keysByReservation=new Map(),canonicalOwners=new Map();
 const requirements=new Map(groups.flatMap(g=>g.requirements.filter(r=>r.kind==='static').map(r=>[r.key,r])));
 for(const [key,req] of requirements){
  const records=staticRecords.get(key);let good=true,rows=[];
  try{
   if(!Array.isArray(records)||!sameIds(req.ownerIds,records.map(r=>r.ownerId))||await digestPhysicalOwnerRecords(records)!==req.digest)throw Error('immutable records mismatch');
   for(const owner of records){
    if(!Array.isArray(owner.reservations)||owner.reservations.some(r=>!validReservation(r)||r.ownerId!==owner.ownerId))throw Error('missing exact reservation owner/identity/order');
    rows.push(...copy(owner.reservations));
   }
   if(new Set(rows.map(r=>r.reservationId)).size!==rows.length||new Set(rows.map(r=>r.sourceOrder)).size!==rows.length)throw Error('duplicate source reservation');
  }catch{good=false;}
  if(!good){badKeys.add(key);continue;}
  for(const owner of records){
   const hash=await digestPhysicalOwnerRecords([owner]),known=canonicalOwners.get(owner.ownerId);
   if(known&&known.hash!==hash){badKeys.add(key);for(const k of known.keys)badKeys.add(k);}
   if(!known)canonicalOwners.set(owner.ownerId,{hash,keys:new Set([key])});else known.keys.add(key);
  }
  for(const row of rows){
   const rid=row.reservationId,prior=knownById.get(rid),byOrder=knownOrders.get(row.sourceOrder),same=prior&&JSON.stringify(prior)===JSON.stringify(row);
   if((prior&&!same)||(byOrder&&byOrder!==rid)){
    badKeys.add(key);for(const k of keysByReservation.get(rid)??[])badKeys.add(k);for(const k of keysByReservation.get(byOrder)??[])badKeys.add(k);
   }
   if(!prior)knownById.set(rid,row);if(!byOrder)knownOrders.set(row.sourceOrder,rid);
   if(!keysByReservation.has(rid))keysByReservation.set(rid,new Set());keysByReservation.get(rid).add(key);
  }
  sourceByKey.set(key,rows);
 }
 function advance(observations){
  if(!(observations instanceof Map))throw Error('Missing QA observations');
  const actual=new Map(observations);
  for(const key of requirements.keys())if(badKeys.has(key)||!sourceByKey.has(key))actual.set(key,{...actual.get(key),complete:false});
  return snapshotWithPending(ledger.advance(actual,(g,priorItems,priorReservations)=>{
   const seeds=new Map();for(const r of g.requirements.filter(r=>r.kind==='static'))for(const row of sourceByKey.get(r.key)??[])seeds.set(row.reservationId,copy(row));
   const sourceReservations=[...seeds.values()].sort((a,b)=>a.sourceOrder-b.sourceOrder);
   const committed=ledger.snapshot().reservations;
   if(!priorReservations.every(validReservation)||!committed.every(validReservation))return deferred('reservation-input-incomplete');
   // The existing environment factory must independently use the actual
   // source-certified geometry, not renderer residency or dummy terrain.
   const env=makeEnvironment(copy(g),g.requirements.map(r=>copy(actual.get(r.key))));
   if(!env)return deferred('certified-environment-unavailable');
   const result=runSourceReservationTransaction({sourceReservations,priorReservations,bounds:g.bounds,halo:g.reservationHalo,env,plan:local=>plan(copy(g),local,copy(priorItems))});
   if(!result.ok)return result;
   if(!result.reservations.every(validReservation))return deferred('reservation-id-missing');
   const occupied=new Set([...knownById.keys(),...committed.map(r=>r.reservationId)]),localIds=new Set();
   for(const r of result.reservations){if(occupied.has(r.reservationId)||localIds.has(r.reservationId))return deferred('duplicate-reservation-id');localIds.add(r.reservationId);}
   return result;
  }));
 }
 return Object.freeze({advance,snapshot:()=>snapshotWithPending(ledger.snapshot())});
}
