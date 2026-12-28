import { mappedTcxFromRide,virtualMapAllowed } from '../../../assets/strava-sahara.js';
const MAX_BYTES=8*1024*1024,MAX_CHUNKS=21;
const ID=/^ride-\d{13}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
/** Read only owner-scoped existing privateData entries, never write. Validate pointer/chunk
 * consistency before extracting one matching native ride; return only canonical mapped TCX. */
export async function readOwnerVirtualMapEntry(userRef,uid,id){
 if(!UID.test(uid)||!ID.test(id))return null;
 const privateData=userRef(uid).collection('privateData');
 const load=async key=>{
  const ref=privateData.doc(key),snapshot=await ref.get();if(!snapshot.exists)return null;
  const m=snapshot.data();
  if(!Number.isSafeInteger(m.revision)||m.revision<1||!Number.isSafeInteger(m.byteLength)||m.byteLength<1||m.byteLength>MAX_BYTES||
    !Number.isInteger(m.chunkCount)||m.chunkCount<0||m.chunkCount>MAX_CHUNKS)return null;
  let value=m.value;
  if(m.chunkCount){
   if(!UID.test(m.versionId||''))return null;
   const version=ref.collection('versions').doc(m.versionId);
   const parts=await Promise.all(Array.from({length:m.chunkCount},(_,i)=>version.collection('chunks').doc(String(i)).get()));
   if(parts.some(p=>!p.exists||typeof p.data().value!=='string'))return null;
   const latest=await ref.get();if(!latest.exists||latest.data().revision!==m.revision)return null;
   value=parts.map(p=>p.data().value).join('');
  }
  if(typeof value!=='string'||new TextEncoder().encode(value).length!==m.byteLength)return null;
  return JSON.parse(value);
 };
 try{
  if(!virtualMapAllowed(await load('icsa-export-preferences'),uid))return null;
  const rides=await load('icsa-activities-v1');if(!Array.isArray(rides))return null;
  const matches=rides.filter(a=>a?.id===id);if(matches.length!==1)return null;
  const tcx=mappedTcxFromRide(matches[0],uid);
  // Recheck consent after reading the large existing owner record.
  return tcx&&virtualMapAllowed(await load('icsa-export-preferences'),uid)?tcx:null;
 }catch{return null;}
}
