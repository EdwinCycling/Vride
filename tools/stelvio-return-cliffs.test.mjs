import {test} from 'node:test';
import assert from 'node:assert/strict';
import {softenStelvioReturnCliffs} from '../assets/stelvio-return-cliffs.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
test('synthetic valley cliff broadens while roadway and other-road support vertices remain exact',()=>{
 const g=80, size=4000,step=size/g,w=g+1,H=new Float32Array(w*w),samples=[];
 for(let z=0;z<=g;z++)for(let x=0;x<=g;x++)H[z*w+x]=x>=50?620:40;
 for(let i=0;i<=40;i++)samples.push({x:0,z:-1000+i*50,y:150,segmentId:'stelvio-valley-return',segmentProgressMeters:8750+i*90});
 for(let i=0;i<=40;i++)samples.push({x:800,z:-1000+i*50,y:620,segmentId:'surveyed-road',segmentProgressMeters:i*50});
 const roads=makeRoadIndex(samples),original=H.slice(); const stats=softenStelvioReturnCliffs({heights:H,gridSize:g,worldSize:size,samples,nearest:roads.nearest,protectedLand:(x,z)=>z>1500});
 assert.ok(stats.changed>100&&stats.raised>0&&stats.lowered>0);assert.ok(stats.minRoadDistance>=stats.guard);assert.equal(stats.routeGeometryChanged,false);
 for(let z=0;z<=g;z++)for(let x=0;x<=g;x++){const wx=x*step-size/2,wz=z*step-size/2,n=roads.nearest(wx,wz,500);if(n?.d<=stats.guard||wz>1500)assert.equal(H[z*w+x],original[z*w+x]);}
 const row=40*w;assert.ok(H[row+50]-H[row+49]<original[row+50]-original[row+49],`cliff ${H[row+50]-H[row+49]}`);
});
