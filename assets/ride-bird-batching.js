/** Batch rigid bird meshes by material and animation pivot. This preserves the
 * source GLB silhouette/materials and all independent wing animation tracks,
 * without uploading hundreds of tiny geometry buffers at first sight. */
export function batchRigidBirdMeshes(T,root,animations,mergeGeometries){
 if(!root?.isObject3D||typeof mergeGeometries!=='function')return {before:0,after:0};
 const targets=new Set();for(const clip of animations??[])for(const track of clip.tracks){try{targets.add(T.PropertyBinding.parseTrackName(track.name).nodeName);}catch{}}
 root.updateMatrixWorld(true);const groups=new Map();let before=0,after=0;
 root.traverse(o=>{if(!o.isMesh)return;before++;if(o.isSkinnedMesh||o.morphTargetInfluences?.length||o.children.length||Array.isArray(o.material)||!o.material||!o.visible||targets.has(o.name)||targets.has(o.uuid))return;
 let parent=root;for(let p=o.parent;p&&p!==root;p=p.parent)if(targets.has(p.name)||targets.has(p.uuid)){parent=p;break;}const matrix=new T.Matrix4().copy(parent.matrixWorld).invert().multiply(o.matrixWorld);if(matrix.determinant()<=0)return;
 const keys=Object.keys(o.geometry.attributes).sort();if(keys.some(k=>o.geometry.attributes[k].isInterleavedBufferAttribute))return;
 const shape=keys.map(k=>{const a=o.geometry.attributes[k];return `${k}:${a.itemSize}:${a.array.constructor.name}:${a.normalized}`}).join('|');const key=`${parent.uuid}:${o.material.uuid}:${Boolean(o.geometry.index)}:${shape}:${o.castShadow}:${o.receiveShadow}`;
 if(!groups.has(key))groups.set(key,{parent,material:o.material,meshes:[],matrices:[]});const g=groups.get(key);g.meshes.push(o);g.matrices.push(matrix);
 });
 let mergedCount=0;for(const {parent,material,meshes,matrices} of groups.values()){if(meshes.length<2)continue;const copies=meshes.map((o,i)=>o.geometry.clone().applyMatrix4(matrices[i]));let merged=null;try{merged=mergeGeometries(copies,false);}finally{for(const g of copies)g.dispose();}if(!merged)continue;merged.computeBoundingSphere();merged.computeBoundingBox();const batch=new T.Mesh(merged,material);batch.name='vRide bird rigid material batch';batch.castShadow=meshes[0].castShadow;batch.receiveShadow=meshes[0].receiveShadow;parent.add(batch);const oldGeometries=new Set(meshes.map(o=>o.geometry));for(const o of meshes)o.removeFromParent();for(const g of oldGeometries){let retained=false;root.traverse(o=>{if(o.geometry===g)retained=true;});if(!retained)g.dispose();}mergedCount+=meshes.length-1;}
 after=before-mergedCount;return{before,after};
}
