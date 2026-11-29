import test from 'node:test';
import assert from 'node:assert/strict';
import {splitRoadRange,roadChunkDistance,roadChunkAction} from '../assets/world-road-streaming.js';
test('road chunks cover a route section without gaps and include bends',()=>{
 const chunks=splitRoadRange(t=>[t*2000,Math.sin(t*Math.PI)*100],2000,.1,.9);
 assert.equal(chunks[0].from,.1);assert.equal(chunks.at(-1).to,.9);
 for(let i=1;i<chunks.length;i++)assert.equal(chunks[i-1].to,chunks[i].from);
 for(const chunk of chunks)for(let j=0;j<=20;j++){const t=chunk.from+(chunk.to-chunk.from)*j/20;const x=t*2000,z=Math.sin(t*Math.PI)*100;assert.ok(x>=chunk.minX&&x<=chunk.maxX&&z>=chunk.minZ&&z<=chunk.maxZ);}
});
test('chunks load near, remain in the buffer, unload far and load again on return',()=>{
 const chunk={minX:0,maxX:400,minZ:0,maxZ:100};
 assert.equal(roadChunkAction(roadChunkDistance(chunk,100,50),false),'load');
 assert.equal(roadChunkAction(3200,true),'keep');assert.equal(roadChunkAction(3601,true),'unload');
 assert.equal(roadChunkAction(3200,false),'keep');assert.equal(roadChunkAction(2999,false),'load');
});
