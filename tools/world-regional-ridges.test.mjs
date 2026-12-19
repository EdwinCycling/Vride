import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeRegionalRidges } from '../assets/world-regional-ridges.js';
const samples=(id,z=0)=>Array.from({length:121},(_,i)=>({x:i*15-900,z,y:100+i*.9,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:id}));
const grid=120,span=4800,step=span/grid,w=grid+1;
const run=(id,protectedLand=()=>false)=>{
 const heights=new Float32Array(w*w).fill(60);
 const closest=(x,z)=>({d:Math.min(Math.abs(z),Math.abs(z-650))});
 const audit=shapeRegionalRidges({heights,gridSize:grid,worldSize:span,samples:samples(id),nearest:closest,protectedLand});
 return {heights,audit};
};
test('middle-ground ridges are distinct by region and never alter the approach of any road',()=>{
 const g=run('greenfell-climb'),p=run('pine-hollow-mtb');
 assert.ok(g.audit.changed>15&&p.audit.changed>15);
 assert.ok(g.audit.maxRise>p.audit.maxRise);
 for(const {heights,audit} of [g,p]){
  assert.ok(audit.maxRise<=70);
  for(let z=0;z<w;z++){const m=z*step-span/2;if(Math.min(Math.abs(m),Math.abs(m-650))<=audit.protect){
   for(let x=0;x<w;x++)assert.equal(heights[z*w+x],60);
  }}
 }
});
test('water and unrelated regions retain the original shape',()=>{
 assert.equal(run('sahara-dunes').audit.changed,0);
 assert.equal(run('pine-hollow-mtb',()=>true).audit.changed,0);
});
