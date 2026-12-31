import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {buildBridgeMasonryPixels,bridgeMasonryTile} from '../assets/landscape-objects/herriot/bridge-masonry.mjs';
const m=JSON.parse(readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
test('rubble finish deterministic, physical metre tile, separate relief, shared color',()=>{
 const a=buildBridgeMasonryPixels(),b=buildBridgeMasonryPixels();
 assert.equal(bridgeMasonryTile.metres,2.4);assert.equal(a.size,512);
 assert.deepEqual(a.color,b.color);assert.deepEqual(a.relief,b.relief);
 assert.notDeepEqual(a.color,a.relief);
 const levels=new Set();for(let i=0;i<a.relief.length;i+=4)levels.add(a.relief[i]);assert.ok(levels.size>80);
});
test('bridge geometry remains inside exact footprint, unchanged deck clearance, stable variants/materials at both LODs',async()=>{
 const kit=createHerriot();try{
 let shared;for(const id of ['bridgeBeck','bridgeRiver'])for(const lod of ['near','far'])for(let variant=0;variant<4;variant++){
  const a=m.assets.find(a=>a.id.endsWith('.'+id)),o=await kit.make(id,{lod,variant}),copy=await kit.make(id,{lod,variant});
  const box=new T.Box3().setFromObject(o,true),span=a.bridge.span;
  assert.ok(Math.abs(box.min.x+span/2)<.00001&&Math.abs(box.max.x-span/2)<.00001);
  assert.ok(Math.abs(box.min.y-a.min[1])<.00001&&Math.abs(box.max.y-a.max[1])<.00001);
  assert.ok(box.min.z>=a.min[2]-.00001&&box.max.z<=a.max[2]+.00001);
  const rubble=o.getObjectByName('bridge-masonry');assert.ok(rubble);
  if(shared)assert.equal(shared,rubble.material);else shared=rubble.material;
  assert.ok(rubble.material.map&&rubble.material.bumpMap!==rubble.material.map);
  const pos=rubble.geometry.attributes.position,uv=rubble.geometry.attributes.uv;
  // Only parapet geometry above deck; preserve central clearance and height.
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>.00001)assert.ok(Math.abs(pos.getZ(i))>=a.bridge.clearWidth/2-.001);
  const top=o.getObjectByName(lod==='far'?'plain':'grit');
  for(let i=0;i<top.geometry.attributes.position.count;i++){
    const p=top.geometry.attributes.position;if(p.getY(i)>.8)assert.ok(Math.abs(p.getZ(i))>=a.bridge.clearWidth/2-.001);
  }
  let draws=0,tri=0;const hash=new Set();o.traverse(v=>{if(v.isMesh){draws++;tri+=v.geometry.index.count/3;hash.add(createHash('sha256').update(Buffer.from(v.geometry.attributes.position.array.buffer)).digest('hex'));}});
  assert.equal(draws,a.cost[lod].draws);assert.equal(tri,a.cost[lod].triangles);
  copy.traverse(v=>{if(v.isMesh)assert.ok(hash.has(createHash('sha256').update(Buffer.from(v.geometry.attributes.position.array.buffer)).digest('hex')));});
 }
 }finally{await kit.dispose()}
});
