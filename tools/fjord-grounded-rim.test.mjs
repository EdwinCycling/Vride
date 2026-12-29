import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {createFjord,fjordRimY} from '../assets/fjord-scene.mjs';
import {groundRibbon} from '../assets/expedition-scene.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),ids=['fjord-frost','fjord-frost-access'];
const heightAt=(points,m)=>{let i=1;while(i<points.length-1&&points[i][0]<m)i++;const [a,y]=points[i-1],[b,z]=points[i];return y+(z-y)*Math.max(0,Math.min(1,(m-a)/(b-a||1)));};
const layouts=new Map(ids.map(id=>[id,createWorldRoadLayout(graph.segments.find(e=>e.id===id),heightAt)]));
const surface=createWorldRideSurface(layouts),sample=m=>surface.sample({id:ids[0],ratio:((m%10000+10000)%10000)/10000,direction:1},0,{}),access=ratio=>surface.sample({id:ids[1],ratio,direction:1},0,{});
// Bounded deterministic lower terrain witness for the actual emitted route
// buffers; real mesh samples are independently checked in the native scene.
const foot=(x,z)=>398+3*Math.sin(x*.002)+2*Math.cos(z*.004)-.35;
const root0=new T.Group(),root1=new T.Group();
const old=createFjord(T,root0,sample,null,access).root,newRoot=createFjord(T,root1,sample,null,access,undefined,foot).root;
const oldRibbon=groundRibbon(T,sample,ids[0]),newRibbon=groundRibbon(T,sample,ids[0],false,foot);
function sameBuffers(a,b){assert.deepEqual(a.index.array,b.index.array);assert.deepEqual(a.attributes.color.array,b.attributes.color.array);assert.equal(a.attributes.position.array.length,b.attributes.position.array.length);}
test('actual Fjord wall buffers lower their outer toes only; all indices, XZ and inner crest positions unchanged',()=>{
 let count=0,sunk=0;const before=old.children.filter(m=>m.name==='Snow and granite wall'),after=newRoot.children.filter(m=>m.name==='Snow and granite wall');assert.equal(before.length,200);assert.equal(after.length,before.length);
 for(let k=0;k<before.length;k++){const a=before[k].geometry,b=after[k].geometry;sameBuffers(a,b);const p=a.attributes.position.array,q=b.attributes.position.array;
  for(let i=0;i<p.length;i+=3){const row=(i/3)%13;assert.equal(p[i],q[i]);assert.equal(p[i+2],q[i+2]);assert.ok(q[i+1]<=p[i+1]+.0001);const base=i-3*row,collapsed=p[base]===p[base+36]&&p[base+2]===p[base+38];if(row<11&&!collapsed)assert.equal(p[i+1],q[i+1]);if(collapsed)assert.equal(q[i+1],q[base+1]);if(row===12){assert.ok(q[i+1]<=foot(q[i],q[i+2])+.001);sunk++;}if(q[i+1]<p[i+1]-.001)count++;}
 }
 assert.equal(sunk,5200);assert.ok(count>8000);console.log({cliffToe:sunk,loweredCliffVertices:count});
});
test('actual Fjord snow ribbon buffers lower only outer rows; inner roots unchanged and final edge buried',()=>{
 const a=oldRibbon.geometry,b=newRibbon.geometry;sameBuffers(a,b);const p=a.attributes.position.array,q=b.attributes.position.array;let sunk=0,changed=0;
 for(let i=0;i<p.length;i+=3){const row=(i/3)%18;assert.equal(p[i],q[i]);assert.equal(p[i+2],q[i+2]);assert.ok(q[i+1]<=p[i+1]+.0001);if(row>=2&&row<=15)assert.equal(p[i+1],q[i+1]);if(row===0||row===17){assert.ok(q[i+1]<=foot(q[i],q[i+2])+.001);sunk++;}if(q[i+1]<p[i+1]-.001)changed++;}
 assert.equal(sunk,5002);assert.ok(changed>6000);console.log({snowToe:sunk,loweredSnowVertices:changed});
});
test('ground foot never raises rim, safely preserves missing reference and exact other expedition geometry',()=>{
 assert.equal(fjordRimY(5,1,1,()=>9,1),5);assert.equal(fjordRimY(5,1,1,()=>NaN,1),5);assert.equal(fjordRimY(5,1,1,()=>-1,0),5);assert.equal(fjordRimY(5,1,1,()=>-1,1),-1);
 for(const id of ['coral-passage','emerald-canopy']){const a=groundRibbon(T,sample,id),b=groundRibbon(T,sample,id,false,foot);sameBuffers(a.geometry,b.geometry);assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array);}
});

