import test from 'node:test';
import assert from 'node:assert/strict';
import {allowsHerriotEncounters,measureHerriotVehicleContacts,HERRIOT_VEHICLE_MAX_ROAD_GRADE} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
import {createHerriotEncounterPlayback,createHerriotEncounterStream} from '../assets/landscape-objects/herriot/rare-encounter-stream.mjs';

const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
test('rare encounter mounting is restricted to active single free rides',()=>{
  assert.equal(allowsHerriotEncounters(session),true);
  for(const patch of [
    {mode:'peloton'}, {peloton:true}, {live:true}, {activity:'time-trial'},
    {activity:'race'}, {paused:true}, {mode:'group'},
  ]) assert.equal(allowsHerriotEncounters({...session,...patch}),false,JSON.stringify(patch));
  assert.equal(allowsHerriotEncounters(null),false);
});

function contactEnv(longitudinalGrade,lateralGrade=0){
  return {
    surfaceAt(x,z,station,edge){return {kind:'road',edgeId:edge,walkable:true,ownerId:'road:'+edge,
      edgeClearanceM:1,y:100+z*longitudinalGrade+x*lateralGrade};},
    ownerAt(x,z,{edge}){return 'road:'+edge;},
  };
}
const vehicle={x:0,z:0,yaw:0,station:30,edge:'herriot-dales-road',width:2.439,depth:4.327};
const staticSpec={bodyWidth:1.479,maxGrade:.03};
test('moving-car roadability uses four measured wheel contacts and separate 7% cap',()=>{
  assert.equal(HERRIOT_VEHICLE_MAX_ROAD_GRADE,.07);
  const measured=measureHerriotVehicleContacts(contactEnv(.0567),vehicle,staticSpec);
  assert.ok(measured);
  assert.equal(measured.contacts.length,4);
  assert.ok(Math.abs(measured.longitudinalGrade-.0567)<1e-10);
  assert.ok(Math.abs(measured.normal.z+.0567)<1e-10);
  assert.ok(Math.abs(measured.normal.x)<1e-10);
  assert.ok(measureHerriotVehicleContacts(contactEnv(.069),vehicle,staticSpec));
  assert.equal(measureHerriotVehicleContacts(contactEnv(.071),vehicle,staticSpec),null);
  assert.equal(measureHerriotVehicleContacts(contactEnv(.0567,.05),vehicle,staticSpec),null,
    'combined pitch and roll above 7% must fail');
  assert.equal(measureHerriotVehicleContacts({...contactEnv(.0567),surfaceAt:()=>null},vehicle,staticSpec),null,
    'missing wheel contact must fail closed');
});

test('visible vehicle exit suppresses the event; no second-lap re-entry',()=>{
  const event={eventId:'source:pass',kind:'pass',trigger:10,anchor:10,pathLength:100,
    spec:{bodyWidth:1.479},points:[{x:0,y:0,z:0,yaw:0,station:0,distance:0,lateral:-1.75},{x:0,y:0,z:100,yaw:0,station:100,distance:100,lateral:1.75}]};
  const playback=createHerriotEncounterPlayback({routeId:'herriot-swaledale',length:200,events:[event]},
    {visibleAt:(_p,c)=>c.predict===true});
  const base={session,rideId:'ride-3',routeId:'herriot-swaledale',progress:10,speedMps:5,
    riderOffset:-1.75,deltaSeconds:.1,passClear:()=>true};
  assert.equal(playback.tick(base),null);
  assert.equal(playback.status().lastSuppression,'visible-exit');
  assert.equal(playback.tick({...base,progress:210}),null);
  assert.deepEqual(playback.status().spent,['source:pass']);
});

test('pause and mode changes cancel an active actor until explicit reset',()=>{
  const event={eventId:'source:dog',kind:'dog',trigger:10,anchor:12,pathLength:2,speed:2,duration:1.45,
    points:[{x:0,y:0,z:0,yaw:0,station:10,distance:0},{x:0,y:0,z:2,yaw:0,station:12,distance:2}]};
  const playback=createHerriotEncounterPlayback({routeId:'herriot-swaledale',length:100,events:[event]});
  const base={session,rideId:'ride-1',routeId:'herriot-swaledale',progress:10,speedMps:4,
    riderOffset:0,deltaSeconds:.1,pathClear:()=>true};
  assert.equal(playback.tick(base)?.phase,'active');
  assert.equal(playback.tick({...base,session:{...session,paused:true},progress:10.1}),null);
  assert.equal(playback.tick({...base,progress:10.2}),null,'cancelled event cannot restart on resume');
  assert.equal(playback.tick({...base,session:{...session,mode:'peloton'},progress:10.3}),null);
  assert.equal(playback.tick({...base,progress:10.4,reset:true}),null);
  assert.equal(playback.tick({...base,progress:10.5})?.phase,'active','new ride reset permits a fresh event');
});

test('non-single modes do not load or mount encounter models',()=>{
  let makes=0,adds=0;
  class V3 {set(){} normalize(){return this;} }
  class Q {setFromAxisAngle(){} setFromUnitVectors(){} copy(){return this;} multiply(){return this;} }
  const scene={add(){adds++;},remove(){}};
  const stream=createHerriotEncounterStream({T:{Vector3:V3,Quaternion:Q},kit:{make(){makes++;}},scene,
    plan:{routeId:'herriot-swaledale',length:100,events:[]}});
  const result=stream.update({session:{...session,peloton:true},rideId:'ride-2',routeId:'herriot-swaledale',
    progress:0,speedMps:0,deltaSeconds:.1});
  assert.equal(result,null);assert.equal(makes,0);assert.equal(adds,0);
});
