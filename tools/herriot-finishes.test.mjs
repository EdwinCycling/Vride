import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const catalog=JSON.parse(readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
test('Dales facades and foliage fit reserved space and measured budgets',async()=>{
 const kit=createHerriot();
 try{
   for(const a of catalog.assets.filter(a=>['building','part'].includes(a.category)||a.module==='flora.mjs')){
     for(const lod of ['near','far'])for(const variant of a.variants){
       const o=await kit.make(a.id,{lod,variant});
       const box=new T.Box3().setFromObject(o,true),size=box.getSize(new T.Vector3());
       const key=[a.id,lod,variant].join(' ');
       assert.ok(size.x<=a.clearance[0]&&size.z<=a.clearance[1]&&size.y<=a.clearance[2],key);
       let draws=0,triangles=0;
       o.traverse(m=>{
         if(!m.isMesh)return;
         draws++;
         triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
         for(const name of Object.keys(m.geometry.attributes))assert.ok(m.geometry.attributes[name].array.every(Number.isFinite),key);
       });
       assert.ok(draws<=a.cost[lod].draws&&triangles<=a.cost[lod].triangles,key);
     }
   }
 }finally{await kit.dispose()}
});

