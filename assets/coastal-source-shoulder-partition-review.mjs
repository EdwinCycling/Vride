// Held review packet only: no route mutation, no new geometry heights. The
// source evidence was clipped to exact Float32 parent shoulder triangles in
// public BGT coordinates, including independently measured material identity.
const tags=Object.freeze({
 'wegdeel|fietspad|gesloten verharding':'cyclewayInset',
 'wegdeel|voetpad|half verhard':'semiPavedFootpath',
 'begroeidterreindeel|None|duin':'dune',
});
const cross=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
const area=t=>Math.abs(cross(...t))*.5;
function barycentric(t,p){const [a,b,c]=t,d=cross(...t);if(Math.abs(d)<1e-8)throw Error('Degenerate parent shoulder');const u=cross(a,p,c)/d,v=cross(a,b,p)/d;return [1-u-v,u,v];}
function overlapArea(a,b){let poly=a.map(p=>[p[0],0,p[2]]),sign=Math.sign(cross(...b));for(let i=0;i<3;i++){const u=b[i],v=b[(i+1)%3],next=[];for(let j=0;j<poly.length;j++){const p=poly[j],q=poly[(j+1)%poly.length],x=sign*cross(u,v,p),y=sign*cross(u,v,q);if(x>=0)next.push(p);if((x>=0)!==(y>=0)){const t=x/(x-y);next.push([p[0]+(q[0]-p[0])*t,0,p[2]+(q[2]-p[2])*t]);}}poly=next;if(poly.length<3)return 0;}let sum=0;for(let i=1;i<poly.length-1;i++)sum+=area([poly[0],poly[i],poly[i+1]]);return sum;}
export function validateCoastalReviewShoulder(plan,pack){
 if(!plan?.held||plan.trainerAllowed||pack?.schema!=='vride.coastal-source-shoulder-ownership-review.v1'||pack.status!=='HOLD_NO_RUNTIME'||pack.section!==plan.key||!pack.mesh||plan.shoulders.length!==pack.parentTriangleCount)throw Error('Held exact ownership source required');
 const counts=new Float64Array(plan.shoulders.length),floatAreas=new Float64Array(plan.shoulders.length),groups={},seen=new Set(),parentFragments=Array.from({length:plan.shoulders.length},()=>[]);let maxPlaneErrorM=0,maxOutsideBarycentric=0,collapsedFloatTriangles=0,meshTriangles=0,positions=new Map(),maxDuplicateY=0;
 for(const [tag,list] of Object.entries(pack.mesh)){
  const kind=tags[tag];if(!kind||!Array.isArray(list))throw Error('Unapproved source ownership material');groups[kind]=[];
  for(const entry of list){if(!Array.isArray(entry)||entry.length!==2)throw Error('Invalid source shoulder fragment');const [id,t]=entry;if(!Number.isInteger(id)||id<0||id>=plan.shoulders.length||!Array.isArray(t)||t.length!==3||!t.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))throw Error('Invalid source shoulder fragment');
   const parent=plan.shoulders[id],a=area(t);if(!(a>1e-12))throw Error('Collapsed input fragment');const key=id+':'+t.map(v=>v.join(',')).sort().join(';');if(seen.has(key))throw Error('Duplicate source fragment');seen.add(key);counts[id]+=a;for(const previous of parentFragments[id]){const overlap=overlapArea(t,previous);if(overlap>1e-8)throw Error("Source ownership material fragments overlap "+id+" "+overlap);}parentFragments[id].push(t);
   for(const p of t){const b=barycentric(parent,p);maxOutsideBarycentric=Math.max(maxOutsideBarycentric,-Math.min(...b));if(Math.min(...b)<-2e-7)throw Error('Material patch exceeds parent physical shoulder');const y=b.reduce((s,v,i)=>s+v*parent[i][1],0),err=Math.abs(y-p[1]);maxPlaneErrorM=Math.max(maxPlaneErrorM,err);if(err>2e-7)throw Error('Material patch changes source shoulder height');}
   const q=t.map(p=>p.map(Math.fround));const fa=area(q);floatAreas[id]+=fa;
   if(fa<=1e-12){collapsedFloatTriangles++;continue;}
   for(const p of q){const k=p[0]+','+p[2],before=positions.get(k);if(before!==undefined)maxDuplicateY=Math.max(maxDuplicateY,Math.abs(before-p[1]));else positions.set(k,p[1]);}
   groups[kind].push(cross(...q)<0?q:[q[0],q[2],q[1]]);meshTriangles++;
  }
 }
 let total=0,parentTotal=0,floatArea=0,maxParentResidualM2=0,maxFloatParentResidualM2=0;
 for(let i=0;i<plan.shoulders.length;i++){const a=area(plan.shoulders[i]),diff=Math.abs(counts[i]-a);if(diff>1e-7)throw Error('Incomplete source ownership coverage for parent '+i);maxParentResidualM2=Math.max(maxParentResidualM2,diff);maxFloatParentResidualM2=Math.max(maxFloatParentResidualM2,Math.abs(floatAreas[i]-a));total+=counts[i];parentTotal+=a;floatArea+=floatAreas[i];}
 if(maxFloatParentResidualM2>.002||Math.abs(floatArea-parentTotal)>.15||maxDuplicateY>.002)throw Error('Source material Float32 seam mismatch');
 return {groups,stats:{materialOwnership:true,sourceOwnerKinds:Object.keys(groups),parentTriangles:plan.shoulders.length,meshTriangles,collapsedFloatTriangles,parentAreaM2:parentTotal,exactPartitionAreaM2:total,floatAreaM2:floatArea,maxParentResidualM2,maxFloatParentResidualM2,maxPlaneErrorM,maxOutsideBarycentric,maxDuplicateY}};
}


