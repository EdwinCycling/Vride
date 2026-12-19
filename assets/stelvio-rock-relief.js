// Lower the angular peaks of the coarse mountain shoulder. No route elevations are edited.
const alpine=new Set(['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return']);
const smooth=(a,b,n)=>{const t=Math.max(0,Math.min(1,(n-a)/(b-a)));return t*t*(3-2*t);};
export function softenStelvioRockShoulders({heights,gridSize,worldSize,samples,nearest}){
 const step=worldSize/gridSize,half=worldSize/2,w=gridSize+1,outer=168;
 const protect=Math.max(22,Math.SQRT2*step+6);
 const affected=new Map();
 let previous=null;
 for(const p of samples){
  if(!alpine.has(p.segmentId)||p.y<800||!Number.isFinite(p.x+p.z+p.y))continue;
  if(previous?.segmentId===p.segmentId&&p.segmentProgressMeters-previous.segmentProgressMeters<21)continue;
  previous=p;
  const x0=Math.max(2,Math.floor((p.x-outer+half)/step)),x1=Math.min(gridSize-2,Math.ceil((p.x+outer+half)/step));
  const z0=Math.max(2,Math.floor((p.z-outer+half)/step)),z1=Math.min(gridSize-2,Math.ceil((p.z+outer+half)/step));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const k=z*w+x,d=Math.hypot(x*step-half-p.x,z*step-half-p.z);
   if(d<outer&&d<(affected.get(k)??Infinity))affected.set(k,d);
  }
 }
 if(!affected.size)return {changed:0,maxCut:0,protect};
 const orig=heights.slice();let changed=0,maxCut=0;
 for(const [k,d] of affected){
  const x=k%w,z=Math.floor(k/w),h=orig[k], wx=x*step-half,wz=z*step-half;
  if(h<780||d<=protect)continue;
  const dist=nearest(wx,wz,Math.max(145,protect+30))?.d??Infinity;
  if(dist<=protect)continue;
  const average=(orig[k-2]+orig[k+2]+orig[k-2*w]+orig[k+2*w]+2*(orig[k-1]+orig[k+1]+orig[k-w]+orig[k+w]))/12;
  const mix=smooth(protect,protect+25,dist)*smooth(protect,protect+28,d)*(1-smooth(112,outer,d));
  const cut=Math.min(18,Math.max(0,(h-average-1.6)*.58))*mix;
  if(cut>.15){heights[k]=h-cut;changed++;maxCut=Math.max(maxCut,cut);}
 }
 return {changed,maxCut,protect};
}
