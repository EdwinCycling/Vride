// Cut only the virtual pavement corridor from the terrain triangles. Preserve
// every original terrain vertex outside the cut, including its material data.
const EPS=1e-7;
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
// Match the rendered grid triangles when transferring terrain appearance to
// the edge of a cut. This keeps the verge continuous with the surrounding land.
export function makeSimulatedTerrainAppearance(source,{x0,z0,step,nx,nz}){
 const attrs=source.attributes, width=nx+1;
 return (x,z,out=new Float32Array(7))=>{
  const fx=(x-x0)/step,fz=(z-z0)/step,ix=Math.min(nx-1,Math.max(0,Math.floor(fx))),iz=Math.min(nz-1,Math.max(0,Math.floor(fz)));
  const u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));
  const a=iz*width+ix,b=a+width,c=b+1,d=a+1;
  const ids=u+v<=1?[a,d,b]:[c,b,d],weights=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v];
  const sample=(attr,k)=>weights[0]*attr.array[ids[0]*attr.itemSize+k]+weights[1]*attr.array[ids[1]*attr.itemSize+k]+weights[2]*attr.array[ids[2]*attr.itemSize+k];
  for(let k=0;k<3;k++)out[k]=sample(attrs.color,k);
  out[3]=sample(attrs.aMix,0);out[4]=sample(attrs.aMix,1);out[5]=sample(attrs.aShade,0);
  out[6]=attrs.aSimSand?sample(attrs.aSimSand,0):0;
  // Optional parent normals use the same rendered triangle interpolation. Existing 7-value callers are unchanged.
  if(out.length>=10&&attrs.normal)for(let k=0;k<3;k++)out[7+k]=sample(attrs.normal,k);
  return out;
 };
}
function area(poly){let a=0;for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p.x*q.z-q.x*p.z;}return a/2;}
function half(poly,a,b,sign){
 const result=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],u=sign*cross(a,b,p),v=sign*cross(a,b,q),inside=u>=-EPS,next=v>=-EPS;
  if(inside)result.push(p);
  if(inside!==next){const t=u/(u-v);result.push({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t,w:p.w.map((n,j)=>n+(q.w[j]-n)*t)});}
 }
 return result.length>=3&&Math.abs(area(result))>EPS?result:[];
}
function subtract(poly,triangle){
 const sign=Math.sign(area(triangle));if(!sign)return [poly];
 let inside=poly;
 for(let i=0;i<3;i++){inside=half(inside,triangle[i],triangle[(i+1)%3],sign);if(!inside.length)return [poly];}
 const result=[];inside=poly;
 for(let i=0;i<3;i++){
  const outside=half(inside,triangle[i],triangle[(i+1)%3],-sign);
  if(outside.length)result.push(outside);
  inside=half(inside,triangle[i],triangle[(i+1)%3],sign);if(!inside.length)break;
 }
 return result;
}
export function makeSimulatedTerrainCutIndex(points,rights,{x0,z0,step,nx,nz,halfWidth=4.05,widths=null,retainSpan=null}){
 const cells=new Map(),edge=(i,w)=>({x:Math.fround(points[i].x+rights[i].x*w),z:Math.fround(points[i].z+rights[i].z*w)});
 for(let i=0;i<points.length-1;i++){
  const a=edge(i,-(widths?.left[i]??halfWidth)),b=edge(i,widths?.right[i]??halfWidth),
    c=edge(i+1,-(widths?.left[i+1]??halfWidth)),d=edge(i+1,widths?.right[i+1]??halfWidth);
  const triangles=[[a,b,c],[b,d,c]];
  if(retainSpan?.(i,triangles))continue;
  for(const tri of triangles){
   if(Math.abs(area(tri))<EPS)continue;
   const minX=Math.max(0,Math.floor((Math.min(...tri.map(p=>p.x))-x0)/step)),maxX=Math.min(nx-1,Math.floor((Math.max(...tri.map(p=>p.x))-x0)/step));
   const minZ=Math.max(0,Math.floor((Math.min(...tri.map(p=>p.z))-z0)/step)),maxZ=Math.min(nz-1,Math.floor((Math.max(...tri.map(p=>p.z))-z0)/step));
   for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){
    const key=z*nx+x;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(tri);
   }
  }
 }
 return {cells,nx};
}
export function cutSimulatedTerrainTile(THREE,source,indices,cut){
 const attrs=source.attributes,position=attrs.position.array,width=cut.nx+1,kept=[];
 const out=Object.fromEntries(Object.keys(attrs).map(k=>[k,[]]));
 for(let i=0;i<indices.length;i+=3){
  const ids=[indices[i],indices[i+1],indices[i+2]],x=Math.min(...ids.map(id=>id%width)),z=Math.min(...ids.map(id=>Math.floor(id/width)));
  const cutters=cut.cells.get(z*cut.nx+x);
  if(!cutters){kept.push(...ids);continue;}
  const poly=ids.map((id,j)=>({x:position[id*3],z:position[id*3+2],w:[+(j===0),+(j===1),+(j===2)]}));
  let fragments=[poly];
  for(const cutter of cutters){
   const next=[];for(const p of fragments)next.push(...subtract(p,cutter));fragments=next;
   if(!fragments.length)break;
  }
  if(fragments.length===1&&fragments[0]===poly){kept.push(...ids);continue;}
  for(const fragment of fragments)for(let j=1;j<fragment.length-1;j++){
   for(const p of [fragment[0],fragment[j],fragment[j+1]]){
    for(const [name,attr] of Object.entries(attrs)){
     for(let k=0;k<attr.itemSize;k++)out[name].push(p.w.reduce((s,w,n)=>s+w*attr.array[ids[n]*attr.itemSize+k],0));
    }
   }
  }
 }
 let fragments=null;
 if(out.position.length){
  fragments=new THREE.BufferGeometry();
  for(const [name,attr] of Object.entries(attrs))fragments.setAttribute(name,new THREE.Float32BufferAttribute(out[name],attr.itemSize));
  fragments.computeBoundingSphere();
 }
 return {indices:new Uint32Array(kept),fragments};
}
