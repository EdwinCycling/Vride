// Cross-object instancing for the already-instanced, nonanimated fence and lite
// crowd parts. Logical roots remain in the scene with original geometry/bounds.
// Per-instance identity is preserved explicitly; only the draw submission changes.
export function createStaticPlacementBatches(T,scene){
  const cached=new WeakMap(),bins=new Map(),inverseScene=new T.Matrix4(),relative=new T.Matrix4(),instance=new T.Matrix4();
  let group=null,hidden=new Set(),stats={draws:0,sourceMeshes:0,instances:0,groups:0};
  function entries(root){
    if(cached.has(root))return cached.get(root);
    root.updateMatrixWorld(true);const out=[],seen=new Set();
    root.traverse(node=>{
      if(!node.userData.placementBatchStatic)return;
      node.traverse(mesh=>{
        if(!mesh.isInstancedMesh||mesh.instanceColor||Array.isArray(mesh.material)||mesh.layers.mask!==1||!mesh.visible||seen.has(mesh))return;
        seen.add(mesh);
        relative.multiplyMatrices(inverseScene,mesh.matrixWorld);
        const matrices=[],ids=[];
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,instance);matrices.push(new T.Matrix4().multiplyMatrices(relative,instance));
          ids.push({objectId:mesh.userData.objectId??root.userData.objectId,
            finishId:mesh.userData.finishId??root.userData.finishId??null,
            animationSeed:mesh.userData.animationSeed??root.userData.animationSeed,sourceInstance:i});
        }
        out.push({mesh,matrices,ids,key:[mesh.geometry.uuid,mesh.material.uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder].join('|')});
      });
    });
    cached.set(root,out);return out;
  }
  function sync(roots){
    inverseScene.copy(scene.matrixWorld).invert();const next=new Map(),nextHidden=new Set();let rootsWithParts=0;
    for(const root of roots){
      if(!root?.visible)continue;const list=entries(root);if(list.length)rootsWithParts++;
      for(const entry of list){
        nextHidden.add(entry.mesh);
        if(!next.has(entry.key))next.set(entry.key,{template:entry.mesh,matrices:[],ids:[]});
        const b=next.get(entry.key);b.matrices.push(...entry.matrices);b.ids.push(...entry.ids);
      }
    }
    if(next.size&&!group){group=new T.Group();group.name='Shared roadside static instance batches';group.userData.placementDynamic=true;scene.add(group);}
    let n=0;
    for(const [key,data] of next){
      const count=data.matrices.length;let bin=bins.get(key);
      if(!bin||bin.capacity<count){
        if(bin){bin.mesh.removeFromParent();bin.mesh.dispose();}
        const capacity=Math.max(16,2**Math.ceil(Math.log2(count))),source=data.template;
        const mesh=new T.InstancedMesh(source.geometry,source.material,capacity);
        mesh.name='Shared roadside repeated parts';mesh.userData.placementDynamic=true;mesh.userData.placementBatch=true;
        mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;mesh.renderOrder=source.renderOrder;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(mesh);bin={mesh,capacity};bins.set(key,bin);
      }
      bin.mesh.count=count;bin.mesh.visible=true;data.matrices.forEach((v,i)=>bin.mesh.setMatrixAt(i,v));
      bin.mesh.userData.instancePlacementIds=data.ids;bin.mesh.instanceMatrix.needsUpdate=true;bin.mesh.computeBoundingSphere();n+=count;
    }
    for(const [key,bin] of bins)if(!next.has(key)){bin.mesh.visible=false;bin.mesh.count=0;bin.mesh.userData.instancePlacementIds=[];}
    for(const mesh of hidden)if(!nextHidden.has(mesh))mesh.visible=true;
    for(const mesh of nextHidden)mesh.visible=false;
    hidden=nextHidden;stats={draws:next.size,sourceMeshes:hidden.size,instances:n,groups:rootsWithParts};
  }
  function dispose(){
    for(const mesh of hidden)mesh.visible=true;hidden.clear();
    for(const {mesh} of bins.values()){mesh.removeFromParent();mesh.dispose();}bins.clear();group?.removeFromParent();group=null;
    stats={draws:0,sourceMeshes:0,instances:0,groups:0};
  }
  return {sync,dispose,stats:()=>({...stats})};
}
