import test from 'node:test';import assert from 'node:assert/strict';
import {summarizeClimbTelemetry,resolveClimbResultMetrics,climbProgressMetrics,routeMapZoom,climbHeightGained} from '../assets/climb-telemetry.mjs';
test('climb averages exclude outside samples, absent HR and include zero watts',()=>{
 const p=[{elapsed:0,power:999},{elapsed:5,power:200,heartRate:null,cadence:80,speed:14,grade:6},{elapsed:10,power:0,heartRate:140,cadence:0,speed:10,grade:8},{elapsed:15,power:100,heartRate:150,cadence:90,speed:12,grade:10},{elapsed:20,power:999}];
 const r=summarizeClimbTelemetry(p,5,15);assert.equal(r.averagePower,75);assert.equal(r.maximumPower,200);assert.equal(r.averageHeartRate,143.33333333333334);assert.equal(r.averageCadence,42.5);assert.equal(r.averageGrade,8);
});
test('empty and invalid sensor values never become fabricated zeros',()=>{assert.equal(summarizeClimbTelemetry([{elapsed:5,heartRate:0,power:null}],0,10).averageHeartRate,null);assert.equal(summarizeClimbTelemetry([],0,10).averagePower,null);});
test('historical results recover trustworthy samples without overwriting confirmed values or paused wall-clock ambiguity',()=>{
 const c={startedElapsed:5,endedElapsed:15,elapsedSeconds:10,averagePower:null,maximumPower:123},ride={pausedSeconds:0,samples:[{elapsed:5,power:80},{elapsed:10,power:100},{elapsed:15,power:120}]};
 const fixed=resolveClimbResultMetrics(c,ride);assert.equal(fixed.averagePower,100);assert.equal(fixed.maximumPower,123);assert.equal(c.averagePower,null);assert.equal(resolveClimbResultMetrics(c,{...ride,pausedSeconds:45}).averagePower,null);assert.equal(resolveClimbResultMetrics(c,{pausedSeconds:0,samples:[{elapsed:10,power:100}]}).averagePower,null);
});
test('distance, height, percentages and ETA are independent and clamped',()=>{let r=climbProgressMetrics({totalDistanceMeters:2000,distanceMeters:500,expectedAscentMeters:160,gainMeters:25,elapsedSeconds:120,averageSpeed:15});assert.equal(r.percent,25);assert.equal(r.remaining,1500);assert.equal(r.elevationRemaining,135);assert.equal(r.elevationPercent,15.625);assert.equal(r.etaSeconds,360);assert.equal(climbProgressMetrics({totalDistanceMeters:2000,distanceMeters:20,expectedAscentMeters:160,gainMeters:0,elapsedSeconds:5}).etaSeconds,null);});


test('route map alternates overview and current-position zoom every thirty seconds',()=>{assert.equal(routeMapZoom(0),0);assert.equal(routeMapZoom(29),0);assert.equal(routeMapZoom(31),1);assert.equal(routeMapZoom(59),1);assert.equal(routeMapZoom(61),0);assert.equal(routeMapZoom(91),1);assert.ok(routeMapZoom(30.4)>.4&&routeMapZoom(30.4)<.6);});


test('climb elevation percentage uses actual non-linear height, not distance percentage',()=>{const c={startMeters:10,lengthMeters:100,ascentMeters:20};assert.equal(climbHeightGained(c,[[0,99],[10,100],[60,117],[110,120]],50),17);assert.equal(climbHeightGained(c,[{s_m:0,z_m:99},{s_m:10,z_m:100},{s_m:60,z_m:117},{s_m:110,z_m:120}],50),17);});
