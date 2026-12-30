import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planRacePlacement} from '../assets/landscape-objects/race-placement-planner.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {raceEvents} from '../assets/landscape-objects/placement-context.mjs';

const env=()=>({index:new ObjectIndex(),ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-3.5),water:()=>false,walkMargin:.15,obstacleAt:()=>false});
const frame=(station,segmentId)=>({x:0,z:-station,y:0,yaw:0,halfWidth:3.5,segmentId});
const events=raceEvents({length:4000,laps:1,climbs:[{id:'climb',summitMeters:2600}],sprints:[{id:'sprint',finishMeters:1900}]});
const run=at=>planRacePlacement({routeId:'mixed',events,frameAt:at,env:env(),countryCodes:['GB']});

test('historical physical goal and approach cannot emit modern event geometry; all timing stations retained',()=>{
 const before=JSON.stringify(events);
 const historic=run(s=>frame(s,'herriot-swaledale'));
 assert.equal(historic.items.length,0);
 assert.equal(historic.decisions.filter(p=>p.kind==='historicEvent').length,3);
 assert.equal(JSON.stringify(events),before);
 const mixed=run(s=>frame(s,s<2000?'herriot-access':s<3800?'herriot-swaledale':'coast-east'));
 assert.ok(mixed.items.length>0);
 assert.ok(mixed.items.every(p=>p.station<2000||p.station>=3800));
 assert.ok(mixed.items.every(p=>p.goalStation!==2600));
 assert.ok(mixed.decisions.some(p=>p.kind==='historicApproach'));
 // Same historical edge on the reverse physical leg (station split inverted).
 const reverse=run(s=>frame(s,s>=200&&s<2000?'herriot-swaledale':s<200?'coast-east':'herriot-access'));
 assert.ok(reverse.items.length>0);
 assert.ok(reverse.items.every(p=>p.station<200||p.station>=2000));
 assert.ok(reverse.items.every(p=>p.goalStation!==1900));
});

test('all contemporary/access event outputs match the same route without era metadata',()=>{
 const baseline=run(s=>{const f=frame(s);delete f.segmentId;return f;});
 assert.ok(baseline.items.length>0);
 assert.deepEqual(run(s=>frame(s,'herriot-access')),baseline);
 assert.deepEqual(run(s=>frame(s,'ordinary-route')),baseline);
});

test('actual renderer passes physical surface ID and not a route-name or direction guess',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const body=html.slice(html.indexOf('function placementFrame(s)'),html.indexOf('function placementRouteConfig(api)'));
 assert.match(body,/worldRouteRuntime\.sampleSurfaceAt\(q\)/);
 assert.match(body,/segmentId:ref\?\.id/);
});

import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRoadsideLife,planRoadsideLife} from '../assets/ride-roadside-life.js';
function legacy(idAt){
 const scene=new THREE.Scene();
 const life=createRoadsideLife(THREE,{scene,roadAt:(distance,position,lane=0)=>({id:idAt(distance),x:distance,z:lane,y:0,tx:1,tz:0,laneAvailable:3.5-Math.abs(lane)}),roadClearance:(x,z)=>Math.abs(z),groundAt:()=>0});
 return {life,root:scene.children[0]};
}
const humans=root=>root.children.flatMap(g=>g.children).filter(o=>o.name==='Procedural roadside person');

test('legacy fans/feed suppress on real historical station; same modern access or ordinary fixture keeps all people',()=>{
 const rideId='historic-mixed',first=planRoadsideLife(rideId,0),feed=Array.from({length:15},(_,i)=>planRoadsideLife(rideId,i)).find(p=>p?.kind==='feed');
 for(const plan of [first,feed]){
  const h=legacy(()=> 'herriot-market-road'),a=legacy(()=> 'herriot-access'),other=legacy(()=> 'other-road');
  const args={rideId,position:plan.position,detail:35,time:0};
  for(const entry of [h,a,other])entry.life.update(args);
  assert.equal(humans(h.root).length,0);
  assert.ok(humans(a.root).length>0);
  assert.deepEqual(humans(a.root).map(o=>[o.position.toArray(),o.userData.objectId]),humans(other.root).map(o=>[o.position.toArray(),o.userData.objectId]));
  if(plan.kind==='feed')assert.deepEqual(h.life.audit().bidonStations,[]);
 }
 // Two actual source traversals within one ride, both ID mappings. The source
 // of the new actor, not the current rider edge or selected route name, is decisive.
 const position=first.position,near=position+8;
 for(const reverse of [false,true]){
  const historicAt=x=>(x<near)!==reverse;
  const mixed=legacy(x=>historicAt(x)?'herriot-swaledale':'herriot-access');
  mixed.life.update({rideId,position,detail:35,time:0});
  for(const p of humans(mixed.root))assert.ok(!historicAt(p.position.x));
 }
});

test('historical gate changes no eligible wildlife in the same source fixture',()=>{
 const rideId='historic-wildlife',p=planRoadsideLife(rideId,1,'cotswold');
 const a=legacy(()=> 'herriot-access'),h=legacy(()=> 'herriot-swaledale');
 for(const f of [a,h]) f.life.update({rideId,position:p.position,detail:35,time:0,region:'cotswold'});
 const animalRoots=root=>root.children.flatMap(g=>g.children).filter(o=>o.name!=='Procedural roadside person').map(o=>[o.name,o.position.toArray(),o.userData.objectId]);
 assert.ok(animalRoots(a.root).length>0);
 assert.deepEqual(animalRoots(h.root),animalRoots(a.root));
});

import {eventDescriptors} from '../assets/mountain-pass-plan.js';
test('legacy mountain ornament is visual only, excludes historical physical climbs/descents and leaves modern access exact',()=>{
 const ascent={from:'a',to:'b',kind:'gpx-route',lengthMeters:2000,elevationProfile:[[0,100],[2000,300]],climb:{name:'Example',startMeters:0,summitMeters:2000,ascentMeters:200,category:3}};
 const descent={from:'b',to:'c',kind:'gpx-descent',lengthMeters:2000,elevationProfile:[[0,300],[2000,100]]};
 const nodes=[{id:'a',elevationMeters:100},{id:'b',elevationMeters:300},{id:'c',elevationMeters:100}];
 const modern={nodes,segments:[{...ascent,id:'herriot-access'},{...descent,id:'ordinary-descent'}]};
 const before=JSON.stringify(modern),expected=eventDescriptors(modern);
 assert.equal(expected.length,5);
 const historic={nodes,segments:[{...ascent,id:'herriot-swaledale'},{...descent,id:'herriot-market-road'}]};
 assert.deepEqual(eventDescriptors(historic),[]);
 assert.deepEqual(eventDescriptors({...modern,segments:[...modern.segments,{...descent,id:'herriot-market-road'}]}),expected);
 assert.equal(JSON.stringify(modern),before);
});
