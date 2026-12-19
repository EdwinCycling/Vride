import test from 'node:test';
import assert from 'node:assert/strict';
import { planRouteSetPieces } from '../assets/ride-regional-sets.js';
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
