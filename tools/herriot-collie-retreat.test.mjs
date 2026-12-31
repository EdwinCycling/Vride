import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {COLLIE_PILOT,planCollieRetreat,colliePilotAnchor,collieRetreatPose,applyCollieRetreatFrame} from '../assets/landscape-objects/herriot/collie-retreat.mjs';
import {createCollieRetreatRuntime} from '../assets/landscape-objects/herriot/collie-retreat-runtime.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),route=compileWorldCircuit(graph,HERRIOT_CIRCUITS.find(x=>x.id===COLLIE_PILOT.routeId)),edgeInfo=id=>graph.segments.find(e=>e.id===id);
const anchor=colliePilotAnchor(route,edgeInfo),session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
// Isolated mechanism fixture only. Authored two-phase real source path +
// foot contact is separately exercised by --retreat-ik in the source audit.
const start=COLLIE_PILOT.start,end=COLLIE_PILOT.end,dx=(end.x-start.x)/8,dz=(end.z-start.z)/8,road={x:start.x-dx*7.5,z:start.z-dz*7.5};
const fixture={route,edgeInfo,frameAt:()=>({...road,tx:dz,tz:-dx,segmentId:COLLIE_PILOT.edge,width:5.6}),session,
 ground:(x,z)=>200+.015*Math.sin((x-start.x)*1.3)+.008*Math.cos((z-start.z)*.9),
 roadDistance:(x,z)=>(x-road.x)*dx+(z-road.z)*dz-2.8,ownerAt:()=> 'terrain:herriot',protectedAt:()=>false,obstacleAt:()=>false,conflict:()=>false,viewAt:s=>({s}),sightClear:()=>true};
