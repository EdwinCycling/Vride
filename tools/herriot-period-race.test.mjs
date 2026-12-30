import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {createHerriotPeriodRaceKit,periodRaceIds,periodRaceManifestURL,periodDistanceMarkers,periodDistanceText,periodRaceAssetAllowed} from '../assets/landscape-objects/herriot/period-race.mjs';
const manifest=JSON.parse(readFileSync(periodRaceManifestURL)),assets=new Map(manifest.assets.map(a=>[a.id.split('.').at(-1),a]));
const base=JSON.parse(readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url)));
const baseContext={year:1940,region:'yorkshire-dales',eventApproved:true,eventType:'individual-time-trial',offRoad:true};
const closed={...baseContext,eventType:'closed-club-course',closedCourse:true,privatePremises:true};
const ctx=closed;
const metrics=o=>{const out={triangles:0,materials:0,draws:0},mats=new Set();o.traverse(v=>{if(v.isMesh){out.triangles+=(v.geometry.index?.count??v.geometry.attributes.position.count)/3;out.draws++;mats.add(v.material)}});out.materials=mats.size;return out;};
function meshSignature(o){const hash=createHash('sha256');o.traverse(v=>{hash.update(v.name);hash.update(JSON.stringify([v.position.toArray(),v.rotation.toArray(),v.scale.toArray()]));if(v.isMesh){for(const k of ['position','color','uv','normal'])if(v.geometry.attributes[k])hash.update(Buffer.from(v.geometry.attributes[k].array.buffer));if(v.geometry.index)hash.update(Buffer.from(v.geometry.index.array.buffer));}});return hash.digest('hex');}
const bounds=o=>{o.updateMatrixWorld(true);return new T.Box3().setFromObject(o,true);};
function fits(o,a){const b=bounds(o);for(let i=0;i<3;i++){assert.ok(b.min.getComponent(i)>=a.min[i]-1e-6,`${a.id}: min ${i}, ${b.min.toArray()}`);assert.ok(b.max.getComponent(i)<=a.max[i]+1e-6,`${a.id}: max ${i}, ${b.max.toArray()}`);}assert.ok(Math.abs(b.min.y)<.005,`${a.id}: feet`);return b;}

