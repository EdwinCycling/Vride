import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {planRoadsideLife, createRoadsideLife, roadsideLifeBudget} from '../assets/ride-roadside-life.js';
const plans=id=>Array.from({length:80},(_,i)=>planRoadsideLife(id,i));
test('roadside life varies by ride with empty sections and bounded group sizes',()=>{
 const a=plans('a');
 assert.deepEqual(plans('a'),a);
 assert.notDeepEqual(plans('b'),a);
 assert.ok(a.includes(null));
 assert.ok(a.slice(2,6).some(p=>p?.kind==='feed'));
 assert.deepEqual(new Set(a.filter(Boolean).map(p=>p.kind)),new Set(['fans','wildlife','feed']));
 assert.ok(new Set(a.filter(Boolean).map(p=>p.count)).size>=5);
 assert.equal(roadsideLifeBudget(15).maxActors,3);
 assert.equal(roadsideLifeBudget(100).maxActors,9);
});
function fixture(extras={}) {
 const scene=new THREE.Scene();
 const life=createRoadsideLife(THREE,{scene,roadAt:distance=>({x:distance,z:0,y:0,tx:1,tz:0}),
  roadClearance:(x,z)=>Math.abs(z),groundAt:()=>0,...extras});
 return {life,root:scene.children[0]};
}
test('bidon helper reaches toward the rider with a bottle, without standing on the road',()=>{
 const {life,root}=fixture(),rideId='a';
 const plan=plans(rideId).find(p=>p?.kind==='feed');
 life.update({rideId,position:plan.position-65,detail:100,time:0});
 const feeder=root.children.flatMap(group=>group.children).find(o=>Math.abs(o.position.x-plan.position)<7&&o.children.some(arm=>arm.isGroup&&arm.children.some(b=>b.isGroup)));
 const arm=feeder.children.find(a=>a.isGroup&&a.children.some(b=>b.isGroup)),initial=arm.rotation.x;
 life.update({rideId,position:plan.position,detail:100,time:2});
 assert.ok(arm.rotation.x<initial-.5);
 assert.ok(Math.abs(feeder.position.z)>=4.4);
 life.update({rideId:undefined,position:plan.position,detail:100,time:3});
 assert.equal(root.visible,false);
 assert.equal(life.visibleActors(),0);
});
test('wildlife moves off-road; no animals placed in water or on a bridge',()=>{
 const rideId='bike',p=planRoadsideLife(rideId,1);
 const {root,life}=fixture();
 life.update({rideId,position:p.position,detail:100,time:0});
 const actor=root.children.flatMap(group=>group.children).find(a=>Math.abs(a.position.x-p.position)<20);
 const before=actor.position.clone();
 life.update({rideId,position:p.position,detail:100,time:3});
 assert.ok(before.distanceTo(actor.position)>.1);
 assert.ok(Math.abs(actor.position.z)>6);
 for(const extras of [{isWater:()=>true},{roadAt:()=>({x:0,z:0,y:0,tx:1,tz:0,kind:'deck'})}]){
  const f=fixture(extras);f.life.update({rideId,position:p.position,detail:100,time:0});
  assert.equal(f.life.visibleActors(),0);
 }
});

test('native streamed ground arriving later remounts eligible actors without moving the rider',()=>{
 let loaded=false;const {life}=fixture({groundAt:()=>loaded?0:NaN});
 const p=planRoadsideLife('streamed',0);const args={rideId:'streamed',position:p.position-30,detail:100,time:0};
 life.update({...args,surfaceKey:null});assert.equal(life.visibleActors(),0);
 loaded=true;life.update({...args,surfaceKey:'tile-a'});assert.ok(life.visibleActors()>0);
 loaded=false;life.update({...args,surfaceKey:'tile-b'});assert.equal(life.visibleActors(),0);
});

test('fallback spectator has independently animated arms with only three draws',()=>{
 const {life,root}=fixture(),rideId='fan-check',position=planRoadsideLife(rideId,0).position;
 for(const detail of [30,50,30]){
  life.update({rideId,position,detail,time:0});
  const actor=root.children[0].children[0];
  let meshes=0;actor.traverseVisible(o=>{if(o.isMesh)meshes++});
  assert.equal(meshes,3);
  const arm=actor.children.find(c=>c.isGroup),initial=arm.rotation.x;
  life.update({rideId,position,detail,time:1});
  assert.notEqual(arm.rotation.x,initial);
 }
});
