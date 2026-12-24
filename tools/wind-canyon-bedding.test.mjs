import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shapeWindCanyonBedding} from '../assets/wind-canyon-bedding.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
const gridSize=160,worldSize=3200,w=gridSize+1,cell=worldSize/gridSize;
const grid=(x,z)=>(Math.round((z+worldSize/2)/cell))*w+Math.round((x+worldSize/2)/cell);
const route=[];
for(let x=-1000;x<=1000;x+=5)route.push({x,y:12,z:0,tx:1,tz:0,kind:'wind',segmentId:'windy-canyon',segmentProgressMeters:x+1000});
for(let x=-80;x<=80;x+=5)route.push({x,y:11,z:200,tx:1,tz:0,kind:'coast',segmentId:'other',segmentProgressMeters:x+80});
const index=makeRoadIndex(route);
function bed(){const heights=new Float32Array(w*w).fill(100);for(let z=-40;z<=40;z+=20)for(let x=-1000;x<=1000;x+=20)heights[grid(x,z)]=3;return heights;}
test('near road floor is restored, steep valley shoulders soften, far/water/other road unchanged',()=>{
 const heights=bed(),original=heights.slice();
 const result=shapeWindCanyonBedding({heights,gridSize,worldSize,samples:route,nearest:index.nearest,protectedLand:(x,z)=>z< -120});
 assert.ok(result.raised>0&&result.lowered>0);
 assert.ok(Math.abs(heights[grid(0,0)]-11.38)<.01);
 assert.ok(heights[grid(0,100)]<55 && heights[grid(0,100)]>20);
 for(const [x,z] of [[0,400],[0,200],[0,-140],[-1000,0],[1000,0]])assert.equal(heights[grid(x,z)],original[grid(x,z)],`${x},${z}`);
 fitRoadbed({heights,gridSize,worldSize,samples:route});
 assert.ok(heights[grid(0,0)]>10.9&&heights[grid(0,0)]<12);
});
test('route data not modified',()=>{const before=JSON.stringify(route);shapeWindCanyonBedding({heights:bed(),gridSize,worldSize,samples:route,nearest:index.nearest});assert.equal(JSON.stringify(route),before);});

test('wind road gets opt-in physical support for gaps without affecting other routes',()=>{
 const samples=route.filter(p=>Math.abs(p.x)<160);
 const args={samples,index:makeRoadIndex(samples),groundHeight:()=>9};
 assert.equal(buildStelvioRoadSupports(args).length,0);
 const supported=buildStelvioRoadSupports({...args,additionalIds:['windy-canyon']});
 assert.ok(supported.length>0&&supported.every(r=>r.segmentId==='windy-canyon'&&r.omitted===0&&r.supported>0));
 assert.ok(supported.every(r=>r.positions.every(Number.isFinite)));
 for(const row of supported)for(let i=1;i<row.positions.length;i+=3)assert.ok(row.positions[i]<12.05);
 assert.ok(supported.some(r=>r.positions.some((v,i)=>i%3===1&&v<9)));
});
