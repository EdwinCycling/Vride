// Placement-only bridge rails. Use exactly the rendered road ribbon row
// normals; consider the full swept rail/post footprint against every nearby
// pavement triangle, including crossing roads. Never move the ride surface.
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const inside=(p,t)=>{const a=cross(t[0],t[1],p),b=cross(t[1],t[2],p),c=cross(t[2],t[0],p);return (a>=0&&b>=0&&c>=0)||(a<=0&&b<=0&&c<=0);};
function pointSegment(p,a,b){const x=b.x-a.x,z=b.z-a.z,l=x*x+z*z,t=l?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/l)):0;return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);}
function segmentDistance(a,b,c,d){
 // The small bounding check also handles collinear disjoint segments exactly.
 if(Math.max(a.x,b.x)>=Math.min(c.x,d.x)&&Math.max(c.x,d.x)>=Math.min(a.x,b.x)
  &&Math.max(a.z,b.z)>=Math.min(c.z,d.z)&&Math.max(c.z,d.z)>=Math.min(a.z,b.z)
  &&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return 0;
 return Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));
}
function right(a,b){const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);return len>1e-8?{x:-dz/len,z:dx/len}:{x:0,z:0};}
const offset=(p,r,d)=>({x:p.x+r.x*d,y:p.y,z:p.z+r.z*d});
function triangleIndex(points,rights,half){
 const width=i=>typeof half==='function'?half(i):Array.isArray(half)?half[i]:half;
 const cell=12,grid=new Map(),key=(x,z)=>`${x},${z}`;
 function put(t){if(Math.abs(cross(...t))<1e-9)return;
  const lo=Math.min(...t.map(p=>p.y)),hi=Math.max(...t.map(p=>p.y));
  const rec={t,lo,hi};
  for(let z=Math.floor(Math.min(...t.map(p=>p.z))/cell);z<=Math.floor(Math.max(...t.map(p=>p.z))/cell);z++)for(let x=Math.floor(Math.min(...t.map(p=>p.x))/cell);x<=Math.floor(Math.max(...t.map(p=>p.x))/cell);x++){
   const k=key(x,z),bucket=grid.get(k);if(bucket)bucket.push(rec);else grid.set(k,[rec]);
  }
 }
 for(let i=0;i<points.length-1;i++){
  const a=offset(points[i],rights[i],-width(i)),b=offset(points[i],rights[i],width(i)),c=offset(points[i+1],rights[i+1],-width(i+1)),d=offset(points[i+1],rights[i+1],width(i+1));put([a,b,c]);put([b,c,d]);
 }
 return (a,b,radius)=>{
  // Include rail heights + post; an actual flyover far below must not suppress a rail.
  const bottom=Math.min(a.y,b.y)-.36,top=Math.max(a.y,b.y)+1.08;
  const candidates=new Set();
  for(let z=Math.floor((Math.min(a.z,b.z)-radius)/cell);z<=Math.floor((Math.max(a.z,b.z)+radius)/cell);z++)for(let x=Math.floor((Math.min(a.x,b.x)-radius)/cell);x<=Math.floor((Math.max(a.x,b.x)+radius)/cell);x++)for(const r of grid.get(key(x,z))??[])candidates.add(r);
  for(const {t,lo,hi} of candidates){
   if(hi<bottom-.08||lo>top+.08)continue;
   if(inside(a,t)||inside(b,t)||t.some((p,i)=>segmentDistance(a,b,p,t[(i+1)%3])<radius))return false;
  }
  return true;
 };
}
export function planSimulatedBridgeRails(points,bridge,{halfWidth=3.5,rights:givenRights,railOffsetAt=null,deckTopAt=null}={}){
 const n=points.length,rights=givenRights??points.map((p,i)=>right(points[Math.max(0,i-1)],points[Math.min(n-1,i+1)]));
 const clear=triangleIndex(points,rights,halfWidth);const panels=[],posts=[],seen=new Set();let omitted=0,proposed=0;
 const active=i=>i>=0&&i<n-1&&(bridge[i]||bridge[i+1]);
 // The unchanged bridge deck consists of 7.65 m wide boxes along each chord.
 // Posts may only start on an active slab, not in midair at a mitered bend.
 function deckTop(p,i){if(deckTopAt)return deckTopAt(p,i);let best=null;for(let j=Math.max(0,i-1);j<=Math.min(n-2,i+1);j++){if(!active(j))continue;const a=points[j],b=points[j+1],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l<1e-8)continue;const u=((p.x-a.x)*dx+(p.z-a.z)*dz)/l,lateral=Math.abs(((p.x-a.x)*-dz+(p.z-a.z)*dx)/l);const slope=(b.y-a.y)/l,uy=1/Math.hypot(1,slope),top=a.y+slope*u-.47+.325/uy;
  // Project the exact top plane into the original oriented slab. Lateral inset covers the full square post footprint.
  // Longitudinal inset requires solid centre contact; at a slab end a
  // post corner may overhang a few centimetres but its base is embedded.
  const along=(u-l/2)/uy+slope*.325,span=l/uy/2+.04;
  if(Math.abs(along)<=span-.02&&lateral<=3.76&&Math.abs(top-(p.y-.145))<=.16)best=best===null?top:Math.max(best,top);
 }return best;}
 const addPost=(p,i)=>{const key=[p.x,p.y,p.z].map(x=>Math.round(x*1000)).join(',');if(!seen.has(key)){seen.add(key);posts.push({...p,baseY:deckTop(p,i)-.045});}};
 // A 0.09-wide beam extends .04 m beyond both ends. A conservative capsule
 // of .045+.04+.075 m includes the whole expanded box and a 7.5 cm margin.
 const safe=(a,b,i)=>clear(a,b,.16)&&deckTop(a,i)!==null&&deckTop(b,i)!==null&&clear(a,a,.12)&&clear(b,b,.12);
 let currentSign=0;
 function split(a,b,i,depth=0){const len=Math.hypot(b.x-a.x,b.z-a.z);if(len<.28){omitted++;return;}
  if(safe(a,b,i)){panels.push({a,b,i,sign:currentSign});return;}
  if(depth>=6||len<.56){omitted++;return;}const m=mix(a,b,.5);split(a,m,i,depth+1);split(m,b,i,depth+1);
 }
 for(let i=0;i<n-1;i++)if(active(i))for(const sign of [-1,1]){
  currentSign=sign;const a=offset(points[i],rights[i],sign*(railOffsetAt?railOffsetAt(i):3.72)),b=offset(points[i+1],rights[i+1],sign*(railOffsetAt?railOffsetAt(i+1):3.72)),len=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.max(1,Math.ceil(len/4));
  for(let j=0;j<steps;j++){proposed++;split(mix(a,b,j/steps),mix(a,b,(j+1)/steps),i);}
 }
 // Merge neighbouring clipped lengths on the same straight edge, retaining
 // supports every <=4m. This avoids clusters of nearly overlapping posts.
 const merged=[];
 for(const next of panels){const last=merged.at(-1),span=last?Math.hypot(next.b.x-last.a.x,next.b.z-last.a.z):Infinity;
  if(last&&next.i===last.i&&next.sign===last.sign&&Math.hypot(next.a.x-last.b.x,next.a.z-last.b.z)<1e-6&&span<=4.001&&safe(last.a,next.b,next.i))last.b=next.b;
  else merged.push({...next});
 }
 for(const {a,b,i} of merged){addPost(a,i);addPost(b,i);}
 return {panels:merged,posts,omitted,proposed};
}
