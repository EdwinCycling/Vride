import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {mergeGeometries} from '../assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import {mountCoastFurniture} from '../assets/simulated-coast-furniture.mjs';
test('same bench source transforms, one shared instance batch, compact shell inside reserved envelope',()=>{
 const scene=new T.Scene(),items=[{id:'p1',type:'bench',x:10,y:2,z:5,yaw:.7,tint:.86},{id:'p2',type:'bench',x:11,y:2.1,z:9,yaw:-.75,tint:1.04}],batches=[];
 const m=mountCoastFurniture(T,mergeGeometries,scene,{items,stats:{}},{registerDensity:(mesh,k)=>batches.push(mesh)});
 try{
   assert.equal(batches.length,1);const mesh=batches[0],g=mesh.geometry;assert.equal(mesh.name,'BGT anchored bench');assert.equal(mesh.count,2);g.computeBoundingBox();
   const b=g.boundingBox;assert.ok(b.min.x>=-.93&&b.max.x<=.93&&b.min.z>=-.35&&b.max.z<=.35&&Math.abs(b.min.y)<1e-6&&b.max.y<=.85);
   assert.equal(g.attributes.position.count/3,488);assert.ok(g.attributes.normal.array.every(Number.isFinite));
   scene.updateMatrixWorld(true);const matrix=new T.Matrix4(),local=new T.Vector3(),world=new T.Vector3();
   let seen=[];for(let i=0;i<2;i++){mesh.getMatrixAt(i,matrix);local.setFromMatrixPosition(matrix);world.copy(local).applyMatrix4(mesh.matrixWorld);seen.push(world.toArray());}
   assert.ok(items.every(p=>seen.some(s=>Math.hypot(s[0]-p.x,s[1]-p.y,s[2]-p.z)<1e-5)));
   m.update(10,5);assert.ok(m.group.children[0].visible);m.update(1500,1500);assert.ok(!m.group.children[0].visible);
 }finally{scene.traverse(x=>{x.geometry?.dispose();x.material?.dispose();});scene.remove(m.group);}
});
