import test from 'node:test';
import assert from 'node:assert/strict';
import { createRaceSimulation, stepRaceSimulation, getRaceDraftFactor } from '../assets/race-simulation.js';

const mod=(n,m)=>((n%m)+m)%m;
const shortest=(a,b,len)=>mod(b-a+len/2,len)-len/2;
const gap=(r,a,b)=>shortest(a.distanceMeters,b.distanceMeters,r.courseLengthMeters);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`);
const race=(opts={})=>createRaceSimulation({seed:401,courseLengthMeters:2500,aiCount:1,attackIntensity:0,...opts});
function measured(r, dt, speed, targetLateralMeters, otherOpts={}){
  const u=r.riders[0],distanceMeters=u.distanceMeters+speed*dt;
  stepRaceSimulation(r,{dtSeconds:dt,playerState:{distanceMeters,speedMps:speed,powerWatts:240,targetLateralMeters},...otherOpts});
  near(u.distanceMeters,distanceMeters);near(u.speedMps,speed);near(u.powerWatts,240);
}
function clearance(r){
  const v=r.riders.filter(x=>!x.finished);
  for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++){
    const a=v[i],b=v[j],g=Math.abs(gap(r,a,b)),side=Math.abs(a.lateralMeters-b.lateralMeters);
    assert.ok(g>=2.1999||side>=.95,`gap ${g} m and lateral ${side} m: ${a.id} vs ${b.id}`);
  }
}
function setup(r, x=.83){
  Object.assign(r.riders[0],{distanceMeters:500,lateralMeters:0,speedMps:9.5});
  const bot=r.riders[1];
  Object.assign(bot,{distanceMeters:494,lateralMeters:x,speedMps:9.5,profile:{...bot.profile,ftpWatts:272}});
  return bot;
}

test('a nearby rider searches laterally, then commits to the same wheel for successive seconds',()=>{
  const r=race(), bot=setup(r);let firstSeek=false,hold=0;
  for(let i=0;i<180;i++){
    measured(r,.1,9.5,0);
    if(bot.packMotion.mode==='seek')firstSeek=true;
    if(bot.packMotion.mode==='hold'&&bot.packMotion.targetId==='player')hold++;
    clearance(r);
  }
  assert.ok(firstSeek);assert.ok(hold>120,`${hold} hold frames`);
  assert.ok(Math.abs(bot.lateralMeters)<.32);assert.ok(gap(r,bot,r.riders[0])<7);
});

test('same wheel tucks to opposite sides in opposite crosswind, and moves out of the wake progressively',()=>{
  const measure=wind=>{
    const r=race(),bot=setup(r,0);
    for(let i=0;i<100;i++)measured(r,.1,9.5,0,{crosswindMps:(_d,_item)=>wind});
    assert.equal(bot.packMotion.mode,'hold');assert.equal(bot.packMotion.targetId,'player');
    const sheltered=getRaceDraftFactor(bot,r.riders,r.courseLengthMeters,1,wind);
    const exposed=getRaceDraftFactor({...bot,lateralMeters:-bot.lateralMeters},r.riders,r.courseLengthMeters,1,wind);
    assert.ok(sheltered<exposed,`${sheltered}/${exposed}`);
    return bot.lateralMeters;
  };
  assert.ok(measure(7)<-.30);assert.ok(measure(-7)>.30);
});

test('an attacking rider uses an open flank first, then accelerates and commits through the pass',()=>{
  const r=race(),[player,bot]=r.riders;
  Object.assign(player,{distanceMeters:520,lateralMeters:0,speedMps:7});
  Object.assign(bot,{distanceMeters:507,lateralMeters:0,speedMps:7.8,attacking:true,attackSecondsRemaining:18,
    profile:{...bot.profile,ftpWatts:330}});
  const modes=new Set(), watts={moveOut:0,open:0}; let wasAlongside=false,passed=false;
  for(let tick=0;tick<120;tick++){
    const before=bot.lateralMeters;measured(r,.1,7,0);clearance(r);
    const m=bot.packMotion.mode;modes.add(m);
    assert.ok(Math.abs(bot.lateralMeters-before)<=.065001);
    if(m==='move-out')watts.moveOut=Math.max(watts.moveOut,bot.powerWatts);
    if(m==='pass'){
      assert.ok(Math.abs(bot.lateralMeters-player.lateralMeters)>1.05);
      watts.open=Math.max(watts.open,bot.powerWatts);
    }
    const ahead=gap(r,player,bot);
    if(Math.abs(ahead)<2.2)wasAlongside=true;
    if(ahead>5.2)passed=true;
    if(m==='return'&&modes.has('pass'))assert.ok(ahead>=5.2);
  }
  for(const m of ['move-out','pass','return'])assert.ok(modes.has(m),`missed ${m}`);
  assert.ok(wasAlongside&&passed);assert.ok(watts.open>watts.moveOut+50,`${watts.moveOut} and ${watts.open}`);
});

test('player lateral request waits for occupied space, is speed-limited, and cannot change measured effort',()=>{
  const r=race(),[player,bot]=r.riders;
  Object.assign(player,{distanceMeters:500,lateralMeters:0,speedMps:8});
  Object.assign(bot,{distanceMeters:500,lateralMeters:1.55,speedMps:8,profile:{...bot.profile,ftpWatts:18}});
  measured(r,.1,8,7);
  assert.equal(player.packMotion.mode,'manual');assert.equal(player.packMotion.targetLateralMeters,3.4);
  assert.equal(player.packMotion.waitingForSpace,true);near(player.lateralMeters,0);
  for(let i=0;i<110;i++){
    const before=player.lateralMeters;measured(r,.1,8,3.4);clearance(r);
    assert.ok(Math.abs(player.lateralMeters-before)<=.065001);
  }
  assert.ok(player.lateralMeters>2.65,`open lane reaches ${player.lateralMeters}`);
  measured(r,.1,8,null);
  assert.notEqual(player.packMotion.mode,'manual');
});

test('a boxed attack leaves the flanks alone until a real lane is available',()=>{
  const r=race({aiCount:3}),[player,attacker,left,right]=r.riders;
  Object.assign(player,{distanceMeters:510,lateralMeters:0,speedMps:7});
  Object.assign(attacker,{distanceMeters:501,lateralMeters:0,speedMps:7.2,attacking:true,attackSecondsRemaining:18,
    profile:{...attacker.profile,ftpWatts:325}});
  for(const [side,rider] of [[-1,left],[1,right]])Object.assign(rider,{distanceMeters:503,lateralMeters:side*1.35,speedMps:7.2});
  measured(r,.1,7,0);clearance(r);
  assert.notEqual(attacker.packMotion.mode,'pass');
  assert.notEqual(attacker.packMotion.mode,'move-out');
  near(attacker.lateralMeters,0);
});

test('30 riders keep safe swept road margins with a measured player at varying pace, in wind and while steering',()=>{
  for (const seed of [140,417,9127,21]) {
    const r=race({seed,aiCount:29,courseLengthMeters:9900,attackIntensity:.75});let speed=0,held=0,passes=0,returnCount=0;
    for(let i=0;i<2400;i++){
      const target=i<650?8.5:i<1120?9.5:i<1650?10.4:8.6;
      speed+=Math.max(-.053,Math.min(.070,(target-speed)*.2));
      const manual=i>1300&&i<1450?1.8:i>1450&&i<1580?-1.8:null;
      const previous=r.riders.map(a=>[a.distanceMeters,a.lateralMeters,a.packMotion?.mode]);
      measured(r,.1,speed,manual,{gradeAt:d=>.015*Math.sin(d/240),crosswindMps:i>900&&i<1700?5:0});
      clearance(r);
      r.riders.forEach((bot,index)=>{
        const [distance,side,mode]=previous[index];
        assert.ok(bot.distanceMeters>=distance-1e-7,`${seed}, ${i} retrograde ${bot.id}`);
        assert.ok(Math.abs(bot.lateralMeters-side)<=.065001);
        assert.ok(Math.abs(bot.lateralMeters)<=3.4);
        assert.ok(Number.isFinite(bot.powerWatts)&&bot.powerWatts>=0&&bot.speedMps<=30);
        if(!bot.isPlayer&&bot.packMotion.mode==='hold')held++;
        if(!bot.isPlayer&&mode!=='pass'&&bot.packMotion.mode==='pass')passes++;
        if(!bot.isPlayer&&mode==='pass'&&bot.packMotion.mode==='return')returnCount++;
      });
    }
    assert.ok(held>2400*29*.31,`${seed} wheels ${held}`);
    assert.ok(passes>=8 && returnCount>=4,`${seed} transitions ${passes}/${returnCount}`);
  }
});
