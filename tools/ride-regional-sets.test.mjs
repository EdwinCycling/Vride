import test from 'node:test';
import assert from 'node:assert/strict';
import { planRouteSetPieces, regionalModelScale } from '../assets/ride-regional-sets.js';
const samples=[
 ...[4200,4250,4300,4400].map((s,i)=>({segmentId:'pine-hollow-mtb',segmentProgressMeters:s,x:i*20,z:0,y:14,tx:1,tz:0})),
 ...[50,100,150,250].map((s,i)=>({segmentId:'coast-east',segmentProgressMeters:s,x:i*50,z:535,y:4,tx:1,tz:0}))
];
const input={samples,ground:(x,z)=>z<300?14:z<560?4:-2,near:(x,z)=>({d:z<300?Math.abs(z):Math.abs(z-535)}),shore:()=>560,isWater:(x,z)=>z>580};
test('places mountain bike shelter away from lane and ferry below the natural shore',()=>{
 const s=planRouteSetPieces(input), hut=s.find(a=>a.kind==='mtb-hut'), ferry=s.find(a=>a.kind==='coast-ferry');
 assert.ok(hut&&ferry);
 assert.ok(Math.abs(hut.z)>=14);
 assert.ok(ferry.z>=590);
 assert.equal(ferry.y,0);
 assert.deepEqual(s,planRouteSetPieces(input));
});
test('refuses water under huts, shoreline under boats and neighbouring road overlap',()=>{
 assert.ok(!planRouteSetPieces({...input,isWater:()=>true}).some(a=>a.kind==='mtb-hut'));
 assert.ok(!planRouteSetPieces({...input,isWater:()=>false}).some(a=>a.kind==='coast-ferry'));
 assert.deepEqual(planRouteSetPieces({...input,near:()=>({d:4})}),[]);
});

test('a square livestock shelter cannot turn into a two-storey building when scaled',()=>{
 const box={x:2,y:2.6,z:2};
 const scale=regionalModelScale(box,9.4,'flanders-shed');
 assert.ok(scale*box.y<=3.35+1e-8);
 assert.equal(regionalModelScale({x:4,y:4,z:11},15,'coast-ferry'),15/11);
 assert.equal(regionalModelScale({x:0,y:0,z:0},15,'coast-ferry'),0);
});
