import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRideCooldown, cooldownSummary, cooldownDuration, cooldownCopy, COOLDOWN_GRADE, COOLDOWN_NO_POWER_MS } from '../assets/ride-cooldown.mjs';
import { nextTrainerGrade } from '../assets/ride-load-transition.js';

const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
function section(start,end) {
  const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,start);
  return html.slice(a,b);
}
function fixture() {
  let now=1000, tick, ended=[], grades=0, settled=0;
  const nodes=new Map();
  function $(id) {
    if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:false,open:false,style:{},
      showModal(){this.open=true;},close(){this.open=false;}});
    return nodes.get(id);
  }
  const context={
    $,window:{ICSA_I18N:{language:'nl'}},document:{hidden:false,documentElement:{lang:'nl'},addEventListener(){}},
    performance:{now:()=>now},Date,rideCooldown:createRideCooldown(),rideCooldownPerformance:null,
    cooldownSummary,cooldownDuration,cooldownCopy,COOLDOWN_GRADE,COOLDOWN_NO_POWER_MS,
    activity:{durationSeconds:1200,distanceMeters:10000,ascentMeters:140,paused:false},
    telemetry:{trainerPowerSeen:true,live:{power:150,cadence:82,heartRate:130},wattsAt:1000,hrAt:1000,warmupCadenceAt:1000,samples:[{power:150}]},
    bike:{dev:{gatt:{connected:true}},point:{},gradeAcknowledgedAt:1000,sent:1},
    st:{v:10,target:150,power:150},segment:1000,autoPause:{reset(){}},rideControlCenter:{close(){}},
    nativeEvidenceCapture:{settle(){settled++;}},setLiveRideHudActive(){},stopPacerSession(){},
    snap(){},format:(v,u)=>v===null?'—':String(v)+' '+u,liveMeasuredPower:()=>150,
    sendGrade(){grades++;},setInterval(fn){tick=fn;},
    finishRide(save){ended.push(save);context.activity=null;},
    completeGardenaCourse:null,completeWorldMountainCourse:null,completeLapGoal:null,
    worldRouteRuntime:{getState:()=>({finished:true})}
  };
  runInNewContext(section('  function renderRideCooldown()','  const dbOpen=()=>'),context);
  return {context,$,step(t,power){now=t;context.telemetry.live.power=power;context.telemetry.wattsAt=t;context.telemetry.warmupCadenceAt=t;tick();},
    get ended(){return ended;},get grades(){return grades;},get settled(){return settled;}};
}

test('actual manual-stop handler keeps live metrics and resets the countdown on resumed power',()=>{
  const f=fixture(),c=f.context;
  assert.equal(c.startRideCooldown({reason:'manual'}),true);
  assert.equal(c.activity.paused,true);assert.equal(c.activity.openCourseFinished,undefined);
  assert.equal(f.$('endRideDialog').open,true);assert.equal(f.$('cooldownTimer').hidden,true);
  assert.equal(f.$('cooldownPower').textContent,'150 W');
  assert.equal(f.$('cooldownCadence').textContent,'82 rpm');
  assert.equal(f.settled,1);assert.equal(f.grades,1);
  f.step(2000,0);assert.equal(f.$('cooldownTimer').hidden,false);
  f.step(3000,80);assert.equal(f.$('cooldownTimer').hidden,true);
  f.step(4000,0);
  for(let t=5000;t<14000;t+=1000)f.step(t,0);
  assert.deepEqual(f.ended,[]);
  f.step(14000,0);
  assert.deepEqual(f.ended,[true]);assert.equal(f.$('endRideDialog').open,false);
});

test('natural time-trial finish freezes the result, and the stop button can finish immediately',()=>{
  const f=fixture(),c=f.context;c.activity.timeTrial={status:'running'};
  assert.equal(c.window.vrideCompleteTimeTrial(),true);
  assert.equal(c.activity.openCourseFinished,true);
  assert.equal(c.activity.timeTrial.completionHandled,true);
  assert.equal(c.window.vrideCompleteTimeTrial(),false);
  assert.equal(c.finishRideCooldown(),true);
  assert.deepEqual(f.ended,[true]);
  assert.equal(c.finishRideCooldown(),false);
});

