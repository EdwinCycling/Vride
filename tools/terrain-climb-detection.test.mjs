import test from 'node:test';
import assert from 'node:assert/strict';
import {detectProfileRises,worldClimbCoverage,createProfileClimbTracker,profileClimbGain} from '../assets/terrain-climb-detection.mjs';
import {simulatedProfileClimbs,profileClimbsFromStations,rowElevationSampler} from '../assets/profile-climb-rises.mjs';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,withWorldMountainSlice} from '../assets/world-time-trials.js';
import {publicClimbGraph,formatClimbAudit} from './audit-route-climbs.mjs';

const graph=publicClimbGraph();
const edge=(id,points,extra={})=>({id,name:id,lengthMeters:points.at(-1)[0],elevationProfile:points,...extra});

test('sustained short rises count, minor ripples and incomplete profiles do not',()=>{
 assert.deepEqual(detectProfileRises([[0,0],[20,1],[40,0],[60,2],[80,1],[100,2]]),[]);
 const climbs=detectProfileRises([[0,0],[40,3],[80,6],[100,7],[120,2],[160,5],[200,8],[220,9]]);
 assert.deepEqual(climbs.map(c=>[c.startMeters,c.summitMeters,c.ascentMeters]),[[0,100,7],[120,220,7]]);
 assert.equal(detectProfileRises([[0,0],[100,4],[101,NaN],[200,9]]).length,0);
 assert.equal(detectProfileRises([[0,0],[100,4],[200,8],[300,12]]).length,1);
});

test('a climb can span a road junction, retains its identity and is directional',()=>{
 const a=edge('a',[[0,0],[100,6]]),b=edge('b',[[0,6],[100,12]]),flat=edge('flat',[[0,0],[100,0]]);
 const g={segments:[a,b,flat]},legs=[{edgeId:'a'},{edgeId:'b'}];
 const direct=worldClimbCoverage(g,legs).generated;
 assert.equal(direct.length,1);assert.equal(direct[0].lengthMeters,200);assert.equal(direct[0].ascentMeters,12);
 assert.equal(profileClimbGain(direct[0],100),6);
 const delayed=worldClimbCoverage(g,[{edgeId:'flat'},...legs]).generated;
 assert.equal(delayed[0].profileKey,direct[0].profileKey,'same physical climb shares records across routes');
 assert.equal(delayed[0].startMeters,100);
 assert.equal(worldClimbCoverage(g,[{edgeId:'b',reverse:true},{edgeId:'a',reverse:true}]).generated.length,0);
 const gap=edge('gap',[[0,100],[100,106]]);
 const separated=worldClimbCoverage({segments:[a,gap]},[{edgeId:'a'},{edgeId:'gap'}]).generated;
 assert.deepEqual(separated.map(c=>[c.startMeters,c.summitMeters,c.ascentMeters]),[[0,100,6],[100,200,6]],'no climb across a height discontinuity');
});

test('authored gates take precedence and simulated profiles do not duplicate them',()=>{
 const named={id:'known',startMeters:10,summitMeters:190,name:'Known'};
 const a=edge('a',[[0,0],[200,20]],{climb:named});
 const plan=worldClimbCoverage({segments:[a]},[{edgeId:'a'}]);
 assert.equal(plan.named.length,1);assert.equal(plan.generated.length,0);
 const stations={lengthM:400,elevationAt:m=>m/10};
 const profiles=simulatedProfileClimbs({routeId:'sim-test',stations,named:[{startMeters:100,summitMeters:300}]});
 assert(profiles.every(c=>c.summitMeters<=100||c.startMeters>=300));
 assert(profiles.every(c=>c.category===null&&c.categoryStatus==='profile'));
});

