import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planBorderlandsFarmMargin} from '../assets/borderlands-farm-margin.mjs';
const samples=Array.from({length:501},(_,i)=>({segmentId:'tuesday-border-route',segmentProgressMeters:5200+i,x:5200+i,z:0,y:100,tx:1,tz:0}));
const args={samples,nearest:(x,z)=>({d:Math.abs(z),y:100}),ground:()=>100};
test('bounded deterministic two-course boundary and short field vegetation',()=>{
 const p=planBorderlandsFarmMargin(args);assert.ok(p.stones.length>40&&p.stones.length<80);assert.ok(p.plants.length>=8&&p.plants.length<=16);assert.deepEqual(p,planBorderlandsFarmMargin(args));
 for(const a of [...p.stones,...p.plants]){assert.ok(Math.abs(a.station-5443)<=70);assert.ok(Math.abs(a.z)-a.radius>=8);assert.ok(a.y>=99.96&&a.y<=100.31);}
 assert.ok(p.plants.every(p=>p.range==='short'&&p.height<1.6));
});
test('reject other route, wet or steep ground, road obstruction and occupied plots',()=>{
 const empty={plants:[],stones:[],footprints:[]};
 for(const a of [{samples:samples.map(p=>({...p,segmentId:'pienza-route'}))},{water:()=>true},{nearest:()=>({d:6,y:100})},{ground:(x,z)=>100+z*2},{occupied:[{x:5443,z:0,radius:180}]}]){const p=planBorderlandsFarmMargin({...args,...a});assert.equal(p.stones.length,0);assert.equal(p.plants.length,0);assert.equal(p.footprints.length,0);}
});
