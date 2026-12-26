import test from 'node:test';import assert from'node:assert/strict';
import{WORLD_MAP_GRAPH}from'../assets/world-map-graph.js';import{buildWorldRouteGeometry}from'../assets/world-route-geometry.js';import{createElevationProfileSampler}from'../assets/world-route-runtime.js';import{sampleRideGrade}from'../assets/ride-load-transition.js';
const sourceById=new Map(WORLD_MAP_GRAPH.segments.map(e=>[e.id,e])),world=buildWorldRouteGeometry(WORLD_MAP_GRAPH),selected={'tuesday-border-route':[6984,24626],'leuven-city-route':[9920],'tuesday-flanders-route':[17647,8792]};
for(const [id,anchors] of Object.entries(selected))test(id+': isolated GPS steps eased in virtual ride, raw GPS and real climbs retained',()=>{
 const raw=sourceById.get(id),v=world.segments.find(e=>e.id===id),ys=createElevationProfileSampler(v.elevationProfile),yo=createElevationProfileSampler(raw.elevationProfile);
 assert.equal(v.lengthMeters,raw.lengthMeters);assert.deepEqual(v.elevationProfile[0],raw.elevationProfile[0]);assert.deepEqual(v.elevationProfile.at(-1),raw.elevationProfile.at(-1));assert.strictEqual(v.geometryPoints,raw.geometryPoints);
 for(const a of anchors){let worst=0,local=0;for(let m=a-60;m<=a+60;m+=1){worst=Math.max(worst,Math.abs(sampleRideGrade(ys,m+2.78)-sampleRideGrade(ys,m)));local=Math.max(local,Math.abs((ys(m+1)-ys(m-1))*50));} assert.ok(worst<1.46,`${id} at ${a}: ${worst} pct-pt / 2.78m`);assert.ok(local<30,`${id} at ${a}: ${local}% local`);}
 let max=0,unchangedM=0;for(let m=0;m<raw.lengthMeters;m+=5){const d=Math.abs(yo(m)-ys(m));max=Math.max(max,d);if(d<.001)unchangedM+=5;}
 assert.ok(unchangedM>raw.lengthMeters*.9);assert.ok(max<2.2);assert.notStrictEqual(v.elevationProfile,raw.elevationProfile);
});
test('unaudited routes including Pienza, MTB and synthetic connectors retain their exact profiles',()=>{for(const e of world.segments)if(!selected[e.id])assert.strictEqual(e.elevationProfile,sourceById.get(e.id).elevationProfile,e.id);});

import {createSharedRoadCorridor,sharedRoadOptionsFor} from '../assets/road-corridor.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
test('two later Flemish passages join the actual start pavement before hitting its edge',()=>{
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),s=g.segments.find(e=>e.id==='tuesday-flanders-route'),samplers=new WeakMap();
 const height=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
 s.sharedRoad=createSharedRoadCorridor(s.mapPoints,r=>height(s.elevationProfile,r*s.lengthMeters),sharedRoadOptionsFor(s));
 const hub=connectStreetFanLevels(g,height).get(s.from);let passes=0;
 for(const a of [8816,17632]){let inside=0;for(let m=a-10;m<=a+10;m+=.5){const r=m/s.lengthMeters,p=s.sharedRoad.sample(r);if(Math.hypot(p.x-hub.x,p.z-hub.z)<7.8){inside++;assert.ok(Math.abs(s.surfaceElevation(r)+.12-hub.y)<.001,`raised or sunken curb at ${m}`);}}
  assert.ok(inside>=4);passes++;}assert.equal(passes,2);
});

import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileAllWorldTimeTrials,generatePersonalWorldTimeTrial} from '../assets/world-time-trials.js';
test('all 41 official distances and source ascents, plus custom trial planning, remain unchanged',()=>{
 const raw={...world,segments:world.segments.map(e=>{const{sourceElevationProfile,...rest}=e;return sourceElevationProfile?{...rest,elevationProfile:sourceElevationProfile}:rest;})};
 const table=g=>WORLD_CIRCUITS.map(c=>compileWorldCircuit(g,c)).concat(compileAllWorldTimeTrials(g)).map(c=>[c.id,c.distanceMeters,c.ascentMeters]);
 const actual=table(world),source=table(raw);
 assert.deepEqual(actual.map(([id,d])=>[id,d]),source.map(([id,d])=>[id,d]));
 const definitions=[...WORLD_CIRCUITS,...WORLD_TIME_TRIALS];
 for(let i=0;i<actual.length;i++){
  assert(Number.isFinite(actual[i][2])&&actual[i][2]>=0);
  // Mountain and scenic courses deliberately use the visual elevation profile.
  if(!definitions[i].catalogueKind)assert.equal(actual[i][2],source[i][2],actual[i][0]);
 }
 for(const [d,h] of [[50000,500],[70000,900]]){const a=generatePersonalWorldTimeTrial(world,d,h),b=generatePersonalWorldTimeTrial(raw,d,h);assert.ok(a&&b);assert.deepEqual([a.id,a.distanceMeters,a.ascentMeters],[b.id,b.distanceMeters,b.ascentMeters]);}
 const r=compileWorldCircuit(world,WORLD_CIRCUITS.find(c=>c.id==='tuesday-group-ride-border'),{includeProfileLegs:true});const l=r.profileLegs.find(l=>l.edge.id==='tuesday-border-route');assert.ok(Math.abs(l.sampleElevation(6982)-l.sampleRecordedElevation(6982))>.1);
});
