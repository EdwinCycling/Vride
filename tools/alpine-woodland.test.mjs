import test from 'node:test';
import assert from 'node:assert/strict';
import {planAlpineGroves} from '../assets/alpine-woodland.mjs';

const samples=Array.from({length:501},(_,i)=>({segmentId:'stelvio-ai-climb',segmentProgressMeters:i*4,x:i*4,z:0,tx:1,tz:0}));
const nearest=(x,z,r)=>Math.abs(z)<=r?{d:Math.abs(z)}:null;
test('woodland is deterministic, separated and clear of all roads and existing trees',()=>{
 const existing=[[450,200,70]],args={samples,nearest,ground:()=>200,existing,protectedLand:(x,z)=>x>1500};
 const trees=planAlpineGroves(args);
 assert.ok(trees.length>0&&trees.length<=210);
 assert.deepEqual(trees,planAlpineGroves(args));
 for(let i=0;i<trees.length;i++){
  const a=trees[i];
  assert.ok(Math.abs(a.z)>=15&&a.x<=1500&&Math.hypot(a.x-450,a.z-70)>=6.2);
  for(const b of trees.slice(0,i))assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=6.2);
 }
});
test('steep, submerged, high or unrelated land receives no trees',()=>{
 for(const ground of [()=>-1,()=>1200,(x,z)=>200+x*2])
  assert.deepEqual(planAlpineGroves({samples,nearest,ground}),[]);
 assert.deepEqual(planAlpineGroves({samples:samples.map(p=>({...p,segmentId:'other'})),nearest,ground:()=>200}),[]);
});
