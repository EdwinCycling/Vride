import test from 'node:test';import assert from 'node:assert/strict';import {shapeStelvioValleyBedding} from '../assets/stelvio-valley-bedding.mjs';
const samples=[{x:0,z:-400,y:104,segmentId:'stelvio-valley-return',segmentProgressMeters:1800},{x:0,z:0,y:100,segmentId:'stelvio-valley-return',segmentProgressMeters:3500},{x:0,z:400,y:96,segmentId:'stelvio-valley-return',segmentProgressMeters:5300},{x:200,z:-400,y:10,segmentId:'lower',segmentProgressMeters:0},{x:200,z:400,y:10,segmentId:'lower',segmentProgressMeters:800}];
test('Stelvio virtual flank raises only within intended window and protects other road',()=>{
 const gridSize=80,worldSize=2000,w=gridSize+1,h=new Float32Array(w*w).fill(5),snapshot=JSON.stringify(samples);
 const a=shapeStelvioValleyBedding({heights:h,gridSize,worldSize,samples,reach:400});
 const get=(x,z)=>h[Math.round((z+1000)/25)*w+Math.round((x+1000)/25)];
 assert.ok(a.changed>0&&a.protectedVertices>0);
 assert.ok(get(0,0)>40);assert.ok(get(0,0)<100);
 assert.equal(get(200,0),5);assert.equal(get(500,0),5);assert.equal(get(0,900),5);
 assert.ok(get(-150,0)>get(-300,0));assert.equal(JSON.stringify(samples),snapshot);
});
