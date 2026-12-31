import test from 'node:test';
import assert from 'node:assert/strict';
import {collectRoadSourceWitness} from '../assets/landscape-objects/placement-road-source-witness.mjs';
const matrix=()=>Array.from({length:16},(_,i)=>i%5===0?1:0);
const geom=(offset=0)=>({attributes:{position:{array:new Float32Array([0,0,0,1,0,0,0,offset,1])}},index:{array:new Uint32Array([0,1,2])},drawRange:{start:0,count:Infinity}});
const desc=(id)=>({ownerId:id,segmentId:id,from:0,to:1,minX:0,maxX:1,minZ:0,maxZ:1});
const part=(kind,offset=0)=>({kind,geometry:geom(offset),matrix:matrix()});
const sources=[desc('b'),desc('a')];

test('regenerates only required CPU source chunks, hashes actual triangles, compares resident meshes, disposes scratch and preserves exact source identity',async()=>{
 let disposed=0,builds=[],yields=0;const args={key:'finish-road',revision:'source-r1',descriptors:sources,maxChunks:2,buildScratch:async d=>{builds.push(d.ownerId);return {parts:[part('road'),part('verge')],dispose:()=>disposed++};},readResident:async d=>d.ownerId==='a'?[part('road'),part('verge')]:null,yieldChunk:async()=>yields++};
 const result=await collectRoadSourceWitness(args);assert.deepEqual(builds,['a','b']);assert.equal(disposed,2);assert.equal(yields,2);assert.equal(result.sourceSlice.complete,true);assert.equal(result.sourceSlice.kind,'road');assert.equal(result.sourceSlice.ownerIds.length,4);assert.match(result.sourceSlice.digest,/^[0-9a-f]{64}$/);assert.equal(result.chunks[0].residentState,'exact');assert.equal(result.chunks[1].residentState,'not-resident');assert.deepEqual(result.unresolved,[]);
 const repeat=await collectRoadSourceWitness({...args,descriptors:[...sources].reverse(),readResident:async()=>null});assert.equal(repeat.sourceSlice.digest,result.sourceSlice.digest);
});
test('wrong resident geometry or owner transform fails closed; incomplete source never becomes a complete witness',async()=>{
 const args={key:'finish-road',revision:'source-r1',descriptors:[desc('a')],maxChunks:1,buildScratch:async()=>({parts:[part('road')],dispose(){}})};
 const mismatch=await collectRoadSourceWitness({...args,readResident:async()=>[part('road',.5)]});assert.equal(mismatch.sourceSlice.complete,false);assert.equal(mismatch.sourceSlice.digest,null);assert.equal(mismatch.chunks[0].residentState,'mismatch');assert.equal(mismatch.unresolved[0].reason,'resident-source-mismatch');
 const shifted=part('road');shifted.matrix[12]=.01;assert.equal((await collectRoadSourceWitness({...args,readResident:async()=>[shifted]})).sourceSlice.complete,false);
});
test('budget and missing actual road/invalid part defer without mounting; explicit empty source allowed only known descriptor list',async()=>{
 let built=0,disposed=0;const args={key:'slice',revision:'source-r1',descriptors:sources,maxChunks:1,buildScratch:async()=>{built++;return {parts:[part('verge')],dispose:()=>disposed++}}};
 const r=await collectRoadSourceWitness(args);assert.equal(built,1);assert.equal(disposed,1);assert.equal(r.sourceSlice.complete,false);assert.deepEqual(r.unresolved.map(x=>x.reason),['source-build-invalid','chunk-budget']);
 const empty=await collectRoadSourceWitness({...args,descriptors:[]});assert.equal(empty.sourceSlice.complete,true);assert.deepEqual(empty.sourceSlice.ownerIds,[]);assert.match(empty.sourceSlice.digest,/^[0-9a-f]{64}$/);
 await assert.rejects(collectRoadSourceWitness({...args,descriptors:[desc('a'),desc('a')]}));
});
