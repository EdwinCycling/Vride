// Runtime transaction for the independently native-proven Pienza WORLD span.
// This module cannot change source routes; no fixture, preview or QA dependency.
import {createPienzaBridgeShadowReceiver} from './pienza-ventoux-shadow-candidate.mjs?v=1';
const U='pienza-route',L='ventoux-world-approach';
const ROUTES=new Set(['pienza','pienza-reverse','ventoux-world-connection']);
const hold=reason=>({status:'HOLD',reason});
export function pienzaCrossingContext(itinerary,{trial=false,xmas=false}={}){return !trial&&!xmas&&ROUTES.has(itinerary?.id);}
export function pienzaCrossingChunk(chunk,owner=U){
 const edge=chunk?.layout?.segment;if(edge?.id!==owner||!Number.isFinite(edge.lengthMeters))return false;
 const [from,to]=owner===U?[4530,4590]:owner===L?[10,110]:[Infinity,-Infinity];
 return chunk.from*edge.lengthMeters<=to&&chunk.to*edge.lengthMeters>=from;
}
const same=(a,b)=>a?.length===b?.length&&a.every((x,i)=>x===b[i]);
const equal=(a,b)=>a&&b&&['positions','indices','uv','stoneWeights'].every(k=>same(a[k],b[k]));
const key=s=>`${s.from}:${s.to}`;
const triangleKey=(s,i)=>[0,1,2].map(j=>{const ix=s.indices[i+j]*3;return [...s.positions.subarray(ix,ix+3)].map(x=>x.toFixed(5)).join(',');}).sort().join(';');
export function planPienzaSupportReplacement(supports,next,bridge){
 if(bridge?.segmentId!==U||bridge.certificationId!=='pienza-ventoux-candidate'||!bridge.throughGirder||!Array.isArray(supports)||!Array.isArray(next)||next.some(s=>s.segmentId!==U))return null;
 const old=supports.filter(s=>s.segmentId===U),prior=new Map(old.map(s=>[key(s),s])),updated=new Map(next.map(s=>[key(s),s]));if(!old.length||prior.size!==old.length||updated.size!==next.length)return null;
 const changes=[];
 for(const k of new Set([...prior.keys(),...updated.keys()])){
  const a=prior.get(k),b=updated.get(k);if(equal(a,b))continue;
  if(!a||a.from>bridge.to||a.to<bridge.from)return null;
  // Count each original triangle so a new duplicate cannot be disguised as an existing face.
  const original=new Map();for(let j=0;j<a.indices.length;j+=3){const t=triangleKey(a,j);original.set(t,(original.get(t)||0)+1);}
  if(b)for(let j=0;j<b.indices.length;j+=3){const t=triangleKey(b,j),remaining=original.get(t)||0;if(!remaining)return null;original.set(t,remaining-1);}
  if(b&&b.indices.length>=a.indices.length)return null;
  changes.push({old:a,next:b??null,from:a.from,to:a.to,oldTriangles:a.indices.length/3,newTriangles:(b?.indices.length??0)/3});
 }
 if(!changes.length)return null;
 const replacement=new Map(changes.map(c=>[c.old,c.next]));return {changes,supports:supports.flatMap(s=>replacement.has(s)?replacement.get(s)?[replacement.get(s)]:[]:[s])};
}
export function mountPienzaCrossing({THREE,scene,candidate,rows,supports,nextSupports,supportMeshes,makeSupport,makeBridge,receivers,weatherMaterials}){
 if(candidate?.status!=='READY_PRIVATE_GEOMETRY'||candidate.aperture?.count!==903||!Number.isFinite(candidate.aperture.minRoom)||candidate.aperture.minRoom<4.2||!receivers?.length)return hold('source bridge or visible receiver unavailable');
 const geometry=candidate.geometry,plan=planPienzaSupportReplacement(supports,nextSupports,geometry);if(!plan)return hold('exact upper support trim not proven');
 const oldMeshes=plan.changes.map(c=>supportMeshes.get(c.old));if(oldMeshes.some(m=>!m?.visible))return hold('original upper support not visible');
 const replacement=[],bridgeMeshes=[],patches=new Map();let active=false;
 const attachReceiver=(mesh,owner)=>{if(owner!==U)return false;if(patches.has(mesh))return true;
  const p=createPienzaBridgeShadowReceiver(THREE,mesh,rows,{owner,weatherMaterials,onRestore:()=>patches.delete(mesh)});if(!p)return false;patches.set(mesh,p);return true;};
 const rollback=()=>{for(const p of [...patches.values()])p.restore();for(const m of [...replacement,...bridgeMeshes]){scene.remove(m);m.geometry.dispose();}for(const m of oldMeshes)m.visible=true;active=false;};
 try{
  for(const c of plan.changes)if(c.next)replacement.push(makeSupport(c.next));
  for(const part of ['deck','piers','parapets']){const mesh=makeBridge(geometry,part);mesh.castShadow=true;mesh.receiveShadow=true;mesh.name=`Tuscan gateway viaduct Pienza ${part}`;mesh.userData.pienzaVentouxCrossingPart=part;bridgeMeshes.push(mesh);}
  for(const r of receivers)if(!attachReceiver(r.mesh,r.owner))throw Error('upper bridge shadow receiver rejected');
  for(const m of oldMeshes)m.visible=false;for(const m of [...replacement,...bridgeMeshes])scene.add(m);scene.updateMatrixWorld(true);active=true;
 }catch(error){rollback();return hold(String(error.message??error));}
 return {status:'MOUNTED',geometry,aperture:candidate.aperture,changes:plan.changes,supports:plan.supports,bridgeMeshes,attachReceiver:(mesh,owner)=>active&&attachReceiver(mesh,owner),rollback:()=>{if(active)rollback();}};
}
