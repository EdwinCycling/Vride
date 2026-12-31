import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {residentGait,residentFoot} from '../assets/landscape-objects/herriot/resident-gait.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const m=JSON.parse(readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const keys=['L','R'],roles=m.assets.filter(a=>a.category==='resident');
test('optional 1940 gait uses shared wardrobe and exact local foot contact at both LODs, preserves static assets',async()=>{
 const kit=createHerriot();try{
 for(const asset of roles)for(let variant=0;variant<4;variant++){
  const id=asset.id.split('.').at(-1),skirt=id==='farmwife'||id==='resident';let near;
  for(const lod of ['near','far']){
   const a=await kit.make(id,{lod,variant,articulated:true,seed:1}),stat=await kit.make(id,{lod,variant,seed:1});
   assert.equal(stat.getObjectByName('ResidentGaitBody'),undefined);
   // Rest must remain physically within the same manifest enclosure.
   const bounds=new T.Box3().setFromObject(a,true);for(const [i,v] of bounds.min.toArray().entries())assert.ok(v>=asset.min[i]-.006,asset.id+' min '+i+' '+v);for(const [i,v] of bounds.max.toArray().entries())assert.ok(v<=asset.max[i]+.006,asset.id+' max '+i+' '+v);
   a.position.set(1,2,3);
   const sequence=[],offsets={L:.018,R:-.012};
   for(const speed of [0,.45,skirt?.7:1.2,skirt?.6:1.8]){const g=residentGait(speed,skirt);
    for(let j=0;j<50;j++){const phase=j/50;a.userData.update(1,j*g.stride/50,'walk',{speed,phase,footY:offsets});a.updateMatrixWorld(true);
     for(let i=0;i<2;i++){const f=residentFoot(g,phase,i),p=a.getObjectByName('ResidentAnkle_'+keys[i]).getWorldPosition(new T.Vector3());
      assert.ok(Math.abs(p.y-2-.068-f.y-offsets[keys[i]])<.004,`${asset.id}/${speed}/${phase} y ${p.y}`);
      assert.ok(Math.abs(p.z-3-f.z)<.004,`${asset.id}/${speed}/${phase} z ${p.z}`);
      sequence.push(p.toArray().map(x=>+x.toFixed(5)));
     }
    }
   }
   assert.deepEqual(a.position.toArray(),[1,2,3]);if(near)assert.deepEqual(sequence,near);else near=sequence;
   a.userData.update(0,0,'rest');assert.ok(Math.abs(a.getObjectByName('ResidentGaitBody').position.y)<1e-6);
   let draws=0,tri=0;a.traverse(o=>{if(o.isMesh){draws++;tri+=o.geometry.index.count/3}});
   assert.ok(draws<=13&&tri<=(lod==='near'?5000:1100),asset.id+'/'+lod+' '+draws+'/'+tri);
  }
 }
 }finally{await kit.dispose()}
});
test('upper and lower legs are not gliding; stance cancels straight translation',()=>{
 const g=residentGait(1.2),a=residentFoot(g,.11,0),b=residentFoot(g,.13,0);
 assert.ok(a.stance&&b.stance);assert.ok(Math.abs(a.z-b.z-g.stride*.02)<1e-10);
});
test('source visitor variant 1 at 1.25m/s in Darrowby 4.031m side lane, bounded moving envelope',async()=>{
 const kit=createHerriot();try{
   const a=await kit.make('visitor',{variant:1,articulated:true,lod:'near'}),g=residentGait(1.25);
   let maxX=0,maxZ=0,phase=0,prev=0;
   // Constant pace source proof; small local crossfall residual conservative.
   for(let j=0;j<=202;j++){
     const d=4.0312177883319675*j/202;phase+=(d-prev)/g.stride;prev=d;
     const footY={L:.003,R:-.003};a.userData.update(d/1.25,d,'walk',{speed:1.25,phase,footY});a.updateMatrixWorld(true);
     const box=new T.Box3().setFromObject(a,true);maxX=Math.max(maxX,Math.abs(box.min.x),Math.abs(box.max.x));maxZ=Math.max(maxZ,Math.abs(box.min.z),Math.abs(box.max.z));
     for(let i=0;i<2;i++){const f=residentFoot(g,phase,i),p=a.getObjectByName('ResidentAnkle_'+keys[i]).getWorldPosition(new T.Vector3());assert.ok(Math.abs(p.y-.068-f.y-footY[keys[i]])<.004);}
   }
   assert.ok(maxX<.65&&maxZ<.65,`source conservative 1.3m envelope exceeded: ${maxX}/${maxZ}`);
   a.userData.update(4,4.0312177883319675,'settle',{speed:0,phase});assert.ok(Math.abs(a.getObjectByName('ResidentGaitBody').position.y)<1e-6);
   assert.deepEqual(a.position.toArray(),[0,0,0]);
 }finally{await kit.dispose()}
});
