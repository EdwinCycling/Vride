import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
test('central cottage and terrace roofs vary by metres while original largest variant and manifest budgets remain intact',async()=>{
 const kit=createHerriot();try{for(const name of ['cottage','terrace','corner']){const a=manifest.assets.find(a=>a.id.endsWith('.'+name));let previous;
  for(const lod of ['near','far']){const heights=[],cost={triangles:0,materials:0,draws:0};for(let variant=0;variant<4;variant++){
   const model=await kit.make(a.id,{seed:'frontage-audit',variant,lod}),b=new T.Box3().setFromObject(model,true),size=b.getSize(new T.Vector3());heights.push(size.y);assert.equal(model.name,a.id);assert.ok(Math.abs(b.min.y+.03)<.005,name+' foundation');assert.ok(size.x<=a.clearance[0]&&size.z<=a.clearance[1]&&size.y<=a.clearance[2],name+' envelope');let triangles=0,draws=0,mats=new Set();model.traverse(v=>{if(v.isMesh){triangles+=(v.geometry.index?.count??v.geometry.attributes.position.count)/3;draws++;mats.add(v.material)}});cost.triangles=Math.max(cost.triangles,triangles);cost.draws=Math.max(cost.draws,draws);cost.materials=Math.max(cost.materials,mats.size);
  }assert.deepEqual(cost,a.cost[lod],name+' unchanged verified max manifest budget');assert.ok(Math.abs(heights[3]-a.size[1])<.006,name+' default max height');if(name==='cottage')assert.ok(heights[3]-heights[0]>2.0);if(name==='terrace')assert.ok(heights[3]-heights[0]>1.4);if(previous)heights.forEach((v,i)=>assert.ok(Math.abs(v-previous[i])<.01,'near/far roof silhouette'));previous=heights;}
 }}finally{await kit.dispose();}
});
