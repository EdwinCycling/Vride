// Cosmetic Crown north-fork sidewalk caps. No road or terrain ownership changes.
// The only urban arm at this fork is Crown-3; the adjoining link has no urban area.
import {swiftStreetBranches,swiftWalkOpen} from './swift-street-layout.mjs?v=1';
const ID='scenicloop-crown-3', LENGTH=5477.515256734044, REACH=164, RAMP=3;
const clamp=t=>Math.min(1,Math.max(0,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const matches=(id,len)=>id===ID&&Math.abs(len-LENGTH)<1e-6;
const cache=new WeakMap();
export function crownForkWalkSpans(id,len,side,walkOpen){
 if(!matches(id,len))return [];
 let plans=cache.get(walkOpen);if(!plans)cache.set(walkOpen,plans=new Map());
 if(plans.has(side))return plans.get(side);
 // Exact existing first-block boundaries of scenic-road-details.mjs: begin=24,
 // end=240, every four metres, plus the same minor-street cut coordinates.
 const begin=24,end=240,cuts=swiftStreetBranches(id,0,side);
 const stops=[begin,end,...cuts.flatMap(m=>[m-3.1,m+3.1]).filter(m=>m>begin&&m<end)];
 for(let m=begin+4;m<end;m+=4)stops.push(m);stops.sort((a,b)=>a-b);
 const spans=[];
 for(let i=1;i<stops.length;i++){
  const a=stops[i-1],b=stops[i],mid=(a+b)/2;
  if(b-a<1e-8||!swiftWalkOpen(id,mid,side,len)||!walkOpen(id,mid,side))continue;
  const last=spans.at(-1);if(last&&Math.abs(last.end-a)<1e-8)last.end=b;else spans.push({start:a,end:b});
 }
 const result=Object.freeze(spans.map(({start,end})=>Object.freeze({start,end,startRamp:start<=REACH,endRamp:end<=REACH})));
 plans.set(side,result);return result;
}
function scaleFor(span,m){
 return Math.min(span.startRamp?smooth((m-span.start)/RAMP):1,span.endRamp?smooth((span.end-m)/RAMP):1);
}
// All points are convex interpolants of the original quad corners, so no
// extension of the old clear footprint is needed. Raised kerb tapers to its
// old bottom, not a new road surface. Existing full-height rows stay unchanged.
export function crownForkWalkQuads({id,length,side,m,next,section,a,b,walkOpen}){
 if(!matches(id,length)||m>REACH||next<=m)return null;
 const span=crownForkWalkSpans(id,length,side,walkOpen).find(s=>m>=s.start-1e-8&&next<=s.end+1e-8);
 if(!span||scaleFor(span,m)===1&&scaleFor(span,next)===1)return null;
 const offset=(p,d,h)=>[p.x-p.tz*d,p.y+h,p.z+p.tx*d],lerp=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
 const inner=side*section.inner,outer=side*section.outer;
 const ia=offset(a,inner,-.04),ib=offset(b,inner,-.04),oa=offset(a,outer,-.04),ob=offset(b,outer,-.04);
 const rows=[];
 const n=Math.max(1,Math.ceil((next-m)/.5));
 for(let k=0;k<=n;k++){
  const t=k/n,station=m+(next-m)*t,scale=scaleFor(span,station),inside=lerp(ia,ib,t),outside=lerp(oa,ob,t);
  // Smooth rounded outer end confined inside the old sidewalk width.
  const widthScale=.42+.58*scale,outerBase=lerp(inside,outside,widthScale);
  const raise=p=>[p[0],p[1]+.20*scale,p[2]];
  rows.push({station,scale,widthScale,innerBase:inside,innerTop:raise(inside),outerTop:raise(outerBase)});
 }
 return rows.slice(0,-1).map((r,i)=>{
  const s=rows[i+1];
  return {top:[r.innerTop,r.outerTop,s.outerTop,s.innerTop],face:[r.innerBase,r.innerTop,s.innerTop,s.innerBase],scales:[r.scale,s.scale]};
 });
}
// No spectator or lamp is placed on the bevel. The ordinary section height
// survives unchanged everywhere actors are still permitted. Margin accounts
// for existing pedestrian longitudinal drift and the feet/lamppost footprint.
export function crownForkWalkActorAllowed(id,len,side,m,walkOpen,margin=1.5){
 if(!matches(id,len)||m>REACH+RAMP+margin||m<24)return true;
 const spans=crownForkWalkSpans(id,len,side,walkOpen);
 const span=spans.find(s=>m>=s.start&&m<=s.end);
 return !!span&&(!span.startRamp||m>=span.start+RAMP+margin)&&(!span.endRamp||m<=span.end-RAMP-margin);
}
