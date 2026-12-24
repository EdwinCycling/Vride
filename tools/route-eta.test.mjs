import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateRideEta, createRideEtaTracker} from '../assets/route-eta.mjs';

const flat = [{distance:0,elevation:0},{distance:10000,elevation:0}];
const hill = [{distanceM:0,elevationM:40},{distanceM:6000,elevationM:280},{distanceM:10000,elevationM:40}];
const options = {targetPowerW:180,riderMassKg:76};
test('unknown grade profile never creates phantom time, gradient or progress', () => {
  for (const profile of [null, [], [{distance:2,elevation:5}], [{distance:0,elevation:4},{distance:10,elevation:null}], [{distance:0,elevation:4},{distance:0,elevation:19}]]) {
    const estimate=estimateRideEta({profile,...options});
    assert.equal(estimate.estimatedSeconds,null);
    assert.equal(estimate.estimateQuality,'unknown');
    assert.deepEqual(createRideEtaTracker(estimate).update({distanceMeters:500,movingSeconds:20}),{etaSeconds:null,distancePct:null,ascentPct:null,etaPct:null});
  }
});
test('flat ETA scales linearly with laps and repeats real ascent once per lap', () => {
  const x=estimateRideEta({profile:flat,...options});
  const y=estimateRideEta({profile:flat,laps:3,...options});
  assert.equal(x.estimateQuality,'personal');
  assert.equal(y.estimatedSeconds,x.estimatedSeconds*3);
  assert.equal(y.distanceMeters,30000);
  assert.equal(y.ascentMeters,0);
  assert.equal(estimateRideEta({profile:hill,laps:2,...options}).ascentMeters,480);
  assert.equal(estimateRideEta({profile:flat}).estimateQuality,'route-model');
});
test('surface, power, slope and reversing change the model sensibly', () => {
  const uphill=[{distance:0,elevation:0},{distance:10000,elevation:600}];
  const estimate=(profile,extra)=>estimateRideEta({profile,...options,...extra});
  assert.ok(estimate(uphill).estimatedSeconds>estimate(flat).estimatedSeconds);
  assert.ok(estimate(uphill,{direction:-1}).estimatedSeconds<estimate(flat).estimatedSeconds);
  assert.ok(estimate(flat,{surface:'gravel'}).estimatedSeconds>estimate(flat).estimatedSeconds);
  assert.ok(estimate(flat,{targetPowerW:240}).estimatedSeconds<estimate(flat).estimatedSeconds);
  assert.equal(estimate(uphill,{direction:'reverse'}).ascentMeters,0);
});
test('distance vs time-weighted uphill progress, ascent 100 before final descent', () => {
  const plan=estimateRideEta({profile:hill,...options});
  const clock=createRideEtaTracker(plan);
  assert.equal(clock.update({distanceMeters:0,movingSeconds:0}).etaPct,0);
  const x=clock.update({distanceMeters:6000,movingSeconds:100});
  assert.equal(x.distancePct,60);
  assert.equal(x.ascentPct,100);
  assert.ok(x.etaPct > x.distancePct && x.etaPct < 100);
  assert.ok(clock.update({distanceMeters:9999,movingSeconds:300}).etaPct<100);
  assert.deepEqual(clock.update({distanceMeters:10000,movingSeconds:310}),{etaSeconds:0,distancePct:100,ascentPct:100,etaPct:100});
});
test('stationary, pause, disconnected sensor and stale tick cannot advance countdown or percentages', () => {
  const clock=createRideEtaTracker(estimateRideEta({profile:flat,...options}));
  clock.update({distanceMeters:0,movingSeconds:0});
  const x=clock.update({distanceMeters:100,movingSeconds:20});
  assert.equal(x.ascentPct,null);
  for (const y of [{distanceMeters:100,movingSeconds:60},{distanceMeters:300,movingSeconds:65,paused:true},{distanceMeters:400,movingSeconds:70,connected:false},{distanceMeters:500,movingSeconds:75,telemetryFresh:false}]) assert.deepEqual(clock.update(y),x);
  assert.equal(clock.update({distanceMeters:500,movingSeconds:76}).distancePct,5);
});
test('terminal freezes at zero despite later data and early manual end is not a finish', () => {
  const clock=createRideEtaTracker(estimateRideEta({profile:flat,...options}));
  const x=clock.update({distanceMeters:500,movingSeconds:80});
  assert.deepEqual(clock.update({distanceMeters:600,movingSeconds:100,paused:true}),x);
  const done=clock.update({distanceMeters:500,movingSeconds:100,paused:true,finished:true});
  assert.deepEqual(done,{etaSeconds:0,distancePct:100,ascentPct:null,etaPct:100});
  assert.deepEqual(clock.update({distanceMeters:190,movingSeconds:150}),done);
});
test('actual slow forward riding extends ETA without treating stopped time as pace', () => {
  const clock=createRideEtaTracker(estimateRideEta({profile:flat,...options}));
  const x=clock.update({distanceMeters:0,movingSeconds:0});
  const stop=clock.update({distanceMeters:0,movingSeconds:500});
  assert.equal(stop.etaSeconds,x.etaSeconds);
  for(let i=1;i<9;i++) clock.update({distanceMeters:i*40,movingSeconds:500+i*10});
  const y=clock.update({distanceMeters:360,movingSeconds:590});
  assert.ok(y.etaSeconds>x.etaSeconds);
  assert.ok(y.etaPct>0);
});


