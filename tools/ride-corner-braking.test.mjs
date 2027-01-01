import test from 'node:test';
import assert from 'node:assert/strict';
import {createCornerBrakePlanner,limitingCornerPlan,trimRideCornerSpeed,cornerBrakeDeceleration} from '../assets/ride-cornering.js';
import {createCornerBrakeCue,forecastCornerPlanBraking} from '../assets/corner-brake-cue.mjs';
import {rideSpeedStep} from '../assets/cycling-physics.js';

// A straight approach, one circular bend and a straight exit.
function circularBend(radius,angle) {
  return s=>{
    const d=s-100, length=radius*angle;
    if(d<=0)return {x:s,z:0};
    const a=Math.min(d,length)/radius,tail=Math.max(0,d-length);
    return {x:100+radius*Math.sin(a)+tail*Math.cos(a),z:radius*(1-Math.cos(a))+tail*Math.sin(a)};
  };
}
function simulate(sample,{start=40,end=190,speed=17,power=100,grade=0,dt=1/60}={}) {
  const cue=createCornerBrakeCue(),planner=createCornerBrakePlanner(sample),frames=[];
  let station=start;
  for(let i=0;i<18000&&station<end;i++){
    const previous=speed;
    speed=rideSpeedStep({speed,power,gradePercent:grade,mass:83,rollingResistance:.004,windAlong:0,windAcross:0,draft:1,dt,moving:true});
    const {plan,limit}=limitingCornerPlan(planner.plansAt(station,speed),station);
    const free=speed;
    speed=trimRideCornerSpeed(speed,limit,dt,(speed-previous)/dt);
    const trim=Math.max(0,(free-speed)/dt),net=(previous-speed)/dt;
    const deceleration=cornerBrakeDeceleration(previous,free,speed,dt);
    const phase=cue.step({active:true,deceleration,forecast:forecastCornerPlanBraking(plan,station,speed,(free-previous)/dt),dt,plan,station,speed})?.phase??null;
    frames.push({station,speed,phase,plan,limit,trim,net});
    station+=speed*dt;
  }
  return frames;
}
function starts(frames,phase){
  return frames.filter((f,i)=>f.phase===phase&&frames[i-1]?.phase!==phase);
}
test('one continuous braking action and one completion for a single bend',()=>{
  const frames=simulate(circularBend(20,Math.PI/2),{speed:19,power:350,grade:-4,end:155});
  assert.equal(starts(frames,'braking').length,1,'braking must not restart inside the same bend');
  assert.equal(starts(frames,'finished').length,1,'the cue must finish only once');
});