test('actual trainer command requests +1% even when hill intensity is disabled',async()=>{
  let now=2000;const commands=[];
  const ctx={performance:{now:()=>now},window:{icsaActivity:{paused:true,cooldownActive:true}},waitingForPedalStart:false,
    HILLS:0,grade:-12,SURFACES:[{value:0,crr:.004}],SURFACE_LAB:false,WORLD_ROUTE:false,
    bike:{point:{},busy:false,at:0,sent:0,sentCrr:-1,sentWind:NaN,gradeAcknowledgedAt:null,fails:0},
    COOLDOWN_GRADE,trainerGradeTarget:()=>0,nextTrainerGrade:options=>nextTrainerGrade(options),
    simParams:(grade,surface,wind)=>({grade,surface,wind}),ftmsAsk:async(point,packet)=>commands.push(packet),
    btLabel(){},sendRoadFeel(){}};
  runInNewContext(section('async function sendGrade()','async function ftmsStart('),ctx);
  for(let i=0;i<4;i++){await ctx.sendGrade();now+=250;}
  assert.ok(commands.length>0);
  assert.equal(commands.at(-1).grade,1);
  assert.equal(commands.at(-1).wind,0);
});


test('ride-start HUD completes against actual markup after old confirmation modal was replaced',()=>{
  const markup=html.slice(0,html.indexOf('<script type="module">'));
  const ids=new Set([...markup.matchAll(/\bid="([^"\n]+)"/g)].map(m=>m[1]));
  const obsolete=['endRideTitle','cancelEndRide','confirmEndRide','endRideWithoutSave'];
  for(const id of obsolete){assert(!ids.has(id));assert(!html.includes("$('"+id+"')"),id+' stale DOM access');}
  for(const id of ['endRideDialog','cooldownTitle','cooldownReason','stopCooldown'])assert(ids.has(id),id);
  const nodes=new Map();
  const $=id=>{if(!ids.has(id))return null;if(!nodes.has(id))nodes.set(id,{hidden:true});return nodes.get(id);};
  const ctx={$,raceHud:null,gardenaTerminalMetrics:{old:true},lastRideResultAction:()=>{},rideUiText:s=>s};
  runInNewContext(section("    $('cameraMode').hidden = false;","    if (worldTrialTimed) { $('timeTrialHudName')"),ctx);
  for(const id of ['cameraMode','pauseRide','endRide','showAllMetrics','rideDirectionControls'])assert.equal($(id).hidden,false,id);
  assert.equal($('rideFinishNotice').hidden,true);
  assert.equal(ctx.gardenaTerminalMetrics,null);assert.equal(ctx.lastRideResultAction,null);
});


test('actual standalone result Close button dismisses the modal after cooldown',()=>{
  const markup=html.slice(0,html.indexOf('<script type="module">'));
  for(const id of ['closeActivityResults','activityResultsDialog'])assert(markup.includes('id="'+id+'"'));
  const close={},result={open:true,close(){this.open=false;}};
  const $=id=>id==='closeActivityResults'?close:id==='activityResultsDialog'?result:null;
  const handler=html.match(/  \$\('closeActivityResults'\)\.onclick=[^\r\n]+;/);
  assert(handler,'standalone modal close handler');runInNewContext(handler[0],{$});
  assert.equal(typeof close.onclick,'function');close.onclick();assert.equal(result.open,false);
});


test('original TCX and GPX serializers remain callable by post-cooldown export handlers',()=>{
  const ctx={};
  const declarations=[...html.matchAll(/^  function (?:tcx|gpx)\(a\)\{[^\r\n]+$/gm)].map(m=>m[0]);
  assert.equal(declarations.length,2,'both existing serializers are present');
  runInNewContext(declarations.join('\n'),ctx);
  const ride={startedAt:'2026-01-01T00:00:00.000Z',routeName:'Fixture',durationSeconds:5,distanceMeters:50,
    samples:[{elapsed:0,distanceMeters:0,power:200,heartRate:null,cadence:85,speed:30},{elapsed:5,distanceMeters:50,power:190,heartRate:130,cadence:80,speed:30}]};
  const tcx=ctx.tcx(ride);assert.match(tcx,/TrainingCenterDatabase/);assert.match(tcx,/<Watts>200<\/Watts>/);assert.match(tcx,/<DistanceMeters>50<\/DistanceMeters>/);assert.equal((tcx.match(/<HeartRateBpm>/g)||[]).length,1);assert(!tcx.includes('<Position>'));
  assert.equal(ctx.gpx(ride),null);
  const gpx=ctx.gpx({...ride,gpxRouteDistanceMeters:111,gpxRoutePoints:[{lat:0,lon:0,ele:10},{lat:0,lon:.001,ele:11}]});
  assert.match(gpx,/<gpx /);assert.equal((gpx.match(/<trkpt /g)||[]).length,2);assert.match(gpx,/<power>200<\/power>/);assert.match(gpx,/<time>2026-01-01T00:00:05.000Z<\/time>/);
});
