import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCockpitEffortMotion,isCockpitTelemetryFresh} from '../assets/cockpit-effort-motion.mjs';
const zones=[110,150,174,188,210,240];
function feed(c,power,seconds,extra={},dt=.05){
 let out;for(let i=0;i<Math.round(seconds/dt);i++)out=c.step({powerWatts:power,powerZoneBounds:zones,cadence:60,dt,...extra});return out;
}
test('the highest configured zone extends the bars over about ten seconds',()=>{
 const c=createCockpitEffortMotion();
 assert.equal(feed(c,239,5).amount,0);
 const first=feed(c,240,1),middle=feed(c,240,4),almost=feed(c,240,4.5),full=feed(c,240,1);
 assert.ok(first.standing&&first.amount>0&&first.amount<.08);
 assert.ok(middle.amount>.35&&middle.amount<.55);
 assert.ok(almost.amount<1);
 assert.equal(full.amount,1);assert.equal(full.extension,.14);
 const down=feed(c,239,5);assert.ok(down.amount>.35&&down.amount<.6);
 assert.equal(feed(c,239,5.5).amount,0);
});
test('power changes reverse both movements continuously',()=>{
 const c=createCockpitEffortMotion();feed(c,350,4);
 const before=feed(c,350,.05), firstDown=feed(c,200,.05);
 assert.ok(Math.abs(firstDown.amount-before.amount)<.02);
 const down=feed(c,200,1);assert.ok(down.amount<before.amount);
 const firstUp=feed(c,350,.05);assert.ok(Math.abs(firstUp.amount-down.amount)<.02);
 assert.ok(feed(c,350,2).amount>down.amount);
 const full=feed(c,350,8);assert.equal(full.amount,1);
 const startReturn=feed(c,200,3);assert.ok(startReturn.amount<1);
 assert.equal(feed(c,350,8).amount,1);
});
test('telemetry, custom zones and pause govern the cue even without cadence',()=>{
 const c=createCockpitEffortMotion(),custom=[165,225,261,282,315,360];
 assert.equal(feed(c,350,12,{powerZoneBounds:custom}).amount,0);
 assert.equal(feed(c,400,11,{powerZoneBounds:custom}).amount,1);
 assert.equal(feed(c,400,2,{powerZoneBounds:custom,cadence:0}).amount,1);
 assert.equal(feed(c,null,11).amount,0);
 assert.equal(feed(c,400,11,{active:false}).amount,0);
 assert.equal(feed(c,400,11,{cockpit:false}).amount,0);
 assert.equal(feed(c,400,11,{standingMode:'off'}).amount,0);
 assert.equal(isCockpitTelemetryFresh(8000,1000,3.6),false);
 assert.equal(isCockpitTelemetryFresh(5000,1000,3.6),true);
});
test('sprint rocking begins at full extension and fades on release',()=>{
 const c=createCockpitEffortMotion();
 assert.equal(feed(c,350,8).roll,0);
 feed(c,350,3);
 const samples=Array.from({length:40},()=>c.step({powerWatts:350,powerZoneBounds:zones,cadence:60,dt:.05}));
 assert.ok(samples.some(x=>x.positionX>.03&&x.roll>.08));
 assert.ok(samples.some(x=>x.positionX<-.03&&x.roll<-.08));
 feed(c,200,2);
 assert.ok(Math.abs(c.step({powerWatts:200,powerZoneBounds:zones,cadence:60,dt:.05}).roll)<.001);
 const still=feed(c,350,1,{reducedMotion:true});
 assert.equal(still.positionX,0);assert.equal(still.roll,0);assert.equal(still.amount,1);
});
test('reach timing is consistent across frame rates',()=>{
 const a=createCockpitEffortMotion(),b=createCockpitEffortMotion();
 const x=feed(a,350,6,{},.05),y=feed(b,350,6,{},1/60);
 assert.ok(Math.abs(x.amount-y.amount)<.001);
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
