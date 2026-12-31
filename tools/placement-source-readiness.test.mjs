import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPlacementSourceLedger,createRoadChunkCoverageIndex,digestPhysicalOwnerRecords,digestPhysicalGeometry} from '../assets/landscape-objects/placement-source-readiness.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const slice=(key,kind,ids)=>({key,kind,revision:'source-r1',ownerIds:ids,digest:digest(key+' immutable records '+ids.join(','))});
const requirements=id=>[slice(id+'-road','road',[id+'-road-1']),slice(id+'-ground','terrain',[id+'-terrain-1']),slice(id+'-static','static',[id+'-tree-1',id+'-house-2'])];
const group=(id,order,x)=>({id,order,reservationHalo:.2,bounds:{minX:x,maxX:x+20,minZ:0,maxZ:20},requirements:requirements(id)});
const observed=(groups)=>new Map(groups.flatMap(g=>g.requirements.map(s=>[s.key,{...s,complete:true}])));
const planner=(g)=>({items:[{objectId:g.id+'-owner',animationSeed:g.order+17,finishId:g.id==='A'?'course:finish':null}],decisions:[{id:g.id,ok:true,reason:'approved'}],reservations:[{x:g.bounds.minX+5,z:5,width:1,depth:1,yaw:0,kind:'physical',owner:g.id},{x:g.bounds.minX+7,z:5,width:1,depth:1,yaw:0,kind:'path-part',owner:g.id}]});
const plain=x=>JSON.parse(JSON.stringify(x));