test('exact current route, direction, mode and full swept safe owner path; no fake fallback',()=>{
 assert.ok(Math.abs(anchor-3105.5841095524393)<.001);const p=planCollieRetreat(fixture);assert.ok(p.ok,p.reason);assert.equal(p.sourceId,COLLIE_PILOT.sourceId);assert.ok(p.minRoadBody>=3.44);assert.ok(p.poses.length>=45);
 for(const session of [{mode:'unknown'}, {...fixture.session,peloton:true},{...fixture.session,live:true},{...fixture.session,activity:'time-trial'},{...fixture.session,paused:true}])assert.equal(planCollieRetreat({...fixture,session}).ok,false);
 assert.equal(planCollieRetreat({...fixture,route:{...route,recordKey:'different'}}).ok,false);
 assert.equal(planCollieRetreat({...fixture,ground:()=>NaN}).ok,false);
 assert.equal(planCollieRetreat({...fixture,ownerAt:()=>null}).ok,false);
 assert.equal(planCollieRetreat({...fixture,conflict:()=>true}).ok,false);
 assert.equal(planCollieRetreat({...fixture,protectedAt:()=>true}).ok,false);
 assert.equal(planCollieRetreat({...fixture,sightClear:()=>false}).ok,false);
 assert.equal(planCollieRetreat({...fixture,roadDistance:()=>3.3}).ok,false);
});
test('normal retreat pace and real probe offsets; IK fails without moving actor',async()=>{
 const kit=createHerriot();try{const p=planCollieRetreat(fixture),actor=await kit.make('collie',{articulated:true,lod:'near'});let state={},offset=0;
  for(let i=0;i<420;i++){const old=state;state=applyCollieRetreatFrame({actor,kit,plan:p,ground:fixture.ground,seconds:i*.02,state});assert.ok(state,`step ${i}`);assert.ok(state.distance>=0&&state.distance<=8+.001);assert.ok(state.speed<=1.8);assert.ok(state.phase>=(old.phase??0));offset=Math.max(offset,...Object.values(state.footY).map(Math.abs));}
  assert.ok(state.done&&Math.abs(state.distance-8)<.001);assert.ok(offset>0.001);assert.equal(collieRetreatPose(.25).mode,'startle');assert.equal(collieRetreatPose(.25).distance,0);
  const pos=actor.position.toArray();assert.equal(applyCollieRetreatFrame({actor,kit,plan:p,ground:()=>NaN,seconds:9,state}),null);assert.deepEqual(actor.position.toArray(),pos);
 }finally{await kit.dispose();}
});
async function waitReady(rt){for(let i=0;i<100&&rt.audit().pending;i++)await new Promise(r=>setTimeout(r,5));}
test('local QA lifecycle keeps one actor, pause/visibility, no duplicates or group mount',async()=>{
 const kit=createHerriot(),scene=new T.Scene(),staticObject=new T.Group();scene.add(staticObject);let visible=false;
 const runtime=createCollieRetreatRuntime({scene,route,edgeInfo,getKit:()=>kit,getPlan:()=>planCollieRetreat(fixture),ground:fixture.ground,inspectVisibility:()=>({visible,reason:visible?'inside actual camera frustum':'outside actual camera frustum'}),pathClear:()=>true});
 const input={routeId:route.id,rideId:'A',session,graphicsDetail:85,progress:0,deltaSeconds:.05};
 try{
  runtime.update({...input,rideId:'group',session:{...session,peloton:true,mode:'group'}});await waitReady(runtime);assert.equal(runtime.audit().mounted,false);assert.equal(scene.children.length,1);
  runtime.update(input);await waitReady(runtime);const first=runtime.audit();assert.ok(first.mounted,first.error);assert.equal(first.visible,false);assert.equal(scene.children.length,2);
  visible=true;runtime.update({...input,progress:anchor-90});assert.equal(runtime.audit().nearReady,true);assert.equal(runtime.audit().modelUuid,first.modelUuid);
  runtime.update({...input,progress:anchor-35});assert.equal(runtime.audit().phase,'moving');const before=runtime.audit().motion.distance;
  runtime.update({...input,progress:anchor-34,holdPause:true,session:{...session,paused:true}});assert.equal(runtime.audit().motion.distance,before);
  for(let i=1;i<=180;i++)runtime.update({...input,progress:anchor-35+i/3});
  assert.equal(runtime.audit().phase,'settled');assert.equal(runtime.audit().mounted,true);assert.equal(runtime.audit().modelUuid,first.modelUuid);
  visible=false;runtime.update({...input,progress:anchor+50});assert.equal(runtime.audit().mounted,false);assert.equal(runtime.audit().spent,true);assert.equal(scene.children.length,1);
  runtime.update({...input,progress:route.distanceMeters+anchor-35});assert.equal(runtime.audit().mounted,false);
  visible=true;runtime.update({...input,rideId:'B'});await waitReady(runtime);assert.equal(runtime.audit().mounted,false);assert.match(runtime.audit().error,/No actual hidden start/);
  visible=false;runtime.update({...input,rideId:'C'});await waitReady(runtime);assert.equal(runtime.audit().mounted,true);visible=true;
  runtime.update({...input,rideId:'C',progress:anchor-100,session:{...session,peloton:true,mode:'group'}});assert.equal(runtime.audit().mounted,true);assert.equal(runtime.audit().retiring,true);assert.equal(runtime.audit().motion,null);
  visible=false;runtime.update({...input,rideId:'C',progress:anchor-70,session:{...session,peloton:true,mode:'group'}});assert.equal(runtime.audit().mounted,false);assert.equal(scene.children.length,1);
 }finally{runtime.dispose();await kit.dispose();}
});
import {allowsCollieNormalStart,isColliePilotRoute} from '../assets/landscape-objects/herriot/collie-pilot-policy.mjs';
test('bounded normal entry: exact record and current source, D85+, first 50m, explicit single only',()=>{
 const p={route,session,graphicsDetail:85,progress:0};assert.ok(isColliePilotRoute(route));assert.ok(allowsCollieNormalStart(p));assert.ok(allowsCollieNormalStart({...p,graphicsDetail:100,progress:50}));
 for(const q of [{graphicsDetail:84},{graphicsDetail:101},{graphicsDetail:NaN},{progress:50.1},{progress:-1},{progress:NaN},{route:{...route,id:'herriot-high-dales'}},{route:{...route,recordKey:'unknown'}},{route:{...route,distanceMeters:route.distanceMeters+.03}},{session:{mode:'single'}},{session:{...session,mode:'group'}},{session:{...session,peloton:true}},{session:{...session,live:true}},{session:{...session,activity:'time-trial'}},{session:{...session,paused:true}}])assert.equal(allowsCollieNormalStart({...p,...q}),false,JSON.stringify(q));
});
test('normal production lifecycle: continuous two complete routes, one source encounter and no second lap',async()=>{
 const kit=createHerriot(),scene=new T.Scene();let progress=0,mounts=0;
 const runtime=createCollieRetreatRuntime({scene,route,edgeInfo,getKit:()=>kit,getPlan:()=>planCollieRetreat(fixture),ground:fixture.ground,normalPilot:true,inspectVisibility:()=>({visible:progress>anchor-150&&progress<anchor+2,reason:progress>anchor-150&&progress<anchor+2?'inside actual camera frustum':'outside actual camera frustum'}),pathClear:()=>true});
 const input={routeId:route.id,rideId:'full',session,graphicsDetail:85,progress:0,deltaSeconds:.15};
 try{
  runtime.update(input);await waitReady(runtime);assert.ok(runtime.audit().mounted,runtime.audit().error);assert.equal(runtime.audit().normalPilot,true);const uuid=runtime.audit().modelUuid;mounts++;
  // 1m every .15 simulated seconds = 24km/h, same full route progress,
  // no checkpoint, no resets, and no fabricated event trigger.
  for(progress=1;progress<=route.distanceMeters*2;progress++){
   runtime.update({...input,progress});
   if(runtime.audit().mounted)assert.equal(runtime.audit().modelUuid,uuid);
   if(progress===Math.ceil(anchor+45)){assert.equal(runtime.audit().phase,'retired');assert.equal(runtime.audit().spent,true);assert.equal(runtime.audit().motion?.done,true);}
  }
  assert.equal(mounts,1);const final=runtime.audit();assert.equal(final.mounted,false);assert.equal(final.spent,true);assert.equal(final.motion.distance,8);assert.equal(final.error,null);assert.equal(scene.children.length,0);
 }finally{runtime.dispose();await kit.dispose();}
});
test('already visible committed motion retires naturally under group switch; unsafe live guard freezes grounded last-safe pose',async()=>{
 const kit=createHerriot();const scene=new T.Scene();let visible=false,clear=true;
 const runtime=createCollieRetreatRuntime({scene,route,edgeInfo,getKit:()=>kit,getPlan:()=>planCollieRetreat(fixture),ground:fixture.ground,normalPilot:true,inspectVisibility:()=>({visible,reason:visible?'inside actual camera frustum':'outside actual camera frustum'}),pathClear:()=>clear});
 const input={routeId:route.id,rideId:'A',session,graphicsDetail:85,progress:0,deltaSeconds:.05};
 try{
  runtime.update(input);await waitReady(runtime);assert.ok(runtime.audit().mounted,runtime.audit().error);const uuid=runtime.audit().modelUuid;
  visible=true;runtime.update({...input,progress:anchor-90});runtime.update({...input,progress:anchor-35});for(let i=0;i<30;i++)runtime.update({...input,progress:anchor-35+(i+1)/3});
  const old=runtime.audit().motion.distance;const group={...input,progress:anchor-24,session:{...session,mode:'group',peloton:true}};
  runtime.update(group);assert.equal(runtime.audit().retiring,true);assert.equal(runtime.audit().modelUuid,uuid);assert.ok(runtime.audit().motion.distance>old);
  const safe=runtime.audit().motion.distance;clear=false;runtime.update({...group,progress:anchor-23});const held=runtime.audit();assert.equal(held.motion.distance,safe);assert.equal(held.motion.speed,0);assert.equal(held.modelUuid,uuid);assert.equal(held.phase,'settled');assert.ok(held.pawGround.every(p=>p.stance&&Math.abs(p.clearance)<.012));
  visible=false;runtime.update({...group,progress:anchor-20});assert.equal(runtime.audit().mounted,false);assert.equal(runtime.audit().spent,true);
 }finally{runtime.dispose();await kit.dispose();}
});
