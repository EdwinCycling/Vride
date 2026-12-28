import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCockpitEffortMotion,isCockpitTelemetryFresh} from '../assets/cockpit-effort-motion.mjs';
const zones=[110,150,174,188,210,240];
function feed(c,power,seconds,extra={}){
 let out;for(let i=0;i<Math.round(seconds*20);i++)out=c.step({powerWatts:power,powerZoneBounds:zones,cadence:60,dt:.05,...extra});return out;
}
test('only the highest configured zone extends the bars gradually',()=>{
 const c=createCockpitEffortMotion();
 assert.equal(feed(c,230,8).standing,false);
 const first=feed(c,350,.6),full=feed(c,350,5);
 assert.equal(first.standing,true);assert.ok(first.amount>0&&first.amount<.65);
 assert.ok(full.amount>.98&&full.lift>.11&&full.closer>.08);
 const down=feed(c,100,.5);assert.ok(down.amount>0&&down.amount<full.amount);
 assert.equal(feed(c,100,5).standing,false);
});
test('custom highest boundary, cadence and stale telemetry govern the cue',()=>{
 const c=createCockpitEffortMotion(),custom=[165,225,261,282,315,360];
 assert.equal(feed(c,350,5,{powerZoneBounds:custom}).standing,false);
 assert.equal(feed(c,400,5,{powerZoneBounds:custom}).standing,true);
 assert.equal(feed(c,400,4,{powerZoneBounds:custom,cadence:0}).standing,false);
 assert.equal(feed(c,null,4).standing,false);
 assert.equal(isCockpitTelemetryFresh(8000,1000,3.6),false);
 assert.equal(isCockpitTelemetryFresh(5000,1000,3.6),true);
});
test('sprint sway rocks both ways after extension and respects reduced motion',()=>{
 const c=createCockpitEffortMotion();feed(c,350,6);
 const samples=Array.from({length:20},()=>c.step({powerWatts:350,powerZoneBounds:zones,cadence:60,dt:.05}));
 assert.ok(samples.some(x=>x.positionX>.05&&x.roll>.08));
 assert.ok(samples.some(x=>x.positionX<-.05&&x.roll<-.08));
 const still=feed(c,350,3,{reducedMotion:true});
 assert.equal(still.positionX,0);assert.equal(still.roll,0);assert.ok(still.lift>.11);
 assert.equal(feed(c,350,3,{standingMode:'off'}).lift,0);
});
test('steering and brake levers remain bounded and return to neutral',()=>{
 const c=createCockpitEffortMotion();
 assert.ok(feed(c,150,1,{curvature:.06,aheadCurvature:-.08}).yaw<-.1);
 assert.ok(feed(c,150,1,{curvature:-.06,aheadCurvature:.08}).yaw>.1);
 assert.ok(Math.abs(feed(c,150,2).yaw)<.001);
 assert.equal(feed(c,150,2,{cornerTrimDecel:0}).brakeLever,0);
 assert.ok(feed(c,150,1,{cornerTrimDecel:2.6}).brakeLever>.95);
 assert.ok(feed(c,150,2).brakeLever<.01);
 const b=c.step({dt:.05,cornerTrimDecel:2,speedBeforeTrim:20,speedAfterTrim:19});
 assert.ok(b.brakeHud?.visible);
});
