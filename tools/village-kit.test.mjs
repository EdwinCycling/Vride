import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createVillageKit,sites,planVillage} from '../assets/landscape-objects/village-kit.mjs';
import {createCafeFurnitureLibrary} from '../assets/landscape-cafe-furniture.mjs';
test('all designs fit their reservations, reuse buffers and stay grounded',()=>{
 const kit=createVillageKit(T);
 for(const [kind,s] of Object.entries(sites))for(let v=0;v<4;v++){
   const mesh=kit.make(kind,v);
   assert.equal(mesh.geometry,kit.make(kind,v).geometry);
   assert.ok(mesh.geometry.attributes.position.count/3<10500);
   for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
   for(const seconds of [0,.5,1.3]){
     mesh.userData.update?.(seconds);
     const box=new T.Box3().setFromObject(mesh);
     for(const p of [box.min,box.max]){
       assert.ok(Math.abs(p.x)<=s.width/2&&Math.abs(p.z)<=s.depth/2&&p.y<=s.height,kind+v+JSON.stringify(p));
     }
     assert.ok(Math.abs(box.min.y)<.001);
   }
 }
 kit.dispose();
});
const site={station:0,kind:'bench',side:1,place:'view',width:3,depth:3,height:3,clear:true,grounded:true,visible:true,relief:0};
test('stable across input order with irregular gaps, no consecutive duplicate design',()=>{
 const candidates=Array.from({length:200},(_,i)=>({...site,station:i*10}));
 const plan=planVillage('A',candidates);
 assert.deepEqual(plan,planVillage('A',candidates.reverse()));
 assert.ok(plan.length>10);
 const gaps=new Set();
 for(let i=1;i<plan.length;i++){
   const gap=plan[i].station-plan[i-1].station;
   assert.ok(gap>=85);gaps.add(gap);
   assert.notEqual(plan[i-1].variant,plan[i].variant);
 }
 assert.ok(gaps.size>=3);
});
test('unknown or unsuitable sites skipped, shade needs an approved table',()=>{
 for(const bad of [{side:0},{visible:false},{grounded:undefined},{relief:.1},{place:'motorway'},{height:.9},{width:1},{clear:false},{depth:NaN},{kind:'shade',place:'terrace'}])
   assert.deepEqual(planVillage('A',[{...site,...bad}]),[]);
 assert.equal(planVillage('A',[{...site,kind:'shade',place:'terrace',table:true}]).length,1);
});
test('terrace keeps instancing and reproducible colour, cups and chair angles',()=>{
 const lib=createCafeFurnitureLibrary(T),a=new T.Group(),b=new T.Group();
 const seats=Array.from({length:12},(_,i)=>[i*3,0,9,0]);
 lib.add(a,seats);lib.add(b,seats);
 assert.ok(a.children.length<=9&&a.children.length>=8);
 for(const [i,m] of a.children.entries()){
   assert.ok(m.isInstancedMesh);
   assert.deepEqual(m.instanceMatrix.array,b.children[i].instanceMatrix.array);
   assert.deepEqual(m.instanceColor?.array,b.children[i].instanceColor?.array);
 }
 assert.ok(new Set(a.children[0].instanceColor.array).size>3);
});
