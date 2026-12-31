import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digestPhysicalOwnerRecords} from '../assets/landscape-objects/placement-source-readiness.mjs';
import {createCertifiedPlacementQa} from '../assets/landscape-objects/placement-source-qa-adapter.mjs';
// Synthetic contract unit fixtures ONLY; never actual route readiness evidence.
const sha=s=>createHash('sha256').update(s).digest('hex');
const matrix=Array.from({length:16},(_,i)=>i%5===0?1:0);
const box=(x,id,ownerId,sourceOrder)=>({x,z:5,width:1,depth:1,yaw:0,reservationId:id,ownerId,sourceOrder,kind:'existing'});
async function fixture(id,order,x){
 const rec={ownerId:id+'-house',shapeDigest:sha(id),matrix,bounds:{minX:x+1,maxX:x+3,minZ:4,maxZ:6},reservations:[box(x+2,id+'-path',id+'-house',order*10+1)]};
 const staticSlice={key:id+'-static',kind:'static',revision:'r1',ownerIds:[rec.ownerId],digest:await digestPhysicalOwnerRecords([rec])};
 const requirement=kind=>({key:id+'-'+kind,kind,revision:'r1',ownerIds:[],digest:sha(id+kind)});
 return {id,order,bounds:{minX:x,maxX:x+20,minZ:0,maxZ:20},reservationHalo:.2,requirements:[requirement('road'),requirement('terrain'),staticSlice],rec};
}
const certs=groups=>new Map(groups.flatMap(g=>g.requirements.map(s=>[s.key,{...s,complete:true}])));
const manifests=groups=>new Map(groups.map(g=>[g.id+'-static',[g.rec]]));
const env={ground:()=>0,roadDistance:()=>100,obstacleAt:()=>false,water:()=>false};

test('unit fixture, exact certs and independent groups commit; missing and prior overlap defer, reservations retain original IDs/order including hidden paths',async()=>{
 const A=await fixture('A',1,0),B=await fixture('B',2,15),C=await fixture('C',3,100);const calls=[];
 const adapter=await createCertifiedPlacementQa({planKey:'qa-fixture',groups:[C,B,A],staticRecords:manifests([A,B,C]),makeEnvironment:()=>env,plan:(g,local)=>{
  const seed=local.index.items.map(r=>r.reservationId);calls.push([g.id,seed]);
  assert.ok(seed.includes(g.id+'-path'));assert.equal(local.index.items[0].sourceOrder,g.order*10+1);
  local.index.reserve(box(g.bounds.minX+5,g.id+'-new-path',g.id+'-new-owner',g.order*10+2));
  return {items:[{objectId:g.id+'-new-owner',animationSeed:g.order,finishId:null}],decisions:[{id:g.id,ok:true}]};
 }});
 const first=adapter.advance(certs([B,C]));assert.deepEqual(first.newItems.map(x=>x.objectId),['C-new-owner']);assert.equal(first.deferred.find(x=>x.id==='B').reasons[0].reason,'prior-overlap-unresolved');
 const second=adapter.advance(certs([A,B]));assert.deepEqual(second.newItems.map(x=>x.objectId),['A-new-owner','B-new-owner']);assert.deepEqual(second.reservations.map(x=>x.reservationId),['A-new-path','B-new-path','C-new-path']);assert.deepEqual(calls,[['C',['C-path']],['A',['A-path']],['B',['B-path','A-new-path']]]);assert.equal(second.complete,true);
 assert.deepEqual(adapter.advance(certs([A,B,C])).newItems,[]);assert.deepEqual(A.rec.reservations,[box(2,'A-path','A-house',11)]);
});
test('missing or mutated immutable static reservation records remain deferred, even with apparently matching complete certificate',async()=>{
 const A=await fixture('A',1,0),B=await fixture('B',2,100),records=manifests([B]);records.get('B-static')[0].reservations[0].width=2;
 let calls=0;const qa=await createCertifiedPlacementQa({planKey:'qa-fixture',groups:[A,B],staticRecords:records,makeEnvironment:()=>{calls++;return env;},plan:()=>{calls++;return {items:[],decisions:[]};}});
 const result=qa.advance(certs([A,B]));assert.equal(calls,0);assert.equal(result.complete,false);assert.equal(result.cacheable,false);assert.deepEqual(result.items,[]);assert.deepEqual(result.reservations,[]);assert.deepEqual(result.decisions,[]);assert.equal(result.deferred.length,2);
});
test('unknown terrain certificate defers without calling probes/planner; new duplicate prior reservation ID cannot commit',async()=>{
 const A=await fixture('A',1,0);let calls=0;
 const qa=await createCertifiedPlacementQa({planKey:'qa-fixture',groups:[A],staticRecords:manifests([A]),makeEnvironment:()=>{calls++;return env;},plan:(g,local)=>{calls++;local.index.reserve(box(5,'A-path','A-new-owner',12));return {items:[],decisions:[]};}});
 const observations=certs([A]);observations.set('A-terrain',{...observations.get('A-terrain'),complete:false});assert.equal(qa.advance(observations).deferred[0].reasons[0].reason,'source-incomplete');assert.equal(calls,0);
 const duplicate=qa.advance(certs([A]));assert.equal(calls,2);assert.equal(duplicate.deferred[0].reasons[0].reason,'duplicate-reservation-id');assert.deepEqual(duplicate.reservations,[]);
});

