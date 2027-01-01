import test from 'node:test';
import assert from 'node:assert/strict';
import {stepRacePedaling} from '../assets/race-pedaling.mjs';
import {createRaceSimulation,stepRaceSimulation} from '../assets/race-simulation.js';

const downhill={dtSeconds:.05,speedMps:12,powerWatts:0,gradeRatio:-.09,ftpWatts:170,elapsedSeconds:0};

test('a downhill field has staggered light pedaling and coasting even at zero watts',()=>{
 const race=createRaceSimulation({seed:417,aiCount:29,courseLengthMeters:7300,
  playerProfile:{ftpWatts:170,massKg:72,cda:.32}});
 for(let i=1;i<=60;i++)stepRaceSimulation(race,{dtSeconds:.05,grade:-.09,
  playerState:{distanceMeters:10+i*.6,speedMps:12,powerWatts:157}});
 const riders=race.riders.filter(r=>!r.isPlayer);
 assert.ok(riders.every(r=>r.powerWatts<=5&&r.roadGradeRatio===-.09));
 const motion=riders.map(r=>stepRacePedaling(null,{...downhill,riderId:r.id,powerWatts:r.powerWatts,
  speedMps:r.speedMps,gradeRatio:r.roadGradeRatio,elapsedSeconds:race.elapsedSeconds}));
 const spinning=motion.filter(m=>m.cadenceRpm>0);
 assert.ok(spinning.length>=15&&spinning.length<29,'spinning riders '+spinning.length);
 assert.ok(new Set(spinning.map(m=>m.phase)).size>10);
 assert.ok(new Set(spinning.map(m=>m.cadenceRpm)).size>5);
 assert.ok(riders.every(r=>r.powerWatts<=5),'visual motion must not change watts');
});

test('downhill coasting periods vary by rider and over time',()=>{
 const ids=Array.from({length:29},(_,i)=>'ai-'+String(i+1).padStart(2,'0'));
 let coastSamples=0,spinSamples=0;
 for(const id of ids){
  let state=null;let coasts=false,spins=false;
  for(let i=0;i<1200;i++){
   state=stepRacePedaling(state,{...downhill,riderId:id,elapsedSeconds:i*.05});
   if(state.cadenceRpm>1){spinSamples++;spins=true;}else{coastSamples++;coasts=true;}
  }
  assert.ok(coasts&&spins,id+' alternates');
 }
 assert.ok(spinSamples>coastSamples);
});

test('braking settles the cranks horizontally, then pedaling resumes smoothly',()=>{
 let state=stepRacePedaling(null,{...downhill,riderId:'ai-01',powerWatts:150,gradeRatio:0});
 const initial=state.cadenceRpm;
 for(let i=0;i<100;i++)state=stepRacePedaling(state,{...downhill,riderId:'ai-01',cornerBraking:true});
 assert.equal(state.cadenceRpm,0);
 assert.ok(Math.abs(Math.cos(state.phase))<1e-8);
 const resumed=stepRacePedaling(state,{...downhill,riderId:'ai-01',powerWatts:150,gradeRatio:0});
 assert.ok(resumed.cadenceRpm>0&&resumed.cadenceRpm<initial);
 assert.ok(resumed.phase>state.phase);
});

test('pause, a stopped rider and flat zero-power coasting do not turn the cranks',()=>{
 const moving=stepRacePedaling(null,{...downhill,riderId:'ai-01'});
 assert.deepEqual(stepRacePedaling(moving,{...downhill,riderId:'ai-01',paused:true,elapsedSeconds:50}),moving);
 for(const frame of [{speedMps:0,gradeRatio:-.09},{speedMps:8,gradeRatio:0}]){
  const stopped=stepRacePedaling(null,{...downhill,...frame,riderId:'ai-01'});
  assert.equal(stopped.cadenceRpm,0);
 }
 assert.deepEqual(stepRacePedaling(null,{...downhill,riderId:'ai-01'}),
  stepRacePedaling(null,{...downhill,riderId:'ai-01'}));
});
