// Compact static opaque instance batches only in the existing directional depth
// pass. Three r160 builds its colour render list before shadowMap.render and
// uploads each shadow object's instance attributes inside that pass. Keep the
// original colour mesh, geometry, material, poses and source order unchanged.
export function createStaticInstancedShadowCompactor(T,{minInstances=512,cellSize=32,minSaved=128,margin=.03}={}){
 const records=new Set(),matrix=new T.Matrix4(),localBox=new T.Box3(),bySource=new WeakMap();let previousShadowConfig=null;
 const configured=Number.isFinite(minInstances)&&minInstances>=2&&Number.isFinite(cellSize)&&cellSize>0&&Number.isFinite(minSaved)&&minSaved>=0&&Number.isFinite(margin)&&margin>=0;
 const finiteBox=b=>[b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z].every(Number.isFinite);
 const finiteMatrix=m=>m.elements.every(Number.isFinite);
 const supportedMaterial=m=>!!m?.isMaterial&&!Array.isArray(m)&&!m.transparent&&!m.alphaHash&&!m.alphaTest&&!m.displacementMap&&!m.clippingPlanes&&m.onBeforeCompile===T.Material.prototype.onBeforeCompile;
 function register(source,owner){
  if(!configured||T.REVISION!=='160'||!source?.isInstancedMesh||source.parent!==owner||!source.castShadow||source.count<minInstances||bySource.has(source)||!supportedMaterial(source.material)||source.customDepthMaterial||source.customDistanceMaterial||source.onBeforeShadow!==T.Object3D.prototype.onBeforeShadow||source.onAfterShadow!==T.Object3D.prototype.onAfterShadow)return false;
  try{
   const geometry=source.geometry;if(!geometry?.attributes?.position||Object.keys(geometry.morphAttributes).length)return false;
   if(!geometry.boundingBox)geometry.computeBoundingBox();if(!finiteBox(geometry.boundingBox))return false;
   const cellMap=new Map(),values=source.instanceMatrix.array,colors=source.instanceColor?.array??null;
   for(let i=0;i<source.count;i++){
    matrix.fromArray(values,i*16);if(!finiteMatrix(matrix))return false;
    localBox.copy(geometry.boundingBox).applyMatrix4(matrix);if(!finiteBox(localBox))return false;
    const k=Math.floor(values[i*16+12]/cellSize)+','+Math.floor(values[i*16+14]/cellSize);
    let c=cellMap.get(k);if(!c){c={box:new T.Box3().makeEmpty(),worldBox:new T.Box3(),indices:[]};cellMap.set(k,c);}c.box.union(localBox);c.indices.push(i);
   }
   const cells=[...cellMap.values()].map(c=>({...c,indices:Uint32Array.from(c.indices)}));
   if(cells.length<2)return false;
   const record={source,owner,geometry,material:source.material,values,colors,sourceCount:source.count,matrixVersion:source.instanceMatrix.version,colorVersion:source.instanceColor?.version,position:geometry.attributes.position,positionVersion:geometry.attributes.position?.version,index:geometry.index,indexVersion:geometry.index?.version,cells,world:null,selection:null,proxy:null};records.add(record);bySource.set(source,record);return true;
  }catch{return false;}
 }
 function removeOwner(owner){for(const r of records)if(r.owner===owner){if(r.proxy){owner.remove(r.proxy);r.proxy.dispose();}records.delete(r);bySource.delete(r.source);}}
 function connected(source,scene){for(let p=source;p;p=p.parent){if(!p.visible)return false;if(p===scene)return true;}return false;}
 function canUse(r,scene,camera,frustum){
  const s=r.source;
  return s.castShadow&&s.parent===r.owner&&connected(s,scene)&&s.layers.test(camera.layers)&&s.count===r.sourceCount&&s.geometry===r.geometry&&s.geometry.attributes.position===r.position&&s.geometry.attributes.position?.version===r.positionVersion&&s.geometry.index===r.index&&s.geometry.index?.version===r.indexVersion&&s.material===r.material&&supportedMaterial(s.material)&&!s.customDepthMaterial&&!s.customDistanceMaterial&&s.onBeforeShadow===T.Object3D.prototype.onBeforeShadow&&s.onAfterShadow===T.Object3D.prototype.onAfterShadow&&s.instanceMatrix.array===r.values&&s.instanceMatrix.version===r.matrixVersion&&(s.instanceColor?.array??null)===r.colors&&s.instanceColor?.version===r.colorVersion&&finiteMatrix(s.matrixWorld)&&(!s.frustumCulled||frustum.intersectsObject(s));
 }
 function selection(r,frustum){
  const world=r.source.matrixWorld;if(!r.world||!r.world.equals(world)){
   for(const c of r.cells){c.worldBox.copy(c.box).applyMatrix4(world).expandByScalar(margin);if(!finiteBox(c.worldBox))return null;}
   r.world=world.clone();
  }
  const selected=[];let count=0;
  for(let i=0;i<r.cells.length;i++)if(frustum.intersectsBox(r.cells[i].worldBox)){selected.push(i);count+=r.cells[i].indices.length;}
  // Avoid allocating/copying a proxy when the actual saving is negligible.
  return r.sourceCount-count>=Math.max(minSaved,r.sourceCount*.10)?{selected,count}:null;
 }
 function disposeProxy(r){if(r.proxy){r.owner.remove(r.proxy);r.proxy.dispose();r.proxy=null;r.selection=null;}}
 function prepareProxy(r,plan){
  if(!plan.count)return null;
  if(!r.proxy||r.proxy.instanceMatrix.count<plan.count){
   disposeProxy(r);const cap=Math.min(r.sourceCount,Math.max(plan.count,Math.ceil(plan.count*1.25/256)*256));
   const proxy=new T.InstancedMesh(r.geometry,r.material,cap);proxy.name='Static facade shadow compaction';proxy.castShadow=true;proxy.receiveShadow=false;proxy.visible=false;proxy.frustumCulled=false;proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;proxy.userData.sharedGeometry=true;
   proxy.instanceMatrix.setUsage(T.DynamicDrawUsage);if(r.colors)proxy.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
   r.owner.add(proxy);r.proxy=proxy;
  }
  const proxy=r.proxy,old=r.selection,same=old&&old.length===plan.selected.length&&old.every((n,i)=>n===plan.selected[i]);
  if(!same){let out=0;const dest=proxy.instanceMatrix.array,col=proxy.instanceColor?.array;
   for(const k of plan.selected)for(const index of r.cells[k].indices){const from=index*16,to=out*16;for(let j=0;j<16;j++)dest[to+j]=r.values[from+j];if(col){col[out*3]=r.colors[index*3];col[out*3+1]=r.colors[index*3+1];col[out*3+2]=r.colors[index*3+2];}out++;}
   proxy.instanceMatrix.clearUpdateRanges();proxy.instanceMatrix.addUpdateRange(0,plan.count*16);proxy.instanceMatrix.needsUpdate=true;
   if(proxy.instanceColor){proxy.instanceColor.clearUpdateRanges();proxy.instanceColor.addUpdateRange(0,plan.count*3);proxy.instanceColor.needsUpdate=true;}
   r.selection=plan.selected;
  }
  proxy.count=plan.count;proxy.layers.mask=r.source.layers.mask;proxy.matrixWorld.copy(r.source.matrixWorld);return proxy;
 }
 function shadowConfig(light,map){
  const shadow=light?.shadow,camera=shadow?.camera,size=shadow?.mapSize;
  if(!shadow?.map||!camera?.isOrthographicCamera||!size||!light.target||!finiteMatrix(light.matrixWorld)||!finiteMatrix(light.target.matrixWorld)||!finiteMatrix(camera.projectionMatrix))return null;
  const numbers=[size.x,size.y,camera.left,camera.right,camera.bottom,camera.top,camera.near,camera.far,camera.zoom];
  if(!numbers.every(Number.isFinite)||size.x<=0||size.y<=0||camera.right<=camera.left||camera.top<=camera.bottom||camera.near<0||camera.far<=camera.near||camera.zoom<=0)return null;
  return [light,shadow.map,map.type,camera,...numbers,...camera.projectionMatrix.elements];
 }
 const sameConfig=(a,b)=>a&&b&&a.length===b.length&&a.every((n,i)=>n===b[i]);
 function render(renderer,scene,camera,light){
  const map=renderer.shadowMap;if(!records.size||T.REVISION!=='160'||!map?.enabled||(!map.autoUpdate&&!map.needsUpdate)||typeof map.render!=='function')return renderer.render(scene,camera);
  const original=map.render;let active=false;
  function shadowPass(lights,s,c){
   const shadow=light?.shadow;
   // One supported directional shadow viewport only. All other light/map
   // configurations keep the source mesh as the actual caster (fail open).
   if(active||s!==scene||c!==camera)return original.apply(this,arguments);
   if(!Array.isArray(lights)||lights.length!==1||lights[0]!==light||!light.isDirectionalLight||!shadow?.camera?.isOrthographicCamera||shadow.getViewportCount()!==1||(!shadow.autoUpdate&&!shadow.needsUpdate)||![T.BasicShadowMap,T.PCFShadowMap,T.PCFSoftShadowMap].includes(map.type)){previousShadowConfig=null;return original.apply(this,arguments);}
   const config=shadowConfig(light,map);
   // A new/reallocated map, changed optics or type first receives an ordinary
   // Three depth pass. Never force projection changes ourselves: use the
   // exact projection that Three has established for the current config.
   if(!sameConfig(config,previousShadowConfig)){
    try{const result=original.apply(this,arguments);previousShadowConfig=shadowConfig(light,map);return result;}
    catch(error){previousShadowConfig=null;throw error;}
   }
   const changed=[];const restore=()=>{for(const r of changed){r.source.castShadow=true;if(r.proxy)r.proxy.visible=false;}changed.length=0;};active=true;let succeeded=false;
   try{
    try{
     // Renderer has already updated scene world matrices. Recalculate the
     // actual directional light view, retaining Three's existing projection.
     shadow.updateMatrices(light);const frustum=shadow.getFrustum();
     if(!frustum.planes.every(p=>[p.normal.x,p.normal.y,p.normal.z,p.constant].every(Number.isFinite)))throw Error('Unknown shadow frustum');
     for(const r of records){if(!canUse(r,s,c,frustum))continue;const plan=selection(r,frustum);if(!plan)continue;const proxy=prepareProxy(r,plan);changed.push(r);r.source.castShadow=false;if(proxy)proxy.visible=true;}
    }catch{restore();} // preparation failure must leave every original caster enabled
    const result=original.apply(this,arguments);succeeded=true;return result;
   }finally{restore();active=false;previousShadowConfig=succeeded?shadowConfig(light,map):null;}
  }
  try{map.render=shadowPass;}catch{return renderer.render(scene,camera);}
  try{return renderer.render(scene,camera);}finally{map.render=original;}
 }
 return {register,removeOwner,render};
}
