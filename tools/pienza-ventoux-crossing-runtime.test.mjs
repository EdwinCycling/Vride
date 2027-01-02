import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {pienzaCrossingContext, pienzaCrossingChunk, planPienzaSupportReplacement, mountPienzaCrossing} from '../assets/pienza-ventoux-crossing-runtime.mjs';
const upper='pienza-route',lower='ventoux-world-approach';
const rows=Array.from({length:19},(_,i)=>({segmentId:upper,segmentProgressMeters:4530+i*60/18,x:i*60/18,z:0}));
function support(from,to,indices=[0,1,2,1,3,2],segmentId=upper){return {segmentId,from,to,positions:new Float32Array([0,0,0,1,0,0,0,0,1,1,0,1]),indices:new Uint32Array(indices),uv:new Float32Array(8),stoneWeights:new Float32Array(4)};}
function road(owner=upper){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([10,1,1,20,1,-1,30,1,2],3));g.setAttribute('normal',new THREE.Float32BufferAttribute([0,-1,0,0,-1,0,0,-1,0],3));g.setIndex([0,1,2]);const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;return {mesh,owner};}
const candidate={status:'READY_PRIVATE_GEOMETRY',geometry:{segmentId:upper,certificationId:'pienza-ventoux-candidate',throughGirder:true,from:4530,to:4590},aperture:{count:903,minRoom:4.32},footChecks:[{}]};
const make=()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial());
test('only actual named tested context and exact upper/lower source station chunks qualify',()=>{
 for(const id of ['pienza','pienza-reverse','ventoux-world-connection'])assert(pienzaCrossingContext({id}));assert(!pienzaCrossingContext({id:'other'}));assert(!pienzaCrossingContext({id:'pienza'},{trial:true}));assert(!pienzaCrossingContext({id:'pienza'},{xmas:true}));
 const c=(id,from,to)=>({layout:{segment:{id,lengthMeters:10000}},from,to});assert(pienzaCrossingChunk(c(upper,.45,.46)));assert(!pienzaCrossingChunk(c(upper,.49,.5)));assert(!pienzaCrossingChunk(c(lower,.45,.46)));assert(pienzaCrossingChunk(c(lower,0,.01),lower));
});
test('support replacement is exact strict subset and refuses unrelated or invented triangles',()=>{
 const a=support(4400,4800),b=support(4400,4800,[0,1,2]),c=support(4800,4900),other=support(10,20,[0,1,2],lower),base=[a,c,other];
 const plan=planPienzaSupportReplacement(base,[b,c],candidate.geometry);assert(plan);assert.deepEqual(plan.supports,[b,c,other]);assert.equal(plan.changes.length,1);assert.equal(plan.changes[0].old,a);
 assert.equal(planPienzaSupportReplacement(base,[support(4400,4800,[0,1,3]),c],candidate.geometry),null);assert.equal(planPienzaSupportReplacement(base,[b,support(4800,4900,[0,1,2])],candidate.geometry),null);assert.equal(planPienzaSupportReplacement(base,[b,c,other],candidate.geometry),null);
});
test('mount preserves other support owners, keeps receiver material weather registry and rollback/disposal exact',()=>{
 const old=support(4400,4800),next=support(4400,4800,[0,1,2]),scene=new THREE.Scene(),oldMesh=make(),r=road(),weather=new Set([r.mesh.material]);scene.add(oldMesh,r.mesh);const original=r.mesh.material;
 const result=mountPienzaCrossing({THREE,scene,candidate,rows,supports:[old],nextSupports:[next],supportMeshes:new Map([[old,oldMesh]]),makeSupport:make,makeBridge:make,receivers:[r],weatherMaterials:weather});assert.equal(result.status,'MOUNTED');assert(!oldMesh.visible);assert.equal(scene.children.length,6);assert(weather.has(r.mesh.material));assert.notEqual(r.mesh.material,original);assert.equal(result.bridgeMeshes.length,3);assert(result.bridgeMeshes.every(m=>m.castShadow));r.mesh.geometry.dispose();assert.equal(r.mesh.material,original);assert.equal(weather.size,1);
 const reload=road();scene.add(reload.mesh);assert(result.attachReceiver(reload.mesh,upper));result.rollback();assert(oldMesh.visible);assert.equal(scene.children.length,3);assert.equal(weather.size,1);assert.equal(reload.mesh.geometry.getAttribute('aPienzaBridgeShadowSign'),undefined);
});
test('receiver rejection prevents partial bridge or support mutation',()=>{
 const old=support(4400,4800),next=support(4400,4800,[0,1,2]),scene=new THREE.Scene(),oldMesh=make(),r=road(lower);scene.add(oldMesh,r.mesh);const result=mountPienzaCrossing({THREE,scene,candidate,rows,supports:[old],nextSupports:[next],supportMeshes:new Map([[old,oldMesh]]),makeSupport:make,makeBridge:make,receivers:[r]});assert.equal(result.status,'HOLD');assert(oldMesh.visible);assert.equal(scene.children.length,2);
});
