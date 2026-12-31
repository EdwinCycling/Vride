import test from 'node:test';
import assert from 'node:assert/strict';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {collieGait,collieFoot} from '../assets/landscape-objects/herriot/collie-gait.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const suffix=['FL','FR','HL','HR'],paws=o=>suffix.map(k=>o.getObjectByName('ColliePaw_'+k));
test('opt-in gaits: exact stance toe contact, swing lift, root stability, clone/LOD isolation',async()=>{
 const kit=createHerriot();try{
 let near;
 for(const lod of ['near','far']){
  const a=await kit.make('collie',{articulated:true,lod,seed:55}),other=await kit.make('collie',{articulated:true,lod,seed:55}),plain=await kit.make('collie',{lod,seed:55});
  assert.equal(plain.getObjectByName('CollieBody'),undefined);
  a.position.set(1,2,3);
  const proof=[];
  for(const speed of [0,.5,1.8,2.4,3.8,5.5]){
   const g=collieGait(speed);
   for(let j=0;j<100;j++){
    const phase=j/100;a.userData.update(1,j*g.stride/100,'gallop',{speed,phase});a.updateMatrixWorld(true);
    for(let i=0;i<4;i++){const f=collieFoot(g,phase,i),p=paws(a)[i].getWorldPosition(new T.Vector3()),hip=a.getObjectByName('Leg_'+suffix[i]);
      assert.ok(Math.abs(p.y-2-.025-f.y)<.004,`${speed}/${j}/${i}: foot height ${p.y-2}`);
      assert.ok(Math.abs(p.z-3-hip.position.z-f.z)<.004, `foot path ${speed}/${j}/${i}`);
      proof.push(p.toArray().map(x=>+x.toFixed(5)));
    }
   }
  }
  assert.deepEqual(a.position.toArray(),[1,2,3]);assert.equal(other.getObjectByName('CollieBody').position.y,0);
  if(near)assert.deepEqual(proof,near);else near=proof;
  a.userData.update(1,0,'rest');assert.equal(a.getObjectByName('CollieBody').position.y,0);
  let draws=0,tri=0;a.traverse(o=>{if(o.isMesh){draws++;tri+=o.geometry.index.count/3}});
  assert.equal(draws,17);assert.ok(tri<=(lod==='near'?4000:1000),String(tri));
 }
 }finally{await kit.dispose()}
});
test('stance excursion follows travelled distance, not elapsed time',()=>{
 const g=collieGait(4);const a=collieFoot(g,.03,0),b=collieFoot(g,.05,0);
 assert.ok(a.stance&&b.stance);assert.ok(Math.abs(a.z-b.z-g.stride*.02)<1e-8);
});
test('measured local terrain offsets and startle settle, no translation or default mutation',async()=>{
 const kit=createHerriot();try{
  const a=await kit.make('collie',{articulated:true,lod:'near'}),g=collieGait(3.2);
  const local={FL:.021,FR:-.018,HL:.011,HR:-.014};
  for(let j=0;j<100;j++){
   const phase=j/100;a.userData.update(2,j*g.stride/100,'trot',{speed:3.2,phase,footY:local});a.updateMatrixWorld(true);
   for(let i=0;i<4;i++){const f=collieFoot(g,phase,i),p=paws(a)[i].getWorldPosition(new T.Vector3());
    assert.ok(Math.abs(p.y-.025-f.y-local[suffix[i]])<.004);
   }
  }
  a.userData.update(.1,0,'startle',{speed:0,phase:0,lookSide:-1});assert.ok(a.getObjectByName('Head').rotation.y<-.2);
  a.userData.update(.55,0,'settle',{speed:0,phase:0});assert.ok(Math.abs(a.getObjectByName('Head').rotation.y)<.001);
  assert.deepEqual(a.position.toArray(),[0,0,0]);
 }finally{await kit.dispose()}
});
