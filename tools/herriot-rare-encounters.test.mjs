import test from 'node:test';
import assert from 'node:assert/strict';
import {allowsHerriotEncounters,measureHerriotVehicleContacts,HERRIOT_VEHICLE_MAX_ROAD_GRADE} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
import {createHerriotEncounterPlayback,createHerriotEncounterStream} from '../assets/landscape-objects/herriot/rare-encounter-stream.mjs';
import {createPlacementStream} from '../assets/landscape-objects/placement-stream.mjs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {HERRIOT_REVERSE_PILOT_RECORD,allowsHerriotReversePilotStart} from '../assets/landscape-objects/herriot/rare-pilot-policy.mjs';

const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
test('rare encounter mounting is restricted to active single free rides',()=>{
  assert.equal(allowsHerriotEncounters(session),true);
  for(const patch of [
    {mode:'peloton'}, {peloton:true}, {live:true}, {activity:'time-trial'},
    {activity:'race'}, {paused:true}, {mode:'group'},
  ]) assert.equal(allowsHerriotEncounters({...session,...patch}),false,JSON.stringify(patch));
  assert.equal(allowsHerriotEncounters(null),false);
});

test('normal pilot only permits exact reverse route record with D85+ solo start',()=>{
  const route={id:'herriot-swaledale-reverse',recordKey:HERRIOT_REVERSE_PILOT_RECORD,distanceMeters:22470.675681683344};
  const base={route,graphicsDetail:85,progress:1,session};
  assert.equal(allowsHerriotReversePilotStart(base),true);
  assert.equal(allowsHerriotReversePilotStart({...base,graphicsDetail:100}),true);
  for(const patch of [{graphicsDetail:84},{progress:50.1},{route:{...route,recordKey:'unknown'}},
    {route:{...route,id:'herriot-swaledale'}},{route:{...route,distanceMeters:22471}},
    {session:{...session,peloton:true}},{session:{...session,mode:'group'}},{session:{...session,live:true}},
    {session:{...session,activity:'time-trial'}},{session:{...session,paused:true}},{session:null}])
    assert.equal(allowsHerriotReversePilotStart({...base,...patch}),false,JSON.stringify(patch));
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

test('visible perched actor becomes passive on mode change and retires only when invisible',async()=>{
  const event={eventId:'source:bird',sourceId:'perch:bird',seed:1,spec:{id:'yorkshire.1940.lapwing'},kind:'bird',trigger:100,anchor:155,pathLength:7,speed:7,duration:1,
    points:[{x:0,y:0,z:0,yaw:0,station:155,distance:0},{x:0,y:2,z:7,yaw:0,station:155,distance:7}]};
  const scene=new T.Scene(),model=new T.Group();let visible=false,updates=0;
  model.userData.update=()=>updates++;
  const stream=createHerriotEncounterStream({T,kit:{make:()=>model},scene,
    plan:{routeId:'herriot-swaledale-reverse',length:200,events:[event]},visibleAt:()=>visible,stageEarly:true});
  const input={session,rideId:'retire',routeId:'herriot-swaledale-reverse',progress:20,speedMps:5,deltaSeconds:.1,pathClear:()=>true,viewClear:()=>true};
  stream.update(input);await stream.ready();assert.equal(scene.children.length,1);
  visible=true;const updatesBefore=updates;
  const group={...input,session:{...session,mode:'peloton',peloton:true}};
  assert.equal(stream.retire(group)?.phase,'idle');assert.equal(scene.children.length,1);assert.equal(updates,updatesBefore);
  assert.deepEqual(stream.status().spent,[event.eventId]);
  visible=false;assert.equal(stream.retire({...group,progress:21}),null);assert.equal(scene.children.length,0);
  assert.equal(stream.update({...input,progress:22}),null);assert.equal(scene.children.length,0);
});

test('already visible committed flight retires without starting another event after mode changes',()=>{
  const event={eventId:'bird',kind:'bird',trigger:10,anchor:65,pathLength:7,speed:7,duration:1,
    points:[{x:0,y:0,z:0,yaw:0,station:65,distance:0},{x:0,y:2,z:7,yaw:0,station:65,distance:7}]};
  const playback=createHerriotEncounterPlayback({routeId:'herriot-swaledale-reverse',length:200,events:[event]}, {visibleAt:()=>false,stageEarly:true});
  const base={session,rideId:'flight-retire',routeId:'herriot-swaledale-reverse',progress:10,speedMps:5,deltaSeconds:.1,pathClear:()=>true,viewClear:()=>true};
  assert.equal(playback.tick(base)?.phase,'active');
  const group={...base,session:{...session,mode:'peloton',peloton:true},retireOnly:true};
  for(let i=1;i<=5;i++)assert.equal(playback.tick({...group,progress:10+i*.5})?.phase,'active');
  for(let i=6;i<=12;i++)playback.tick({...group,progress:10+i*.5});
  assert.deepEqual(playback.status().completed,[event.eventId]);
  assert.deepEqual(playback.status().spent,[event.eventId]);
  assert.equal(playback.tick({...base,progress:16.5}),null);
});

test('isolated idle checkpoint only advances a bird before its trigger, without resetting a spent event',()=>{
  const event={eventId:'source:bird',kind:'bird',trigger:100,anchor:155,pathLength:7,speed:7,duration:1,
    points:[{x:0,y:0,z:0,yaw:0,station:155,distance:0},{x:0,y:2,z:7,yaw:0,station:155,distance:7}]};
  const playback=createHerriotEncounterPlayback({routeId:'herriot-swaledale',length:200,events:[event]}, {visibleAt:()=>false});
  const base={session,rideId:'ride-checkpoint',routeId:'herriot-swaledale',progress:20,speedMps:5,
    riderOffset:0,deltaSeconds:.1,pathClear:()=>true,viewClear:()=>true};
  assert.equal(playback.tick(base)?.phase,'idle');
  assert.equal(playback.idleCheckpoint(event.eventId,100),false);
  assert.equal(playback.idleCheckpoint(event.eventId,210),false);
  assert.equal(playback.idleCheckpoint(event.eventId,94),true);
  assert.equal(playback.tick({...base,progress:94})?.phase,'idle');
  // Do not simulate a teleport while actively flying. Walk consecutive
  // legitimate frame increments to the trigger.
  for(let p=94.5;p<=100;p+=.5)playback.tick({...base,progress:p});
  assert.equal(playback.idleCheckpoint(event.eventId,101),false);
  playback.tick({...base,session:{...session,paused:true},progress:100.1});
  assert.equal(playback.idleCheckpoint(event.eventId,100.2),false);
  assert.ok(playback.status().spent.includes(event.eventId));
});

test('prewarming one planned wall reuses its hidden native owner and ordinary visible root',async()=>{
  const old=globalThis.document,ctx=new Proxy({getImageData:()=>({data:new Uint8ClampedArray(4)}),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  const objectId=JSON.stringify(['herriot-dales-road','dales-verge-stone']);
  const item={kind:'herriot-wall',objectId,x:0,y:0,z:0,yaw:0,width:5,depth:1,height:.9,
    segment:'herriot-dales-road',station:745,animationSeed:18,points:[[-2,0,0],[0,0,0],[2,0,0]],high:false};
  const scene=new T.Scene(),stream=createPlacementStream(T,scene,[item]);
  try{
    assert.equal(stream.prewarmHerriotWall('other'),false);
    assert.equal(stream.prewarmHerriotWall(objectId),true);
    assert.equal(stream.prewarmHerriotWall(objectId),true);
    let wall=null;for(let i=0;i<100&&!wall;i++){await new Promise(r=>setTimeout(r,5));wall=stream.mountedHerriotWall(objectId);}
    assert.ok(wall);assert.equal(wall.object.visible,false);
    stream.update({x:0,z:500},0,48,1);assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
    assert.equal(wall.object.visible,false);assert.equal(stream.stats().active,1);
    stream.update({x:0,z:50},0,48,2);assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
    assert.equal(wall.object.visible,true);assert.equal(stream.stats().active,1);
    stream.update({x:0,z:500},0,48,3);assert.equal(wall.object.visible,false);
    assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
    stream.update({x:0,z:50},0,48,4);assert.equal(wall.object.visible,true);
    stream.releaseHerriotPrewarm(objectId);assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
  }finally{stream.dispose();if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

test('high-detail prewarm keeps the same near wall while the rare actor owns it',async()=>{
  const old=globalThis.document,ctx=new Proxy({getImageData:()=>({data:new Uint8ClampedArray(4)}),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  const objectId=JSON.stringify(['herriot-dales-road','dales-verge-stone']);
  const item={kind:'herriot-wall',objectId,x:0,y:0,z:0,yaw:0,width:5,depth:1,height:.9,
    segment:'herriot-dales-road',station:745,animationSeed:18,points:[[-2,0,0],[0,0,0],[2,0,0]],high:false};
  const stream=createPlacementStream(T,new T.Scene(),[item]);
  try{
    assert.equal(stream.prewarmHerriotWall(objectId,85),true);
    assert.equal(stream.prewarmHerriotWall(objectId,35),false);
    let wall=null;for(let i=0;i<100&&!wall;i++){await new Promise(r=>setTimeout(r,5));wall=stream.mountedHerriotWall(objectId);}
    assert.ok(wall?.detailed);assert.equal(wall.object.visible,false);
    stream.update({x:0,z:180},0,85,1);await new Promise(r=>setTimeout(r,5));
    assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
    assert.equal(stream.mountedHerriotWall(objectId)?.detailed,true);
    assert.equal(stream.stats().swaps,0);
    stream.update({x:0,z:20},0,85,2);assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
    stream.releaseHerriotPrewarm(objectId);assert.equal(stream.mountedHerriotWall(objectId)?.object,wall.object);
  }finally{stream.dispose();if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

test('reverse QA staging keeps one idle bird across a same-lap start checkpoint, never in peloton',()=>{
  const event={eventId:'source:bird',kind:'bird',trigger:20835,anchor:20890,pathLength:35,speed:7,duration:5,
    points:[{x:0,y:0,z:0,yaw:0,station:20890,distance:0},{x:0,y:2,z:35,yaw:0,station:20890,distance:35}]};
  const plan={routeId:'herriot-swaledale-reverse',length:21622,events:[event]},input={session,rideId:'reverse-stage',routeId:plan.routeId,
    progress:1.5,speedMps:6.67,deltaSeconds:.1,pathClear:()=>true,viewClear:()=>true};
  const normal=createHerriotEncounterPlayback(plan,{visibleAt:()=>false});assert.equal(normal.tick(input),null);
  const staged=createHerriotEncounterPlayback(plan,{visibleAt:()=>false,stageEarly:true});
  assert.equal(staged.tick({...input,session:{...session,peloton:true}}),null);
  assert.equal(staged.tick(input)?.phase,'idle');assert.equal(staged.idleCheckpoint(event.eventId,20832),true);
  assert.equal(staged.tick({...input,progress:20832})?.phase,'idle');
  assert.equal(staged.tick({...input,progress:20832.5,session:{...session,mode:'peloton'}}),null);
  assert.equal(staged.idleCheckpoint(event.eventId,20834),false);
});

test('reverse staged lifecycle traverses whole route continuously and does not repeat on lap two',()=>{
  // Pure lifecycle regression, not a physical or native terrain witness.
  // Normal small, continuous travel increments; no QA checkpoint or reset.
  const length=22470.675681683344,anchor=21738.675681683344,pathLength=33.85465588806809;
  const e={eventId:'source:bird',kind:'bird',trigger:anchor-35,anchor,pathLength,speed:7,duration:pathLength/7,
    points:[{x:0,y:0,z:0,yaw:0,station:anchor,distance:0},{x:0,y:3,z:pathLength,yaw:0,station:anchor,distance:pathLength}]};
  const plan={routeId:'herriot-swaledale-reverse',length,events:[e]},playback=createHerriotEncounterPlayback(plan,{visibleAt:()=>false,stageEarly:true});
  const speed=24/3.6,dt=.5;let idle=0,flight=0,late=0;
  for(let progress=0;progress<length*2;progress+=speed*dt){
    const state=playback.tick({session,rideId:'full-route',routeId:plan.routeId,progress,speedMps:speed,deltaSeconds:dt,
      pathClear:()=>true,viewClear:()=>true});
    if(state?.phase==='idle')idle++;
    if(state?.phase==='active')flight++;
    if(progress>=length&&state)late++;
  }
  assert.ok(idle>6000);assert.ok(flight>0);assert.equal(late,0);
  assert.deepEqual(playback.status().completed,[e.eventId]);assert.deepEqual(playback.status().spent,[e.eventId]);
  assert.equal(playback.status().lastExit.visible,false);
});
