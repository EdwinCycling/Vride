import {makeRoadIndex} from './world-roadbed.js?v=11';
// A diagnosed discontinuity between two authored height envelopes in the fictional
// Bay–Pienza gateway. No alteration to any road, bridge, GPS or surveyed data.
// Bounded around the cliff visible at gateway station 13.5 km; the tighter
// 16 km escarpment is intentionally untouched because roads are closer.
const ZONE={x:9845,z:8170,rx:650,rz:870},IDS=new Set(['bay-to-pienza-high','pienza-close']),MAX_DELTA=68;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const STEPS=[[-1,0,1],[1,0,1],[0,-1,1],[0,1,1],[-1,-1,Math.SQRT2],[1,1,Math.SQRT2],[-1,1,Math.SQRT2],[1,-1,Math.SQRT2]];
// Deliberately local slope-limited diffusion, using complete terrain cells, not
// displacement of the rendered road. A broad fade and protected-cell halo retain
// the existing mesh at every connection and shoreline.
export function relaxGatewayEscarpmentGrid({heights,coarseGrid,nearest,protectedLand=()=>false}){
 const {x0,z0,step,nx,nz}=coarseGrid,W=nx+1,guard=Math.max(115,Math.SQRT2*step+35);
 const empty={synthetic:true,changed:0,maxDelta:0,guard,routeGeometryChanged:false};
 if(!Number.isFinite(step)||step<=0||!heights||heights.length!==W*(nz+1))return empty;
 const {x:cx,z:cz,rx,rz}=ZONE,ix0=clamp(Math.floor((cx-rx-x0)/step)-1,0,nx),ix1=clamp(Math.ceil((cx+rx-x0)/step)+1,0,nx),iz0=clamp(Math.floor((cz-rz-z0)/step)-1,0,nz),iz1=clamp(Math.ceil((cz+rz-z0)/step)+1,0,nz);
 const w=ix1-ix0+1,h=iz1-iz0+1;if(w<3||h<3)return empty;
 const original=new Float64Array(w*h),weights=new Float32Array(w*h),roadDistances=new Float32Array(w*h);roadDistances.fill(Infinity);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=j*w+i,ix=ix0+i,iz=iz0+j,x=x0+ix*step,z=z0+iz*step;original[k]=heights[iz*W+ix];if(!Number.isFinite(original[k])||i===0||i===w-1||j===0||j===h-1)continue;
  const d=Math.hypot((x-cx)/rx,(z-cz)/rz),outer=1-smooth(.70,1,d);if(outer<=0)continue;
  const near=nearest(x,z,1350);if(!near||!IDS.has(near.segmentId)||near.d<=guard)continue;
  if([[0,0],...STEPS].some(([u,v])=>protectedLand(x+u*step,z+v*step)))continue;
  weights[k]=outer*smooth(guard,guard+155,near.d);roadDistances[k]=near.d;
 }
 const stats=values=>{let steep=0,excess=0,maxSlope=0,newSevere=0;for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const k=j*w+i;for(const [dx,dz,dist] of [[1,0,1],[0,1,1],[1,1,Math.SQRT2],[-1,1,Math.SQRT2]]){const q=(j+dz)*w+i+dx;if(weights[k]<=0&&weights[q]<=0||!Number.isFinite(values[k]+values[q]))continue;const slope=Math.abs(values[k]-values[q])/(step*dist);maxSlope=Math.max(maxSlope,slope);if(slope>1)steep++;excess+=Math.max(0,slope-.70);if(slope>1.15&&Math.abs(original[k]-original[q])/(step*dist)<.80)newSevere++;}}return {steep,excess,maxSlope,newSevere};};
 const before=stats(original);if(before.maxSlope<1.10||before.steep===0)return {...empty,before,after:before};
 let cur=original.slice(),next=original.slice();
 for(let pass=0;pass<72;pass++){
  next.set(cur);
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const k=j*w+i,weight=weights[k];if(weight<=0)continue;let correction=0,n=0;
   for(const [dx,dz,dist] of STEPS){const q=(j+dz)*w+i+dx;if(!Number.isFinite(cur[q]))continue;const delta=cur[q]-cur[k],limit=.50*step*dist;correction+=Math.sign(delta)*Math.max(0,Math.abs(delta)-limit);n++;}
   if(n)next[k]=clamp(cur[k]+weight*correction*.62/n,original[k]-MAX_DELTA,original[k]+MAX_DELTA);
  }
  // Projection back toward the original surface prevents each formerly gentle
  // neighbor pair from acquiring a new cliff at a mask, water or road boundary.
  for(let guardPass=0;guardPass<3;guardPass++)for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
   const k=j*w+i;
   for(const [dx,dz,dist] of [[1,0,1],[0,1,1],[1,1,Math.SQRT2],[-1,1,Math.SQRT2]]){
    const q=(j+dz)*w+i+dx;if(weights[k]<=0&&weights[q]<=0)continue;
    const originalGap=original[k]-original[q],gap=next[k]-next[q],limit=step*dist;
    if(!Number.isFinite(gap+originalGap)||Math.abs(originalGap)>=.8*limit||Math.abs(gap)<=limit)continue;
    const excess=Math.abs(gap)-limit,sign=Math.sign(gap),a=weights[k]>0?Math.max(0,sign*(next[k]-original[k])):0,b=weights[q]>0?Math.max(0,-sign*(next[q]-original[q])):0,available=a+b;
    if(available>0){const repair=Math.min(excess,available);next[k]-=sign*repair*a/available;next[q]+=sign*repair*b/available;}
   }
  }
  [cur,next]=[next,cur];
 }
 const after=stats(cur);if(after.newSevere>0||after.excess>=before.excess*.82||after.maxSlope>=before.maxSlope*.86)return {...empty,before,after,rejected:true};
 let changed=0,maxDelta=0,minRoadDistance=Infinity;
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const k=j*w+i;if(weights[k]<=0)continue;const delta=cur[k]-original[k];if(Math.abs(delta)<.035)continue;heights[(iz0+j)*W+ix0+i]=cur[k];changed++;maxDelta=Math.max(maxDelta,Math.abs(delta));minRoadDistance=Math.min(minRoadDistance,roadDistances[k]);}
 return {synthetic:true,changed,maxDelta,minRoadDistance,guard,before,after,routeGeometryChanged:false};
}
export function softenTuscanGatewayEscarpment({heights,coarseGrid,worldSamples,nearest=null,protectedLand=()=>false}){
 if(![...IDS].every(id=>worldSamples.some(p=>p.segmentId===id)))return {synthetic:true,changed:0,maxDelta:0,routeGeometryChanged:false};
 const index=nearest?null:makeRoadIndex(worldSamples,96);
 return relaxGatewayEscarpmentGrid({heights,coarseGrid,protectedLand,nearest:(x,z,r)=>{const p=nearest?nearest(x,z,r):index.nearest(x,z,r);return p?{d:p.d,segmentId:worldSamples[p.i]?.segmentId}:null;}});
}
