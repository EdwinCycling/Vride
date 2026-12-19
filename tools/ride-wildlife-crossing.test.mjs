import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {crossingCandidates,validateWildlifeCrossing,wildlifeCrossingPose,wildlifeFlyoverPose,canUseWorldWildlifeCrossing,WILDLIFE_CROSSING} from '../assets/ride-wildlife-crossing.js';
import {createRoadsideLife,planRoadsideLife} from '../assets/ride-roadside-life.js';
const plan={key:'test',station:250,side:1};
const base={position:130,maxMeters:400,movingForward:true,speedMps:11,canUse:()=>true,
 roadAt:d=>({kind:'gpx-route',x:d,z:0,y:.01*d,tx:1,tz:0}),
 groundAt:(x,z)=>.01*x-(Math.abs(z)>4?.15:.04),roadClearance:(x,z)=>Math.abs(z),
 isWater:()=>false,surfaceY:(d,n)=>Math.abs(n)<=4?.01*d:undefined};
test('determinism, seeded variety and rarity across longer rides',()=>{
 const count=(r)=>Array.from({length:501},(_,n)=>crossingCandidates(r,'pienza',n*20)).flat();
 const all=Array.from({length:40},(_,i)=>count('r'+i)).flat();
 assert.deepEqual(count('r0'),count('r0'));
 assert.notDeepEqual(count('r0'),count('r1'));
 assert.ok(all.length>20);
 const unique=new Map(all.map(p=>[p.key,p]));
 assert.ok(unique.size<100&&unique.size>12,unique.size);
 assert.deepEqual(new Set([...unique.values()].map(p=>p.type)),new Set(['bird','hare']));
 assert.deepEqual(new Set([...unique.values()].map(p=>p.side)),new Set([-1,1]));
 assert.ok(!crossingCandidates('r0',null,100).length);
 const species=(region)=>Array.from({length:72},(_,n)=>planRoadsideLife('indoor',n,region)).filter(p=>p?.kind==='wildlife').map(p=>p.species);
 assert.notDeepEqual(species('coastal'),species('woodland'));
});
test('rejects junction, tailwind speed, pause, bridge, steepness, wet verges and unknown roads',()=>{
 assert.ok(validateWildlifeCrossing(plan,base));
 for(const options of [
  {canUse:undefined},{canUse:()=>false},{speedMps:41},{speedMps:40,position:157},
  {paused:true},{movingForward:false},{position:200},{maxMeters:267},{isWater:()=>true},
  {roadAt:d=>({...base.roadAt(d),kind:'deck'})},{roadAt:d=>({...base.roadAt(d),kind:'trail'})},
  {roadAt:d=>({...base.roadAt(d),tx:d>250?.98:1})},{roadAt:d=>({...base.roadAt(d),y:.09*d})},
  {surfaceY:()=>undefined},{groundAt:()=>NaN},{roadClearance:()=>0}])
  assert.equal(validateWildlifeCrossing(plan,{...base,...options}),null,JSON.stringify(options));
});
test('full controlled crossing follows the road in the middle and terrain at both ends',()=>{
 const c=validateWildlifeCrossing(plan,base), a=wildlifeCrossingPose(plan,0,c), b=wildlifeCrossingPose(plan,.5,c), d=wildlifeCrossingPose(plan,1,c);
 assert.deepEqual([a.z,b.z,d.z],[8,0,-8]);
 assert.deepEqual([a.y,b.y,d.y],[2.35,2.5,2.35]);
 assert.equal(WILDLIFE_CROSSING.duration,2.05);
});
test('bird approaches from in front, crosses to behind and keeps at least 4.8 m altitude above road or ground',()=>{
 const poses=Array.from({length:21},(_,i)=>wildlifeFlyoverPose(plan,i/20,base));
 assert.deepEqual([poses[0].x,poses.at(-1).x],[280,118]);
 for(const p of poses){
  assert.ok(p.y>=Math.max(base.roadAt(p.x).y,base.groundAt(p.x,p.z))+4.8-1e-8);
  assert.ok(Number.isFinite(p.yaw));
 }
 assert.ok(poses[0].z>0&&poses.at(-1).z<0);
});
test('mounts once, responds to pause, and does not remount on restart or low detail',()=>{
 const scene=new T.Scene(), api=createRoadsideLife(T,{scene,...base});
 let p,rideId='state';
 for(let i=0;i<2200&&!p;i+=4)p=crossingCandidates(rideId,'trial',i).find(x=>x.type==='hare');
 assert.ok(p);
 const options={rideId,position:p.station-110,detail:15,time:1,
 crossing:{routeKey:'trial',movingForward:true,speedMps:11,canUse:()=>true,surfaceY:base.surfaceY}};
 api.update(options);
 assert.ok(api.crossingActive());
 assert.equal(scene.getObjectsByProperty('name','Visual hare crossing').length,1);
 api.update({...options,time:2,crossing:{...options.crossing,paused:true}});
 assert.equal(api.crossingActive(),false);
 api.update({...options,time:3});assert.equal(api.crossingActive(),false);
 api.update({...options,time:4,rideId:undefined});assert.equal(api.crossingActive(),false);
});


test('world crossing opt-in refuses close riders, switches, sand and segment joints',()=>{
 const center={id:'pienza-route',kind:'gpx-route',ratio:.44};
 const cfg={center,before:{...center,ratio:.40},after:{...center,ratio:.48},segmentLength:1800};
 assert.ok(canUseWorldWildlifeCrossing(cfg));
 assert.equal(canUseWorldWildlifeCrossing({...cfg,pacerNear:true}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,liveRider:true}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,joinNear:true}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,before:{...center,id:'unfamiliar'}}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,center:{...center,kind:'deck'}}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,after:{...center,ratio:.995}}),false);
 assert.equal(canUseWorldWildlifeCrossing({...cfg,center:{...center,id:'pine-hollow-mtb'}}),false);
});