test('manifest stable IDs extend, not replace, 111 historical assets',()=>{
 assert.deepEqual(manifest.assets.map(a=>a.id),periodRaceIds);assert.equal(new Set(periodRaceIds).size,9);assert.equal(base.assets.length,111);assert.ok(!base.assets.some(a=>periodRaceIds.includes(a.id)));
 for(const a of manifest.assets){assert.equal(a.year,1940);assert.equal(a.region,'yorkshire-dales');assert.equal(a.forward,'+Z');assert.ok(a.event.required.includes('eventApproved'));assert.equal(a.footprint.length,4);assert.ok(a.lod.near<a.lod.hide);assert.equal(a.size.length,3);assert.ok(a.clearance.every(Number.isFinite));}
 assert.deepEqual(assets.get('raceSpectator').roleByVariant,['visitor','resident','farmer','farmwife']);assert.ok(assets.get('raceSpectator').dependencies.every(id=>base.assets.some(x=>x.id===id)));
});
test('no default race dressing on 1940 public road, no open-road banner or mile markers',async()=>{
 const race=createHerriotPeriodRaceKit();try{
  for(const id of periodRaceIds){assert.equal(periodRaceAssetAllowed(id),false);assert.equal(periodRaceAssetAllowed(id,{...closed,eventApproved:false}),false);assert.equal(periodRaceAssetAllowed(id,{...closed,year:2026}),false);assert.equal(periodRaceAssetAllowed(id,{...closed,region:'france'}),false);assert.equal(periodRaceAssetAllowed(id,{...closed,closedCourse:false}),false);assert.equal(periodRaceAssetAllowed(id,null),false);assert.equal(periodRaceAssetAllowed(id,ctx),true);await assert.rejects(race.make(id),/Historical event context/);}
  for(const id of ['raceStartBoard','raceFinishBoard','raceRopeBarrier','raceSpectator'])assert.equal(periodRaceAssetAllowed(id,baseContext),true);
  for(const id of ['raceMileBoard','raceTimberBarrier','raceBunting','raceFinishCloth','raceClubNotice'])assert.equal(periodRaceAssetAllowed(id,baseContext),false);
  assert.equal(periodRaceAssetAllowed('raceClubNotice',{...baseContext,privatePremises:true}),true);
  for(const id of periodRaceIds.filter(n=>!n.endsWith('raceFinishCloth')))assert.equal(periodRaceAssetAllowed(id,{...closed,offRoad:false}),false);
  assert.equal(periodRaceAssetAllowed(null,ctx),false);assert.equal(periodRaceAssetAllowed('raceInflatable',ctx),false);
  await assert.rejects(race.make('raceSpectator',{context:baseContext}),/Existing Herriot kit required/);
 }finally{race.dispose();}
});
test('imperial text is a true measured station, never relabelled rounded km',async()=>{
 assert.equal(periodDistanceText(1609.344),'1 MILE');assert.equal(periodDistanceText(3218.688),'2 MILES');assert.equal(periodDistanceText(804.672),'½ MILE');assert.equal(periodDistanceText(402.336),'¼ MILE');assert.equal(periodDistanceText(201.168),'220 YDS');assert.equal(periodDistanceText(91.44),'100 YDS');
 for(const m of [100,500,1000,2000,3000,5000,null,0,Infinity,NaN])assert.equal(periodDistanceText(m),null);
 for(const item of periodDistanceMarkers())assert.equal(periodDistanceText(item.metres),item.text);
 const race=createHerriotPeriodRaceKit();try{await assert.rejects(race.make('raceMileBoard',{context:ctx,distanceMetres:1000}),/exact supported/);const a=await race.make('raceMileBoard',{context:ctx,distanceMetres:1609.344});assert.equal(a.userData.label,'1 MILE');const b=await race.make('raceMileBoard',{context:ctx,distanceMetres:804.672,lod:'far'});assert.equal(b.userData.label,'½ MILE');}finally{race.dispose();}
});
test('all static variants in both LODs are deterministic, bounded, and within measured cost',async()=>{
 const race=createHerriotPeriodRaceKit();try{for(const [id,a] of assets){if(id==='raceSpectator')continue;for(let variant=0;variant<4;variant++)for(const lod of ['near','far']){
   const opts={variant,lod,seed:'repeat',context:ctx,distanceMetres:1609.344},o=await race.make(id,opts),other=await race.make(id,opts);fits(o,a);const actual=metrics(o);
   for(const k of Object.keys(actual))assert.ok(actual[k]<=a.cost[lod][k],`${id}/${lod} ${k}`);
   assert.equal(meshSignature(o),meshSignature(other));assert.notEqual(o,other);
   const firstMesh=o.children.find(x=>x.isMesh),second=other.children.find(x=>x.isMesh);assert.equal(firstMesh.geometry,second.geometry);assert.equal(firstMesh.material,second.material);
   assert.ok(a.cost.far.triangles<=a.cost.near.triangles);assert.ok(a.cost.far.draws<=a.cost.near.draws);
  }}}finally{race.dispose();}
});
test('fabric crossing clears 7.60m x 4.82m envelope and each low vertex stays in its support footprint',async()=>{
 const race=createHerriotPeriodRaceKit();try{const a=assets.get('raceFinishCloth');assert.equal(a.event.genericRoadsidePlacement,false);assert.equal(a.event.fictionalClosedCourseOnly,true);assert.equal(a.span.supports.length,2);const v=new T.Vector3();
  for(const lod of ['near','far'])for(let variant=0;variant<4;variant++){
   const obj=await race.make('raceFinishCloth',{context:ctx,lod,variant});obj.updateMatrixWorld(true);assert.ok(obj.getObjectByName('periodLinenFront'));assert.ok(obj.getObjectByName('periodLinenBack'));let low=0,cloth=0;
   obj.traverse(mesh=>{if(!mesh.isMesh)return;const pos=mesh.geometry.attributes.position;for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    if(v.y<a.span.minLocalHeadroom){low++;assert.ok(a.span.supports.some(s=>v.x>=s.min[0]&&v.x<=s.max[0]&&v.z>=s.min[1]&&v.z<=s.max[1]),`low obstruction ${v.toArray()}`);}
    if(Math.abs(v.x)<a.span.clearWidth/2){cloth++;assert.ok(v.y>=a.span.minLocalHeadroom,`central obstruction ${v.toArray()}`);}
   }});assert.ok(low>0&&cloth>0);
  }
  await assert.rejects(race.make('raceFinishCloth',{context:baseContext}),/Historical event context/);
 }finally{race.dispose();}
});
test('spectators borrow the exact existing 16 wardrobes, animated in-place inside conservative envelope',async()=>{
 const kit=createHerriot(),race=createHerriotPeriodRaceKit({herriotKit:kit}),a=assets.get('raceSpectator'),sigs=new Set();try{
  for(let variant=0;variant<4;variant++)for(let wardrobeVariant=0;wardrobeVariant<4;wardrobeVariant++)for(const lod of ['near','far']){
   const seed=`spectator:${variant}:${wardrobeVariant}`,opts={variant,wardrobeVariant,lod,seed,context:ctx},obj=await race.make('raceSpectator',opts),replay=await race.make('raceSpectator',opts),old=await kit.make(a.roleByVariant[variant],{variant:wardrobeVariant,lod,seed});
   assert.equal(obj.name,old.name);assert.equal(obj.userData.roleId,old.name);assert.equal(obj.userData.wardrobeVariant,wardrobeVariant);
   assert.equal(meshSignature(obj),meshSignature(old));const oldGeom=[],newGeom=[];old.traverse(x=>x.isMesh&&oldGeom.push(x.geometry));obj.traverse(x=>x.isMesh&&newGeom.push(x.geometry));assert.equal(oldGeom.length,newGeom.length);oldGeom.forEach((g,k)=>assert.equal(g,newGeom[k]));
   if(lod==='near')sigs.add(meshSignature(obj));const seen=new Set(),arm=()=>JSON.stringify(['ResidentArm_L','ResidentArm_R'].map(n=>obj.getObjectByName(n)?.rotation.toArray()));
   for(let t=0;t<=60;t+=.25){obj.userData.update(t,100,'spectate');fits(obj,a);assert.deepEqual(obj.position.toArray(),[0,0,0]);if(lod==='near')seen.add(arm());}
   if(lod==='near'){assert.ok(seen.size>2);assert.ok(obj.getObjectByName('ResidentArm_L'));}else assert.ok(!obj.getObjectByName('ResidentArm_L'));
   replay.userData.update(60,0,'spectate');assert.equal(meshSignature(obj),meshSignature(replay));obj.userData.update(3.12,999,'spectate');replay.userData.update(3.12,0,'spectate');assert.equal(meshSignature(obj),meshSignature(replay));
   const costs=metrics(obj);for(const k of Object.keys(costs))assert.ok(costs[k]<=a.cost[lod][k],`${a.id}/${lod}/${k}`);
  }assert.equal(sigs.size,16);
  await assert.rejects(race.make('raceSpectator',{context:ctx,wardrobeVariant:4}),/wardrobe/);
 }finally{race.dispose();await kit.dispose();}
});
test('disposal is idempotent and cannot dispose the caller-owned Herriot kit',async()=>{
 const kit=createHerriot(),race=createHerriotPeriodRaceKit({herriotKit:kit});await race.make('raceSpectator',{context:ctx});await race.make('raceFinishBoard',{context:ctx});race.dispose();race.dispose();await assert.rejects(race.make('raceFinishBoard',{context:ctx}),/Disposed/);const obj=await kit.make('resident');assert.equal(obj.name,'yorkshire.1940.resident');await kit.dispose();
});
