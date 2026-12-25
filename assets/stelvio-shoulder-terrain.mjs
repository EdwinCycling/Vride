// Join the authored Alpine shoulder to the terrain along continuous road
// segments. Circular caps at widely spaced stations leave visible cones, and
// an abrupt outer boundary leaves a cliff in the distant terrain.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const alpine=new Set(['stelvio-ai-climb','stelvio-ridge-continuation']);

export function shapeStelvioShoulder({heights,gridSize,worldSize,segments,frameAt,elevationAt,nearest,noise,protectedLand=()=>false}) {
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1,reach=1300;
 const rise=new Float32Array(heights.length);
 const variation=new Float32Array(heights.length).fill(NaN);
 const toIndex=x=>clamp(Math.floor((x+half)/step),0,gridSize);
 const guard=Math.SQRT2*step+8;
 let spans=0,changed=0,maxRaise=0;
 for(const segment of segments) {
  if(!alpine.has(segment.id)||!(segment.lengthMeters>0))continue;
  const count=Math.ceil(segment.lengthMeters/55);
  let previous=null;
  for(let i=0;i<=count;i++) {
   const station=segment.lengthMeters*i/count,frame=frameAt(segment,station),y=elevationAt(segment,station);
   if(!frame||![frame.x,frame.z,y].every(Number.isFinite)){previous=null;continue;}
   const next={x:frame.x,z:frame.z,y};
   if(previous) {
    const a=previous,b=next,dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
    if(len2>1e-8) {
     spans++;
     const x0=toIndex(Math.min(a.x,b.x)-reach),x1=toIndex(Math.max(a.x,b.x)+reach);
     const z0=toIndex(Math.min(a.z,b.z)-reach),z1=toIndex(Math.max(a.z,b.z)+reach);
     for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++) {
      const px=x*step-half-a.x,pz=z*step-half-a.z,t=clamp((px*dx+pz*dz)/len2,0,1);
      const d=Math.hypot(px-dx*t,pz-dz*t);
      if(d>=reach)continue;
      const k=z*stride+x;
      const base=heights[k];
      if(!Number.isFinite(base))continue;
      const candidate=a.y+(b.y-a.y)*t-38-.43*(Math.sqrt(d*d+32*32)-32);
      if(candidate-base<=-23)continue;
      if(Number.isNaN(variation[k]))variation[k]=(noise((x*step-half)/58+31,(z*step-half)/58-17)-.5)*18;
      const delta=candidate+variation[k]-base,blend=14;
      if(delta<=-blend)continue;
      // Fade each span before taking the maximum. Competing spans can have
      // different distances to the outer boundary.
      const amount=(delta>=blend?delta:(delta+blend)**2/(4*blend))*(1-smooth(860,reach,d));
      if(amount>rise[k])rise[k]=amount;
     }
    }
   }
   previous=next;
  }
 }
 for(let k=0;k<rise.length;k++) {
  if(rise[k]<=.05)continue;
  const x=(k%stride)*step-half,z=Math.floor(k/stride)*step-half;
  if(protectedLand(x,z))continue;
  const road=nearest(x,z,guard+140);
  // Leave the actual road's grid cells untouched, and ease back to the
  // shoulder beyond them. This protects crossing and parallel roads too.
  const roadBlend=road?smooth(guard,guard+140,road.d):1;
  const riseHere=rise[k]*roadBlend;
  if(riseHere>.05){heights[k]+=riseHere;changed++;maxRaise=Math.max(maxRaise,riseHere);}
 }
 return {spans,changed,maxRaise,guard};
}
