import test from 'node:test';
import assert from 'node:assert/strict';
import {planLeuvenNeighborhood,softenLeuvenTerrain} from '../assets/leuven-neighborhood.js';
import {GABLE_PROFILES,leuvenHouseDesign} from '../assets/leuven-house-design.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
test('Leuven streetscape joins the road without replacing it, all builds stay set back',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();
 const samples=makeRoadSamples(graph.segments,(profile,d)=>{
  if(!map.has(profile))map.set(profile,createElevationProfileSampler(profile));
  return map.get(profile)(d);
 });
 const snapshot=JSON.stringify(samples);
 const nearest=makeRoadIndex(samples).nearest;
 const plan=planLeuvenNeighborhood({samples,nearest,ground:(x,z)=>nearest(x,z,70)?.y??20});
 assert.ok(plan.buildings.length>=30);
 assert.deepEqual(new Set(plan.buildings.map(b=>b.design.profile)),new Set(Object.keys(GABLE_PROFILES)));
 assert.deepEqual(new Set(plan.buildings.map(b=>b.design.roof)),new Set(['dakpannen','mansarde','platdak']));
 assert.deepEqual(new Set(plan.buildings.map(b=>b.design.stories)),new Set([1,2]));
 assert.ok(Math.max(...plan.buildings.map(b=>b.width))-Math.min(...plan.buildings.map(b=>b.width))>1.5);

 assert.ok(plan.branches.length>=2);
 assert.ok(plan.lamps.length>=6&&plan.squares.length>=3);
 assert.deepEqual(plan.villageNodes.map(a=>a.kind),['plaza','workshop']);
 assert.ok(plan.secondary.length>=2);
 for(const a of [...plan.secondary,...plan.villageNodes]){
  assert.ok(a.corners.every(c=>nearest(c.x,c.z).d>=9),'stays behind main road');
  const [lane,,door]=a.approach,dx=lane.x-door.x,dz=lane.z-door.z;
  assert.ok((dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw))/Math.hypot(dx,dz)>.95,'door/access follow the side street');
  assert.ok(plan.branches.some(b=>Math.abs(a.station-b.station)<.01));
 }

 assert.deepEqual([...new Set(plan.animals.map(a=>a.kind))],['dwerggeit','konijn-wildkleur']);
 assert.ok(plan.animals.every(a=>nearest(a.x,a.z)?.d>=7));
 assert.ok(plan.animals.every(a=>plan.buildings.every(b=>Math.hypot(a.x-b.x,a.z-b.z)>=9)));
 assert.ok(plan.buildings.every(o=>nearest(o.x,o.z)?.d>=10));
 for(const b of plan.buildings){
  const frontDirection={x:Math.sin(b.yaw),z:Math.cos(b.yaw)};
  const [walk,mid,door]=b.approach;
  const dx=walk.x-door.x,dz=walk.z-door.z,dist=Math.hypot(dx,dz);
  assert.ok((dx*frontDirection.x+dz*frontDirection.z)/dist>=.9,'door faces the walking approach');
  assert.ok(dist>=1.6&&dist<=3.4);
  const localDoorX=(b.doorway.x-b.x)*Math.cos(b.yaw)-(b.doorway.z-b.z)*Math.sin(b.yaw);
  assert.ok(Math.abs(localDoorX-b.width*b.design.door)<.001,'rendered door and approach share the same lateral position');

  assert.ok(nearest(walk.x,walk.z).d>=4.8&&nearest(walk.x,walk.z).d<=5.4,'actual pavement end');
  assert.ok(b.front.every(v=>{const n=nearest(v.x,v.z);return n.d>=6.95&&n.d<=8.35;}),'actual front corner setbacks');
  assert.ok([...b.front,...b.back].every(v=>nearest(v.x,v.z).d>=6.8),'body does not sit on the sidewalk');
  assert.ok(b.y-b.foundationLow<=.73);
  assert.ok(Math.max(Math.abs(mid.y-walk.y),Math.abs(door.y-mid.y))<=.38);
 }

 for(const b of plan.strips.filter(s=>s.kind==='branch')){
   assert.ok(b.slices[0].every(p=>nearest(p.x,p.z)?.d>=3.43&&nearest(p.x,p.z)?.d<4.2));
   assert.ok(b.slices.slice(1).flat().every(p=>nearest(p.x,p.z,24)?.d>=4.6||!nearest(p.x,p.z,24)));
 }
 assert.ok(plan.strips.filter(s=>s.kind==='walk').flatMap(s=>s.slices).flat().every(p=>nearest(p.x,p.z)?.d>=3.95));
 assert.equal(JSON.stringify(samples),snapshot);
 assert.deepEqual(planLeuvenNeighborhood({samples:samples.filter(p=>p.segmentId!=='leuven-city-route'),nearest,ground:()=>0}).buildings,[]);
});