test('standalone profiles use the ride row mapping and retain height for HUD progress',()=>{
 const points=[{y:0},{y:6},{y:12}];
 const elevationAt=rowElevationSampler(points,d=>d/100);
 assert.equal(elevationAt(50),3);assert.equal(elevationAt(300),12);
 assert.equal(rowElevationSampler(points,d=>d/100,{loop:true})(250),6);
 const climbs=profileClimbsFromStations({routeId:'standalone-test',kind:'standalone',includeProfile:true,
   stations:{lengthM:201,elevationAt}});
 assert.equal(climbs.length,1);assert.match(climbs[0].profileKey,/^standalone-profile-v1:/);
 assert.ok(Math.abs(profileClimbGain(climbs[0],100)-6)<.1);
});

test('timing interpolates crossings, excludes partial and skipped attempts and handles laps',()=>{
 const climb={id:'c',startMeters:50,summitMeters:150,lengthMeters:100};
 const tracker=createProfileClimbTracker({distanceMeters:300,loop:true,generated:[climb]});
 tracker.tick(0,0);assert.equal(tracker.tick(60,6).active.eligible,true);
 tracker.tick(120,12);const result=tracker.tick(160,16).finished;
 assert.equal(result.startedElapsed,5);assert.equal(result.endedElapsed,15);assert.equal(result.elapsedSeconds,10);
 tracker.tick(250,25);tracker.tick(310,31);tracker.tick(360,36);tracker.tick(420,42);
 assert.equal(tracker.tick(460,46).finished.lap,2);
 tracker.reset();tracker.tick(70,7);assert.equal(tracker.tick(150,15).finished,null,'joining midway cannot set a record');
 tracker.reset();tracker.tick(0,0);assert.equal(tracker.tick(160,16).finished,null,'a jump cannot set a record');
 const short=createProfileClimbTracker({distanceMeters:300,generated:[{...climb,summitMeters:130}]});
 short.tick(40,4);const crossed=short.tick(140,14).finished;
 assert.equal(crossed.startedElapsed,5);assert.equal(crossed.endedElapsed,13,'a continuous frame may cross both short-climb gates');
});

test('Herriot short detects the mid-route Buttertubs climb and the reverse direction',()=>{
 const get=id=>{const c=compileWorldCircuit(graph,WORLD_CIRCUITS.find(x=>x.id===id));return worldClimbCoverage(graph,c.legs,{loop:true});};
 const forward=get('herriot-short-dales-buttertubs'),reverse=get('herriot-short-dales-buttertubs-reverse');
 const butter=forward.generated.find(c=>c.startMeters>4600&&c.startMeters<4750&&c.summitMeters>6400);
 assert.ok(butter);assert.ok(butter.ascentMeters>140&&butter.grade>8);
 assert.ok(reverse.generated.some(c=>c.name.includes('Buttertubs')&&c.ascentMeters>50));
 assert.equal(forward.generated.length,7);assert.equal(reverse.generated.length,5);
});

test('every public world circuit and trial has valid, non-overlapping physical profile gates',()=>{
 let count=0;
 const check=(g,c,loop)=>{
  const plan=worldClimbCoverage(g,c.legs,{loop});let end=-1;
  for(const p of plan.generated){
   assert.ok(p.startMeters>=end&&p.summitMeters<=plan.distanceMeters+1e-6,c.id);
   assert.ok(p.ascentMeters>=6&&p.grade>=2.5&&p.lengthMeters>=80,c.id);
   assert.ok(Math.abs(profileClimbGain(p,p.lengthMeters)-p.ascentMeters)<.051,c.id);
   assert.ok(!plan.named.some(n=>p.startMeters<n.end-1e-6&&p.summitMeters>n.start+1e-6),c.id);
   end=p.summitMeters;count++;
  }
 };
 for(const d of WORLD_CIRCUITS)check(graph,compileWorldCircuit(graph,d),true);
 for(const d of WORLD_TIME_TRIALS){const c=compileWorldTimeTrial(graph,d);check(withWorldMountainSlice({...graph,nodes:[...graph.nodes],segments:[...graph.segments]},c),c,false);}
 assert.ok(count>1000);
 assert.match(formatClimbAudit([{kind:'Wereldlus',id:'a',name:'A|B',distance:1000,ascent:10,named:0,profile:1}]),/A\\\|B/);
});