const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area=p=>Math.abs(p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+a[0]*b[1]-a[1]*b[0]},0))/2;
function overlap(a,b){let p=a.slice();const sign=Math.sign(cross(...b));for(let i=0;i<3;i++){const u=b[i],v=b[(i+1)%3],out=[];for(let j=0;j<p.length;j++){const q=p[j],r=p[(j+1)%p.length],cq=sign*cross(u,v,q),cr=sign*cross(u,v,r);if(cq>=-1e-8)out.push(q);if((cq>=0)!==(cr>=0)){const t=cq/(cq-cr);out.push([q[0]+t*(r[0]-q[0]),q[1]+t*(r[1]-q[1])]);}}p=out;if(p.length<3)return 0;}return area(p);}
test('actual inside final hairpin cliff footprint fits the medial corridor without folded or duplicate wall triangles',()=>{
 const walls=newRoot.children.filter(m=>m.name==='Snow and granite wall'),digest=createHash('sha256');
 for(let k=0;k<200;k++){if(k===197||k===199)continue;const g=walls[k].geometry;for(const a of [g.attributes.position.array,g.index.array,g.attributes.color.array])digest.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));}
 // All 198 other meshes byte-identical to the already grounded b733e7ad.
 assert.equal(digest.digest('hex'),'b0010b9564b06ba82f8afc96488798a89c172c9ffd1d827f2ab6258ea369a767');
 const tris=[];let collapsed=0;
 for(const k of [195,197,199,1]){const geo=walls[k].geometry,p=geo.attributes.position.array,ix=geo.index.array,xy=i=>[p[3*i],p[3*i+2]];
  // Inspect the complete source grid, not merely the emitted index list:
  // existing b733e7ad had 110 inverted grid triangles in these two meshes.
  if(k===197||k===199)for(let i=0;i<25;i++)for(let j=0;j<12;j++){const a=i*13+j,b=a+13;for(const ids of [[a,b,a+1],[a+1,b,b+1]]){const c=cross(...ids.map(xy));assert.ok(c>=-1e-5,c);if(Math.abs(c)<1e-5)collapsed++;}}
  for(let i=0;i<ix.length;i+=3){const q=Array.from(ix.slice(i,i+3),xy);assert.ok(cross(...q)>1e-5);tris.push({k,q,minX:Math.min(...q.map(p=>p[0])),maxX:Math.max(...q.map(p=>p[0])),minZ:Math.min(...q.map(p=>p[1])),maxZ:Math.max(...q.map(p=>p[1]))});}
 }
 assert.equal(collapsed,72);assert.equal(tris.length,2328);
 for(let i=0;i<tris.length;i++)for(let j=i+1;j<tris.length;j++){const a=tris[i],b=tris[j];if(a.maxX<b.minX||b.maxX<a.minX||a.maxZ<b.minZ||b.maxZ<a.minZ)continue;assert.ok(overlap(a.q,b.q)<=.001,`${a.k}/${b.k} projected overlap`);}
 let checked=0;for(const id of ids){const range=id===ids[0]?Array.from({length:226},(_,i)=>(9650+i*2)%10000/10000):Array.from({length:190},(_,i)=>i/189);for(const ratio of range)for(const lane of [-3.35,0,3.35]){const p=surface.sample({id,ratio,direction:1},lane,{});if(!p)continue;checked++;const xy=[p.x,p.z];for(const t of tris){if(p.x<t.minX||p.x>t.maxX||p.z<t.minZ||p.z>t.maxZ)continue;const [a,b,c]=t.q;assert.ok(cross(a,b,xy)<-1e-6||cross(b,c,xy)<-1e-6||cross(c,a,xy)<-1e-6,`cliff reaches ${id} ${ratio} ${lane}`);}}}
 assert.equal(checked,1248);console.log({unfolded:110,duplicateOverlapRemoved:3264,groundedCollapsedFaces:collapsed,roadContacts:checked});
});
