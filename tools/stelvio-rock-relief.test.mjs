import test from 'node:test';
import assert from 'node:assert/strict';
import {softenStelvioRockShoulders as soften} from '../assets/stelvio-rock-relief.js';

test('rounds high angular shoulders while preserving the asphalt triangle vertices and distant terrain',()=>{
 const gridSize=80,worldSize=800,w=gridSize+1, h=new Float32Array(w*w).fill(1000);
 const index=(x,z)=>(z/10+40)*w+x/10+40;
 h[index(70,0)]=1070;
 h[index(10,0)]=1050;
 h[index(190,0)]=1070;
 const samples=Array.from({length:29},(_,i)=>({x:0,z:-140+i*10,y:1000,segmentId:'stelvio-ai-climb',segmentProgressMeters:10000+i*10}));
 const stats=soften({heights:h,gridSize,worldSize,samples,nearest:(x,z)=>({d:Math.min(Math.abs(x),Math.abs(z-30)+45)})});
 assert.ok(stats.changed>0);assert.ok(h[index(70,0)]<1065&&h[index(70,0)]>=1052);
 assert.equal(h[index(10,0)],1050);assert.equal(h[index(190,0)],1070);
});
test('leaves protected side roads and non-Stelvio areas unchanged',()=>{
 const gridSize=30,worldSize=300,w=gridSize+1,h=new Float32Array(w*w).fill(980), i=15*w+21;h[i]=1070;
 const samples=[{x:0,z:0,y:970,segmentId:'stelvio-ai-climb',segmentProgressMeters:8400}];
 assert.equal(soften({heights:h,gridSize,worldSize,samples,nearest:()=>({d:10})}).changed,0);
 assert.equal(h[i],1070);
 assert.equal(soften({heights:h,gridSize,worldSize,samples:[{...samples[0],segmentId:'greenfell'}],nearest:()=>null}).changed,0);
});
