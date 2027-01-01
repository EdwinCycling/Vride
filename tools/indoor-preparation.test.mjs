import test from 'node:test';
import assert from 'node:assert/strict';
import {indoorPreparationSummary,indoorCanStart,indoorQuickPacerState} from '../assets/indoor-preparation.mjs';
test('actual route summary, round target and stop/continue differ; unbounded free ride has no fabricated finish',()=>{const r={name:'Route',distanceMeters:12500,ascentMeters:200,estimatedSeconds:3000,rideOptions:{canSetRoundGoal:true}};assert.deepEqual(indoorPreparationSummary(r,{roundGoal:3,afterGoal:'stop'}),{name:'Route',type:'loop',perLap:true,distanceMeters:12500,ascentMeters:200,estimatedSeconds:3000,roundGoal:3,afterGoal:'stop',plannedDistanceMeters:37500,plannedAscentMeters:600,plannedSeconds:9000});assert.equal(indoorPreparationSummary(r,{roundGoal:3,afterGoal:'continue'}).afterGoal,'continue');assert.equal(indoorPreparationSummary({type:'free',distanceMeters:1234}).distanceMeters,null);assert.equal(indoorPreparationSummary({type:'time-trial',distanceMeters:1000},{roundGoal:4}).roundGoal,null);assert.equal(indoorPreparationSummary(r,{roundGoal:999}).roundGoal,null);});
test('final stage requires actual trainer connection and no route transition',()=>{assert.equal(indoorCanStart({connected:false}),false);assert.equal(indoorCanStart({connected:'true'}),false);assert.equal(indoorCanStart({connected:true,transitioning:true}),false);assert.equal(indoorCanStart({connected:true,transitioning:false}),true);});

test('standalone pacer quick control shows actual availability rather than stale preference',()=>{assert.deepEqual(indoorQuickPacerState({racing:true,configured:true,enabled:true}),{checked:false,disabled:true,reason:'peloton'});assert.deepEqual(indoorQuickPacerState({configured:false,enabled:true}),{checked:false,disabled:true,reason:'not-configured'});assert.deepEqual(indoorQuickPacerState({configured:true,enabled:true}),{checked:true,disabled:false,reason:null});});

test('categorized mountain trials keep their timed preparation after reload',()=>{const r=indoorPreparationSummary({type:'climb',timeTrial:true,distanceMeters:5000});assert.equal(r.type,'time-trial');assert.equal(r.perLap,false);});

import {indoorProfilePoints,indoorProfileSvg} from '../assets/indoor-preparation.mjs';
test('route preview retains ordered measured samples and omits unavailable profiles',()=>{
 const route={distanceMeters:1000,profile:Array.from({length:1001},(_,i)=>({distance:i,elevation:20+Math.sin(i/50)}))};
 const points=indoorProfilePoints(route);
 assert.ok(points.length<=96);assert.deepEqual(points[0],route.profile[0]);assert.deepEqual(points.at(-1),route.profile.at(-1));
 assert.match(indoorProfileSvg(route),/role="img"/);
 assert.equal(indoorProfileSvg({distanceMeters:100,profile:[{distance:0,elevation:1},{distance:101,elevation:2}]}),'');
 assert.deepEqual(indoorProfilePoints({distanceMeters:100,profile:[{distance:0,elevation:1},{distance:0,elevation:2}]}),[]);
 assert.equal(indoorProfileSvg({type:'free'}),'');
});
