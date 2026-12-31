import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {extractPhysicalTriangleSlice,witnessTerrainSourceSlice} from '../assets/landscape-objects/placement-terrain-source-witness.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const digestGeometry=async s=>hash([[...s.positions],[...s.indices]]);
const digestRecords=async s=>hash(s);
const a={minX:-1,maxX:2,minZ:-1,maxZ:2};
const mesh=(ownerId='base')=>({ownerId,bounds:{minX:0,maxX:10,minZ:0,maxZ:10},
 positions:new Float32Array([0,2,0, 0,3,1, 1,4,0, 1,5,1, 9,0,9,10,0,9,9,0,10]),
 indices:new Uint32Array([0,1,2,1,3,2,4,5,6,0,0,0]),indexCount:9});
test('retains actual topology and source triangle ordinals, not stale index capacity',()=>{
 const s=extractPhysicalTriangleSlice({...mesh(),area:a});
 assert.deepEqual(s.sourceTriangles,[0,1]);assert.deepEqual([...s.indices],[0,1,2,1,3,2]);
 assert.deepEqual([...s.positions],[0,2,0,0,3,1,1,4,0,1,5,1]);
 assert.equal(s.positions.constructor,Float32Array);
});
test('world selection uses exact source matrix without changing original triangle positions',()=>{
 const p=mesh(),m=[1,0,0,0,0,1,0,0,0,0,1,0,-9,0,-9,1];
 const s=extractPhysicalTriangleSlice({...p,matrix:m,area:a});
 assert.deepEqual(s.sourceTriangles,[2]);assert.deepEqual([...s.positions],[9,0,9,10,0,9,9,0,10]);
 assert.deepEqual(s.matrix,m);
});
const witness=(expectedOwners,observedOwners,coverageComplete=true)=>witnessTerrainSourceSlice({key:'s',revision:'r1',area:a,expectedOwners,observedOwners,coverageComplete,digestGeometry,digestRecords});
test('exact separately provided base and replacement source owner buffers certify only with explicit coverage',async()=>{
 const b=mesh(),p=mesh('bank');
 assert.equal((await witness([b,p],[mesh(),mesh('bank')])).complete,true);
 assert.equal((await witness([b,p],[mesh(),mesh('bank')],false)).complete,false);
 assert.equal((await witness([b,p],[mesh()])).complete,false);
 assert.equal((await witness([b],[mesh(),mesh('bank')])).complete,false);
 const moved=mesh('bank');moved.positions[1]+=1;
 assert.equal((await witness([b,p],[mesh(),moved])).complete,false);
});
test('does not fill missing triangles from grid height or degenerate unused capacity',async()=>{
 const b=mesh();const observed=mesh();observed.indexCount=0;
 const r=await witness([b],[observed]);
 assert.equal(r.complete,false);assert.equal(r.digest,undefined);assert.match(r.reasons[0],/absent/);
 assert.throws(()=>extractPhysicalTriangleSlice({...b,indexCount:13,area:a}),/Invalid/);
});
