import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditWorldRoadContact} from '../assets/world-road-contact-audit.mjs';

const segment={id:'road',kind:'connector',lengthMeters:8};
const surface=(ref,lane,out)=>Object.assign(out,{x:ref.ratio*8,y:5,z:lane});
const earth={segmentId:'road',positions:Float32Array.from([0,4.9,-4,8,4.9,-4,0,4.9,4,8,4.9,4]),
  indices:Uint16Array.from([0,1,2,1,3,2])};

test('contact audit distinguishes real earth, bridges, uncovered spans and buried pavement',async()=>{
 const base={segment,surface,ground:()=>0,spacing:4};
 const uncovered=await auditWorldRoadContact(base);
 assert.equal(uncovered.checks,15);
 assert.equal(uncovered.uncovered,3);
 assert.deepEqual(uncovered.uncoveredRuns,[{from:0,to:8,maxGap:5}]);
 const supported=await auditWorldRoadContact({...base,supports:[earth]});
 assert.equal(supported.earth,3);
 assert.equal(supported.uncovered,0);
 const bridge=await auditWorldRoadContact({...base,bridges:[{segmentId:'road',from:0,to:8}]});
 assert.equal(bridge.bridge,3);
 const wood=await auditWorldRoadContact({...base,surface:(ref,lane,out)=>({...surface(ref,lane,out),kind:'deck'})});
 assert.equal(wood.bridge,3);
 const buried=await auditWorldRoadContact({...base,ground:()=>5.1});
 assert.equal(buried.belowGround,15);
 assert.equal(buried.uncovered,0);
});

test('contact audit reports missing pavement and ignores distant or low earth',async()=>{
 const r=await auditWorldRoadContact({segment,spacing:4,ground:()=>0,
   surface:(ref,lane,out)=>ref.ratio===.5?null:surface(ref,lane,out),
   supports:[{...earth,segmentId:'other',positions:Float32Array.from(earth.positions,(v,i)=>i%3===0?v+20:v)},{...earth,positions:Float32Array.from(earth.positions,(v,i)=>i%3===1?0:v)}]});
 assert.equal(r.missing,5);
 assert.equal(r.uncovered,2);
 await assert.rejects(auditWorldRoadContact({segment,surface,ground:()=>0,spacing:0}),RangeError);
});

test('an adjoining segment can provide real support at a shared junction',async()=>{
 const r=await auditWorldRoadContact({segment,surface,ground:()=>0,spacing:4,supports:[{...earth,segmentId:'adjoining'}]});
 assert.equal(r.earth,3);
 assert.equal(r.uncovered,0);
});

test('only centimetre-scale mesh seams are accepted at a shared endpoint',async()=>{
 const shifted=offset=>(ref,lane,out)=>({...surface(ref,lane,out),x:ref.ratio*8-offset});
 const near=await auditWorldRoadContact({segment,surface:shifted(.01),ground:()=>0,supports:[earth]});
 const far=await auditWorldRoadContact({segment,surface:shifted(.1),ground:()=>0,supports:[earth]});
 assert.equal(near.uncovered,0);
 assert.equal(far.uncovered,1);
});
