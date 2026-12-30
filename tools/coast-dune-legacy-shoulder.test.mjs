import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {coastCycleLegacyShoulderIndices,coastDuneLegacyShoulderIndices} from '../assets/simulated-coast-cycle-surface.mjs';
import {mountSimulatedCutWalls} from '../assets/simulated-road-structures.mjs';
const points=Array.from({length:6},(_,i)=>({x:0,y:2,z:i*4})),rights=points.map(()=>({x:1,z:0}));
const index=new Uint32Array(30);for(let i=0;i<5;i++)index.set([2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2],i*6);
const positions=new T.Float32BufferAttribute(points.flatMap(p=>[-6.8,p.y,p.z,-3.5,p.y,p.z]),3);
const plan={isNarrowAtRow:i=>i===0};
const actual={side:-1,positions,shoulderSpans:new Uint8Array([3,3,2,3,3]),bridgeRows:new Uint8Array([0,0,0,0,1,0]),habitatAt:(x,z)=>z===6?2:1};
test('dune suppresses only actual owner side, preserves old narrow, bridge rows and opposite side',()=>{
 const old=coastCycleLegacyShoulderIndices(index,plan),v=coastDuneLegacyShoulderIndices(old.indices,actual);
 assert.equal(old.omittedSpans,1);assert.equal(v.omittedSpans,1);assert.deepEqual([...v.indices],[...index.slice(12)]);
 const other=coastDuneLegacyShoulderIndices(old.indices,{...actual,side:1});assert.equal(other.omittedSpans,2);
});
test('unmapped, paved, water, building or mixed midpoint source never suppresses legacy indices; malformed geometry fails closed',()=>{
 const old=coastCycleLegacyShoulderIndices(index,plan).indices;
 for(const c of [0,4,5,6,7,8,9,10])assert.equal(coastDuneLegacyShoulderIndices(old,{...actual,habitatAt:(x,z)=>z===6?c:2}).omittedSpans,0);
 const bad=new Uint32Array([0,1,3,1,3,2]);assert.equal(coastDuneLegacyShoulderIndices(bad,actual).indices,bad);
 assert.equal(coastDuneLegacyShoulderIndices(old,{...actual,bridgeRows:new Uint8Array(2)}).indices,old);
});
test('actual cut builder records ownership only for emitted physical shoulder spans, none for skipped or noncoastal',()=>{
 const make=coastal=>mountSimulatedCutWalls(T,new T.Scene(),points,rights,()=>1,{coastal,skipSpanAt:i=>i===2});
 const c=make(true),a=make(false);assert.deepEqual([...c.shoulderOwnerSpans],[3,3,0,3,3]);assert.equal(a.shoulderOwnerSpans,null);
 const mesh=c.group.children.find(m=>m.material===c.shoulderMaterial);assert(mesh);assert.equal(mesh.geometry.attributes.position.count,4*2*6);
});
