import {reservationWithinEnvelope} from './placement-source-reservations.mjs';
// Experimental source-readiness contract. No production planner imports this
// module yet. Renderer residency and a completed immutable source manifest are
// different facts. Callers must supply the actual mesh/owner source witnesses.
const kinds=new Set(['road','terrain','static']);
const str=v=>typeof v==='string'&&v.length>0;
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const copy=v=>structuredClone(v);
const canonicalIds=ids=>{
 if(!Array.isArray(ids)||ids.some(v=>!str(v))||new Set(ids).size!==ids.length)return null;
 return [...ids].sort();
};
const sameIds=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const validBounds=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.maxX>=b.minX&&b.maxZ>=b.minZ;
const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
const order=(a,b)=>a.order-b.order||(a.id<b.id?-1:a.id>b.id?1:0);
function requirement(raw){
 const ids=canonicalIds(raw?.ownerIds);
 if(!str(raw?.key)||!kinds.has(raw.kind)||!str(raw.revision)||!digest(raw.digest)||!ids)throw new Error('Invalid source-slice manifest');
 return {key:raw.key,kind:raw.kind,revision:raw.revision,digest:raw.digest,ownerIds:ids};
}
function mismatch(expected,actual){
 if(!actual||actual.complete!==true)return 'source-incomplete';
 if(actual.key!==expected.key||actual.kind!==expected.kind)return 'source-identity-mismatch';
 if(actual.revision!==expected.revision)return 'revision-mismatch';
 if(!sameIds(expected.ownerIds,canonicalIds(actual.ownerIds)))return 'owner-set-mismatch';
 if(actual.digest!==expected.digest)return 'digest-mismatch';
 return null;
}
// Groups are physical candidate envelopes including maximum footprint, access,
// sight ray and reservation halos, not arbitrary route distance buckets. The
// caller retains the original planner order and stable metadata. A missing
// owner certificate defers the entire group and never becomes a negative
// obstacle result, an approved item, or a cacheable incomplete plan.
export function createPlacementSourceLedger({planKey,groups}){
 if(!str(planKey)||!Array.isArray(groups))throw new Error('Invalid placement source plan');
 const manifest=new Map(),seen=new Set();
 const state=groups.map(g=>{
  if(!str(g?.id)||!Number.isSafeInteger(g.order)||!validBounds(g.bounds)||!Number.isFinite(g.reservationHalo)||g.reservationHalo<0||seen.has(g.id)||!Array.isArray(g.requirements))throw new Error('Invalid physical group');
  seen.add(g.id);const r=g.requirements.map(requirement),keys=new Set(r.map(x=>x.key));
  if(keys.size!==r.length||[...kinds].some(k=>!r.some(x=>x.kind===k)))throw new Error('Incomplete/duplicate physical group requirements');
  for(const x of r){const old=manifest.get(x.key);if(old&&JSON.stringify(old)!==JSON.stringify(x))throw new Error('Conflicting immutable slice manifest');manifest.set(x.key,x);}
  return {id:g.id,order:g.order,bounds:copy(g.bounds),reservationHalo:g.reservationHalo,requirements:r,result:null,reasons:[{reason:'source-incomplete'}]};
 }).sort(order);
 let invalidation=null;
 const snapshot=(newItems=[],newReservations=[])=>{
  const complete=!invalidation&&state.every(g=>g.result);
  return {planKey,complete,cacheable:complete,invalidated:!!invalidation,invalidation:copy(invalidation),
   items:copy(state.flatMap(g=>g.result?.items??[])),decisions:copy(state.flatMap(g=>g.result?.decisions??[])),reservations:copy(state.flatMap(g=>g.result?.reservations??[])),newItems:copy(newItems),newReservations:copy(newReservations),
   deferred:state.filter(g=>!g.result).map(g=>({id:g.id,reasons:copy(g.reasons)}))};
 };
 function advance(observations,planGroup){
  if(!(observations instanceof Map)||typeof planGroup!=='function')throw new Error('Missing source readiness witnesses or planner');
  if(invalidation)return snapshot();
  // Loss of residency is not a changed immutable owner. Conversely an actual
  // new complete contradictory source witness freezes this plan; no accepted
  // group is silently replanned or remounted midlap.
  for(const g of state){if(!g.result)continue;for(const x of g.requirements){
   const actual=observations.get(x.key);if(actual?.complete!==true)continue;
   const why=mismatch(x,actual);if(why){invalidation={groupId:g.id,key:x.key,reason:why};return snapshot();}
  }}
  const delta=[],reservationDelta=[];
  for(let i=0;i<state.length;i++){
   const g=state[i];if(g.result)continue;
   const missing=g.requirements.flatMap(x=>{const why=mismatch(x,observations.get(x.key));return why?[{key:x.key,reason:why}]:[];});
   if(missing.length){g.reasons=missing;continue;}
   const prior=state.slice(0,i).filter(p=>intersects(p.bounds,g.bounds));
   const unresolved=prior.filter(p=>!p.result);
   if(unresolved.length){g.reasons=unresolved.map(p=>({groupId:p.id,reason:'prior-overlap-unresolved'}));continue;}
   let result;
   try{result=planGroup(copy({id:g.id,order:g.order,bounds:g.bounds,reservationHalo:g.reservationHalo,requirements:g.requirements}),copy(prior.flatMap(p=>p.result.items)),copy(prior.flatMap(p=>p.result.reservations)));}
   catch{g.reasons=[{reason:'planner-error'}];continue;}
   // Validate transaction before retaining anything. IDs/seeds/finish identity
   // are owned by the existing planner, not manufactured or changed here.
   if(result?.ok===false){g.reasons=[{reason:str(result.reason)?result.reason:'planner-deferred'}];continue;}
   if(!Array.isArray(result?.items)||!Array.isArray(result?.decisions)||!Array.isArray(result?.reservations)||result.items.some(o=>!str(o?.objectId)||!Number.isSafeInteger(o.animationSeed)||!(o.finishId===null||str(o.finishId)))){g.reasons=[{reason:'invalid-planner-result'}];continue;}
   if(!result.reservations.every(r=>reservationWithinEnvelope(r,g.bounds,g.reservationHalo))){g.reasons=[{reason:'reservation-outside-envelope'}];continue;}
   const local=canonicalIds(result.items.map(o=>o.objectId)),existing=new Set(state.flatMap(p=>p.result?.items.map(o=>o.objectId)??[]));
   if(!local||local.some(id=>existing.has(id))){g.reasons=[{reason:'duplicate-object-id'}];continue;}
   g.result=copy({items:result.items,decisions:result.decisions,reservations:result.reservations});g.reasons=[];delta.push(...g.result.items);reservationDelta.push(...g.result.reservations);
  }
  return snapshot(delta,reservationDelta);
 }
 return Object.freeze({advance,snapshot:()=>snapshot()});
}
// Enumerate the actual authored road layout chunks that intersect a local
// candidate envelope. Bounds already contain the road builder's conservative
// margins. Do not query or mount any GPU mesh, inspect visibility, or infer
// geometry completeness from a zero-sized/empty active renderer set.
export function createRoadChunkCoverageIndex(layouts){
 const rows=[],keyset=new Set();
 for(const layout of layouts){
  const segmentId=layout?.segment?.id;if(!str(segmentId)||!Array.isArray(layout.chunks))throw new Error('Invalid authored road layout');
  for(const c of layout.chunks){
   if(!Number.isFinite(c.from)||!Number.isFinite(c.to)||c.from<0||c.to>1||c.to<=c.from||!validBounds(c))throw new Error('Invalid authored road chunk bounds');
   const ownerId=JSON.stringify([segmentId,c.from,c.to]);if(keyset.has(ownerId))throw new Error('Duplicate authored road chunk');keyset.add(ownerId);
   rows.push({ownerId,segmentId,from:c.from,to:c.to,minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ});
  }
 }
 rows.sort((a,b)=>a.ownerId<b.ownerId?-1:a.ownerId>b.ownerId?1:0);
 function forArea({x,z,radius}={}){
  if(![x,z,radius].every(Number.isFinite)||radius<0)throw new Error('Invalid physical candidate envelope');
  const bounds={minX:x-radius,maxX:x+radius,minZ:z-radius,maxZ:z+radius};
  return rows.filter(r=>intersects(r,bounds)).map(copy);
 }
 return Object.freeze({count:rows.length,forArea});
}

