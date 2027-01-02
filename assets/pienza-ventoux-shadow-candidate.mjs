// Private candidate: correction only to directional shadow receiver bias of the
// exact upper Pienza road above the independently validated bridge. Never
// changes position, normal, index, road ownership, culling or the bridge caster.
const ATTRIBUTE='aPienzaBridgeShadowSign';
const OWNER='pienza-route';
const NORMAL_TERM='shadowWorldNormal * directionalLightShadows';
function distanceSqToSpan(p,rows){
 let best=Infinity;
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i],dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  best=Math.min(best,(p.x-a.x-dx*t)**2+(p.z-a.z-dz*t)**2);
 }
 return best;
}
export function createPienzaBridgeShadowReceiver(THREE,mesh,rows,{owner,weatherMaterials,onRestore}={}){
 if(owner!==OWNER||rows.length!==19||rows.some(r=>r.segmentId!==OWNER||r.segmentProgressMeters<4530||r.segmentProgressMeters>4590||!Number.isFinite(r.x+r.z)))return null;
 const g=mesh.geometry,position=g?.getAttribute('position'),normal=g?.getAttribute('normal'),old=mesh.material;
 if(!position||!normal||g.getAttribute(ATTRIBUTE)||Array.isArray(old)||!old?.isMeshStandardMaterial||old.side!==THREE.DoubleSide)return null;
 const chunk=THREE.ShaderChunk.shadowmap_vertex;if(chunk.split(NORMAL_TERM).length!==2)throw Error('directional shadow chunk has changed');
 const sign=new Float32Array(position.count).fill(1),p=new THREE.Vector3();let corrected=0;
 mesh.updateMatrixWorld(true);
 for(let i=0;i<position.count;i++)if(normal.getY(i)<-.5&&distanceSqToSpan(mesh.localToWorld(p.fromBufferAttribute(position,i)),rows)<=5.5**2){sign[i]=-1;corrected++;}
 if(!corrected)return null;
 const candidate=old.clone(),oldHook=old.onBeforeCompile;
 candidate.onBeforeCompile=function(shader,renderer){
  oldHook.call(old,shader,renderer);
  const include='#include <shadowmap_vertex>';if(shader.vertexShader.split(include).length!==2)throw Error('receiver shadow chunk no longer unique');
  shader.vertexShader=`attribute float ${ATTRIBUTE};\n`+shader.vertexShader.replace(include,chunk.replace(NORMAL_TERM,`shadowWorldNormal * ${ATTRIBUTE} * directionalLightShadows`));
 };
 candidate.customProgramCacheKey=()=>`${old.customProgramCacheKey()}|pienza-upper-shadow-receiver-v1`;
 const attribute=new THREE.BufferAttribute(sign,1);g.setAttribute(ATTRIBUTE,attribute);mesh.material=candidate;
 if(weatherMaterials?.has(old))weatherMaterials.add(candidate);
 let disposed=false;function restore(){if(disposed)return;disposed=true;g.removeEventListener('dispose',restore);if(mesh.material===candidate)mesh.material=old;if(g.getAttribute(ATTRIBUTE)===attribute)g.deleteAttribute(ATTRIBUTE);weatherMaterials?.delete(candidate);candidate.dispose();onRestore?.();}
 g.addEventListener('dispose',restore);
 return {corrected,vertices:position.count,restore};
}
