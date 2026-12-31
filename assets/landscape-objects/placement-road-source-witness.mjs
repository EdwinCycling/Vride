import {digestPhysicalGeometry,digestPhysicalOwnerRecords} from './placement-source-readiness.mjs';
const kinds=new Set(['road','verge','foundation']);
const validId=v=>typeof v==='string'&&v.length>0;
const sorted=(a,b)=>a.ownerId<b.ownerId?-1:a.ownerId>b.ownerId?1:0;
async function recordsFor(descriptor,parts){
 if(!Array.isArray(parts)||!parts.some(p=>p?.kind==='road')||new Set(parts.map(p=>p?.kind)).size!==parts.length)throw Error('Missing/duplicate physical road part');
 const result=[];
 for(const part of parts){
  const g=part.geometry,p=g?.attributes?.position?.array,index=g?.index?.array??null,count=index?.length??p?.length/3;
  if(!kinds.has(part.kind)||!Array.isArray(part.matrix)||part.matrix.length!==16||!part.matrix.every(Number.isFinite)||g?.drawRange?.start!==0||!(g.drawRange.count>=count))throw Error('Unsupported actual physical geometry part');
  const shapeDigest=await digestPhysicalGeometry({positions:p,indices:index});
  result.push({ownerId:JSON.stringify([descriptor.ownerId,part.kind]),shapeDigest,matrix:[...part.matrix]});
 }
 return result.sort(sorted);
}
// QA-only road source adapter. The caller must pass exact authored descriptors
// from the complete source layout and invoke the same pure builder used by the
// rendered scene. This helper never adds objects to a scene, infers source
// coverage from residency, or claims independent terrain/static completeness.
export async function collectRoadSourceWitness({key,revision,descriptors,maxChunks=32,buildScratch,readResident=async()=>null,yieldChunk=async()=>{}}){
 if(!validId(key)||!validId(revision)||!Array.isArray(descriptors)||descriptors.some(d=>!validId(d?.ownerId)||!validId(d?.segmentId)||![d.from,d.to,d.minX,d.maxX,d.minZ,d.maxZ].every(Number.isFinite)||d.from<0||d.to>1||d.from>=d.to||d.minX>d.maxX||d.minZ>d.maxZ)||new Set(descriptors.map(d=>d.ownerId)).size!==descriptors.length||!Number.isSafeInteger(maxChunks)||maxChunks<1||maxChunks>128||typeof buildScratch!=='function'||typeof readResident!=='function'||typeof yieldChunk!=='function')throw Error('Invalid bounded road source request');
 const chunks=[],unresolved=[],records=[],ordered=[...descriptors].sort(sorted);
 for(let k=0;k<ordered.length;k++){
  const d=ordered[k];if(k>=maxChunks){unresolved.push({ownerId:d.ownerId,reason:'chunk-budget'});continue;}
  let scratch=null,source=null,sourceDigest=null,residentState='not-inspected';
  try{
   scratch=await buildScratch(d);
   if(typeof scratch?.dispose!=='function')throw Error('Scratch ownership missing');
   source=await recordsFor(d,scratch.parts);sourceDigest=await digestPhysicalOwnerRecords(source);
  }catch{unresolved.push({ownerId:d.ownerId,reason:'source-build-invalid'});}
  finally{if(scratch?.dispose)await scratch.dispose();}
  if(sourceDigest){
   try{
    const resident=await readResident(d);
    if(resident===null)residentState='not-resident';
    else{const actual=await recordsFor(d,resident),digest=await digestPhysicalOwnerRecords(actual);residentState=digest===sourceDigest?'exact':'mismatch';}
   }catch{residentState='mismatch';}
   if(residentState==='mismatch')unresolved.push({ownerId:d.ownerId,reason:'resident-source-mismatch'});
   records.push(...source);
  }
  chunks.push({ownerId:d.ownerId,sourceDigest,residentState});await yieldChunk();
 }
 const complete=unresolved.length===0;
 return {sourceSlice:{key,kind:'road',revision,ownerIds:records.map(r=>r.ownerId).sort(),digest:complete?await digestPhysicalOwnerRecords(records):null,complete},chunks,unresolved,records:records.sort(sorted)};
}
