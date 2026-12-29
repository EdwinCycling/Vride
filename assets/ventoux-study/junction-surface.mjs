// Small, rounded paved fillets at mapped road junctions. The arms follow the
// first metres of each source road and retain their measured elevations.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
function profileHeight(profile,d){
  let a=0,b=profile.length-1;
  while(b-a>1){const m=(a+b)>>1;if(profile[m][0]<d)a=m;else b=m;}
  const [x,y]=profile[a],[xx,yy]=profile[b];return y+(yy-y)*clamp((d-x)/(xx-x||1),0,1);
}
function pointAt(edge,d,fromEnd){
  const points=fromEnd?[...edge.points].reverse():edge.points;
  let left=d;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[xx,zz]=points[i],len=Math.hypot(xx-x,zz-z);
    if(left<=len&&len){const t=left/len;return [x+(xx-x)*t,z+(zz-z)*t];}
    left-=len;
  }
  return points.at(-1);
}
export function mappedJunctions(edges){
  const nodes=new Map();
  for(const edge of edges)for(const end of [false,true]){
    const id=end?edge.to:edge.from;if(!nodes.has(id))nodes.set(id,[]);
    nodes.get(id).push({edge,end});
  }
  const result=[];
  for(const [id,links] of nodes){
    if(links.length<3)continue;
    const arms=[];let x,z,height;
    for(const {edge,end} of links){
      const p=pointAt(edge,0,end),q=pointAt(edge,Math.min(4,edge.lengthMeters/2),end);
      const length=Math.hypot(q[0]-p[0],q[1]-p[1]);if(length<.1)continue;
      const dx=(q[0]-p[0])/length,dz=(q[1]-p[1])/length;
      if(arms.some(a=>a.dx*dx+a.dz*dz>Math.cos(12*Math.PI/180)))continue;
      [x,z]=p;height=profileHeight(edge.elevationProfile,end?edge.lengthMeters:0);
      arms.push({dx,dz,edge,end});
    }
    if(arms.length>=3)result.push({id,x,z,height,arms});
  }
  return result;
}
export function junctionRadius(j,angle,cap=7){
  const dx=Math.cos(angle),dz=Math.sin(angle);
  const radii=j.arms.map(a=>{
    const forward=dx*a.dx+dz*a.dz,side=Math.abs(dx*a.dz-dz*a.dx);
    return forward<=0?3.1:Math.min(cap,3.1/Math.max(side,.0001));
  }).sort((a,b)=>b-a);
  // Smooth the two closest carriageway edges into a rounded corner.
  const k=3.2,d=Math.max(0,k-(radii[0]-radii[1]));
  return Math.min(cap,radii[0]+d*d/(4*k));
}
export function junctionHeight(j,x,z){
  const vx=x-j.x,vz=z-j.z;let value=0,weight=0;
  for(const a of j.arms){
    const along=clamp(vx*a.dx+vz*a.dz,0,Math.min(10,a.edge.lengthMeters));
    const side=Math.hypot(vx-a.dx*along,vz-a.dz*along),w=1/(1+side*side)**2;
    const d=a.end?a.edge.lengthMeters-along:along;
    value+=profileHeight(a.edge.elevationProfile,d)*w;weight+=w;
  }
  return weight?value/weight:j.height;
}
export function junctionCut(j,x,z){
  const dx=x-j.x,dz=z-j.z,d=Math.hypot(dx,dz),r=junctionRadius(j,Math.atan2(dz,dx));
  return 1-smooth(r+.55,r+4,d);
}
export function junctionSurface(j){
  const positions=[],uv=[],indices=[],n=72,rings=4;
  positions.push(j.x,j.height+.265,j.z);uv.push(j.x/6,j.z/6);
  for(let r=1;r<=rings;r++)for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,d=junctionRadius(j,a)*r/rings;
    const x=j.x+Math.cos(a)*d,z=j.z+Math.sin(a)*d;
    positions.push(x,junctionHeight(j,x,z)+.265,z);uv.push(x/6,z/6);
    const cur=1+(r-1)*n+i,next=1+(r-1)*n+(i+1)%n;
    if(r===1)indices.push(0,next,cur);
    else {const prev=cur-n,pnext=next-n;indices.push(prev,next,cur,prev,pnext,next);}
  }
  const vergePositions=[],vergeUv=[],vergeIndices=[];
  const vergeWeights=[];
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,r=junctionRadius(j,a);
    const vx=Math.cos(a)*r,vz=Math.sin(a)*r;
    const roadDistance=Math.min(...j.arms.map(arm=>{
      const along=clamp(vx*arm.dx+vz*arm.dz,0,arm.edge.lengthMeters);
      return Math.hypot(vx-arm.dx*along,vz-arm.dz*along);
    }));
    // The existing carriageway continues through each arm. Do not draw a
    // circular verge across it when the fillet reaches the edge of the patch.
    const fade=smooth(3.12,3.8,roadDistance);vergeWeights.push(fade);
    for(const [d,h] of [[r,-.40+.665*fade],[r+.60*fade,-.40+.22*fade]]){
      const x=j.x+Math.cos(a)*d,z=j.z+Math.sin(a)*d;
      vergePositions.push(x,junctionHeight(j,x,z)+h,z);vergeUv.push(x/3,z/3);
    }
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n;if(!vergeWeights[i]&&!vergeWeights[next])continue;
    const k=i*2,l=next*2;vergeIndices.push(k,l,k+1,k+1,l,l+1);
  }
  return {positions,uv,indices,vergePositions,vergeUv,vergeIndices};
}
