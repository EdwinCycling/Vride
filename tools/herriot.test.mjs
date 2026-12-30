import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHerriot,ids,prefix,category} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {planHerriot,manifestURL,detailAt} from '../assets/landscape-objects/herriot/placement.mjs';
const m=JSON.parse(readFileSync(manifestURL)),all=new Map(m.assets.map(a=>[a.id,a]));
const get=id=>all.get(prefix+id);
test('catalog covers all factories, no duplicate IDs, all dependencies present',()=>{
 assert.equal(m.assets.length,111);assert.equal(ids.length,all.size);
 for(const id of ids){
   const a=get(id);
   assert.equal(a.category,category(id));assert.equal(a.region,'yorkshire-dales');assert.equal(a.year,1940);
   assert.ok(a.habitat.length&&a.source&&a.license&&a.pivot&&a.forward&&a.variants.length);
   for(const p of [a.file,'assets/landscape-objects/herriot/'+a.module,...a.dependencies]){
     const f=new URL('../'+p,import.meta.url);
     assert.equal(statSync(f).size,m.files[p]);
     if(p.endsWith('.glb'))assert.equal(readFileSync(f).readUInt32LE(8),m.files[p]);
   }
   for(const x of a.connections)if(x.id)assert.ok(all.has(x.id));
   assert.ok(a.size.every(n=>n>0&&Number.isFinite(n))&&a.footprint.length===4&&a.maxSlopePct>=0);
   assert.ok(a.cost.near.triangles>=a.cost.far.triangles&&a.cost.far.draws>0&&a.cost.near.materials>0,id);
   assert.equal(detailAt(a,1),'near');assert.equal(detailAt(a,a.lod.near+1),'far');assert.equal(detailAt(a,a.lod.hide+1),null);
 }
});
test('metric proportions, portals and animal movement clearance',()=>{
 assert.ok(get('seven').size[2]>3&&get('seven').size[2]<3.7);
 assert.ok(get('roadster').size[1]<1.25&&get('roadster').size[2]>1.7);
 assert.ok(get('vet').size[1]>1.55&&get('vet').size[1]<1.98);
 assert.ok(get('lamb').size[1]<get('sheep').size[1]);
 assert.ok(get('flock').size[0]>=9.9);
 for(const id of ['bridgeBeck','bridgeRiver']){
   const a=get(id),[l,r]=a.connections;
   assert.equal(r.at[0]-l.at[0],a.bridge.span);assert.equal(l.at[1],0);
 }
});
test('every far model builds offline, with finite data, inside catalog limits',async()=>{
 const kit=createHerriot();
 for(const id of ids){
   const obj=await kit.make(prefix+id,{lod:'far',variant:2});
   obj.userData.update(2,0,'rest');
   const b=new T.Box3().setFromObject(obj,true),a=get(id);
   for(const [j,x] of b.min.toArray().entries())assert.ok(x>=a.min[j]-.04,id);
   for(const [j,x] of b.max.toArray().entries())assert.ok(x<=a.max[j]+.04,id);
   obj.traverse(o=>{if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))});
 }
 await kit.dispose();await assert.rejects(kit.make('cottage'));
});
test('stable geometry, independent wheels, follow only measured paths',async()=>{
 const kit=createHerriot(),a=await kit.make('seven'),b=await kit.make('seven');
 const w=a.children.find(o=>o.name.startsWith('wheel:')),v=b.getObjectByName(w.name);
 assert.equal(w.children[0].geometry,v.children[0].geometry);
 const p={x:1,y:2,z:3,yaw:.3,roll:0,pitch:.1};
 assert.equal(kit.follow(a,()=>p,1,1),false);
 assert.ok(kit.follow(a,()=>({...p,reserved:true}),1,1));
 assert.ok(Math.abs(v.rotation.x)<1e-8);assert.ok(w.rotation.x>0);
 const flock=await kit.make('flock',{lod:'far'});
 flock.userData.update(4,0,'graze');
 const dog=flock.getObjectByName(prefix+'collie');
 assert.ok(Math.abs(dog.position.length()-4.1)<.01);
 await kit.dispose();
});
test('sloped wall follows both ends, rejects cliffs, corners and missing points',async()=>{
 const kit=createHerriot();
 const obj=kit.wall([[0,0,0],[4,.8,0],[8,1.3,1]],{seed:4});
 const b=new T.Box3().setFromObject(obj,true);
 assert.ok(Math.abs(b.min.y)<.02&&b.max.y>2.1);
 obj.userData.release();
 for(const bad of [[],[[0,0,0],[1,1,0]],[[0,0,0],[2,0,0],[0,0,0]]])assert.throws(()=>kit.wall(bad));
 await kit.dispose();
});
const site={segment:'dale',anchor:'post',station:47,id:prefix+'cottage',region:m.region,year:1940,habitat:'village',slope:1,
 x:10,y:2,z:30,yaw:1.2,roadWidth:4,width:30,depth:30,headroom:15,grounded:true,sightClear:true,doorsClear:true,
 junctionClear:true,waterChecked:true,roadClear:true,accessClear:true};
const plan=(points,reserve=()=>true)=>planHerriot(m,points,{reserve});
test('physical identity persists under reversal, repeats and compound routes',()=>{
 const next={...site,anchor:'second',x:19,station:56,facadeIndex:1},first={...site,facadeIndex:0};
 const forward=plan([first,next]);
 assert.equal(forward.accepted.length,2);
 assert.notEqual(forward.accepted[0].variant,forward.accepted[1].variant);
 assert.deepEqual(plan([next,{...first,reverse:true,lap:2},first]).accepted,forward.accepted);
 assert.deepEqual(plan([next]).accepted[0],forward.accepted[1]);
 assert.equal(plan([site],()=>false).skipped[0].reason,'occupied');
});
test('reject context mismatch, unseen ground, right-hand traffic and one-bank bridges',()=>{
 for(const bad of [{year:2026},{habitat:'moor'},{grounded:false},{slope:8},{width:1},{junctionClear:false},{sightClear:false},{doorsClear:false},{headroom:NaN},{id:prefix+'seven',moving:true,leftHand:false,sweptClear:true}]){
   assert.equal(plan([{...site,...bad}]).accepted.length,0);
 }
 const bridge={...site,id:prefix+'bridgeBeck',habitat:'stream',waterMatch:true,roadWidth:2.5};
 assert.equal(plan([bridge]).accepted.length,0);
 assert.equal(plan([{...bridge,banks:true}]).accepted.length,1);
 assert.equal(plan([{...bridge,banks:true,roadWidth:4}]).accepted.length,0);
 assert.throws(()=>planHerriot(m,[site]));
});