// A source adapter must digest its immutable geometry bytes separately and
// provide that SHA-256 as shapeDigest. Bind geometry, exact unrounded physical
// transform, dimensions and any other declared owner fields together here.
// This helper cannot certify that an adapter collected all required owners;
// the immutable expected manifest and separate complete flag enforce that.
function canonicalValue(value){
 if(value===null||typeof value==='boolean'||typeof value==='string')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw new Error('Non-finite source owner value');return value;}
 if(Array.isArray(value))return value.map(canonicalValue);
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype){
  const out={};for(const key of Object.keys(value).sort()){
   if(key==='__proto__'||key==='constructor'||key==='prototype')throw new Error('Invalid source owner field');out[key]=canonicalValue(value[key]);
  }return out;
 }throw new Error('Non-data source owner value');
}
export async function digestPhysicalOwnerRecords(records){
 if(!Array.isArray(records)||!canonicalIds(records.map(r=>r?.ownerId))||records.some(r=>!digest(r?.shapeDigest)||!Array.isArray(r.matrix)||r.matrix.length!==16||!r.matrix.every(Number.isFinite)))throw new Error('Invalid exact immutable geometry owner records');
 const sorted=[...records].sort((a,b)=>a.ownerId<b.ownerId?-1:a.ownerId>b.ownerId?1:0).map(canonicalValue);
 const bytes=new TextEncoder().encode(JSON.stringify(sorted));
 if(!globalThis.crypto?.subtle)throw new Error('SHA-256 unavailable');
 const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
}

// Physical mesh witness: exact typed-array view bytes and topology only. A
// changed material, normals, or a backing buffer offset does not move a tyre.
// This does not certify that the supplied positions are the actual source
// builder's arrays; the adapter must obtain those before any GPU mount.
export async function digestPhysicalGeometry({positions,indices=null}={}){
 const p=positions,i=indices;
 if(!(p instanceof Float32Array||p instanceof Float64Array)||p.length<9||p.length%3||!p.every(Number.isFinite)||
   (i!==null&&(!(i instanceof Uint16Array||i instanceof Uint32Array)||i.length<3||i.length%3||!i.every(v=>v<p.length/3)))||
   (i===null&&p.length%9))throw new Error('Invalid physical triangle buffers');
 const header=new TextEncoder().encode(JSON.stringify([p.constructor.name,p.length,i?.constructor.name??null,i?.length??0])+'\n');
 const bytes=new Uint8Array(header.length+p.byteLength+(i?.byteLength??0));bytes.set(header);bytes.set(new Uint8Array(p.buffer,p.byteOffset,p.byteLength),header.length);
 if(i)bytes.set(new Uint8Array(i.buffer,i.byteOffset,i.byteLength),header.length+p.byteLength);
 if(!globalThis.crypto?.subtle)throw new Error('SHA-256 unavailable');
 const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
