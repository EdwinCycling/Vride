import {compileWorkout} from '../assets/training-planning-core.mjs';
export const TRAINING_PLAN_SCHEMA=1;
export const TRAINING_PLAN_MAX_BYTES=512*1024;
export const TRAINING_PLAN_MAX_CHARS=192*1024;
export const TRAINING_PLAN_MAX_ITEMS=5000;
const encoder=new TextEncoder();
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const validOwner=s=>typeof s==='string'&&s.length>0&&s.length<=128&&!s.includes('/');
const ownFields=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
function cleanSteps(steps,depth=0){
 if(!Array.isArray(steps)||!steps.length||steps.length>1000||depth>4)throw new RangeError('Workout step limit.');
 return steps.map(s=>{
  if(s?.kind==='steady'&&ownFields(s,['kind','durationSeconds','percentFtp']))return {kind:'steady',durationSeconds:s.durationSeconds,percentFtp:s.percentFtp};
  if(s?.kind==='ramp'&&ownFields(s,['kind','durationSeconds','fromPercentFtp','toPercentFtp']))return {kind:'ramp',durationSeconds:s.durationSeconds,fromPercentFtp:s.fromPercentFtp,toPercentFtp:s.toPercentFtp};
  if(s?.kind==='repeat'&&ownFields(s,['kind','count','steps']))return {kind:'repeat',count:s.count,steps:cleanSteps(s.steps,depth+1)};
  throw new TypeError('Invalid or unexpected workout step fields.');
 });
}
export function normalizeStoredTrainingPlan(plan){
 if(!Array.isArray(plan)||plan.length>TRAINING_PLAN_MAX_ITEMS)throw new RangeError('Training plan item limit.');
 const ids=new Set(),normalized=[];let bytes=2,chars=2;
 for(const row of plan){
  if(!ownFields(row,['id','day','name','steps'])||!dateOk(row.day)||typeof row.id!=='string'||!row.id.trim()||ids.has(row.id))throw new TypeError('Invalid training plan entry.');
  ids.add(row.id);const clean={id:row.id,name:row.name,day:row.day,steps:cleanSteps(row.steps)};compileWorkout(clean);
  const item=JSON.stringify(clean);bytes+=encoder.encode(item).byteLength+(normalized.length?1:0);chars+=item.length+(normalized.length?1:0);
  if(bytes>TRAINING_PLAN_MAX_BYTES||chars>TRAINING_PLAN_MAX_CHARS)throw new RangeError('Training plan is too large to save safely.');
  normalized.push(clean);
 }
 return normalized;
}
export function encodeTrainingPlan(plan){const normalized=normalizeStoredTrainingPlan(plan),value=JSON.stringify(normalized);return {normalized,value,byteLength:encoder.encode(value).byteLength,count:normalized.length};}
function decode(snapshot){
 if(!snapshot.exists())return {revision:0,normalized:[],value:'[]'};
 const x=snapshot.data();if(x?.schemaVersion!==TRAINING_PLAN_SCHEMA||!Number.isInteger(x.revision)||x.revision<1||x.revision>2147483647||typeof x.value!=='string'||x.value.length>TRAINING_PLAN_MAX_CHARS||!Number.isInteger(x.byteLength)||x.byteLength!==encoder.encode(x.value).byteLength||x.byteLength>TRAINING_PLAN_MAX_BYTES)throw Error('Stored training plan is invalid; refusing overwrite.');
 let value;try{value=JSON.parse(x.value);}catch{throw Error('Stored training plan is unreadable; refusing overwrite.');}
 const encoded=encodeTrainingPlan(value);if(encoded.count!==x.count||encoded.value!==x.value)throw Error('Stored training plan failed canonical validation; refusing overwrite.');
 return {revision:x.revision,normalized:encoded.normalized,value:encoded.value};
}
export function createOwnerTrainingPlanStore({db,sdk,owner,getOwner}={}){
 if(!validOwner(owner)||typeof getOwner!=='function'||!db||!sdk)throw new TypeError('Authenticated owner and Firestore adapter required.');
 const ref=sdk.doc(db,'users',owner,'trainingPlan','current');let loaded=null,busy=false;
 const assertOwner=()=>{if(getOwner()!==owner)throw Error('Account changed while accessing training plan.');};
 const loadPlan=async()=>{if(busy)throw Error('Training plan save is pending.');assertOwner();loaded=null;const snapshot=await sdk.getDocFromServer(ref);assertOwner();const next=decode(snapshot);loaded=next;return structuredClone(next.normalized);};
 const savePlan=async(plan)=>{
  assertOwner();if(busy)throw Error('Training plan save is pending.');if(!loaded)throw Error('Load training plan before modifying.');const encoded=encodeTrainingPlan(plan),base=loaded;busy=true;
  try{
   const next=await sdk.runTransaction(db,async tx=>{assertOwner();const current=decode(await tx.get(ref));assertOwner();
    // Same exact content after an uncertain earlier acknowledgment is safe and idempotent.
    if(current.value===encoded.value)return current;
    if(current.revision!==base.revision||current.value!==base.value)throw Error('Training plan changed elsewhere; reopen for the latest version.');
    if(current.revision>=2147483647)throw Error('Training revision limit reached.');
    const revision=current.revision+1;tx.set(ref,{schemaVersion:TRAINING_PLAN_SCHEMA,revision,value:encoded.value,byteLength:encoded.byteLength,count:encoded.count,updatedAt:sdk.serverTimestamp()});return {revision,normalized:encoded.normalized,value:encoded.value};
   });assertOwner();loaded=next;return {revision:next.revision,count:next.normalized.length};
  }catch(error){
   // Rules may reject a racing revision before SDK retries. Confirm only exact persisted content.
   if(["permission-denied","aborted"].includes(error?.code)){assertOwner();let current;try{current=decode(await sdk.getDocFromServer(ref));}catch{throw error;}assertOwner();if(current.value===encoded.value){loaded=current;return {revision:current.revision,count:current.normalized.length};}if(current.revision!==base.revision||current.value!==base.value)throw Error("Training plan changed elsewhere; reopen for the latest version.");}
   throw error;
  }finally{busy=false;}
 };
 return Object.freeze({loadPlan,savePlan});
}
