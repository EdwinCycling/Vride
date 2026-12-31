import test from 'node:test';
import assert from 'node:assert/strict';
import {runSourceReservationTransaction,reservationWithinEnvelope} from '../assets/landscape-objects/placement-source-reservations.mjs';
import {placeMeasured} from '../assets/landscape-objects/placement-engine.mjs';
const box=(x,z=0,width=2,depth=2,yaw=0,kind='existing')=>({x,z,width,depth,yaw,kind});
const bounds={minX:-10,maxX:10,minZ:-10,maxZ:10};
const env={ground:()=>0,roadDistance:()=>100,obstacleAt:()=>false,water:()=>false};
const args={sourceReservations:[box(0)],priorReservations:[box(4,0,1.5,2,0,'wall-part')],bounds,halo:.2,env};

test('transaction uses existing exact ObjectIndex and measurePlacement, keeps non-item path/wall reservations and unchanged source prefix',()=>{
 const result=runSourceReservationTransaction({...args,plan:local=>{
  assert.ok(local.index.conflict(box(0),.2));assert.ok(local.index.conflict(box(4),.2));
  const blocked=placeMeasured('barrier',{x:4,z:0,yaw:0},{width:1,depth:1,height:1},local);assert.equal(blocked.ok,false);assert.equal(blocked.reason,'reserved');
  const item=placeMeasured('distanceBoard',{x:-4,z:0,yaw:0},{width:1,depth:1,height:1},local);assert.equal(item.ok,true);Object.assign(item.item,{objectId:'existing-physical-id',animationSeed:51,finishId:'route:finish'});
  const access=local.index.reserve(box(-7,1,1,2,0,'private-path'));access.owner='house-owner';
  return {items:[item.item],decisions:[{ok:false,reason:'reserved'},{ok:true,reason:'approved'}]};
 }});
 assert.equal(result.ok,true);assert.equal(result.items.length,1);assert.equal(result.reservations.length,2);assert.equal(result.reservations[1].kind,'private-path');assert.equal(result.reservations[1].owner,'house-owner');assert.equal(result.items[0].objectId,'existing-physical-id');assert.equal(result.items[0].animationSeed,51);assert.equal(result.items[0].finishId,'route:finish');assert.deepEqual(args.sourceReservations,[box(0)]);assert.deepEqual(args.priorReservations,[box(4,0,1.5,2,0,'wall-part')]);
});
test('unknown or escaping reservation envelope and prior mutation defer entire group without partial items or reservations',()=>{
 const escaped=runSourceReservationTransaction({...args,plan:local=>{local.index.reserve(box(9.8));return {items:[],decisions:[{ok:true}]};}});assert.equal(escaped.ok,false);assert.equal(escaped.reason,'reservation-outside-envelope');assert.deepEqual(escaped.reservations,[]);assert.deepEqual(escaped.decisions,[]);
 const mutated=runSourceReservationTransaction({...args,plan:local=>{local.index.items[0].width=1;return {items:[],decisions:[]};}});assert.equal(mutated.ok,false);assert.equal(mutated.reason,'prior-reservation-mutated');assert.equal(args.sourceReservations[0].width,2);
 const fail=runSourceReservationTransaction({...args,plan:local=>{local.index.reserve(box(-4));throw Error('planner failed');}});assert.equal(fail.reason,'planner-error');assert.deepEqual(fail.reservations,[]);
});
test('rotated footprint extent includes declared halo; no tolerance weakening',()=>{
 assert.equal(reservationWithinEnvelope(box(0,0,2,2,Math.PI/4),{minX:-1.6,maxX:1.6,minZ:-1.6,maxZ:1.6},.1),true);
 assert.equal(reservationWithinEnvelope(box(0,0,2,2,Math.PI/4),{minX:-1.5,maxX:1.5,minZ:-1.5,maxZ:1.5},.1),false);
 assert.equal(reservationWithinEnvelope(box(0,0,2,2,0),{minX:-1.2,maxX:1.2,minZ:-1.2,maxZ:1.2},.2),true);
 assert.equal(reservationWithinEnvelope({...box(0),yaw:NaN},bounds,.2),false);assert.equal(reservationWithinEnvelope(box(0),bounds,-1),false);
});