test('unknown expected manifest is explicitly deferred without made-up digest, while independent fully specified fixture may proceed',async()=>{
 const A=await fixture('A',1,0),B=await fixture('B',2,15),C=await fixture('C',3,100);let calls=[];
 const unknown={...A,requirements:[A.requirements[0]]};
 const qa=await createCertifiedPlacementQa({planKey:'qa-unmanifested',groups:[B,unknown,C],staticRecords:manifests([B,C]),makeEnvironment:()=>env,plan:(g)=>{calls.push(g.id);return {items:[],decisions:[{id:g.id,ok:true}]};}});
 const result=qa.advance(certs([B,C]));assert.deepEqual(calls,['C']);assert.equal(result.complete,false);assert.equal(result.cacheable,false);assert.deepEqual(result.deferred.map(g=>g.id),['A','B']);assert.deepEqual(result.deferred[0].reasons,[{kind:'terrain',reason:'manifest-unavailable'},{kind:'static',reason:'manifest-unavailable'}]);assert.equal(result.deferred[1].reasons[0].reason,'prior-overlap-unresolved');
});


test('already accepted exact owner cannot be remounted: contradictory static certificate freezes later approvals',async()=>{
 const A=await fixture('A',1,0),B=await fixture('B',2,100);let calls=0;
 const qa=await createCertifiedPlacementQa({planKey:'qa-fixture',groups:[A,B],staticRecords:manifests([A,B]),makeEnvironment:()=>env,plan:g=>{calls++;return {items:[{objectId:g.id+'-new-owner',animationSeed:g.order,finishId:null}],decisions:[]};}});
 const first=qa.advance(certs([A]));assert.equal(calls,1);const later=certs([A,B]);later.set('A-static',{...later.get('A-static'),digest:sha('changed geometry')});
 const result=qa.advance(later);assert.equal(calls,1);assert.equal(result.invalidated,true);assert.equal(result.cacheable,false);assert.deepEqual(result.items,first.items);assert.deepEqual(result.newItems,[]);
});

test('same expected physical owner across slices cannot disagree on exact geometry even if reservation ID and footprint match',async()=>{
 const A=await fixture('A',1,0),B=await fixture('B',2,100);const changed={...structuredClone(A.rec),shapeDigest:sha('changed physical shape')};
 B.rec=changed;B.requirements[2]={...B.requirements[2],ownerIds:[changed.ownerId],digest:await digestPhysicalOwnerRecords([changed])};let calls=0;
 const qa=await createCertifiedPlacementQa({planKey:'qa-fixture',groups:[A,B],staticRecords:manifests([A,B]),makeEnvironment:()=>{calls++;return env;},plan:()=>{calls++;return {items:[],decisions:[]};}});
 const result=qa.advance(certs([A,B]));assert.equal(calls,0);assert.equal(result.complete,false);assert.equal(result.deferred.length,2);
});