test('Leuven reuses genuine animated animal GLBs and retains the source notice',async()=>{
 const {readFile}=await import('node:fs/promises');
 const dir=new URL('../assets/leuven-streets/',import.meta.url);
 for(const [name,clips] of [['dwerggeit',['dwerggeit.Stap']],['konijn-wildkleur',['konijn-wildkleur.Rust','konijn-wildkleur.Hup']]]){
  const b=await readFile(new URL(name+'.glb',dir));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  const meta=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.deepEqual(meta.animations.map(x=>x.name),clips);
  assert.ok(meta.animations.every(a=>a.channels.length>20));
 }
 assert.match(await readFile(new URL('SLEUTELSTAD-LICENSE.txt',dir),'utf8'),/MIT License[\s\S]*Copyright \(c\) 2026 Edwin/);
});

test('Leuven terrain easing is limited to the visual buffer and keeps actual road and far terrain exact',()=>{
 const gridSize=160,worldSize=1600,span=gridSize+1,range=worldSize/2;
 const pos=(x,z)=>Math.round((z+range)/10)*span+Math.round((x+range)/10);
 const samples=Array.from({length:36},(_,i)=>({segmentId:'leuven-city-route',segmentProgressMeters:i*12,x:i*12,z:0,y:42}));
 const grid=new Float32Array(span*span).fill(7);
 for(let z=-100;z<=100;z+=10)for(let x=0;x<=420;x+=10)grid[pos(x,z)]=42;
 const index=makeRoadIndex(samples);
 const copy=grid.slice();
 assert.ok(softenLeuvenTerrain({heights:grid,gridSize,worldSize,samples,nearest:index.nearest})>0);
 assert.equal(grid[pos(100,0)],copy[pos(100,0)]);
 assert.equal(grid[pos(100,650)],copy[pos(100,650)]);
 assert.ok(grid[pos(100,180)]>30);
 let jump=0;for(let z=70;z<=530;z+=10)jump=Math.max(jump,Math.abs(grid[pos(100,z+10)]-grid[pos(100,z)]));
 assert.ok(jump<4,'smoothed boundary should not leave a cliff');
});

test('SleutelStad gable templates and seeded Leuven roof/storey choices are reproducible',()=>{
 const choices=()=>Array.from({length:18},(_,i)=>leuvenHouseDesign(i,0,1));
 const all=choices();
 assert.deepEqual(all,choices());
 for(const [,pts] of Object.entries(GABLE_PROFILES)){
  assert.deepEqual(pts[0],[-.5,0]);
  assert.deepEqual(pts.at(-1),[.5,0]);
  assert.equal(Math.max(...pts.map(p=>p[1])),1);
 }
 const row=all.filter(a=>a.row);
 assert.equal(row.length,3);
 assert.ok(row.every(c=>c.profile===row[0].profile&&c.width===row[0].width));
 assert.ok(all.some(c=>c.door<0)&&all.some(c=>c.door===0)&&all.some(c=>c.door>0));
});
