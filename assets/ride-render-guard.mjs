// Detect a black framebuffer without waiting for the GPU on the UI thread.
export function hasBlackCentre(centre,edges){
 const peak=p=>Math.max(p[0],p[1],p[2]);
 return centre.length>=5&&centre.filter(p=>peak(p)<=4).length>=4&&edges.filter(p=>peak(p)>=24).length>=2;
}
export function hasBlackFrame(pixels){
 return pixels.length>=8&&pixels.every(p=>Math.max(p[0],p[1],p[2])<=2);
}
export function createRideRenderGuard(T,renderer,scene,camera,{renderDirect=()=>renderer.render(scene,camera)}={}){
 const gl=renderer.getContext(),ray=new T.Raycaster(),ndc=new T.Vector2();
 const box=new T.Box3(),corner=new T.Vector3(),hidden=[];
 const samples=[[.5,.72],[.5,.5],[.5,.28],[.38,.5],[.62,.5],[.15,.5],[.85,.5],[.5,.92]];
 const bytes=new Uint8Array(samples.length*4);
 let lastCheck=null,direct=false,failures=0,pending=null,buffer=null;
 let canRead=typeof gl.fenceSync==='function'&&typeof gl.getBufferSubData==='function'&&
  typeof gl.clientWaitSync==='function'&&gl.PIXEL_PACK_BUFFER!==undefined;

 function clearPending(){
  if(pending){gl.deleteSync(pending.sync);pending=null;}
 }
 function queueCheck(now,mode){
  if(!canRead||pending||gl.isContextLost())return;
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  if(!w||!h)return;
  try{
   buffer ||= gl.createBuffer();
   if(!buffer){canRead=false;return;}
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
   gl.bufferData(gl.PIXEL_PACK_BUFFER,bytes.byteLength,gl.STREAM_READ);
   samples.forEach(([x,y],i)=>gl.readPixels(Math.floor(x*(w-1)),Math.floor(y*(h-1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,i*4));
   const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   if(sync){pending={sync,mode};gl.flush();}
   lastCheck=now;
  }catch{canRead=false;clearPending();}
  finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
 }
 function hideNearOccluder(){
  // Only test simple nearby meshes. Detailed terrain and instanced scenery
  // can contain millions of triangles and must never be raycast here.
  const candidates=[];
  scene.traverseVisible?.(o=>{
   if(o.isMesh&&!o.isInstancedMesh&&['PlaneGeometry','BoxGeometry'].includes(o.geometry?.type))candidates.push(o);
  });
  if(!candidates.length)return false;
  ray.far=30;
  const hits=new Map();
  for(const [x,y] of samples.slice(0,5)){
   ray.setFromCamera(ndc.set(x*2-1,y*2-1),camera);
   const hit=ray.intersectObjects(candidates,false).find(h=>h.distance<30);
   if(hit)hits.set(hit.object,(hits.get(hit.object)||0)+1);
  }
  for(const [object,count] of hits){
   if(count<4)continue;
   const material=Array.isArray(object.material)?object.material[0]:object.material;
   if(material?.transparent||(!material?.isShaderMaterial&&(!material?.color||Math.max(...material.color.toArray())>.16)))continue;
   box.setFromObject(object);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    corner.set(x,y,z).project(camera);minX=Math.min(minX,corner.x);maxX=Math.max(maxX,corner.x);
    minY=Math.min(minY,corner.y);maxY=Math.max(maxY,corner.y);
   }
   if(maxX-minX>1&&maxY-minY>.8){object.visible=false;hidden.push(object);return true;}
  }
  return false;
 }
 function poll(now){
  if(!pending)return;
  let status;
  try{status=gl.clientWaitSync(pending.sync,0,0);}catch{canRead=false;clearPending();return;}
  if(status===gl.TIMEOUT_EXPIRED)return;
  const mode=pending.mode;
  if(status!==gl.ALREADY_SIGNALED&&status!==gl.CONDITION_SATISFIED){clearPending();canRead=false;return;}
  try{
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
   gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,bytes);
  }catch{canRead=false;return;}
  finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);clearPending();}
  const pixels=samples.map((_,i)=>Array.from(bytes.subarray(i*4,i*4+4)));
  const centre=hasBlackCentre(pixels.slice(0,5),pixels.slice(5)),frame=hasBlackFrame(pixels);
  if(!centre&&!frame){failures=0;return;}
  if(mode==='direct'){
   if(centre&&hideNearOccluder()){renderer.setRenderTarget(null);renderDirect();}
   return;
  }
  if(++failures<2)return;
  direct=true;
  renderer.setRenderTarget(null);renderDirect();
  queueCheck(now,'direct');
 }
 function render(composerEnabled,composer,now){
  if(direct||!composerEnabled||!composer)renderDirect();
  else try{composer.render();}catch(error){
   console.warn('Post-processing failed; using direct rendering.',error);
   renderer.setRenderTarget(null);direct=true;renderDirect();
  }
  if(gl.isContextLost())return;
  if(lastCheck===null)lastCheck=now-2000;
  poll(now);
  if(!pending&&now-lastCheck>=(failures?1000:3000))
   queueCheck(now,direct||!composerEnabled||!composer?'direct':'composed');
 }
 renderer.domElement.addEventListener('webglcontextrestored',()=>{
  clearPending();buffer=null;direct=false;failures=0;lastCheck=null;
  canRead=typeof gl.fenceSync==='function'&&typeof gl.getBufferSubData==='function'&&gl.PIXEL_PACK_BUFFER!==undefined;
  for(const o of hidden)o.visible=true;hidden.length=0;
 });
 return {render};
}
