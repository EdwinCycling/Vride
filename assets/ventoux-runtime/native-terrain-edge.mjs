// A single primary survey mesh owns the stitched border. Replace, never overlay,
// the one boundary triangle in each outermost cell. The inner row and its
// original diagonal remain unchanged; heightAt uses the exact emitted faces.
export function retessellateNativeVerticalEdge({side,stride,gridStep,M,positions,colors,rock,grass,visibleIndices,patchMask,canonicalDm,canonicalNormals,x0,z0}){
 if(!['west','east'].includes(side)||![1,2,4].includes(stride)||gridStep!==5||M!==200/stride+1||canonicalDm.length!==201||canonicalNormals.length!==603||positions.length!==M*M*3||colors.length!==positions.length||rock.length!==M*M||grass.length!==rock.length)return null;
 const east=side==='east',col=east?M-1:0,cell=east?M-2:0,step=stride*gridStep,borderX=x0+(east?1000:0),innerX=borderX+(east?-step:step);
 for(let j=0;j<M-1;j++)if(patchMask?.[j*(M-1)+cell])return null;
 const pos=Array.from(positions),rgb=Array.from(colors),r=Array.from(rock),gr=Array.from(grass),edge=[],faces=[];
 for(let q=0;q<=200;q++){
  const row=Math.floor(q/stride),u=(q%stride)/stride,a=row*M+col,b=Math.min(M-1,row+1)*M+col;
  let id;
  if(u===0){id=a;pos[id*3+1]=canonicalDm[q]/10;}
  else{id=pos.length/3;pos.push(borderX,canonicalDm[q]/10,z0+q*gridStep);for(let k=0;k<3;k++)rgb.push(colors[a*3+k]+(colors[b*3+k]-colors[a*3+k])*u);r.push(rock[a]+(rock[b]-rock[a])*u);gr.push(grass[a]+(grass[b]-grass[a])*u);}
  edge.push(id);
 }
 const index=[];
 // Input indices are the actual row-major regular-grid faces, minus any rail
 // patch cells. Fail closed if their topology does not match that source.
 let cursor=0;
 const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++){
  if(patchMask?.[j*(M-1)+i])continue;
  const k=j*M+i,regular=[k,k+M,k+1,k+1,k+M,k+M+1];
  if(!same(regular,Array.from(visibleIndices.slice(cursor,cursor+6))))return null;cursor+=6;
  if(i!==cell){index.push(...regular);continue;}
  const list=[],q=j*stride;
  if(east){list.push([k,k+M,k+1]);for(let a=q;a<q+stride;a++)list.push([edge[a],k+M,edge[a+1]]);}
  else{for(let a=q;a<q+stride;a++)list.push([edge[a],edge[a+1],k+1]);list.push([k+1,k+M,k+M+1]);}
  faces.push(list);for(const tri of list)index.push(...tri);
 }
 if(cursor!==visibleIndices.length)return null;
 const vertices=new Float32Array(pos),vertex=(i,k)=>vertices[i*3+k];
 const heightAt=(x,z)=>{
  if(!Number.isFinite(x)||!Number.isFinite(z)||x<Math.min(borderX,innerX)-1e-7||x>Math.max(borderX,innerX)+1e-7||z<z0-1e-7||z>z0+1000+1e-7)return null;
  const row=Math.min(M-2,Math.max(0,Math.floor((z-z0)/step)));
  for(const [a,b,c] of faces[row]){
   const ax=vertex(a,0),az=vertex(a,2),bx=vertex(b,0)-ax,bz=vertex(b,2)-az,cx=vertex(c,0)-ax,cz=vertex(c,2)-az,det=bx*cz-bz*cx;
   if(!det)continue;const dx=x-ax,dz=z-az,u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det,w=1-u-v;
   if(Math.min(u,v,w)>=-1e-7)return w*vertex(a,1)+u*vertex(b,1)+v*vertex(c,1);
  }
  return null;
 };
 return {positions:vertices,colors:new Float32Array(rgb),rock:new Float32Array(r),grass:new Float32Array(gr),indices:index,edgeIndices:edge,edgeNormals:new Float32Array(canonicalNormals),heightAt,faces,side,addedTriangles:(index.length-visibleIndices.length)/3};
}
