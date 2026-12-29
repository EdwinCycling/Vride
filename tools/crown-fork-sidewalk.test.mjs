import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {createSwiftJunctionWalkGuard,swiftStreetSection,swiftStreetBranches,swiftWalkOpen} from '../assets/swift-street-layout.mjs';
import {crownForkWalkSpans,crownForkWalkQuads,crownForkWalkActorAllowed} from '../assets/crown-fork-sidewalk.mjs';
const id='scenicloop-crown-3';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
const height=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
connectStreetFanLevels(graph,height);
const edge=graph.segments.find(e=>e.id===id),length=edge.lengthMeters;
const incident=graph.segments.filter(e=>e.from===edge.from||e.to===edge.from);
const layouts=new Map(incident.map(e=>[e.id,createWorldRoadLayout(e,height)]));
const surface=({id,ratio})=>{
 const l=layouts.get(id);if(!l)return null;
 const row=l.row(ratio),a=l.xyAt(Math.max(0,ratio-.00005)),b=l.xyAt(Math.min(1,ratio+.00005)),n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
 return {x:(row.a[0]+row.b[0])/2,z:(row.a[2]+row.b[2])/2,y:(row.a[1]+row.b[1])/2,tx:(b[0]-a[0])/n,tz:(b[1]-a[1])/n};
};
const walkOpen=createSwiftJunctionWalkGuard(graph,surface);
const offset=(p,d,h)=>[p.x-p.tz*d,p.y+h,p.z+p.tx*d];
const cross=(a,b,c)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
const inside=(poly,p)=>{const a=poly.map((v,i)=>cross(v,poly[(i+1)%poly.length],p));return a.every(x=>x>=-1e-7)||a.every(x=>x<=1e-7);};
const distanceToSegment=(p,a,b)=>{
 const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p[0]-a.x)*dx+(p[2]-a.z)*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(p[0]-a.x-t*dx,p[2]-a.z-t*dz);
};
test('real Crown north fork retains original safe sidewalk rows and rounds only existing cap footprints',()=>{
 let touched=0,rejectedActors=0,unchanged=0;const actual=[];
 const otherLines=incident.filter(e=>e!==edge).flatMap(e=>{
  const sample=i=>surface({id:e.id,ratio:e.from===edge.from?i/e.lengthMeters:1-i/e.lengthMeters});
  return Array.from({length:165},(_,i)=>[sample(i),sample(i+1)]);
 });
 for(const side of [-1,1]){
  const spans=crownForkWalkSpans(id,length,side,walkOpen);assert(spans.length);
  assert.deepEqual(spans,crownForkWalkSpans(id,length,side,walkOpen));
  const stops=[24,240,...swiftStreetBranches(id,0,side).flatMap(m=>[m-3.1,m+3.1]).filter(m=>m>24&&m<240)];
  for(let m=28;m<240;m+=4)stops.push(m);stops.sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
   const m=stops[i-1],next=stops[i],mid=(m+next)/2,section=swiftStreetSection(id,mid,side),a=surface({id,ratio:m/length}),b=surface({id,ratio:next/length});
   const q=crownForkWalkQuads({id,length,side,m,next,section,a,b,walkOpen});
   const origOpen=swiftWalkOpen(id,mid,side,length)&&walkOpen(id,mid,side);
   if(!origOpen){assert.equal(q,null);continue;}
   if(!q){unchanged++;continue;}
   touched++;actual.push([side,m,next]);
   const poly=[offset(a,side*section.inner,.16),offset(a,side*section.outer,.16),offset(b,side*section.outer,.16),offset(b,side*section.inner,.16)];
   for(const quad of q)for(const v of [...quad.top,...quad.face]){
     assert(inside(poly,v),'new cap must stay within original safe XY quad');
     assert(v[1]>=Math.min(a.y,b.y)-.0400001&&v[1]<=Math.max(a.y,b.y)+.1600001);
     assert(otherLines.every(([x,y])=>distanceToSegment(v,x,y)>=3.5-1e-4),'new cap must not enter any adjacent pavement');
   }
   for(const row of q)for(const scale of row.scales)assert(scale>=0&&scale<=1);
  }
  for(const s of spans.filter(v=>v.startRamp||v.endRamp)){
   if(s.startRamp){assert.equal(crownForkWalkActorAllowed(id,length,side,s.start+1,walkOpen),false);rejectedActors++;}
   if(s.endRamp){assert.equal(crownForkWalkActorAllowed(id,length,side,s.end-1,walkOpen),false);rejectedActors++;}
  }
  assert(crownForkWalkActorAllowed(id,length,side,170,walkOpen));
 }
 assert(touched>=2&&unchanged>0&&rejectedActors>=2);console.log('Actual Crown tapered rows',JSON.stringify(actual));
});
test('non-target streets and far Crown rows keep original height and actors',()=>{
 const a={x:0,y:0,z:0,tx:1,tz:0},b={x:4,y:0,z:0,tx:1,tz:0},section={inner:3.55,outer:5.2};
 for(const edgeId of ['scenicloop-crown-2','scenicloop-crown-0','sceniclink-crown-sakura-north','scenicloop-neon-3']){
  assert.equal(crownForkWalkQuads({id:edgeId,length,side:1,m:24,next:28,section,a,b,walkOpen}),null);
  assert(crownForkWalkActorAllowed(edgeId,length,1,25,walkOpen));
 }
 for(const m of [200,500,length-28])assert.equal(crownForkWalkQuads({id,length,side:1,m,next:m+4,section,a,b,walkOpen}),null);
});
