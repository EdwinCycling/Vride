import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {mountSimulatedBridges} from '../assets/simulated-road-structures.mjs';
const v=(x,z,y=10)=>new THREE.Vector3(x,y,z);
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
function roadTriangles(points){
 const edge=points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],n=Math.hypot(b.x-a.x,b.z-a.z);const x=-(b.z-a.z)/n*3.5,z=(b.x-a.x)/n*3.5;return [v(p.x-x,p.z-z,p.y),v(p.x+x,p.z+z,p.y)]});
 return edge.slice(1).flatMap(([a,b],i)=>[[edge[i][0],edge[i][1],a],[edge[i][1],a,b]]);
}
function inside(t,p){const c=t.map((a,i)=>cross(a,t[(i+1)%3],p));return c.every(x=>x>1e-5)||c.every(x=>x< -1e-5);}
function inspect(points,bridge){
 const result=mountSimulatedBridges(THREE,new THREE.Scene(),points,()=>0,bridge);
 const mesh=result.group.children[1],triangles=roadTriangles(points);assert.ok(mesh?.isInstancedMesh,'rail mesh absent');const m=new THREE.Matrix4(),hits=[];let beams=0,posts=0;
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);const scale=new THREE.Vector3().setFromMatrixScale(m);const beam=scale.z>0.15;beam?beams++:posts++;
   // Sample entire transformed box, not just its centre. Check every 5cm or finer along rail.
   const intervals=beam?Math.ceil(scale.z/.05):1;
   for(let j=0;j<=intervals;j++)for(const x of [-.5,0,.5])for(const y of [-.5,.5]){
    const p=new THREE.Vector3(x,y,j/intervals-.5).applyMatrix4(m);
    if(triangles.some(t=>inside(t,p)&&p.y>=Math.min(...t.map(q=>q.y))-.15&&p.y<=Math.max(...t.map(q=>q.y))+1.2)){hits.push([i,p.toArray()]);break;}
   }
 }
 return {hits,beams,posts,slabs:result.slabs};
}
test('straight elevated road retains normal rails, posts and deck',()=>{const r=inspect([v(0,0),v(8,0),v(16,0)],new Uint8Array([1,1,1]));assert.equal(r.hits.length,0);assert.ok(r.beams>=8&&r.posts>=6);assert.equal(r.slabs,2)});
test('90-degree bend keeps supports but no rail footprint touches pavement',()=>{const r=inspect([v(0,0),v(8,0),v(8,8),v(8,16)],new Uint8Array([1,1,1,1]));assert.equal(r.hits.length,0,JSON.stringify(r.hits.slice(0,4)));assert.ok(r.beams>0&&r.posts>0);assert.equal(r.slabs,3)});
test('non-adjacent same-level road crossing is also protected',()=>{
 const p=[v(0,0),v(8,0),v(16,0),v(24,0),v(24,15),v(12,15),v(12,-15)];
 const r=inspect(p,new Uint8Array([1,1,1,0,0,0,0]));assert.equal(r.hits.length,0,JSON.stringify(r.hits.slice(0,4)));assert.ok(r.beams&&r.posts);assert.equal(r.slabs,3);
});
test('lower crossing does not erase upper guardrail',()=>{
 const p=[v(0,0),v(8,0),v(16,0),v(24,0),v(24,15,0),v(12,15,0),v(12,-15,0)];
 const r=inspect(p,new Uint8Array([1,1,1,0,0,0,0]));assert.equal(r.hits.length,0,JSON.stringify(r.hits.slice(0,4)));assert.ok(r.beams>=10&&r.posts>=8);assert.equal(r.slabs,3);
});

test('shared SIM uses actual rendered row rights and preserves France/Sella scope plus cache imports',async()=>{const {readFile}=await import('node:fs/promises'),[ride,sw,structures]=await Promise.all(['../ride.html','../sw.js','../assets/simulated-road-structures.mjs'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));assert.match(ride,/mountSimulatedBridges\(THREE,scene,rows,meshH,plan\.bridge,R,\{sourceRowAt:sellaSourceRowAt\}\)/);assert.equal((ride.match(/mountSimulatedBridges\(/g)||[]).length,1);assert.match(ride,/rimGrid:SIM_ROUTE&&\(real\.terrainOriginEPSG2154\|\|sellaCutScoped\)\?\{x0:X0,z0:Z0,step:TC\}:null,safeCutNormals:SIM_ROUTE&&\(!!real\.terrainOriginEPSG25832\|\|!!real\.terrainOriginEPSG2154\|\|SIM_COAST\)/);assert.match(structures,/planSimulatedBridgeRails\(points,bridge,\{rights\}\)/);assert(sw.includes('/assets/simulated-bridge-rails.mjs?v=1')&&sw.includes('/assets/simulated-cut-wall-normals.mjs?v=1'));const version=ride.match(/simulated-road-structures\.mjs\?v=\d+/)?.[0];assert(version&&sw.includes('/assets/'+version));});
