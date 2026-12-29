// Exact oriented rail/post box audit against emitted road triangles, plus urban
// pavement and conservative pole envelopes beside both four-arm junctions.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
const base=new URL('../',import.meta.url);
const {WORLD_MAP_GRAPH}=await import(new URL('assets/world-map-graph.js',base));
const {buildWorldRouteGeometry,routePolylineLength}=await import(new URL('assets/world-route-geometry.js',base));
const {createElevationProfileSampler}=await import(new URL('assets/world-route-runtime.js',base));
const {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt}=await import(new URL('assets/ride-surface.js',base));
const {connectStreetFanLevels,mergeStreetFanPavement}=await import(new URL('assets/world-junctions.js',base));
const {swiftStreetSection,swiftStreetBranches,swiftWalkOpen,createSwiftJunctionWalkGuard}=await import(new URL('assets/swift-street-layout.mjs',base));
const {CROWN_BRIDGE}=await import(new URL('assets/azure-bridge-approach.mjs',base));
const T=await import(new URL('assets/vendor/three/0.160.0/build/three.module.js',base));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const page=readFileSync(new URL('ride.html',base),'utf8');
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
const hubs=connectStreetFanLevels(graph,h),layouts=new Map();
for(const e of graph.segments.filter(e=>e.id.includes('crown'))){const f=24/routePolylineLength(e.mapPoints);layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));}
const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);
const aprons=new Map([...hubs].filter(([id])=>id.includes('crown'))),surface=createWorldRideSurface(layouts,{clippers,aprons});
const cell=10,hash=new Map(),key=(x,z)=>Math.floor(x/cell)+Math.floor(z/cell)*1048576,fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]);
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.max(...p.map(v=>v[0])),Math.min(...p.map(v=>v[2])),Math.max(...p.map(v=>v[2]))];
function add(id,tri){const b=bounds(tri),rec={id,tri,b};for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[1]/cell);x++)for(let z=Math.floor(b[2]/cell);z<=Math.floor(b[3]/cell);z++){const k=x+z*1048576;if(!hash.has(k))hash.set(k,[]);hash.get(k).push(rec);}}
for(const [id,l] of layouts){for(const run of l.chunks.flatMap(c=>c.runs)){let a=l.row(run.from);for(let i=1;i<=run.steps;i++){const r=run.from+(run.to-run.from)*i/run.steps,b=l.row(r);for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]])for(const p of clippers.get(id)?.clip(r,tri)??[tri])for(const v of fan(p))add(id,v);a=b;}}}
for(const [id,hub] of aprons){const c=[hub.x,hub.y,hub.z];for(let i=0;i<hub.patch.length;i++)add('apron:'+id,[c,hub.patch[i],hub.patch[(i+1)%hub.patch.length]]);}
const cross=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const area=p=>Math.abs(p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))/2;
function clip(poly,tri){const sign=Math.sign(cross(tri[0],tri[1],tri[2]));if(!sign)return [];for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],out=[];if(!poly.length)return out;for(let j=0;j<poly.length;j++){let p=poly[j],q=poly[(j+1)%poly.length],u=sign*cross(a,b,p),v=sign*cross(a,b,q);if(u>=-1e-8)out.push(p);if((u>=-1e-8)!==(v>=-1e-8)){const k=u/(u-v);out.push(p.map((d,i)=>d+(q[i]-d)*k));}}poly=out;}return poly;}
const faces=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
const dummy=new T.Object3D(),up=new T.Vector3(0,1,0),stats={},collisions=[];
function check(owner,m,side,type,a,b,w,d){
 const v=new T.Vector3(...b).sub(new T.Vector3(...a)),len=v.length();if(len<.01)return;
 dummy.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);dummy.quaternion.setFromUnitVectors(up,v.normalize());dummy.scale.set(w,len,d);dummy.updateMatrix();
 const vertices=Array.from({length:8},(_,i)=>new T.Vector3(i&4?.5:-.5,i&2?.5:-.5,i&1?.5:-.5).applyMatrix4(dummy.matrix).toArray());
 const bb=bounds(vertices),recs=new Set(),tag=owner+' '+type;stats[tag]??={objects:0,same:0,foreign:0};stats[tag].objects++;
 for(let x=Math.floor(bb[0]/cell);x<=Math.floor(bb[1]/cell);x++)for(let z=Math.floor(bb[2]/cell);z<=Math.floor(bb[3]/cell);z++)for(const r of hash.get(x+z*1048576)??[])recs.add(r);
 let same=false,foreign=false;const hits=[];
 for(const rec of recs){const q=rec.b;if(bb[1]<q[0]||bb[0]>q[1]||bb[3]<q[2]||bb[2]>q[3])continue;
  for(const face of faces){const poly=clip(face.map(i=>vertices[i]),rec.tri);if(poly.length<3||area(poly)<1e-7)continue;const ds=poly.map(p=>p[1]-triangleHeightAt(...rec.tri,p[0],p[2])).filter(Number.isFinite);if(!ds.length)continue;let min=Math.min(...ds),max=Math.max(...ds);if(max<0||min>2.5)continue;
   if(rec.id===owner)same=true;else foreign=true;hits.push({road:rec.id,min,max,area:area(poly),xyz:poly[0]});
  }
 }
 if(same)stats[tag].same++;if(foreign)stats[tag].foreign++;
 if(hits.length)collisions.push({owner,m,side,type,a,b,same,foreign,hits:hits.slice(0,20)});
}
const walkOpen=createSwiftJunctionWalkGuard(graph,(ref,lane,out)=>surface.sample(ref,lane,out)),sidewalkCollisions=[],lamps=[];
function checkPoly(owner,m,side,type,poly){
 const bb=bounds(poly),recs=new Set();
 for(let x=Math.floor(bb[0]/cell);x<=Math.floor(bb[1]/cell);x++)for(let z=Math.floor(bb[2]/cell);z<=Math.floor(bb[3]/cell);z++)for(const r of hash.get(x+z*1048576)??[])recs.add(r);
 for(const rec of recs){if(rec.id!==CROWN_BRIDGE&&rec.id!=='sceniclink-snowridge-crown-east')continue;const q=rec.b;if(bb[1]<q[0]||bb[0]>q[1]||bb[3]<q[2]||bb[2]>q[3])continue;const p=clip(poly,rec.tri);if(p.length<3||area(p)<1e-7)continue;const d=p.map(v=>v[1]-triangleHeightAt(...rec.tri,v[0],v[2])).filter(Number.isFinite);if(d.length&&Math.max(...d)>.025&&Math.min(...d)<2.5)sidewalkCollisions.push({owner,m,side,type,area:area(p),d:[Math.min(...d),Math.max(...d)]});}
}
let sidewalkQuads=0;
for(const [id,l] of layouts){const e=l.segment,total=e.lengthMeters,at=m=>surface.sample({id,ratio:Math.max(0,Math.min(1,m/total)),direction:1},0,{});
 if(e.scenicBridge||e.scenicOverpass){const end=e.scenicOverpass?.to??total-36;for(let m=e.scenicOverpass?.from??36;m<end;m+=12){const a=at(m),b=at(Math.min(end,m+12));if(!a||!b)continue;for(const side of [-1,1]){const off=e.crownSupportedBridge?3.65:3.8,x=a.x-a.tz*off*side,z=a.z+a.tx*off*side;check(id,m,side,'post',[x,a.y+.05,z],[x,a.y+1.18,z],.12,.12);if(e.crownSupportedBridge&&(m<90||m+12>total-90)){let prev=a,stop=Math.min(end,m+12),parts=Math.ceil((stop-m)/3);for(let q=1;q<=parts;q++){const next=at(m+(stop-m)*q/parts);if(!next)continue;check(id,m+(stop-m)*(q-1)/parts,side,'rail',[prev.x-prev.tz*off*side,prev.y+1.08,prev.z+prev.tx*off*side],[next.x-next.tz*off*side,next.y+1.08,next.z+next.tx*off*side],.14,.14);prev=next;}}else check(id,m,side,'rail',[x,a.y+1.08,z],[b.x-b.tz*off*side,b.y+1.08,b.z+b.tx*off*side],.14,.14);}}}
 
 else if(e.scenicArea==='crown'){
 const n=Math.max(1,Math.ceil(total/300)),offset=(p,d,h=0)=>[p.x-p.tz*d,p.y+h,p.z+p.tx*d];
 for(let i=0;i<n;i++){
 const lo=Math.max(total*i/n,24),hi=Math.min(total*(i+1)/n,total-24);
 if(lo>300&&hi<total-300)continue;
 for(const side of [-1,1])for(let block=Math.floor(lo/240);block<=Math.floor(hi/240);block++){
  const begin=Math.max(lo,block*240),end=Math.min(hi,(block+1)*240),cuts=swiftStreetBranches(e.id,block,side);
  const stops=[begin,end,...cuts.flatMap(m=>[m-3.1,m+3.1]).filter(m=>m>begin&&m<end)];
  for(let m=begin+4;m<end;m+=4)stops.push(m);stops.sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){const m=stops[i-1],next=stops[i],mid=(m+next)/2;
   if(!swiftWalkOpen(e.id,mid,side,total)||!walkOpen(e.id,mid,side))continue;
   const a=at(m),b=at(next);if(!a||!b)continue;const section=swiftStreetSection(e.id,mid,side),inner=side*section.inner,outer=side*section.outer;
   checkPoly(id,m,side,'sidewalk top',[offset(a,inner,.16),offset(a,outer,.16),offset(b,outer,.16),offset(b,inner,.16)]);sidewalkQuads++;
  }
 }
 for(let m=Math.ceil((lo+8)/38)*38;m+2<hi;m+=38){const p=at(m);if(!p)continue;
 for(const side of [-1,1]){if(!swiftWalkOpen(e.id,m,side,total)||!walkOpen(e.id,m,side))continue;
 const section=swiftStreetSection(e.id,m,side),foot=offset(p,side*(section.outer-.2),.18),top=[foot[0],foot[1]+5.5,foot[2]];
 // Conservative box contains the actual tapered cylinder. Exact pole collisions
 // if any will be investigated with the cylinder vertices before changing.
 check(id,m,side,'urban lamp pole',foot,top,.2,.2);lamps.push({id,m,side});
 }}
 }}

}
test('Crown rail/post oriented boxes and nearby urban furniture do not intersect any riding plane',()=>{
 const scenery=readFileSync(new URL('assets/scenic-loop-scenery.mjs',base),'utf8');
 assert.ok(scenery.includes('edge.crownSupportedBridge&&(m<90||m+12>total-90)')&&scenery.includes('Math.ceil((stop-m)/3)'));
 assert.equal(stats[CROWN_BRIDGE+' post'].objects,1496);
 assert.equal(stats[CROWN_BRIDGE+' rail'].objects,1558);
 assert.deepEqual(collisions,[]);
 assert.equal(sidewalkQuads,2200);
 assert.equal(lamps.length,218);
 assert.deepEqual(sidewalkCollisions,[]);
});
