import {test} from 'node:test';import assert from 'node:assert/strict';
import {shapePienzaHills,createPienzaRegion} from '../assets/pienza-hills-bedding.mjs';
const N=100,size=5000,step=size/N;const at=(x,z)=>Math.round((z+size/2)/step)*(N+1)+Math.round((x+size/2)/step);
const points=[];for(let i=-1000;i<=1000;i+=20)points.push({x:i,z:0,y:420+i*.01,kind:'connector',segmentId:'pienza-close',segmentProgressMeters:i+1000});
for(let i=-1000;i<=1000;i+=20)points.push({x:i,z:650,y:40,kind:'gpx-route',segmentId:'foreign',segmentProgressMeters:i+1000});
test('synthetic Tuscan hill broadens a ridge while unrelated road remains untouched',()=>{
 const h=new Float32Array((N+1)**2).fill(20);const before=JSON.stringify(points);const r=shapePienzaHills({heights:h,gridSize:N,worldSize:size,samples:points});
 assert.ok(r.changed>0&&r.protectedVertices>0&&r.stamps>0);assert.equal(r.routeGeometryChanged,false);assert.equal(JSON.stringify(points),before);
 assert.ok(h[at(0,-100)]>365&&h[at(0,-500)]>300);assert.ok(h[at(0,-1500)]<40);assert.equal(h[at(0,650)],20);
 assert.ok(h[at(0,0)]<420);assert.equal(h[at(0,-2000)],20);
});
test('relocated synthetic Pienza inland envelope leaves unrelated western coast unchanged',()=>{
 const region=createPienzaRegion([{x:10200,z:5000,segmentId:'pienza-close'},{x:16800,z:10200,segmentId:'pienza-route'}]);
 assert.equal(region.shore(6000,2300),2300);assert.equal(region.height(6000,8000,10),10);
 assert.equal(region.shore(14000,10300),12700);assert.ok(region.height(14000,8000,5)>90);
 assert.equal(region.height(12800,2300,15),15);
});