import {distanceMeters} from '../../../assets/outdoor-routing-model.mjs';

const earth=6371008.8,rad=Math.PI/180,step=8,tolerance=7,cell=12;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const longitudeDelta=(a,b)=>((a-b+540)%360)-180;

function sampleRoute(coordinates){
 if(!Array.isArray(coordinates)||coordinates.length<2)return null;
 const origin=coordinates[0],scale=earth*rad*Math.cos(origin[1]*rad);
 if(!Number.isFinite(scale)||Math.abs(scale)<1)return null;
 let x=0,y=0,s=0,next=step,previous=origin;
 const samples=[{x,y,s}];
 for(let i=1;i<coordinates.length;i++){
  const p=coordinates[i],length=distanceMeters(previous,p);
  if(!Number.isFinite(length))return null;
  if(length===0){previous=p;continue;}
  const nx=x+longitudeDelta(p[0],previous[0])*scale,ny=y+(p[1]-previous[1])*earth*rad;
  while(next<s+length){
   const t=(next-s)/length;samples.push({x:x+(nx-x)*t,y:y+(ny-y)*t,s:next});next+=step;
   if(samples.length>50002)return null;
  }
  x=nx;y=ny;s+=length;previous=p;
 }
 if(s>samples.at(-1).s+.01)samples.push({x,y,s});
 const toCoordinate=p=>[((origin[0]+p.x/scale+540)%360)-180,origin[1]+p.y/(earth*rad)];
 return {samples,toCoordinate};
}

function segmentDistance(x,y,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
 const t=len?clamp(((x-a.x)*dx+(y-a.y)*dy)/len,0,1):0;
 return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}

/** Remove only exact, immediately reversed edges from an automatically planned loop. */
export function removeExactRetracing(coordinates){
 if(!Array.isArray(coordinates)||coordinates.length<3)return coordinates;
 const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]&&
  (!Number.isFinite(a[2])||!Number.isFinite(b[2])||Math.abs(a[2]-b[2])<=1),clean=[];
 let changed=false;
 for(const p of coordinates){
  if(clean.length&&same(p,clean.at(-1)))continue;
  if(clean.length>=2&&same(p,clean.at(-2))){
   clean.pop();changed=true;
  }else clean.push(p);
 }
 // Keep the original route if all of it was an out-and-back trip.
 return changed&&clean.length>=2?clean:coordinates;
}

/** Estimate stretches ridden in the opposite direction. Geometry stays untouched. */
export function analyseRouteRetracing(coordinates){
 const sampled=sampleRoute(coordinates);
 if(!sampled)return {retracedMeters:0,longestMeters:0,spurCount:0,spurs:[]};
 const {samples,toCoordinate}=sampled,grid=new Map(),runs=[];
 let run=null;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  if(length<.1)continue;
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2,ux=dx/length,uy=dy/length;
  const gx=Math.floor(x/cell),gy=Math.floor(y/cell);let match=false;
  for(let ox=-1;ox<=1&&!match;ox++)for(let oy=-1;oy<=1&&!match;oy++){
   for(const old of grid.get((gx+ox)+','+(gy+oy))||[]){
    if((a.s+b.s)/2-old.s<20||ux*old.ux+uy*old.uy>-.92)continue;
    if(segmentDistance(x,y,old.a,old.b)<=tolerance){match=true;break;}
   }
  }
  if(match){
   if(!run||i-run.last>2){run={first:i,last:i,meters:0,turn:toCoordinate(a)};runs.push(run);}
   run.last=i;run.meters+=b.s-a.s;
  }
  const key=gx+','+gy,bucket=grid.get(key)||[];
  // Bound work when a route repeatedly circles the same junction.
  if(bucket.length<20){bucket.push({a,b,ux,uy,s:(a.s+b.s)/2});grid.set(key,bucket);}
 }
 const spurs=runs.filter(r=>r.meters>=16).map(r=>({turn:r.turn,base:toCoordinate(samples[r.last]),meters:Math.round(r.meters)}));
 return {retracedMeters:spurs.reduce((n,r)=>n+r.meters,0),longestMeters:Math.max(0,...spurs.map(r=>r.meters)),
  spurCount:spurs.length,spurs:spurs.sort((a,b)=>b.meters-a.meters).slice(0,8)};
}
