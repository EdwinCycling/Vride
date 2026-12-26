// Keep the original rendered virtual terrain only if every point of the cutter
// footprint lies demonstrably below the virtual road plane. Both surfaces are
// affine per triangle, so the exact clipped polygon vertices bound clearance.
// This is not a survey of the real road/bridge elevation.
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
function intersect(poly,tri){
 const sign=Math.sign(cross(tri[0],tri[1],tri[2]));if(!sign)return [];
 let out=poly;
 for(let k=0;k<3;k++){
  const a=tri[k],b=tri[(k+1)%3],next=[];
  for(let i=0;i<out.length;i++){
   const p=out[i],q=out[(i+1)%out.length],u=sign*cross(a,b,p),v=sign*cross(a,b,q);
   if(u>=0)next.push(p);
   if((u>=0)!==(v>=0)){const t=u/(u-v);next.push({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y),z:p.z+t*(q.z-p.z)});}
  }
  out=next;if(!out.length)break;
 }
 return out;
}
function height(tri,p){const [a,b,c]=tri,d=cross(a,b,c);return a.y+(b.y-a.y)*cross(a,p,c)/d+(c.y-a.y)*cross(a,b,p)/d;}
export function clippedGroundClearance(tri,grid,positions){
 const {nx,nz,x0,z0,step}=grid,w=nx+1;
 if(!Number.isFinite(step)||step<=0||positions.length!==3*w*(nz+1)||tri.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))return -Infinity;
 const minX=Math.min(...tri.map(p=>p.x)),maxX=Math.max(...tri.map(p=>p.x)),minZ=Math.min(...tri.map(p=>p.z)),maxZ=Math.max(...tri.map(p=>p.z));
 if(minX<Math.fround(x0)||maxX>Math.fround(x0+nx*step)||minZ<Math.fround(z0)||maxZ>Math.fround(z0+nz*step))return -Infinity;
 const lowX=Math.max(0,Math.floor((minX-x0)/step)-1),highX=Math.min(nx-1,Math.floor((maxX-x0)/step)+1),lowZ=Math.max(0,Math.floor((minZ-z0)/step)-1),highZ=Math.min(nz-1,Math.floor((maxZ-z0)/step)+1);
 const at=k=>({x:positions[k*3],y:positions[k*3+1],z:positions[k*3+2]});
 let clearance=Infinity,hits=0;
 for(let z=lowZ;z<=highZ;z++)for(let x=lowX;x<=highX;x++){
  const k=z*w+x,a=at(k),b=at(k+w),c=at(k+w+1),d=at(k+1);
  for(const t of [[a,b,d],[b,c,d]])for(const p of intersect(tri,t)){const gap=p.y-height(t,p);if(!Number.isFinite(gap))return -Infinity;clearance=Math.min(clearance,gap);hits++;}
 }
 return hits?clearance:-Infinity;
}
export function planSellaGroundRetention({id,points,widths,grid,positions,length,stationAtRow}){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id))return null;
 const reverse=id.endsWith('-reverse'),stats={retainedSpans:0,minClearanceM:null,firstForwardM:null,lastForwardM:null};
 const retainSpan=(i,triangles)=>{
  const a=stationAtRow(i),b=stationAtRow(i+1),lo=reverse?length-b:a,hi=reverse?length-a:b;
  if(lo<10950||hi>11600||!Number.isFinite(lo)||!Number.isFinite(hi)||![widths.left[i],widths.right[i],widths.left[i+1],widths.right[i+1]].every(v=>Number.isFinite(v)&&v>=4.049&&v<=4.06))return false;
  const y0=Math.fround(points[i].y),y1=Math.fround(points[i+1].y);
  // Minimum endpoint elevation over both triangles also bounds the narrower
  // crown interpolant irrespective of the changing ribbon diagonal.
  const floor=Math.min(y0,y1);
  const gap=Math.min(...triangles.map(t=>clippedGroundClearance(t.map(p=>({...p,y:floor})),grid,positions)));
  // 1.5 m below minimum road endpoint: safely below existing 0.8 m
  // slab underside and any shoulder. The margin dwarfs float32 error.
  if(!(gap>=1.5))return false;
  stats.retainedSpans++;stats.minClearanceM=Math.min(stats.minClearanceM??Infinity,gap);stats.firstForwardM=Math.min(stats.firstForwardM??Infinity,lo);stats.lastForwardM=Math.max(stats.lastForwardM??-Infinity,hi);return true;
 };
 return {retainSpan,stats};
}
