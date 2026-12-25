import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeStelvioShoulder} from '../assets/stelvio-shoulder-terrain.mjs';

function fixture(){
 const gridSize=200,worldSize=4000,stride=gridSize+1,heights=new Float32Array(stride*stride);
 const segment={id:'stelvio-ai-climb',lengthMeters:1000};
 const index=(x,z)=>Math.round((z+worldSize/2)/20)*stride+Math.round((x+worldSize/2)/20);
 const nearest=(x,z,r)=>{const d=Math.hypot(x-Math.max(0,Math.min(1000,x)),z);return d<=r?{d}:null;};
 const options={heights,gridSize,worldSize,segments:[segment],frameAt:(_,m)=>({x:m,z:0}),elevationAt:()=>1200,nearest,noise:()=>.5};
 return {options,heights,index};
}

test('continuous shoulder has no individual circular caps along a straight road',()=>{
 const {options,heights,index}=fixture();
 const stats=shapeStelvioShoulder(options);
 assert.ok(stats.changed>0&&stats.spans>10);
 const values=[200,300,400,500,600,700,800].map(x=>heights[index(x,400)]);
 assert.ok(Math.max(...values)-Math.min(...values)<.1);
 assert.equal(heights[index(500,0)],0,'road grid remains untouched');
 assert.equal(heights[index(500,20)],0,'road-adjacent grid remains untouched');
});

test('the shoulder fades to the old terrain at its outer limit',()=>{
 const {options,heights,index}=fixture();
 shapeStelvioShoulder(options);
 const at=d=>heights[index(500,d)];
 assert.ok(at(900)>at(1100)&&at(1100)>at(1220));
 assert.ok(at(1280)<5);
 assert.equal(at(1300),0);
 assert.equal(at(1400),0);
});

test('protects neighbouring roads and land and ignores other segments',()=>{
 const {options,heights,index}=fixture();
 options.nearest=(x,z,r)=>{const d=Math.min(Math.abs(z),Math.abs(z-400));return d<=r?{d}:null;};
 options.protectedLand=(x,z)=>x<0;
 options.segments.push({id:'another-route',lengthMeters:1000});
 shapeStelvioShoulder(options);
 assert.equal(heights[index(500,400)],0);
 assert.equal(heights[index(-200,200)],0);
 assert.ok(heights[index(500,700)]>0);
});
