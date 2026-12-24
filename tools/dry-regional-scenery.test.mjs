import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planDryRegionalScenery,dryRockBudget,mountDryRegionalRocks} from '../assets/dry-regional-scenery.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
const samples=[];for(const [id,kind,z] of [['sahara-dunes','sand',0],['windy-canyon','wind',300],['unrelated','coast',850]])for(let m=0;m<=10000;m+=5)samples.push({segmentId:id,kind,x:m,z,y:0,tx:1,tz:0,segmentProgressMeters:m});
const index=makeRoadIndex(samples);
const ground=(x,z)=>Math.sin(x*.021)*.08+Math.sin(z*.023)*.04;
const water=(x,z)=>((x>1700&&x<2200)&&z<80);
const occupied=[{x:1260,z:13,radius:5},{x:6500,z:315,radius:4}];
const args={samples,nearest:index.nearest,ground,isWater:water,occupied};
test('dry route scenery is deterministic, varied, bounded, and remains off road with grounded footprints',()=>{
 const p=planDryRegionalScenery(args);assert.deepEqual(p,planDryRegionalScenery(args));
 assert.ok(p.plants.length>200&&p.plants.length<1200);assert.ok(p.rocks.length>80&&p.rocks.length<300);
 assert.deepEqual(new Set(p.plants.map(x=>x.edge)),new Set(['sahara-dunes','windy-canyon']));
 assert.deepEqual(new Set(p.rocks.map(x=>x.variant)),new Set([0,1,2]));
 assert.ok(p.plants.filter(x=>x.biome==='sand').every(x=>x.type==='marram'));
 assert.ok(p.plants.filter(x=>x.biome==='canyon').some(x=>x.type==='grass'));
 for(const a of [...p.plants,...p.rocks]){
  assert.ok(index.nearest(a.x,a.z,38).d>=6.2+a.radius);
  assert.ok(!water(a.x,a.z));assert.ok(a.y<=ground(a.x,a.z));
  assert.ok(occupied.every(o=>Math.hypot(a.x-o.x,a.z-o.z)>=o.radius+a.radius+1));
 }
 assert.equal(dryRockBudget(100).rank,1);assert.ok(dryRockBudget(15).range<dryRockBudget(100).range);
});
test('stones mount via three shared geometry variants and nearby batches only, detail is bounded',()=>{
 const p=planDryRegionalScenery(args);const scene=new THREE.Scene();const layer=mountDryRegionalRocks(THREE,scene,new THREE.Texture(),p.rocks);
 layer.setDetail(100);layer.update(1200,0);const high=layer.stats();assert.ok(high.visible>0&&high.visible<high.rocks);assert.ok(high.visibleBatches<30);
 layer.setDetail(10);layer.update(1200,0);const low=layer.stats();assert.ok(low.visible<=high.visible);
 const meshes=scene.children[0].children;assert.ok(new Set(meshes.map(m=>m.geometry.uuid)).size<=3);assert.ok(new Set(meshes.map(m=>m.material.uuid)).size===1);
 for(const m of meshes){assert.ok(m.geometry.attributes.position.count<600);assert.ok(m.geometry.boundingBox);assert.ok(Math.abs(m.geometry.boundingBox.min.y)<1e-4);}
});

test('desert wildlife uses the existing bird and hare models, never sheep; wind still varies',async()=>{
 const {planRoadsideLife}=await import('../assets/ride-roadside-life.js');
 const desert=Array.from({length:400},(_,i)=>planRoadsideLife('dry-species',i,'desert')).filter(x=>x?.kind==='wildlife');
 assert.ok(desert.length>20);assert.deepEqual(new Set(desert.map(x=>x.species)),new Set(['bird','hare']));
 assert.equal(planRoadsideLife('different-seed',1,'desert').species,'bird');
 const canyon=Array.from({length:80},(_,i)=>planRoadsideLife('canyon-species',i,'canyon')).filter(x=>x?.kind==='wildlife');assert.ok(new Set(canyon.map(x=>x.species)).size>=2);
});
test('one existing wind shelter only fits on flat dry ground outside the route',async()=>{
 const {planRouteSetPieces}=await import('../assets/ride-regional-sets.js');
 const a={samples:[1200,1230,1250,1300].map((m,i)=>({segmentId:'windy-canyon',segmentProgressMeters:m,x:i*20,z:0,y:0,tx:1,tz:0})),ground:()=>0,near:(x,z)=>({d:Math.abs(z)}),shore:()=>999,isWater:()=>false};
 const sites=planRouteSetPieces(a),s=sites.find(p=>p.kind==='wind-shelter');assert.equal(sites.filter(p=>p.kind==='wind-shelter').length,1);assert.equal(s.asset,'schuilhuis');assert.ok(Math.abs(s.z)>=18&&s.y===.03);
 assert.ok(!planRouteSetPieces({...a,isWater:()=>true}).some(p=>p.kind==='wind-shelter'));
 assert.ok(!planRouteSetPieces({...a,ground:(x,z)=>z}).some(p=>p.kind==='wind-shelter'));
});

test('original date palm has feather fronds with a compact lower-detail mesh and two shared draws',async()=>{
 const {makeDatePalmGeometry,createDatePalmKit}=await import('../assets/dry-date-palm.js');
 const hi=makeDatePalmGeometry(THREE,0,true),lo=makeDatePalmGeometry(THREE,0,false);
 for(const a of [hi,lo]){assert.ok(a.trunk.attributes.position.array.every(Number.isFinite));assert.ok(a.fronds.attributes.position.array.every(Number.isFinite));assert.ok(a.fronds.attributes.color.count===a.fronds.attributes.position.count);a.trunk.computeBoundingBox();a.fronds.computeBoundingBox();assert.ok(Math.abs(a.trunk.boundingBox.min.y)<.05);assert.ok(a.fronds.boundingBox.min.y>3);assert.ok(a.fronds.boundingBox.max.y>5);}
 assert.ok(lo.fronds.attributes.position.count<hi.fronds.attributes.position.count*.55);
 const kit=createDatePalmKit(THREE,20),a=kit.mount(1),b=kit.mount(3);assert.equal(a.children.length,2);assert.equal(a.children[0].geometry,b.children[0].geometry);const before=a.children[1].geometry.attributes.position.count;kit.setDetail(100);assert.ok(a.children[1].geometry.attributes.position.count>before*1.6);assert.equal(a.children[1].geometry,b.children[1].geometry);
});
test('wind hut materials are weathered on mounted clones without modifying the source',async()=>{
 const {weatherWindShelterMaterials}=await import('../assets/ride-regional-sets.js');const wood=new THREE.MeshStandardMaterial({color:new THREE.Color(.53,.26,.09),roughness:.56});wood.name='Lariks 3';const roof=new THREE.MeshStandardMaterial({color:new THREE.Color(.006,.078,.058),roughness:.47});roof.name='Grachtgroen';const g=new THREE.Group(),a=new THREE.Mesh(new THREE.BoxGeometry(),wood),b=new THREE.Mesh(new THREE.BoxGeometry(),wood),c=new THREE.Mesh(new THREE.BoxGeometry(),roof);g.add(a,b,c);const initial=wood.color.clone();weatherWindShelterMaterials(THREE,g);assert.ok(wood.color.equals(initial));assert.notEqual(a.material,wood);assert.equal(a.material,b.material);assert.ok(a.material.roughness>.9&&a.material.color.r<initial.r);assert.ok(c.material.color.g<roof.color.g);
});
