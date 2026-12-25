import test from 'node:test';
import assert from 'node:assert/strict';
import {blendDetachedBayPienzaRelief} from '../assets/bay-pienza-landscape.mjs';
const grid={x0:7777,z0:5130,nx:75,nz:75,step:40},W=grid.nx+1;
const pos=(i,j)=>[grid.x0+i*grid.step,grid.z0+j*grid.step];
const chain=(id,y,x)=>Array.from({length:301},(_,i)=>({x,z:5430+i*10,y,segmentId:id,kind:'gpx-route',segmentProgressMeters:i*10+10500,tx:0,tz:1}));
test('synthetic low/high slope transition becomes smooth while original roads, water and external land stay byte-identical',()=>{
 const samples=[...chain('tuesday-flanders-route',103,9277),...chain('bay-to-pienza-high',325,9757),...chain('pienza-close',470,10277),...chain('protected-foreign',180,8257)];
 const H=new Float32Array(W*(grid.nz+1));for(let j=0;j<=grid.nz;j++)for(let i=0;i<=grid.nx;i++){const [x,z]=pos(i,j);H[j*W+i]=x<9517?102:x<10017?324:469;}
 const before=H.slice(),snap=JSON.stringify(samples);const protectedLand=(x,z)=>z>7600;
 function angularity(data){let a=0;for(let j=1;j<grid.nz;j++)for(let i=1;i<grid.nx;i++){const [x,z]=pos(i,j);if(Math.abs(z-6630)>300||x<9277||x>10277)continue;const k=j*W+i;a+=Math.abs(data[k-1]-2*data[k]+data[k+1]);}return a;}
 const audit=blendDetachedBayPienzaRelief({heights:H,coarseGrid:grid,worldSamples:samples,protectedLand});assert.ok(audit.synthetic&&audit.changed>0);assert.ok(angularity(H)<angularity(before)*.70, [angularity(before),angularity(H)]);
 assert.equal(JSON.stringify(samples),snap);for(let j=0;j<=grid.nz;j++)for(let i=0;i<=grid.nx;i++){const [x,z]=pos(i,j);if([9277,9757,10277,8257].some(r=>Math.hypot(x-r,Math.max(5430-z,0,z-8430))<=audit.guard)||protectedLand(x,z)||Math.hypot(x-9277,z-6630)>1900)assert.equal(H[j*W+i],before[j*W+i]);}
});
test('without a detached gateway in this local region, do not reshape an unrelated terrain',()=>{const H=new Float32Array(W*(grid.nz+1)).fill(1),before=H.slice();assert.equal(blendDetachedBayPienzaRelief({heights:H,coarseGrid:grid,worldSamples:chain('tuesday-flanders-route',103,9277)}).changed,0);assert.deepEqual(H,before);});
