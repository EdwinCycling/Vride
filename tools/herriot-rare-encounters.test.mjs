import test from 'node:test';
import assert from 'node:assert/strict';
import {allowsHerriotEncounters,planHerriotRareEncounters,sampleHerriotEncounter} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
import {createHerriotEncounterPlayback} from '../assets/landscape-objects/herriot/rare-encounter-stream.mjs';
const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
test('only unpaused single free rides can plan encounters',()=>{
 assert.equal(allowsHerriotEncounters(session),true);
 for(const change of [{mode:'peloton'},{peloton:true},{live:true},{activity:'time-trial'},{activity:'race'},{paused:true}]){
  const s={...session,...change};assert.equal(allowsHerriotEncounters(s),false);
  assert.equal(planHerriotRareEncounters({session:s}).events.length,0);
 }
 assert.equal(planHerriotRareEncounters({session}).reason,'physical probes required');
});
const event={eventId:'source|bird',sourceId:'source',kind:'bird',trigger:100,anchor:155,
 speed:7,duration:2,pathLength:14,seed:1,spec:{id:'bird'},points:[
 {x:0,y:1,z:0,yaw:0,station:155,distance:0},{x:0,y:2,z:14,yaw:0,station:155,distance:14}]};
test('playback aborts on pause, mode change, route change and seek',()=>{
 const p=createHerriotEncounterPlayback({routeId:'r',length:1000,events:[event]});
 const input={session,routeId:'r',rideId:'ride',progress:100,speedMps:5,deltaSeconds:.1,pathClear:()=>true,viewClear:()=>true};
 assert.equal(p.tick(input).mode,'takeoff');
 assert.equal(p.tick({...input,session:{...session,paused:true}}),null);
 assert.equal(p.tick(input),null);
 p.reset();assert.equal(p.tick({...input,viewClear:()=>false}),null);
 p.reset();assert.ok(p.tick(input));assert.equal(p.tick({...input,routeId:'other'}),null);
 p.reset();assert.ok(p.tick(input));assert.equal(p.tick({...input,progress:400}),null);
 assert.equal(sampleHerriotEncounter(event,7).y,1.5);
});