// Integrate straight and constant-curvature pieces by distance along the road.
function joinedBends(pieces){
  return station=>{
    if(station<=100)return {x:station,z:0};
    let remaining=station-100,x=100,z=0,heading=0;
    for(const {length,curve} of [...pieces,{length:Infinity,curve:0}]){
      const d=Math.min(remaining,length);
      if(curve){
        const next=heading+curve*d;
        x+=(Math.sin(next)-Math.sin(heading))/curve;
        z+=(Math.cos(heading)-Math.cos(next))/curve;
        heading=next;
      }else{x+=d*Math.cos(heading);z+=d*Math.sin(heading);}
      remaining-=d;if(remaining<=0)break;
    }
    return {x,z};
  };
}
test('a bend that tightens later is planned once and stays slow through its second half',()=>{
  const path=joinedBends([{length:24,curve:1/55},{length:27,curve:1/18},{length:22,curve:1/32}]);
  for(const dt of [1/120,1/60,1/30,.05]){
    const frames=simulate(path,{start:-60,end:205,speed:19,power:350,grade:-7,dt});
    assert.equal(starts(frames,'braking').length,1,`one action at dt=${dt}`);
    const inside=frames.filter(f=>f.station>=128&&f.station<=169);
    assert.ok(inside.length>0);
    assert.ok(inside.every(f=>f.plan&&f.speed<=f.plan.targetSpeed+.2),`speed stays below the bend target at dt=${dt}`);
  }
});
test('separated opposite bends each receive their own braking action',()=>{
  const path=joinedBends([{length:45,curve:1/35},{length:135,curve:0},{length:34,curve:-1/20}]);
  const frames=simulate(path,{start:-60,end:330,speed:19,power:500,grade:-4});
  const actions=starts(frames,'braking');
  assert.equal(actions.length,2);
  assert.notEqual(actions[0].plan.id,actions[1].plan.id);
});
test('a slow rider on a bend and a straight road never show braking',()=>{
  for(const path of [s=>({x:s,z:0}),circularBend(18,Math.PI)]){
    const frames=simulate(path,{start:40,end:170,speed:3,power:0});
    assert.equal(starts(frames,'braking').length,0);
  }
});
test('a brief trim gap cannot split a cue, and a completed bend cannot restart it',()=>{
  const cue=createCornerBrakeCue(),plan={id:'1:25',entryStation:96,exitStation:150,targetSpeed:8};
  const step=(speed,deceleration,station=110)=>cue.step({active:true,plan,speed,deceleration,station,dt:.1,
    forecast:forecastCornerPlanBraking(plan,station,speed)})?.phase??null;
  assert.equal(step(14,1),'braking');
  for(let i=0;i<5;i++)assert.equal(step(12,0),'braking');
  assert.equal(step(8.05,1),'finished');
  for(let i=0;i<12;i++)step(8.2,.4);
  assert.equal(step(8.2,.4),null);
  cue.step({active:false});
  assert.equal(step(14,1),'braking','a new ride resets the bend');
});
test('the warning remains visible as the planned onset reaches zero',()=>{
  const cue=createCornerBrakeCue(),plan={id:'1:25',entryStation:96,exitStation:150,targetSpeed:8};
  const step=onset=>cue.step({active:true,plan,speed:14,station:40,dt:.1,forecast:{onset,remaining:4}})?.phase;
  assert.equal(step(.1),'warning');
  assert.equal(step(0),'warning');
});
test('changing the route clears cached bend geometry',()=>{
  let path=circularBend(35,Math.PI/2);
  const planner=createCornerBrakePlanner(s=>path(s));
  assert.ok(limitingCornerPlan(planner.plansAt(40,17),40).plan);
  path=s=>({x:s,z:0});
  planner.reset();
  assert.equal(limitingCornerPlan(planner.plansAt(40,17),40).limit,Infinity);
});
test('a loop or restart clears the completed bend cue',()=>{
  const cue=createCornerBrakeCue(),plan={id:'1:25',entryStation:96,exitStation:150,targetSpeed:8};
  const step=(station,speed,deceleration)=>cue.step({active:true,plan,station,speed,deceleration,dt:.1})?.phase;
  assert.equal(step(90,14,1),'braking');
  assert.equal(step(120,8,1),'finished');
  assert.equal(step(10,14,0),undefined);
  assert.equal(step(90,14,1),'braking');
});
test('ordinary broad bends at moderate speed do not require braking',()=>{
  for(const [radius,speed,power] of [[45,16,200],[60,18,250],[80,21,250]]){
    const frames=simulate(circularBend(radius,Math.PI/2),{start:90,end:105+radius*Math.PI/2,speed,power});
    assert.equal(starts(frames,'braking').length,0,`no brake at radius ${radius} m`);
  }
});
test('braking is gradual even on a steep descent',()=>{
  const frames=simulate(circularBend(20,Math.PI/2),{start:40,end:140,speed:17,power:300,grade:-4});
  const braking=frames.filter(f=>f.trim>.08);
  assert.ok(braking.length>0,'a fast sharp approach still brakes');
  assert.ok(braking.every(f=>f.net<=1.7),`peak net deceleration ${Math.max(...braking.map(f=>f.net)).toFixed(2)} m/s²`);
});
test('the former high-speed boundary distinguishes coasting from actual braking',()=>{
  const dt=.05, previous=15;
  const coasting=previous-1.8*dt;
  const noTrim=trimRideCornerSpeed(coasting,6,dt,-1.8);
  assert.equal(noTrim,coasting);
  assert.equal(cornerBrakeDeceleration(previous,coasting,noTrim,dt),0);
  const free=previous-.4*dt;
  const limited=trimRideCornerSpeed(free,6,dt,-.4);
  assert.ok(limited<free);
  assert.ok(Math.abs((previous-limited)/dt-1.6)<1e-8);
  assert.ok(cornerBrakeDeceleration(previous,free,limited,dt)>.25);
});
test('holding speed in a bend does not announce a new braking action',()=>{
  const path=circularBend(20,Math.PI/2),planner=createCornerBrakePlanner(path);
  const target=limitingCornerPlan(planner.plansAt(105,12),105).plan.targetSpeed;
  const frames=simulate(path,{start:105,end:125,speed:target,power:350,grade:-4});
  assert.ok(frames.every(f=>f.phase===null),'holding a steady speed must not show braking or completion');
});
test('coasting to a safe speed does not warn about braking',()=>{
  const plan={entryStation:100,exitStation:150,targetSpeed:12};
  assert.equal(forecastCornerPlanBraking(plan,40,15,-.8),null);
  assert.ok(forecastCornerPlanBraking(plan,40,15,0));
});
test('brake indication excludes speed holding and unbraked coasting',()=>{
  assert.equal(cornerBrakeDeceleration(10,10.05,10,.05),0);
  assert.equal(cornerBrakeDeceleration(10,9.95,9.95,.05),0);
  assert.ok(cornerBrakeDeceleration(10,10.02,9.95,.05)>.9);
});
test('a brake cue ends when the rider has been coasting for a while',()=>{
  const cue=createCornerBrakeCue(),plan={id:'1:25',entryStation:96,exitStation:150,targetSpeed:8};
  const step=deceleration=>cue.step({active:true,plan,station:90,speed:14,deceleration,dt:.1})?.phase;
  assert.equal(step(1),'braking');
  let phases=Array.from({length:8},()=>step(0));
  assert.ok(phases.includes('finished'));
  assert.notEqual(step(1),'braking','the same bend cannot restart the cue');
});
