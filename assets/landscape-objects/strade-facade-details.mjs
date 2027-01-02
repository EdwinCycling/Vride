// Shared Strade facade detail recipes. Local metres, +Z toward the viewer.
// A recipe has no footprint, collision shell or independent renderer. The
// consumer decides whether each complete detail is supported and safe to emit.
export function stradeFacadeDetail(kind,{x=0,y=0,z=.08,width=1,height=1.5,depthScale=1,compact=false,downspoutSign=-1}={}){
 if(![x,y,z,width,height,depthScale].every(Number.isFinite)||width<=0||height<=0||depthScale<=0||depthScale>1)throw Error('Invalid shared facade details');
 const parts=[],add=(role,X,Y,Z,w,h,d,tilt=0)=>parts.push({role,x:X,y:Y,z:z+(Z-z)*depthScale,w,h,d:d*depthScale,tilt});
 if(kind==='shutter'){
  add('shutter',x,y,z,width,height,compact?.07:.09);
  const n=compact?5:10;
  for(let i=0;i<n;i++)add('louvre',x,y-height*.413333+i*height*(compact?.2066665:.09),z+(compact?.042:.057),width*.911,height*.045333,compact?.025:.04,compact?0:-.28);
  if(compact){add('frame',x,y-height*.43,z+.038,width,.075,.035);add('frame',x,y+height*.43,z+.038,width,.075,.035);}
 }else if(kind==='door'){
  add('door',x,y,z,width,height,.07);
  for(let i=-3;i<=3;i++)add('grain',x+i*width*.12,y,z+.041,.019,height*.94,.022);
  add('iron',x,y,z+.06,.035,height*.94,.032);
 }else if(kind==='gutter'){
  add('gutter',x,y,z,width,.09,.08);
  add('downspout',x+Math.sign(downspoutSign)*(width/2-.14),y-height*.5,z,.055,height,.055);
 }else throw Error('Unknown facade detail recipe');
 return parts;
}

const inside=(p,r)=>{let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
function closest(p,ring){let best=null;for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1))),q=[a[0]+t*dx,a[1]+t*dz],d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(!best||d<best.d)best={q,d};}return best;}
export function planStradeMappedFacadeEdge(source,id,edgeIndex,ground){
 const reject=reason=>({ok:false,reason,id,edgeIndex});
 const building=source?.buildings?.find(b=>b.id===id);
 if(source?.schema!=='vride.siena.city.study.v1'||source.status!=='HOLD'||!Array.isArray(source.route)||source.route.length<2||!Array.isArray(source.landmarks)||!building||building.intersectsHistoricalAxis||building.id===742479614||building.name||!Number.isFinite(building.roadClearanceM)||building.roadClearanceM<=2||building.holes?.length||typeof ground!=='function')return reject('unverified or conflicting frontage');
 const ring=building.ring.slice(0,-1),n=ring.length;if(!Number.isInteger(edgeIndex)||edgeIndex<0||edgeIndex>=n)return reject('invalid source edge');
 const a=ring[edgeIndex],b=ring[(edgeIndex+1)%n],w=Math.hypot(b[0]-a[0],b[1]-a[1]);if(w<5||w>16)return reject('unsupported frontage span');
 const dx=(b[0]-a[0])/w,dz=(b[1]-a[1])/w,c=[(a[0]+b[0])/2,(a[1]+b[1])/2],local=p=>[(p[0]-c[0])*dx+(p[1]-c[1])*dz,-(p[0]-c[0])*dz+(p[1]-c[1])*dx];
 if(ring.some(p=>local(p)[1]>1e-6))return reject('non-supporting edge');
 const route=source.route.map(p=>p.xz),closestPath=closest(c,route);if(!closestPath||local(closestPath.q)[1]<=0)return reject('not route facing');
 const heights=ring.map(p=>ground(...p));if(!heights.every(Number.isFinite)||Math.max(...heights)-Math.min(...heights)>1.2)return reject('terrain relief');
 const top=Math.max(...heights)+(building.heightM??(12+(building.id%7)));
 const world=(x,z)=>[c[0]+dx*x-dz*z,c[1]+dz*x+dx*z];
 // The axis is historical; a conservative 6m envelope is used ONLY to refuse
 // visual relief. It is not a measured road width. Never authorize a route.
 const others=[...source.buildings,...(source.contextBuildings??[]),...source.landmarks].filter(b=>b.id!==id);
 function fits(parts){if(!Array.isArray(parts)||!parts.length)return false;for(const p of parts){if(![p.x,p.z,p.y,p.w,p.h,p.d].every(Number.isFinite)||p.w<=0||p.h<=0||p.d<=0||Math.abs(p.x)+p.w/2>w/2-.12||p.z+p.d/2>.12||p.z-p.d/2<-.025)return false;
   // Sample entire thin detail projection, never just a center point. The
   // source wall remains exact; only a <=12cm visual skin is allowed outward.
   const count=Math.max(1,Math.ceil(p.w/.12));for(let i=0;i<=count;i++)for(const dz of [-p.d/2,p.d/2]){const pt=world(p.x+p.w*(i/count-.5),p.z+dz);const h=ground(...pt);if(!Number.isFinite(h)||p.y-p.h/2<h-.025||p.y+p.h/2>top-.05||closest(pt,route).d<6.12||others.some(o=>inside(pt,o.ring)||closest(pt,o.ring).d<.04))return false;}}
   return true;}
 return {ok:true,id,edgeIndex,width:w,origin:c,yaw:Math.atan2(-dz,dx),world,fits,clearance:closestPath.d};
}
