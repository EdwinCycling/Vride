import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {azureShoreRailAllowed,azureBridgeRailMidpoint} from '../assets/azure-rail-clearance.mjs';
import {runInNewContext} from 'node:vm';
const base=new URL('../',import.meta.url);
const {WORLD_MAP_GRAPH}=await import(new URL('assets/world-map-graph.js',base));
const {buildWorldRouteGeometry,routePolylineLength}=await import(new URL('assets/world-route-geometry.js',base));
const {createElevationProfileSampler}=await import(new URL('assets/world-route-runtime.js',base));
const {createWorldRoadLayout,createWorldRideSurface,triangleHeightAt}=await import(new URL('assets/ride-surface.js',base));
const {connectStreetFanLevels,mergeStreetFanPavement}=await import(new URL('assets/world-junctions.js',base));
const {AZURE_BRIDGE}=await import(new URL('assets/azure-bridge-approach.mjs',base));
const T=await import(new URL('assets/vendor/three/0.160.0/build/three.module.js',base));
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
const page=readFileSync(new URL('ride.html',base),'utf8');
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
const hubs=connectStreetFanLevels(graph,h),layouts=new Map();
for(const e of graph.segments.filter(e=>e.id.includes('azure'))){const f=24/routePolylineLength(e.mapPoints);layouts.set(e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,f],[1-f,1]]}));}
const clippers=new Map();mergeStreetFanPavement(layouts,hubs,clippers);
const aprons=new Map([...hubs].filter(([id])=>id.includes('azure'))),surface=createWorldRideSurface(layouts,{clippers,aprons});
const cell=10,hash=new Map(),key=(x,z)=>Math.floor(x/cell)+Math.floor(z/cell)*1048576,fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]);
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.max(...p.map(v=>v[0])),Math.min(...p.map(v=>v[2])),Math.max(...p.map(v=>v[2]))];
function add(id,tri){const b=bounds(tri),rec={id,tri,b};for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[1]/cell);x++)for(let z=Math.floor(b[2]/cell);z<=Math.floor(b[3]/cell);z++){const k=x+z*1048576;if(!hash.has(k))hash.set(k,[]);hash.get(k).push(rec);}}
for(const [id,l] of layouts){for(const run of l.chunks.flatMap(c=>c.runs)){let a=l.row(run.from);for(let i=1;i<=run.steps;i++){const r=run.from+(run.to-run.from)*i/run.steps,b=l.row(r);for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]])for(const p of clippers.get(id)?.clip(r,tri)??[tri])for(const v of fan(p))add(id,v);a=b;}}}
for(const [id,hub] of aprons){const c=[hub.x,hub.y,hub.z];for(let i=0;i<hub.patch.length;i++)add('apron:'+id,[c,hub.patch[i],hub.patch[(i+1)%hub.patch.length]]);}
const cross=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const area=p=>Math.abs(p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))/2;
function clip(poly,tri){const sign=Math.sign(cross(tri[0],tri[1],tri[2]));if(!sign)return [];for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],out=[];if(!poly.length)return out;for(let j=0;j<poly.length;j++){let p=poly[j],q=poly[(j+1)%poly.length],u=sign*cross(a,b,p),v=sign*cross(a,b,q);if(u>=-1e-8)out.push(p);if((u>=-1e-8)!==(v>=-1e-8)){const k=u/(u-v);out.push(p.map((d,i)=>d+(q[i]-d)*k));}}poly=out;}return poly;}
const faces=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
const dummy=new T.Object3D(),up=new T.Vector3(0,1,0);let stats,collisions;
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
function run(fixed){stats={};collisions=[];for(const [id,l] of layouts){const e=l.segment,total=e.lengthMeters,at=m=>surface.sample({id,ratio:Math.max(0,Math.min(1,m/total)),direction:1},0,{});
 if(e.scenicBridge||e.scenicOverpass){const end=e.scenicOverpass?.to??total-36;for(let m=e.scenicOverpass?.from??36;m<end;m+=12){const a=at(m),b=at(Math.min(end,m+12));if(!a||!b)continue;for(const side of [-1,1]){const off=e.azureSupportedBridge?3.65:3.8,x=a.x-a.tz*off*side,z=a.z+a.tx*off*side;check(id,m,side,'post',[x,a.y+.05,z],[x,a.y+1.18,z],.12,.12);const mid=fixed?azureBridgeRailMidpoint(e,m,side):null,begin=[x,a.y+1.08,z],finish=[b.x-b.tz*off*side,b.y+1.08,b.z+b.tx*off*side];if(mid!==null){const c=at(mid),p=[c.x-c.tz*off*side,c.y+1.08,c.z+c.tx*off*side];check(id,m,side,'rail',begin,p,.14,.14);check(id,mid,side,'rail',p,finish,.14,.14);}else check(id,m,side,'rail',begin,finish,.14,.14);}}}
 else if(e.scenicArea==='azure'){const n=Math.max(1,Math.ceil(total/300));for(let i=0;i<n;i++){const lo=Math.max(total*i/n,24),hi=Math.min(total*(i+1)/n,total-24);for(let m=Math.ceil(lo/12)*12;m+12<hi;m+=12){if(fixed&&!azureShoreRailAllowed(e,m,true))continue;const a=at(m),b=at(m+12);if(!a||!b)continue;const x=a.x-a.tz*4.25,z=a.z+a.tx*4.25,bx=b.x-b.tz*4.25,bz=b.z+b.tx*4.25;check(id,m,1,'post',[x,a.y+.04,z],[x,a.y+.99,z],.1,.1);check(id,m,1,'rail',[x,a.y+.83,z],[bx,b.y+.83,bz],.13,.14);}}}
}
return {stats,collisions,objects:Object.values(stats).reduce((s,v)=>s+v.objects,0)};}
test('all Azure emitted rail/post faces stay outside the 0–2.5m actual pavement clearance envelope',()=>{
 const old=run(false),next=run(true);
 assert.equal(old.objects,6632);
 assert.deepEqual(old.collisions.map(c=>[c.owner,c.m,c.side,c.type,c.foreign]),[
  ['scenicloop-azure-0',24,1,'post',true],['scenicloop-azure-0',24,1,'rail',true],['scenicloop-azure-water-bridge',36,1,'rail',false]
 ]);
 assert.equal(next.objects,6631);assert.deepEqual(next.collisions,[]);
 for(const [k,v] of Object.entries(old.stats)){const delta=k==='scenicloop-azure-0 post'||k==='scenicloop-azure-0 rail'?-1:k==='scenicloop-azure-water-bridge rail'?1:0;assert.equal(next.stats[k].objects,v.objects+delta,k);}
});
test('rail clearance rules are narrowly scoped and live consumers load the same helper',()=>{
 assert.equal(azureShoreRailAllowed({id:'scenicloop-azure-0'},24,false),true);
 assert.equal(azureShoreRailAllowed({id:'scenicloop-azure-0'},36,true),true);
 assert.equal(azureShoreRailAllowed({id:'scenicloop-crown-0'},24,true),true);
 assert.equal(azureBridgeRailMidpoint({id:AZURE_BRIDGE,azureSupportedBridge:true},36,1),42);
 assert.equal(azureBridgeRailMidpoint({id:AZURE_BRIDGE,azureSupportedBridge:true},36,-1),null);
 assert.equal(azureBridgeRailMidpoint({id:AZURE_BRIDGE},36,1),null);
 for(const f of ['assets/scenic-road-details.mjs','assets/scenic-loop-scenery.mjs','sw.js'])assert.ok(readFileSync(new URL(f,base),'utf8').includes('azure-rail-clearance.mjs?v=1'),f);
});