test('requires exact source-owner revision, digest and complete manifest; unknown is deferred, not approved/rejected/cacheable',()=>{
 const A=group('A',1,0),ledger=createPlacementSourceLedger({planKey:'real-route',groups:[A]});let calls=0;
 const fn=g=>{calls++;return planner(g)};const none=ledger.advance(new Map(),fn);assert.equal(calls,0);assert.equal(none.complete,false);assert.equal(none.cacheable,false);assert.deepEqual(none.items,[]);assert.deepEqual(none.decisions,[]);assert.equal(none.deferred[0].id,'A');
 const bad=observed([A]);bad.set('A-static',{...bad.get('A-static'),ownerIds:['A-tree-1','replacement']});assert.equal(ledger.advance(bad,fn).deferred[0].reasons[0].reason,'owner-set-mismatch');
 const wrong=observed([A]);wrong.set('A-ground',{...wrong.get('A-ground'),digest:digest('different mesh')});assert.equal(ledger.advance(wrong,fn).deferred[0].reasons[0].reason,'digest-mismatch');
 const partial=observed([A]);partial.set('A-road',{...partial.get('A-road'),complete:false});assert.equal(ledger.advance(partial,fn).deferred[0].reasons[0].reason,'source-incomplete');
 const good=observed([A]);good.set('A-static',{...good.get('A-static'),ownerIds:['A-house-2','A-tree-1']});const done=ledger.advance(good,fn);assert.equal(calls,1);assert.equal(done.complete,true);assert.equal(done.cacheable,true);assert.equal(done.items[0].finishId,'course:finish');assert.deepEqual(done.newItems,done.items);
 const repeat=ledger.advance(new Map(),fn);assert.equal(calls,1);assert.deepEqual(repeat.newItems,[]);assert.deepEqual(repeat.items,done.items);assert.equal(repeat.invalidated,false);
});
test('canonical group order prevents overlap reservation inversion; independent ready groups may commit and final plan is exact regardless arrival order',()=>{
 const A=group('A',1,0),B=group('B',2,15),C=group('C',3,100);const calls=[];
 const fn=(g,prior,reservations)=>{calls.push([g.id,prior.map(x=>x.objectId),reservations.map(x=>x.kind+':'+x.owner)]);return planner(g)};
 const staged=createPlacementSourceLedger({planKey:'real-route',groups:[C,B,A]});const first=staged.advance(observed([B,C]),fn);assert.deepEqual(first.newItems.map(x=>x.objectId),['C-owner']);assert.equal(first.deferred.find(g=>g.id==='B').reasons[0].reason,'prior-overlap-unresolved');assert.deepEqual(first.decisions,[{id:'C',ok:true,reason:'approved'}]);
 const final=staged.advance(observed([A,B]),fn);assert.deepEqual(final.newItems.map(x=>x.objectId),['A-owner','B-owner']);assert.deepEqual(final.items.map(x=>x.objectId),['A-owner','B-owner','C-owner']);assert.ok(calls[2][1].includes('A-owner'));assert.ok(calls[2][2].includes('path-part:A'));assert.equal(final.newReservations.length,4);assert.equal(final.reservations.length,6);assert.equal(final.complete,true);
 const direct=createPlacementSourceLedger({planKey:'real-route',groups:[A,B,C]}).advance(observed([A,B,C]),planner);assert.deepEqual(final.items,direct.items);assert.deepEqual(final.decisions,direct.decisions);assert.deepEqual(final.reservations,direct.reservations);
});
test('a changed immutable owner witness after approval freezes new mounts; unloading is not a change',()=>{
 const A=group('A',1,0),B=group('B',2,100),ledger=createPlacementSourceLedger({planKey:'real-route',groups:[A,B]});const first=ledger.advance(observed([A]),planner);assert.deepEqual(first.newItems.map(x=>x.objectId),['A-owner']);
 const changed=observed([A,B]);changed.set('A-road',{...changed.get('A-road'),revision:'source-r2'});let called=false;const frozen=ledger.advance(changed,g=>{called=true;return planner(g)});assert.equal(frozen.invalidated,true);assert.equal(frozen.cacheable,false);assert.equal(called,false);assert.deepEqual(frozen.items,first.items);assert.deepEqual(frozen.newItems,[]);assert.equal(frozen.invalidation.groupId,'A');assert.equal(frozen.invalidation.key,'A-road');
 assert.equal(ledger.advance(observed([A,B]),planner).invalidated,true);
});
test('invalid envelopes/duplicate manifest IDs and duplicate prior object identities fail closed; no partial planner result',()=>{
 const A=group('A',1,0),B=group('B',2,100);
 assert.throws(()=>createPlacementSourceLedger({planKey:'route',groups:[{...A,requirements:A.requirements.slice(0,2)}]}));
 assert.throws(()=>createPlacementSourceLedger({planKey:'route',groups:[{...A,requirements:[...A.requirements,{...A.requirements[0]}]}]}));
 const ledger=createPlacementSourceLedger({planKey:'route',groups:[A,B]});const result=ledger.advance(observed([A,B]),g=>g.id==='A'?planner(g):{items:[...planner(g).items,...planner(A).items],decisions:[{id:'B',ok:true}],reservations:planner(g).reservations});assert.deepEqual(result.items.map(x=>x.objectId),['A-owner']);assert.equal(result.deferred[0].reasons[0].reason,'duplicate-object-id');assert.equal(result.cacheable,false);
});
test('road chunk source index chooses conservative local descriptors, never depends on active mesh or camera residency',()=>{
 const layouts=[{segment:{id:'s1'},chunks:[{from:0,to:.5,minX:-30,maxX:55,minZ:-30,maxZ:30,mesh:null},{from:.5,to:1,minX:20,maxX:100,minZ:-30,maxZ:30,mesh:{visible:false}}]},{segment:{id:'s2'},chunks:[{from:0,to:1,minX:1000,maxX:1100,minZ:1000,maxZ:1100,mesh:{visible:true}}]}];
 const i=createRoadChunkCoverageIndex(layouts),near=i.forArea({x:40,z:10,radius:12}),far=i.forArea({x:1050,z:1050,radius:5});assert.equal(i.count,3);assert.equal(near.length,2);assert.equal(far.length,1);assert.deepEqual(i.forArea({x:500,z:500,radius:5}),[]);assert.equal(near[0].segmentId,'s1');
 layouts[0].chunks[0].mesh={visible:true};layouts[0].chunks[1].mesh=null;assert.deepEqual(createRoadChunkCoverageIndex(layouts).forArea({x:40,z:10,radius:12}),near);
 assert.throws(()=>i.forArea({x:40,z:10,radius:NaN}));assert.throws(()=>createRoadChunkCoverageIndex([layouts[0],layouts[0]]));
});

