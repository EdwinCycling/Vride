// Visual shoulder earthworks only. GPS/rider paths, banked road triangles,
// trainer grade, and authored bridge meshes are deliberately not written.
export const LEUVEN_DISTANT_SKIRTS = Object.freeze([
  Object.freeze({id:'stelvio-valley-return',from:6500,to:9450,reach:1120,grade:.275,transition:460}),
  Object.freeze({id:'pienza-to-leuven',from:3920,to:6670,reach:890,grade:.254,transition:420}),
]);
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function blendLeuvenDistantSkirts({heights,gridSize,worldSize,samples,nearest,protectedWater=()=>false,
 specs=LEUVEN_DISTANT_SKIRTS}) {
 const half=worldSize/2,step=worldSize/gridSize,stride=gridSize+1;
 // A terrain triangle that could touch a road of up to 5m half-width must
 // have all its vertices within the protection radius at the actual mesh LOD.
 const protection=step*Math.SQRT2+5.25;
 const changes=new Float32Array(heights.length);
 let touched=0,maxLift=0;
 const sourceIds=new Set(specs.map(s=>s.id));
 const scaled=(m,f)=>Math.max(0,Math.min(gridSize,f((m+half)/step)));
 for(const {id,from,to,reach,grade,transition} of specs){
  const anchors=[];
  for(const s of samples){
   if(s.segmentId!==id||s.segmentProgressMeters<from||s.segmentProgressMeters>to)continue;
   if(anchors.length&&s.segmentProgressMeters-anchors.at(-1).segmentProgressMeters<38)continue;
   anchors.push(s);
  }
  if(!anchors.length)continue;
  const min=axis=>scaled(Math.min(...anchors.map(a=>a[axis]))-reach,Math.floor);
  const max=axis=>scaled(Math.max(...anchors.map(a=>a[axis]))+reach,Math.ceil);
  for(let iz=min('z'),zMax=max('z');iz<=zMax;iz++)for(let ix=min('x'),xMax=max('x');ix<=xMax;ix++){
   const k=iz*stride+ix,old=heights[k],x=ix*step-half,z=iz*step-half;
   if(!Number.isFinite(old)||old<-4)continue; // do not raise seabed or open water.
   let lift=0;
   for(const a of anchors){
    const dx=Math.abs(a.x-x),dz=Math.abs(a.z-z);
    if(dx>=reach||dz>=reach)continue;
    const d=Math.hypot(dx,dz);if(d>reach)continue;
    const directionFade=smooth(from,from+transition,a.segmentProgressMeters)*(1-smooth(to-transition,to,a.segmentProgressMeters));
    const angularFade=1-smooth(reach*.71,reach,d);
    // A broad non-planar lower shoulder. The gentle first shoulder and rolling
    // falloff turn an elevated route's narrow artificially vertical edge into terrain.
    const slopeDistance=Math.max(0,d-20);
    const relief=(Math.sin(x/135)*Math.sin(z/167)+.5*Math.sin((x-z)/78))*3.8*smooth(35,270,d);
    const target=a.y-1.6-grade*slopeDistance+relief;
    lift=Math.max(lift,Math.max(0,target-old)*directionFade*angularFade);
   }
   if(lift<.08||protectedWater(x,z))continue;
   const near=nearest(x,z,protection+225);
   if(near){
    if(near.d<=protection)continue;
    const segment=samples[near.i];
    if(segment?.kind==='trail'&&near.d<protection+65)continue;
    if(/stelvio-ai-climb|stelvio-ridge-continuation/.test(segment?.segmentId||'')&&near.d<protection+105)continue;
    if(!sourceIds.has(segment?.segmentId)){
     // Soft protection prevents a curtain at the edge of a lower nearby route.
     lift*=smooth(protection,protection+130,near.d);
     const maxByOtherRoad=near.y-1.1+Math.max(0,near.d-15)*.27;
     lift=Math.min(lift,Math.max(0,maxByOtherRoad-old));
    }else{
     // Guard against a distant high anchor flattening the lower end of the same climb.
     const maxByOwnRoad=near.y-1.1+Math.max(0,near.d-15)*.055;
     lift=Math.min(lift,Math.max(0,maxByOwnRoad-old));
    }
   }
   if(lift>.08)changes[k]=Math.max(changes[k],lift);
  }
 }
 for(let i=0;i<changes.length;i++)if(changes[i]>.08){heights[i]+=changes[i];touched++;maxLift=Math.max(maxLift,changes[i]);}
 return {touched,maxLift,protection};
}

