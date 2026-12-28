// Detect a large near-black centre on an otherwise visible frame. A failed
// post-processing framebuffer can produce this on some WebGL drivers.
export function hasBlackCentre(centre,edges){
 const peak=p=>Math.max(p[0],p[1],p[2]);
 return centre.length>=5&&centre.filter(p=>peak(p)<=4).length>=4&&edges.filter(p=>peak(p)>=24).length>=2;
}
export function hasBlackFrame(pixels){
 return pixels.length>=8&&pixels.every(p=>Math.max(p[0],p[1],p[2])<=2);
}
export function createRideRenderGuard(T,renderer,scene,camera,{renderDirect=()=>renderer.render(scene,camera)}={}){

 const gl=renderer.getContext(),pixel=new Uint8Array(4),ray=new T.Raycaster(),ndc=new T.Vector2();
 const box=new T.Box3(),corner=new T.Vector3(),hidden=[];
 let lastCheck=-Infinity,direct=false,failures=0;
 const samples=[[.5,.72],[.5,.5],[.5,.28],[.38,.5],[.62,.5]];
 const edges=[[.15,.5],[.85,.5],[.5,.92]];
 function black(){
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const read=([x,y])=>{gl.readPixels(Math.floor(x*(w-1)),Math.floor(y*(h-1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return [...pixel];};
  const centre=samples.map(read),edge=edges.map(read);
  return {centre:hasBlackCentre(centre,edge),frame:hasBlackFrame([...centre,...edge])};
 }
 function hideNearOccluder(){
  const hits=new Map();
  for(const [x,y] of samples){
   ray.setFromCamera(ndc.set(x*2-1,y*2-1),camera);
   const hit=ray.intersectObjects(scene.children,true).find(h=>{
    for(let o=h.object;o;o=o.parent)if(!o.visible)return false;
    return h.distance<30&&h.object.isMesh&&!h.object.isInstancedMesh&&
     ['PlaneGeometry','BoxGeometry'].includes(h.object.geometry?.type);
   });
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
 function render(composerEnabled,composer,now){
  if(direct||!composerEnabled||!composer)renderDirect();
  else try{composer.render();}catch(error){
   console.warn('Post-processing failed; using direct rendering.',error);
   renderer.setRenderTarget(null);direct=true;renderDirect();
  }

  if(gl.isContextLost()||now-lastCheck<3000)return;
  lastCheck=now;
  const issue=black();
  if(!issue.centre&&!issue.frame){failures=0;return;}
  failures++;
  if(failures<2)return;
  // Retry the same frame directly. Keep the fallback only when it fixes it.
  renderer.setRenderTarget(null);renderDirect();
  const retry=black();
  if(!retry.centre&&!retry.frame){direct=true;return;}
  if(issue.centre&&hideNearOccluder()){direct=true;renderDirect();}

 }
 renderer.domElement.addEventListener('webglcontextrestored',()=>{
  direct=false;failures=0;lastCheck=-Infinity;for(const o of hidden)o.visible=true;hidden.length=0;
 });
 return {render};
}
