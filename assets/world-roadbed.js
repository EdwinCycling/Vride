import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
// A road has a continuous footprint, even if a recorded closing leg has just two control points.
// This module deals in physical world metres, never trainer/recorded elevation.
import {terrainHeightAt} from './world-mountain-terrain.js?v=9';
import {flandersRoadWidth,FLANDERS_EDGE} from './flanders-climbs.mjs';
const roadWidth=(seg,m)=>seg.id===FLANDERS_EDGE||seg.sourceEdgeId===FLANDERS_EDGE||!!seg.flandersRoad
  ?flandersRoadWidth(seg,m,seg.roadWidthMeters??7):seg.roadWidthMeters;
const clamp01=t=>Math.max(0,Math.min(1,t));
export const roadHalfWidthForKind=kind=>kind==='track'?4.5:kind==='trail'?1.15:kind==='sand'?3.1:3.5;
const widthOf=roadHalfWidthForKind;
const sampleWidth=point=>Number.isFinite(point.roadWidthMeters)?point.roadWidthMeters*.5:widthOf(point.kind);
export function makeRoadSamples(segments,heightAt,maxStep=4,opticalFrame=(s,r)=>s.surfaceElevation?{...s.sharedRoad?.sample(r),y:s.surfaceElevation(r)}:s.sharedRoad?.sample(r)) {
 const out=[];
 for(const seg of segments){
  if(seg.logicalOnly||seg.mapPoints.length<2)continue;
  if(seg.nativeStationSamples && seg.nativePoseAt){
    for(const [m] of seg.nativeStationSamples){const p=seg.nativePoseAt(m),n=Math.hypot(p.tx,p.tz)||1;
      // The measured plan remains intact. Terrain must follow the rendered
      // pavement elevation where a native road shares a level junction.
      const y=seg.surfaceElevation?.(m/seg.lengthMeters)??p.y;
      out.push({x:p.x,y,z:p.z,tx:p.tx/n,tz:p.tz/n,kind:seg.pineTrailTaper?"connector":seg.kind,roadWidthMeters:roadWidth(seg,m),segmentId:seg.id,segmentProgressMeters:m});}
    continue;
  }
  const pts=seg.mapPoints,cum=new Float64Array(pts.length);
  for(let i=1;i<pts.length;i++)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  const total=cum.at(-1),start=out.length;if(total<1e-5)continue;
  const add=(x,z,ratio)=>{const pose=opticalFrame(seg,ratio),station=ratio*seg.lengthMeters;
   out.push({x:pose?.x??x,y:pose?.y??heightAt(seg.elevationProfile,station),z:pose?.z??z,tx:pose?.tx??0,tz:pose?.tz??0,kind:seg.kind,roadWidthMeters:roadWidth(seg,station),segmentId:seg.id,segmentProgressMeters:station});};
  add(pts[0][0],pts[0][1],0);
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],len=cum[i]-cum[i-1];if(len<1e-7)continue;const n=Math.max(1,Math.ceil(len/(seg.sharedRoad ? maxStep*.68 : maxStep)));for(let j=1;j<=n;j++){const f=j/n;add(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,(cum[i-1]+len*f)/total);}}
  for(let i=start;i<out.length;i++){const p=out[i];const a=out[Math.max(start,i-1)],b=out[Math.min(out.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;p.tx=dx/l;p.tz=dz/l;}
 }
 return out;
}
// Integer-grid spatial index over segments, not just vertices. Buckets are small enough
// for the close-range clearances used by objects; no accidental line between separate legs.
export function makeRoadIndex(points,cell=48){
 const grid=new Map(),key=(x,z)=>x+z*1048576,ix=v=>Math.floor(v/cell);
 for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1];if(a.segmentId!==b.segmentId)continue;
  for(let z=ix(Math.min(a.z,b.z));z<=ix(Math.max(a.z,b.z));z++)for(let x=ix(Math.min(a.x,b.x));x<=ix(Math.max(a.x,b.x));x++){const k=key(x,z),list=grid.get(k);if(list)list.push(i);else grid.set(k,[i]);}}
 const cached={d:0,i:0,x:0,y:0,z:0,kind:null,side:0,segmentProgressMeters:0};
 const queryBuckets=(x0,z0,x1,z1)=>{const ids=new Set();for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const bucket=grid.get(key(x,z));if(bucket)for(const i of bucket)ids.add(i);}return ids;};
 const queryRect=(x0,z0,x1,z1)=>queryBuckets(ix(x0),ix(z0),ix(x1),ix(z1));
 // The global API continues to return fresh Sets. Only a short-lived consumer
 // of an immutable road index may opt into shared, read-only bucket results.
 // Exact cell bounds and the original bucket scan order preserve candidate order.
 function memoizedRectQueries({maxEntries=256,maxIds=50000}={}){
  const cache=new Map();let total=0,hits=0,misses=0;
  const query=(x0,z0,x1,z1)=>{const a=ix(x0),b=ix(z0),c=ix(x1),d=ix(z1),k=`${a},${b},${c},${d}`;
   if(cache.has(k)){hits++;return cache.get(k);}
   misses++;const ids=queryBuckets(a,b,c,d);
   if(maxEntries<1||ids.size>maxIds)return ids;
   while(cache.size&&(cache.size>=maxEntries||total+ids.size>maxIds)){const first=cache.keys().next().value;total-=cache.get(first).size;cache.delete(first);}
   cache.set(k,ids);total+=ids.size;return ids;
  };
  return {points,nearest,queryRect:query,queryMemoStats:()=>({entries:cache.size,ids:total,hits,misses})};
 }
 function nearest(x,z,radius=105){let best=radius*radius,found=false;
  const sx=ix(x),sz=ix(z),n=Math.ceil(radius/cell); // visit the containing cell first to reject distant buckets cheaply
  for(let ring=0;ring<=n;ring++){
   if(ring>1&&best<(ring-1)**2*cell*cell)break;
   for(let dz=-ring;dz<=ring;dz++)for(let dx=-ring;dx<=ring;dx++){
    if(ring&&Math.abs(dx)<ring&&Math.abs(dz)<ring)continue;const gx=sx+dx,gz=sz+dz;
    const bx=Math.max(gx*cell-x,0,x-(gx+1)*cell),bz=Math.max(gz*cell-z,0,z-(gz+1)*cell);
    if(bx*bx+bz*bz>=best)continue;const bucket=grid.get(key(gx,gz));if(!bucket)continue;
    for(const i of bucket){const a=points[i],b=points[i+1],vx=b.x-a.x,vz=b.z-a.z,px=x-a.x,pz=z-a.z;
     // AABB rejection before the scalar projection (important on dense repeated GPX).
     if(Math.max(0,Math.abs(px-vx*.5)-Math.abs(vx*.5))**2+Math.max(0,Math.abs(pz-vz*.5)-Math.abs(vz*.5))**2>=best)continue;
     const len2=vx*vx+vz*vz,t=clamp01((px*vx+pz*vz)/(len2||1)),ex=px-vx*t,ez=pz-vz*t,d2=ex*ex+ez*ez;
     if(d2>=best)continue;best=d2;found=true;cached.i=i;cached.x=a.x+vx*t;cached.z=a.z+vz*t;cached.y=a.y+(b.y-a.y)*t;cached.kind=a.kind;cached.side=(-ex*vz+ez*vx)/Math.sqrt(len2||1);cached.segmentProgressMeters=a.segmentProgressMeters+(b.segmentProgressMeters-a.segmentProgressMeters)*t;}
   }
  }if(!found)return null;cached.d=Math.sqrt(best);return cached;
 }
 // The dense Flanders field queries the same containing cell many times.
 // Opt-in only: bounded immutable occupied-ring memo, with precisely the same
 // ring/bucket order, bounds, original arithmetic and tie behavior as nearest.
 // Other road-index users keep the original nearest implementation.
 function memoizedNearestQueries({maxEntries=128,maxBuckets=20000}={}){
  const cache=new Map();let total=0;
  const spans=points.slice(0,-1).map((a,i)=>{const b=points[i+1],vx=b.x-a.x,vz=b.z-a.z;return {a,b,vx,vz,len2:vx*vx+vz*vz};});
  function occupiedRings(sx,sz,n){
   const k=`${sx},${sz},${n}`;const hit=cache.get(k);if(hit)return hit.rings;
   const rings=[];let count=0;
   for(let ring=0;ring<=n;ring++){
    const entries=[];
    for(let dz=-ring;dz<=ring;dz++)for(let dx=-ring;dx<=ring;dx++){
     if(ring&&Math.abs(dx)<ring&&Math.abs(dz)<ring)continue;
     const gx=sx+dx,gz=sz+dz,bucket=grid.get(key(gx,gz));if(!bucket)continue;
     entries.push({x0:gx*cell,x1:(gx+1)*cell,z0:gz*cell,z1:(gz+1)*cell,bucket});count++;
    }rings.push(entries);
   }
   if(maxEntries<1||count>maxBuckets)return rings;
   while(cache.size&&(cache.size>=maxEntries||total+count>maxBuckets)){const first=cache.keys().next().value;total-=cache.get(first).count;cache.delete(first);}
   cache.set(k,{rings,count});total+=count;return rings;
  }
  function memoNearest(x,z,radius=105){
   const sx=ix(x),sz=ix(z),n=Math.ceil(radius/cell);
   if(!Number.isFinite(sx)||!Number.isFinite(sz)||!Number.isFinite(n)||n<0||n>32)return nearest(x,z,radius);
   let best=radius*radius,found=false;
   const rings=occupiedRings(sx,sz,n);
   for(let ring=0;ring<=n;ring++){
    if(ring>1&&best<(ring-1)**2*cell*cell)break;
    for(const entry of rings[ring]){
     const bx=Math.max(entry.x0-x,0,x-entry.x1),bz=Math.max(entry.z0-z,0,z-entry.z1);
     if(bx*bx+bz*bz>=best)continue;
     for(const i of entry.bucket){const {a,b,vx,vz,len2}=spans[i],px=x-a.x,pz=z-a.z;
      if(Math.max(0,Math.abs(px-vx*.5)-Math.abs(vx*.5))**2+Math.max(0,Math.abs(pz-vz*.5)-Math.abs(vz*.5))**2>=best)continue;
      const t=clamp01((px*vx+pz*vz)/(len2||1)),ex=px-vx*t,ez=pz-vz*t,d2=ex*ex+ez*ez;
      if(d2>=best)continue;best=d2;found=true;cached.i=i;cached.x=a.x+vx*t;cached.z=a.z+vz*t;cached.y=a.y+(b.y-a.y)*t;cached.kind=a.kind;cached.side=(-ex*vz+ez*vx)/Math.sqrt(len2||1);cached.segmentProgressMeters=a.segmentProgressMeters+(b.segmentProgressMeters-a.segmentProgressMeters)*t;}
    }
   }if(!found)return null;cached.d=Math.sqrt(best);return cached;
  }
  return {points,queryRect,nearest:memoNearest,queryMemoStats:()=>({entries:cache.size,buckets:total})};
 }
 return {points,queryRect,nearest,memoizedRectQueries,memoizedNearestQueries};
}
// Use exactly the projected overlap of the two road triangles and the ground triangles.
// A nearby uphill cell does NOT need all four corners lowered to the bottom of the hill.
export function fitRoadbed({heights,gridSize,worldSize,samples,clearance=.48}) {
 let changed=0,start=0;
 while(start<samples.length){let end=start+1;while(end<samples.length&&samples[end].segmentId===samples[start].segmentId)end++;
   if(end-start>=2 && samples[start].kind!=='sand'){
     const pts=samples.slice(start,end),rights=pts.map(p=>({x:-p.tz,z:p.tx}));
     changed+=fitStandaloneRoadbed(heights,gridSize,worldSize,pts,rights,{loop:false,halfWidth:sampleWidth(pts[0])+.9,clearance}).changed;
   }start=end;
 }return changed;
}
// Do not draw the side of another pass across a rider at a fork or a near-parallel
// approach. Repeated samples on the very same physical road do not count as neighbours.
export function vergeClear(index,{cx,cz,ex,ez,fx,fz,y,tx,tz,station,id}) {
 const ax=fx-ex,az=fz-ez,alen=ax*ax+az*az,buffer=5;const cand=index.queryRect(Math.min(ex,fx)-buffer,Math.min(ez,fz)-buffer,Math.max(ex,fx)+buffer,Math.max(ez,fz)+buffer);
 const distance2=(x,z,a,b,c,d)=>{const vx=c-a,vz=d-b,px=x-a,pz=z-b,t=clamp01((px*vx+pz*vz)/(vx*vx+vz*vz||1));return (px-vx*t)**2+(pz-vz*t)**2;};
 for(const i of cand){const a=index.points[i],b=index.points[i+1];if(a.kind==='sand')continue;
   if(a.segmentId===id && Math.abs(a.segmentProgressMeters-station)<22)continue;
   const vx=b.x-a.x,vz=b.z-a.z,det=ax*vz-az*vx,dx=a.x-ex,dz=a.z-ez;
   const t=det?(dx*vz-dz*vx)/det:-1,q=det?(dx*az-dz*ax)/det:-1;
   const d2=(t>=0&&t<=1&&q>=0&&q<=1)?0:Math.min(distance2(ex,ez,a.x,a.z,b.x,b.z),distance2(fx,fz,a.x,a.z,b.x,b.z),distance2(a.x,a.z,ex,ez,fx,fz),distance2(b.x,b.z,ex,ez,fx,fz));
   if(d2>(sampleWidth(a)+.85)**2)continue;
   const sameLine=Math.abs((a.x-cx)*tz-(a.z-cz)*tx)<.35 && Math.abs((b.x-cx)*tz-(b.z-cz)*tx)<.35 && Math.abs(tx*a.tx+tz*a.tz)>.97 && Math.min(Math.abs(a.y-y),Math.abs(b.y-y))<.8;
   if(!sameLine)return false;
 }return true;
}
// One R8 (single-channel) tile in metres of distance outside the road edge, shared by
// all grass instances. Never derive vegetation clearance by interpolating a 30–70m grid.
export function buildVergeMask(data,size,spacing,x0,z0,index){
 data.fill(255);const reach=18,span=size*spacing;
 for(const i of index.queryRect(x0-reach-5,z0-reach-5,x0+span+reach+5,z0+span+reach+5)){
  const a=index.points[i],b=index.points[i+1],vx=b.x-a.x,vz=b.z-a.z,inv=1/(vx*vx+vz*vz||1),width=sampleWidth(a),radius=width+reach;
  const l=Math.max(0,Math.ceil((Math.min(a.x,b.x)-radius-x0)/spacing)),r=Math.min(size-1,Math.floor((Math.max(a.x,b.x)+radius-x0)/spacing));
  const lo=Math.max(0,Math.ceil((Math.min(a.z,b.z)-radius-z0)/spacing)),hi=Math.min(size-1,Math.floor((Math.max(a.z,b.z)+radius-z0)/spacing));
  for(let row=lo;row<=hi;row++)for(let col=l;col<=r;col++){const id=row*size+col;if(!data[id])continue;const dx=x0+col*spacing-a.x,dz=z0+row*spacing-a.z,t=clamp01((dx*vx+dz*vz)*inv),ex=dx-vx*t,ez=dz-vz*t;
   const v=Math.floor(Math.max(0,Math.sqrt(ex*ex+ez*ez)-width)*255/reach);if(v<data[id])data[id]=v;}
 }
 return data;
}
export function auditRoadbed({heights,gridSize,worldSize,samples}){
 const rows=new Map();for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i];if(a.segmentId!==b.segmentId||a.kind==='sand')continue;
  if(!rows.has(a.segmentId))rows.set(a.segmentId,{id:a.segmentId,samples:0,intrusions:0,belowRoad:0,minClearance:Infinity});const row=rows.get(a.segmentId),w=sampleWidth(a);
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
  for(const t of [0,.5,1])for(const side of [-w,0,w]){const x=a.x+t*dx-side*dz/len,z=a.z+t*dz+side*dx/len,y=a.y+(b.y-a.y)*t;const v=y+.12-terrainHeightAt(heights,gridSize,worldSize,x,z);row.minClearance=Math.min(row.minClearance,v);row.samples++;if(v<.3)row.intrusions++;if(v<0)row.belowRoad++;}
 }return [...rows.values()];
}
