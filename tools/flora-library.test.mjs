import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {floraLibrary,treeNames,treeSpecies,shrubNames,grassNames} from '../assets/flora-library.mjs';
import {createNearTreeLayer,TREE_NEAR_TRIANGLE_BUDGET} from '../assets/near-tree-lod.mjs';
import {densitySlots,applySceneryDensity} from '../assets/scenery-density.mjs';
import {graphicsProfile} from '../assets/graphics-settings.js';
const pack=readFileSync(new URL('../assets/flora-trees.bin',import.meta.url));
const build=floraLibrary(T,Uint8Array.from(pack).buffer);
test('all 16 tree silhouettes are distinct, grounded and bounded',()=>{
 const sizes=new Set();
 assert.deepEqual([treeNames.length,shrubNames.length,grassNames.length],[16,9,5]);
 for(let i=0;i<16;i++){
   const m=build(i);
   sizes.add(m.width+'/'+m.height);
   assert.ok(m.triangles<9000&&m.height>5&&m.width>1);
   assert.ok(Math.abs(m.trunk.boundingBox.min.y)<.06);
   assert.equal(treeSpecies('broadleaf',2,'','',treeNames[i]),i);
 }
 assert.equal(sizes.size,16);
});
test('paired crowns and trunks shrink together and return without moving',()=>{
 for(const size of [0,1,2,18,137,3600]){
   const slots=densitySlots(size);
   assert.equal(new Set(slots).size,size);
   assert.ok(slots.every(i=>i<size));
 }
 const scene=new T.Scene(),layer=createNearTreeLayer(T,scene,{treePack:build,detail:100});
 const targets=[0,1].map(()=>({mesh:new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),16),maxCount:16,kind:'tree'}));
 const [a,b]=targets.map(t=>t.mesh);
 for(let i=0;i<16;i++){
   const matrix=new T.Matrix4().makeTranslation(i,0,0);
   a.setMatrixAt(i,matrix);b.setMatrixAt(i,matrix);
   layer.addEntry({mesh:a,trunk:b,index:i,worldPosition:[i,0,0],width:6,height:10,rotation:new T.Quaternion(),type:treeNames[i],sourceKind:i===5?'exact-cypress':i<6?'exact-pine':'exact-broadleaf'});
 }
 const original=a.instanceMatrix.array.slice();
 for(const n of [100,30,55,80,100,30]){
   applySceneryDensity(targets,graphicsProfile(n));
   layer.setDetail(n);layer.update(0,0,{force:true});
   assert.equal(a.count,b.count);
   if(n===100){assert.equal(layer.stats().species.length,16);assert.ok(layer.stats().triangles<=TREE_NEAR_TRIANGLE_BUDGET);}
   if(n===30){assert.equal(a.count,7);assert.deepEqual(a.instanceMatrix.array,original);assert.deepEqual(b.instanceMatrix.array,original);}
 }
 layer.dispose();
});
