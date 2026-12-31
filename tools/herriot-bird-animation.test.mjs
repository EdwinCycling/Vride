import test from 'node:test';
import assert from 'node:assert/strict';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const pose=o=>['BirdWingR','BirdWingL','BirdWristR','BirdWristL','BirdLegs'].map(n=>o.getObjectByName(n).rotation.toArray());
const bounds=o=>new T.Box3().setFromObject(o,true).getSize(new T.Vector3());
for(const id of ['curlew','lapwing','skylark','grouse'])test(id+': folded, release, travel and recovery poses share local coordinates at both LODs',async()=>{
 const kit=createHerriot();try{
 let matching;
 for(const lod of ['near','far']){
  const opts={lod,seed:'dales',variant:2},a=await kit.make(id,{...opts,articulated:true}),copy=await kit.make(id,{...opts,articulated:true}),plain=await kit.make(id,opts);
  assert.equal(plain.getObjectByName('BirdWingL'),undefined);
  const closed=pose(a),perch=bounds(a);
  a.userData.update(0,0,'takeoff');assert.deepEqual(pose(a),closed);
  a.userData.update(.46,0,'takeoff');assert.notDeepEqual(pose(a),closed);assert.deepEqual(pose(copy),closed);
  a.userData.update(.7,0,'takeoff');const released=pose(a);
  a.userData.update(.7,0,'flight');assert.deepEqual(pose(a),released);
  if(matching)assert.deepEqual(released,matching);else matching=released;
  assert.equal(released[0][2],-released[1][2]);assert.equal(released[2][2],-released[3][2]);
  assert.ok(released[4][0]>.9);
  a.userData.update(.72,0,'flight');assert.notDeepEqual(pose(a),released);
  a.userData.update(2,0,'glide');assert.ok(bounds(a).x>2*perch.x);
  assert.deepEqual(a.position.toArray(),[0,0,0]);a.userData.update(4,0,'perch');assert.deepEqual(pose(a),closed);
  let draws=0,tri=0;a.traverse(o=>{if(o.isMesh){draws++;tri+=o.geometry.index.count/3}});
  assert.equal(draws,7);assert.ok(tri<=(lod==='near'?2700:340),String(tri));
 }
 }finally{await kit.dispose()}
});
