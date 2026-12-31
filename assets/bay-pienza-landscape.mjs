import {makeRoadIndex} from './world-roadbed.js?v=11';
import {BAY_PIENZA_REVIEW} from './bay-pienza-reroute.mjs';
const center={x:9277.056248351386,z:6629.848119535531},smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// Bounded synthetic regional relief, only enabled for the detached fictional
// gateway. The source-traced Flanders elevation, road surfaces, nearby bridges
// and unrelated terrain retain their guarded original ground. A gradual blend of
// the existing low/high road anchors avoids the abrupt nearest-road cliff.
export function blendDetachedBayPienzaRelief({heights,coarseGrid,worldSamples,protectedLand=()=>false}){
 const {x0,z0,step,nx,nz}=coarseGrid,W=nx+1,r=BAY_PIENZA_REVIEW,radius=1900,guard=Math.max(80,Math.SQRT2*step+20);
 const source=worldSamples.filter(p=>p.segmentId==='tuesday-flanders-route'),gateway=worldSamples.filter(p=>p.segmentId===r.id&&p.segmentProgressMeters>=r.fromStation-120&&p.segmentProgressMeters<=r.toStation+r.deltaMeters+120),close=worldSamples.filter(p=>p.segmentId==='pienza-close');
 const near=p=>Math.hypot(p.x-center.x,p.z-center.z)<radius;
 if(!source.some(near)||!gateway.some(near)||!close.some(near))return {synthetic:true,changed:0,maxDelta:0,guard};
 const groups=[source,gateway,close].map(s=>makeRoadIndex(s,96));
 const foreign=makeRoadIndex(worldSamples.filter(p=>!['tuesday-flanders-route',r.id,'pienza-close'].includes(p.segmentId)),96);
 const all=makeRoadIndex(worldSamples,96);
 let changed=0,maxDelta=0;const edits=[];
 const loX=Math.max(0,Math.floor((center.x-radius-x0)/step)),hiX=Math.min(nx,Math.ceil((center.x+radius-x0)/step)),loZ=Math.max(0,Math.floor((center.z-radius-z0)/step)),hiZ=Math.min(nz,Math.ceil((center.z+radius-z0)/step));
 for(let j=loZ;j<=hiZ;j++)for(let i=loX;i<=hiX;i++){
  const x=x0+i*step,z=z0+j*step,k=j*W+i,d=Math.hypot(x-center.x,z-center.z),outer=1-smooth(1250,radius,d);
  if(outer<=0||protectedLand(x,z))continue;
  const nearest=all.nearest(x,z,guard+140),roadGuard=smooth(guard,guard+140,nearest?.d??guard+140);
  if(roadGuard<=0)continue;
  const unrelated=foreign.nearest(x,z,guard+160);if(unrelated?.d<=guard)continue;
  const anchors=groups.map(g=>g.nearest(x,z,1450)).filter(Boolean).map(p=>({...p})).sort((a,b)=>a.d-b.d);
  if(anchors.length<2||anchors[0].d>650)continue;
  const [a,b]=anchors,separation=Math.hypot(a.x-b.x,a.z-b.z);
  if(separation<350||Math.abs(a.y-b.y)<25)continue;
  const lens=1-smooth(1.06,1.60,(a.d+b.d)/separation);if(lens<=0)continue;
  let total=0,weights=0;
  for(const p of anchors){const w=(1-smooth(500,1450,p.d))/Math.max(25,p.d)**1.2;total+=(p.y-1.6)*w;weights+=w;}
  if(weights<=0)continue;
  const target=total/weights,mask=outer*roadGuard*lens*(unrelated?smooth(guard,guard+160,unrelated.d):1),delta=(target-heights[k])*mask;
  if(Math.abs(delta)>.01){edits.push([k,heights[k]+delta]);changed++;maxDelta=Math.max(maxDelta,Math.abs(delta));}
 }
 for(const [k,v] of edits)heights[k]=v;
 return {synthetic:true,changed,maxDelta,guard};
}
