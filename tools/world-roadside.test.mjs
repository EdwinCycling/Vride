import test from 'node:test';
import assert from 'node:assert/strict';
import { roadsideCandidates } from '../assets/world-roadside.js';
test('roadside features pick one stable sample per road station and skip trails and distant roads',()=>{
 const p=(segmentId,station,x,kind='road')=>({segmentId,segmentProgressMeters:station,x,z:0,kind});
 const result=roadsideCandidates([p('a',69,10),p('a',71,11),p('a',140,20),p('b',70,25),p('trail',70,12,'trail'),p('far',70,900)],0,0,100,70);
 assert.equal(result.length,3); assert.deepEqual(result.map(v=>v.segmentId),['a','a','b']);
 assert.ok(result.every(v=>v.kind!=='trail'));
});
test('no samples produces no roadside features',()=>assert.deepEqual(roadsideCandidates([],0,0),[]));