test('exact physical owner digest includes geometry revision and unrounded transform, independent of order; empty is an explicit complete certificate',async()=>{
 const matrix=Array.from({length:16},(_,i)=>i%5===0?1:0),a={ownerId:'tree',shapeDigest:digest('actual immutable tree triangles'),matrix,dimensions:[2,5,2]},b={ownerId:'road',shapeDigest:digest('actual road positions and indices'),matrix:[...matrix]};
 const d=await digestPhysicalOwnerRecords([a,b]);assert.match(d,/^[a-f0-9]{64}$/);assert.equal(d,await digestPhysicalOwnerRecords([{matrix:b.matrix,shapeDigest:b.shapeDigest,ownerId:b.ownerId},a]));
 const shifted=structuredClone(a);shifted.matrix[12]=.00000001;assert.notEqual(d,await digestPhysicalOwnerRecords([shifted,b]));assert.notEqual(d,await digestPhysicalOwnerRecords([{...a,shapeDigest:digest('changed geometry')},b]));
 assert.match(await digestPhysicalOwnerRecords([]),/^[a-f0-9]{64}$/);await assert.rejects(digestPhysicalOwnerRecords([a,a]));await assert.rejects(digestPhysicalOwnerRecords([{...a,shapeDigest:'bad'}]));await assert.rejects(digestPhysicalOwnerRecords([{...a,matrix:[NaN]}]));
});

test('physical triangle digest binds exact position and index bytes, not render material or backing-buffer offset',async()=>{
 const p=new Float32Array([0,0,0,1,0,0,0,0,1]),indices=new Uint32Array([0,1,2]),d=await digestPhysicalGeometry({positions:p,indices});
 const offset=new Float32Array(20);offset.set(p,5);assert.equal(d,await digestPhysicalGeometry({positions:offset.subarray(5,14),indices,material:'irrelevant visual'}));
 assert.notEqual(d,await digestPhysicalGeometry({positions:p,indices:new Uint32Array([0,2,1])}));const changed=p.slice();changed[4]=.00001;assert.notEqual(d,await digestPhysicalGeometry({positions:changed,indices}));
 await assert.rejects(digestPhysicalGeometry({positions:p,indices:new Uint32Array([0,1,9])}));await assert.rejects(digestPhysicalGeometry({positions:new Float32Array([NaN,0,0]),indices:null}));
});

test('ledger never commits a partial or out-of-envelope reservation transaction, even if emitted item looks valid',()=>{
 const A=group('A',1,0),ledger=createPlacementSourceLedger({planKey:'route',groups:[A]});
 const escaped=ledger.advance(observed([A]),g=>({...planner(g),reservations:[{x:19.8,z:5,width:2,depth:2,yaw:0,kind:'path-part'}]}));assert.equal(escaped.complete,false);assert.equal(escaped.deferred[0].reasons[0].reason,'reservation-outside-envelope');assert.deepEqual(escaped.items,[]);assert.deepEqual(escaped.reservations,[]);assert.deepEqual(escaped.decisions,[]);
 const deferred=ledger.advance(observed([A]),()=>({ok:false,reason:'prior-reservation-mutated'}));assert.equal(deferred.deferred[0].reasons[0].reason,'prior-reservation-mutated');assert.deepEqual(deferred.newReservations,[]);
 const done=ledger.advance(observed([A]),planner);assert.equal(done.complete,true);assert.equal(done.newReservations.length,2);assert.deepEqual(ledger.advance(observed([A]),planner).newReservations,[]);
});
