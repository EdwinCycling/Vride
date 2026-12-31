import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createStaticSourceRegistry,WORLD_STATIC_FAMILIES} from '../assets/landscape-objects/placement-static-source-registry.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const digestRecords=async r=>hash(r);
const area={minX:0,maxX:10,minZ:0,maxZ:10},envelope={minX:-20,maxX:50,minZ:-20,maxZ:50};
const owner=(id,x=0)=>({ownerId:id,reservationMode:'geometry-obstacle-only',reservations:[],shapeDigest:hash('actual geometry '+id),matrix:[1,0,0,0,0,1,0,0,0,0,1,0,x,0,0,1],bounds:{minX:x,maxX:x+1,minZ:0,maxZ:1}});
const inventory=(family,expected=[],observed=expected)=>({family,revision:'source-r1',complete:true,envelope,expected,observed});
const make=(inventories,families=['a','b'])=>createStaticSourceRegistry({revision:'source-r1',families,inventories,digestRecords});
const observe=r=>r.observe({key:'s',area});
test('all explicitly complete source families and exact owner digests certify',async()=>{
 const p=owner('A'),q=owner('B',30),r=owner('C',10);
 const got=await observe(make([inventory('b',[r]),inventory('a',[q,p])]));
 assert.equal(got.complete,true);assert.deepEqual(got.ownerIds,['A','C']);
 assert.equal(got.digest,hash([p,r]));
});
test('explicit empty source family is valid; absent and renderer-empty are not',async()=>{
 assert.equal((await observe(make([inventory('a'),inventory('b')]))).complete,true);
 const absent=await observe(make([inventory('a')]));
 assert.equal(absent.complete,false);assert.equal(absent.digest,undefined);assert.deepEqual(absent.reasons,[{family:'b',reason:'inventory-incomplete'}]);
 const incomplete={...inventory('b'),complete:false};
 assert.equal((await observe(make([inventory('a'),incomplete]))).complete,false);
});
test('missing owner, moved owner, new owner, incomplete/wrong source envelope all defer',async()=>{
 const p=owner('A'),q=owner('B',30),moved=owner('B',8);
 for(const [a,why] of [[inventory('a',[p],[]),'owner-missing'],
 [inventory('a',[q],[moved]),'owner-geometry-mismatch'],
 [inventory('a',[],[p]),'unexpected-owner'],
 [{...inventory('a'),revision:'other'},'inventory-incomplete'],
 [{...inventory('a'),envelope:{minX:2,maxX:50,minZ:-20,maxZ:50}},'inventory-incomplete']]){
  const got=await observe(make([a,inventory('b')]));assert.equal(got.complete,false);assert.ok(got.reasons.some(v=>v.reason===why));
 }
});
test('immutable source snapshot is unaffected by later caller mutations or source order',async()=>{
 const p=owner('A'),i=inventory('a',[p]),j=inventory('b',[owner('B')]);
 const t=make([i,j]),before=await observe(t);p.matrix[12]=100;i.complete=false;
 assert.deepEqual(await observe(t),before);
 assert.deepEqual(await observe(make([inventory('b',[owner('B')]),inventory('a',[owner('A')])])),before);
});
test('all seven concrete WORLD families explicitly required and duplicates prohibited',async()=>{
 const empty=WORLD_STATIC_FAMILIES.map(f=>inventory(f));
 const makeWorld=i=>make(i,WORLD_STATIC_FAMILIES);
 const got=await observe(makeWorld(empty.slice(0,-1)));assert.equal(got.complete,false);
 assert.equal(got.reasons[0].family,'roadside-static-structures');
 assert.throws(()=>make([inventory('a',[owner('A')]),inventory('b',[owner('A')])]),/duplicate/);
});

test('explicit legacy reservation metadata is bound to the exact owner digest',async()=>{
 const p={...owner('A'),reservationMode:'explicit',reservations:[{reservationId:'A:old-block',ownerId:'A',sourceOrder:0,x:0,z:0,width:1,depth:1,yaw:0,kind:'existing'}]};
 assert.equal((await observe(make([inventory('a',[p]),inventory('b')]))).complete,true);
 const moved=structuredClone(p);moved.reservations[0].x=.1;
 assert.equal((await observe(make([inventory('a',[p],[moved]),inventory('b')]))).complete,false);
 const missing=owner('B');delete missing.reservations;
 assert.throws(()=>make([inventory('a',[missing]),inventory('b')]),/Invalid/);
 const foreign=structuredClone(p);foreign.reservations[0].ownerId='B';
 assert.throws(()=>make([inventory('a',[foreign]),inventory('b')]),/Invalid/);
 const unknownOrder=structuredClone(p);delete unknownOrder.reservations[0].sourceOrder;
 assert.throws(()=>make([inventory('a',[unknownOrder]),inventory('b')]),/Invalid/);
});
