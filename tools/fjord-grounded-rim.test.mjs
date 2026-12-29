import test from 'node:test';
import assert from 'node:assert/strict';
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
  for(let i=0;i<p.length;i+=3){const row=(i/3)%13;assert.equal(p[i],q[i]);assert.equal(p[i+2],q[i+2]);assert.ok(q[i+1]<=p[i+1]+.0001);if(row<11)assert.equal(p[i+1],q[i+1]);if(row===12){assert.ok(q[i+1]<=foot(q[i],q[i+2])+.001);sunk++;}if(q[i+1]<p[i+1]-.001)count++;}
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