test('finite distance without elevation still shows distance progress only',()=>{
  const plan=estimateRideEta({profile:null,distanceMeters:1000,laps:2});
  assert.equal(plan.estimateQuality,'unknown');
  assert.equal(plan.estimatedSeconds,null);
  assert.equal(createRideEtaTracker(plan).update({distanceMeters:1000,movingSeconds:120}).distancePct,50);
  assert.equal(createRideEtaTracker(plan).update({distanceMeters:1000,movingSeconds:120}).etaPct,null);
});

test('descending orientation forecasts coasting without personal power',()=>{
  const profile=[[0,0],[2500,180],[6000,540]];
  const base={profile,direction:'reverse',routeType:'descent'};
  const reverse=estimateRideEta({...base,targetPowerW:380,riderMassKg:99});
  const oriented=estimateRideEta({profile:[[0,540],[3500,180],[6000,0]],direction:1,routeType:'descent'});
  assert.equal(reverse.estimateQuality,'route-model');
  assert.equal(reverse.estimatedSeconds,oriented.estimatedSeconds);
  assert.equal(reverse.ascentMeters,0);
  assert.ok(reverse.estimatedSeconds<estimateRideEta({profile}).estimatedSeconds);
  assert.equal(createRideEtaTracker(reverse).update({distanceMeters:3000,movingSeconds:120}).ascentPct,null);
});


test('ETA from an actual 850 m start wraps laps or trims the proper open endpoint',async()=>{
 const {rideEtaDrivenSpan,sampleRideEtaProfile,estimateRideEta,createRideEtaTracker}=await import('../assets/route-eta.mjs');
 const open=rideEtaDrivenSpan({length:1200,start:850});
 const loop=rideEtaDrivenSpan({length:1200,start:850,loop:true});
 const reverse=rideEtaDrivenSpan({length:1200,start:850,direction:-1});
 const reverseLoop=rideEtaDrivenSpan({length:1200,start:850,loop:true,direction:-1});
 assert.deepEqual([open.distanceMeters,open.stationAt(0),open.stationAt(350)],[350,850,1200]);
 assert.deepEqual([loop.distanceMeters,loop.stationAt(0),loop.stationAt(350),loop.stationAt(1200)],[1200,850,0,850]);
 assert.deepEqual([reverse.distanceMeters,reverse.stationAt(0),reverse.stationAt(850)],[850,850,0]);
 assert.deepEqual([reverseLoop.distanceMeters,reverseLoop.stationAt(850),reverseLoop.stationAt(1200)],[1200,0,850]);
 assert.equal(rideEtaDrivenSpan({length:650,start:850}),null);
 const profile=sampleRideEtaProfile(open.distanceMeters,d=>200+open.stationAt(d)*.05);
 const plan=estimateRideEta({profile,distanceMeters:open.distanceMeters});
 assert.equal(plan.distanceMeters,350);
 assert.equal(plan.ascentMeters,17.5);
 const finish=createRideEtaTracker(plan).update({distanceMeters:350,movingSeconds:80,finished:true});
 assert.equal(finish.distancePct,100);assert.equal(finish.etaSeconds,0);
});
