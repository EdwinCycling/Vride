import test from 'node:test';
import assert from 'node:assert/strict';
import {smoothSimulatedCutNormals} from '../assets/simulated-cut-wall-normals.mjs';
const vec=(a,i)=>Array.from(a.slice(i*3,i*3+3));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
test('opposing face corners cannot cancel, smooth nearby angles in same hemisphere',()=>{
 const p=new Float32Array(15),n=new Float32Array([0,1,0,0,-1,0,.4,.916515,0,-.4,-.916515,0,0,0,0]);const a=smoothSimulatedCutNormals(p,n);
 for(let i=0;i<5;i++){const v=vec(a,i);assert(Math.abs(Math.hypot(...v)-1)<1e-6);if(i<4)assert(dot(v,vec(n,i))>.8);}
 assert(a[0]>0);assert(a[4]<0);assert(a[1]>0);assert(a[13]>0);
});
test('all-zero collapsed triangle normals receive finite unit fallback, preserve arrays',()=>{
 const p=new Float32Array([0,0,0,1,0,0,2,0,0]),n=new Float32Array(9),a=smoothSimulatedCutNormals(p,n);assert.deepEqual([...a],[0,1,0,0,1,0,0,1,0]);assert.deepEqual([...n],Array(9).fill(0));assert.throws(()=>smoothSimulatedCutNormals(p,new Float32Array(3)));});
test('normal at each face corner retains at least 0.25 dot against its own valid face direction',()=>{
 const p=[],n=[];for(let i=0;i<140;i++){p.push(i%4,0,0);const a=i*.341;n.push(Math.cos(a),Math.sin(a),0);}const out=smoothSimulatedCutNormals(Float32Array.from(p),Float32Array.from(n));for(let i=0;i<140;i++){const v=vec(out,i);assert(Math.abs(Math.hypot(...v)-1)<1e-6);assert(dot(v,n.slice(i*3,i*3+3))>=.25-1e-6);}
});

test('safe smoothing leaves actual wall positions, UVs, grass root matrices and triangle count identical',async()=>{
 const THREE=await import('../assets/vendor/three/0.160.0/build/three.module.js'),{mountSimulatedCutWalls}=await import('../assets/simulated-road-structures.mjs');
 const points=Array.from({length:10},(_,i)=>({x:i*6,y:100+Math.cos(i)*.8,z:Math.sin(i*.6)*4}));const rights=points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);return{x:-dz/n,z:dx/n}});const widths={left:new Float32Array(10).fill(10),right:new Float32Array(10).fill(10)};widths.left[2]=4.05;widths.left[3]=4.05;const ground=(x,z)=>100+.2*Math.sin(x*.31)+.17*z,appearance=(x,z,out)=>out.set([.65,.72,.44,.28,0,.8,0]);const a=new THREE.Scene(),b=new THREE.Scene(),mat=new THREE.MeshStandardMaterial({vertexColors:true});
 const options={widths,terrainMaterial:mat,terrainAppearance:appearance},old=mountSimulatedCutWalls(THREE,a,points,rights,ground,options),fixed=mountSimulatedCutWalls(THREE,b,points,rights,ground,{...options,safeCutNormals:true});assert.equal(old.group.children.length,fixed.group.children.length);assert.equal(old.cutCount,fixed.cutCount);
 for(let i=0;i<old.group.children.length;i++){const u=old.group.children[i],v=fixed.group.children[i];assert.equal(u.name,v.name);for(const field of ['position','uv'])assert.deepEqual([...u.geometry.attributes[field]?.array??[]],[...v.geometry.attributes[field]?.array??[]]);if(u.isInstancedMesh){assert.equal(u.count,v.count);assert.deepEqual([...u.instanceMatrix.array],[...v.instanceMatrix.array]);}if(v.name==='Virtual rendered cut wall'){const n=v.geometry.attributes.normal;for(let j=0;j<n.count;j++)assert(Math.abs(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))-1)<1e-6);}}
});

test('rebased runtime scopes safe normals to Sella, France and coast, separately retains French exact rim and cache imports',async()=>{const {readFile}=await import('node:fs/promises'),[ride,sw,structures]=await Promise.all(['../ride.html','../sw.js','../assets/simulated-road-structures.mjs'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));assert.match(ride,/safeCutNormals:SIM_ROUTE&&\(!!real\.terrainOriginEPSG25832\|\|!!real\.terrainOriginEPSG2154\|\|SIM_COAST\)/);assert.match(ride,/rimGrid:SIM_ROUTE&&\(real\.terrainOriginEPSG2154\|\|sellaCutScoped\)\?\{x0:X0,z0:Z0,step:TC\}:null/);assert.match(structures,/rimGrid=null,safeCutNormals=false/);assert.match(structures,/if\(safeCutNormals\)g\.attributes\.normal\.array\.set\(smoothSimulatedCutNormals\(/);assert(sw.includes('/assets/simulated-cut-wall-normals.mjs?v=1'));const version=ride.match(/simulated-road-structures\.mjs\?v=\d+/)?.[0];assert(version&&sw.includes('/assets/'+version));});
