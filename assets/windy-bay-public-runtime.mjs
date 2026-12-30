// Reviewed, source-attributed pavement packet. Only the selected named route
// asks for this module and witness. No catalogue or shell fetches the packet.
import {WINDY_BAY_WITNESS,WINDY_BAY_SOURCE_GRAPH_REVISION,windyBayEnabled,isWindyBayNamed} from './windy-bay-mode.mjs?v=1';
import {mountWindyBaySourceTransaction} from './windy-bay-source-transaction.mjs?v=1';
import {preparePublicWindyBay} from './windy-bay-graph-provider.mjs?v=3';
import {createWindyBayRideSurface} from './windy-bay-ride-surface.mjs?v=3';
const fail=()=>new Error('Windkloof: de gecontroleerde bocht kon niet veilig worden geladen. Vernieuw vRide of kies een andere route.');
export async function loadWindyBayWitness({fetcher=globalThis.fetch,subtle=globalThis.crypto?.subtle}={}){
 if(!subtle)throw fail();
 const r=await fetcher(new URL(WINDY_BAY_WITNESS.path,import.meta.url),{cache:'force-cache'});
 if(!r.ok)throw fail();const bytes=await r.arrayBuffer();if(bytes.byteLength!==WINDY_BAY_WITNESS.byteLength)throw fail();
 const hash=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');if(hash!==WINDY_BAY_WITNESS.sha256)throw fail();
 const manifest=JSON.parse(new TextDecoder().decode(bytes));if(manifest.graphRevision!==WINDY_BAY_SOURCE_GRAPH_REVISION)throw fail();return manifest;
}
export function mountPublicWindyBay({THREE,scene,graph,circuit,initialPlan,baseSurface,manifest,chunks,buildChunk,pinned}){
 if(!windyBayEnabled(graph)||!isWindyBayNamed(circuit?.id)||!initialPlan)throw fail();
 const b=manifest.bounds,sourceNames=new Set([...manifest.roadRemoved,...manifest.supportRemoved,...manifest.roadContext].map(w=>w.name));let transaction=null;const newlyPinned=[];
 try {
  for(const chunk of chunks)if(chunk.minX<=b.maxX&&chunk.maxX>=b.minX&&chunk.minZ<=b.maxZ&&chunk.maxZ>=b.minZ){if(!chunk.mesh)chunk.mesh=buildChunk(chunk);if(!pinned.has(chunk)){pinned.add(chunk);newlyPinned.push(chunk);}}
  scene.updateMatrixWorld(true);const box=new THREE.Box3(),meshes=[];scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!sourceNames.has(o.name))return;const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);if(box.max.x>=b.minX&&box.min.x<=b.maxX&&box.max.z>=b.minZ&&box.min.z<=b.maxZ)meshes.push(o);});
  transaction=mountWindyBaySourceTransaction({qa:true,THREE,manifest,meshes});
  const provider=preparePublicWindyBay({graph,circuit,sourceSurface:baseSurface});
  if(!provider||!transaction.isLive()||!transaction.physicalRoad.contextVerified||provider.compiled.recordKey!==initialPlan.compiled.recordKey||Math.abs(provider.compiled.distanceMeters-initialPlan.compiled.distanceMeters)>1e-7||Math.abs(provider.compiled.ascentMeters-initialPlan.compiled.ascentMeters)>1e-7)throw fail();
  const surface=createWindyBayRideSurface({base:baseSurface,transaction,sourceAnchors:provider.sourceAnchors,qa:true});
  return {provider,surface,transaction};
 } catch(error){if(transaction?.isLive())transaction.restore();for(const chunk of newlyPinned)pinned.delete(chunk);throw new Error(fail().message,{cause:error});}
}
