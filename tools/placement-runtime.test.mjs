import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createPlacementRuntime,worldPlacementEvents} from '../assets/landscape-objects/placement-runtime.mjs';
import {createPlacementStream} from '../assets/landscape-objects/placement-stream.mjs';
import {placementIdentity} from '../assets/landscape-objects/placement-engine.mjs';

const tick=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const length=6000,frameAt=s=>s<0||s>length?null:{x:0,y:0,z:-s,yaw:0,halfWidth:3.5};
const base={routeId:'track-test',direction:'forward',variant:'loop',season:'summer',laps:1,version:'test'};
const finish={kind:'finish',id:'finish',station:length,lap:1};
const env={T,ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-3.5),water:()=>false,frameAt};
async function settle(runtime){
  for(let i=0;i<50&&!runtime.ready();i++){runtime.update(null,0,85,0,0,null);await tick(1);}
  assert.equal(runtime.audit().error,null);assert.ok(runtime.ready(),'placement runtime ready');
}

test('changing one-lap goal to unbounded disposes the finish and reuses stable plan',async()=>{
  let config={...base,planKey:'goal-on',goalEnabled:true,events:[finish]};
  const scene=new T.Scene(),runtime=createPlacementRuntime({...env,scene,getConfig:()=>config});
  try{
    await settle(runtime);
    assert.ok(runtime.audit().items.some(p=>p.kind==='inflatable'));
    const first=runtime.audit().items;
    runtime.update(null,20,85,1,0,null);await tick(1);
    assert.equal(runtime.audit().items,first,'unchanged plan is not rebuilt');
    config={...base,planKey:'goal-off',goalEnabled:false,repeatLength:length,events:[]};
    runtime.update(null,20,85,2,0,null);await settle(runtime);
    assert.ok(!runtime.audit().items.some(p=>p.kind==='inflatable'));
  }finally{runtime.dispose();}
});

test('free-route source-window change replans physical village anchors, with no finish',async()=>{
  const configFor=(id,x)=>({...base,routeId:'world-free',variant:'world',planKey:'free|'+id,
    samples:[{segmentId:id,segmentProgressMeters:0,x:0,y:0,z:0,tx:0,tz:-1},
      {segmentId:id,segmentProgressMeters:200,x:0,y:0,z:-200,tx:0,tz:-1}],
    anchors:[{x,z:-100,yaw:0,width:4,depth:4,segment:id,station:100,place:'square',confirmed:true}],events:[]});
  let config=configFor('first',15);
  const runtime=createPlacementRuntime({...env,scene:new T.Scene(),getConfig:()=>config});
  try{
    await settle(runtime);assert.ok(runtime.audit().items.some(p=>p.segment==='first'));
    config=configFor('second',20);runtime.update(null,200,85,1,0,null);await settle(runtime);
    assert.ok(runtime.audit().items.some(p=>p.segment==='second'));
    assert.ok(runtime.audit().items.every(p=>p.segment!=='first'&&p.kind!=='inflatable'));
  }finally{runtime.dispose();}
});

test('an unbounded named loop keeps its summit event near the end, not a finish',()=>{
  const events=worldPlacementEvents({legs:[{edgeId:'climb'}]},[{id:'climb',lengthMeters:length}],1,
    ()=>[{id:'top',summitMeters:length-20}],{finish:false});
  assert.deepEqual(events,[{kind:'summit',id:'climb:top',station:length-20,lap:1}]);
});

test('unbounded loop streams event objects in repeated laps with stable object IDs',async()=>{
  const p={kind:'bench',x:0,y:0,z:-15,width:1,depth:1,height:2,yaw:0,station:300,goalStation:400,meters:100};
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,200);
  camera.position.set(0,1.6,0);camera.updateMatrixWorld(true);
  const stream=createPlacementStream(T,scene,[{...p,...placementIdentity(p)}],{repeatLength:length});
  try{
    stream.update(camera.position,300,85,0,0,camera);await tick(1);
    const first=scene.children[0]?.userData.objectId;assert.ok(first);
    stream.update(camera.position,6300,85,1,0,camera);await tick(1);
    assert.equal(stream.stats().ready,1);assert.equal(scene.children[0]?.userData.objectId,first);
  }finally{stream.dispose();}
});
import {lifeCandidates} from '../assets/landscape-objects/placement-context.mjs';
import {RouteLifePlacement} from '../assets/landscape-objects/route-life-placement.mjs';
import {ObjectIndex,stableHash} from '../assets/landscape-objects/placement-engine.mjs';
test('photographers derived from repeated race barriers retain the same pass stations',()=>{
  const routeId='loop-photo',side=1,station=Array.from({length:200},(_,i)=>200+i).find(s=>stableHash(routeId+':'+s+':'+side)%17===0);
  const race=[{kind:'barrier',routeId,station,side,x:20,z:-station,yaw:0,goalStation:400,lap:1,passStations:[station,station+length]}];
  const sourceAt=(_,s)=>({x:0,y:0,z:-s,tx:0,tz:-1});
  const candidates=lifeCandidates({race,sourceAt,season:'summer'});
  const env={index:new ObjectIndex(),ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-3.5),water:()=>false,obstacleAt:()=>false};
  const placed=new RouteLifePlacement(env).plan(candidates).items;
  assert.equal(placed.length,1);
  assert.deepEqual(placed[0].passStations,[station,station+length]);
});
import {placementApronHalfWidth,placementApronClearance} from '../assets/landscape-objects/placement-context.mjs';
test('placement envelope includes the actual Track gate paved apron without widening unrelated road',()=>{
  const frame={x:0,z:0,tx:0,tz:-1};const aprons=[{x:0,z:0,radius:6.5},{x:30,z:0,radius:8}];
  assert.equal(placementApronHalfWidth(frame,4.5,aprons),6.5);
  assert.equal(placementApronHalfWidth({...frame,z:-8},4.5,aprons),4.5);
  assert.equal(placementApronClearance(6,0,aprons,1.5),0);
  assert.equal(placementApronClearance(7,0,aprons,2.5),.5);
});
import {planRacePlacement} from '../assets/landscape-objects/race-placement-planner.mjs';
test('race placement seeks safe shoulders outside real support without relaxing clearances',()=>{
  const env={index:new ObjectIndex(),ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-4.5),water:()=>false,
    obstacleAt:(x,z,lo,hi)=>Math.abs(x)>4.5&&Math.abs(x)<6.4&&lo<1.1};
  const route=planRacePlacement({routeId:'track-test',events:[{kind:'finish',id:'finish',station:length,lap:1}],frameAt:s=>({...frameAt(s),halfWidth:4.5}),env});
  const gate=route.items.find(p=>p.kind==='inflatable');assert.ok(gate);assert.ok(gate.roadWidth>9);
  const barriers=route.items.filter(p=>p.kind==='barrier');assert.ok(barriers.length>0);
  assert.ok(barriers.every(p=>Math.abs(p.x)-p.width/2>=6.4));
});
import {racePlacementTitle} from '../assets/landscape-objects/race-placement-planner.mjs';
import {placementCountries} from '../assets/landscape-objects/placement-context.mjs';
test('race labels follow confirmed country metadata and neutral mixed-route fallback',()=>{
  assert.deepEqual(placementCountries({world:true,itinerary:{legs:[{edgeId:'track-loop'}]}}),['NL']);
  assert.deepEqual(placementCountries({world:true,itinerary:{legs:[{edgeId:'track-loop'},{edgeId:'unknown-link'}]}}),[]);
  assert.equal(racePlacementTitle('finish',['NL']),'FINISH');
  assert.equal(racePlacementTitle('finish',['FR']),'ARRIVÉE');
  assert.equal(racePlacementTitle('finish',['IT']),'ARRIVO');
  assert.equal(racePlacementTitle('finish',['AT']),'ZIEL');
  assert.equal(racePlacementTitle('finish',['FR','IT']),'FINISH');
  assert.equal(racePlacementTitle('finish',[]),'FINISH');
  assert.equal(racePlacementTitle('summit',['FR']),'SOMMET');
});
import {placementActorDetail} from '../assets/landscape-objects/placement-stream.mjs';
test('near actor LOD has hysteresis and static props retain the same root across detail changes',async()=>{
  assert.equal(placementActorDetail('barrier',85,45,false),true);
  assert.equal(placementActorDetail('barrier',85,65,false),false);
  assert.equal(placementActorDetail('barrier',85,65,true),true);
  assert.equal(placementActorDetail('barrier',85,76,true),false);
  assert.equal(placementActorDetail('barrier',35,5,true),false);
  assert.equal(placementActorDetail('bench',85,5,false),false);
  const p={kind:'bench',x:0,y:0,z:-15,width:1,depth:1,height:2,yaw:0};
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,200);
  camera.position.set(0,1.6,0);camera.updateMatrixWorld(true);
  const stream=createPlacementStream(T,scene,[{...p,...placementIdentity(p)}]);
  try{stream.update(camera.position,0,85,0,0,camera);await tick(1);const before=scene.children[0];assert.ok(before);
    stream.update(camera.position,0,35,1,0,camera);await tick(1);assert.equal(scene.children[0],before);
  }finally{stream.dispose();}
});
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
test('placement plan caches exact immutable probe coordinates and skips construction on cache hit',()=>{
  let frameCalls=0,groundCalls=0,roadCalls=0;const entries=new Map();const storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
  const config={...base,events:[finish],frameAt:s=>{frameCalls++;return frameAt(s);},
    ground:()=>{groundCalls++;return 0;},roadDistance:x=>{roadCalls++;return Math.max(0,Math.abs(x)-3.5);},storage};
  const plan=createPlacementPlan(config);assert.ok(plan.items.length);assert.ok(plan.probeStats.frame.hits>0);assert.ok(plan.probeStats.ground.hits>0);
  assert.equal(frameCalls,plan.probeStats.frame.misses);assert.equal(groundCalls,plan.probeStats.ground.misses);assert.ok(roadCalls>0);
  frameCalls=groundCalls=roadCalls=0;const cached=createPlacementPlan(config);assert.ok(cached.cacheHit);assert.equal(frameCalls+groundCalls+roadCalls,0);assert.equal(JSON.stringify(cached.items),JSON.stringify(plan.items));
});
import {squareFurnitureLayout} from '../assets/landscape-objects/village-kit.mjs';
test('shared authored square furniture fits the existing slab and preserves its central walkway',()=>{
  const objects=squareFurnitureLayout(6,6);assert.deepEqual(objects.map(p=>p.kind),['bench','flowers']);
  for(const p of objects){assert.ok(Math.abs(p.x)-p.width/2>=1);assert.ok(Math.abs(p.x)+p.width/2<=2.94);assert.ok(Math.abs(p.z)+p.depth/2<=2.94);assert.equal(p.y,.085);}
  assert.deepEqual(squareFurnitureLayout(3,3),[]);
});
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
test('spatial vertical triangle probes agree exactly with Three raycasts on slopes, bridges and terrain',()=>{
  const scene=new T.Scene(),areas=[{x:0,z:0,radius:100}];
  function surface(name,side,y,tilt,rotate=false){
    const g=new T.PlaneGeometry(80,80,40,40);g.rotateX(-Math.PI/2);const a=g.attributes.position;
    for(let i=0;i<a.count;i++){const x=a.getX(i),z=a.getZ(i);a.setY(i,y+tilt*x+.1*Math.sin(z*.7));}g.computeBoundingBox();g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshBasicMaterial({side}));m.name=name;if(rotate)m.rotation.y=.3;scene.add(m);return m;
  }
  const meshes=[surface('Earth and stone road support · test',T.FrontSide,0,.4),surface('World road batch',T.DoubleSide,8,.03),surface('WORLD terrain detail patch',T.BackSide,-8,.1),surface('World road gravel verge',T.FrontSide,3,.08,true)];
  const fast=createScenePlacementProbe(T,scene,{areas}),reference=createScenePlacementProbe(T,scene,{areas,accelerate:false});
  const rng=i=>((Math.imul(i+1,2654435761)>>>0)/4294967296);
  for(let i=0;i<600;i++){const x=i%7===0?8*(i%9-4):80*rng(i)-40,z=i%5===0?8*(i%7-3):80*rng(i*3)-40,lo=24*rng(i*7)-12,hi=lo+(i%11)*.4+.001;
    assert.equal(fast(x,z,lo,hi),reference(x,z,lo,hi),`probe ${i} (${x}, ${z}, ${lo}, ${hi})`);}
  const stats=fast.stats();assert.ok(stats.acceleratedMeshes>=2);assert.ok(stats.acceleratedQueries>0);assert.ok(stats.triangleTests>0);assert.ok(stats.acceleratedMeshes<meshes.length,'non-identity transform remains ordinary raycast');
  for(const m of meshes){m.geometry.dispose();m.material.dispose();}
});
import {createStaticPlacementBatches} from '../assets/landscape-objects/placement-batches.mjs';
test('static placement batching preserves exact instance transforms, root identity and finish metadata',()=>{
  const scene=new T.Scene(),g=new T.BoxGeometry(),m=new T.MeshBasicMaterial();
  const root=(id,finish,x)=>{
    const o=new T.Group();o.position.x=x;o.userData={objectId:id,finishId:finish,animationSeed:123};
    const parts=new T.Group();parts.userData.placementBatchStatic=true;o.add(parts);
    const mesh=new T.InstancedMesh(g,m,2);mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(1,2,3));mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(2,3,4));parts.add(mesh);scene.add(o);return {o,mesh};
  };
  const a=root('A','finish-a',10),b=root('B','finish-b',30),batch=createStaticPlacementBatches(T,scene);
  try{batch.sync([a.o,b.o]);assert.equal(a.mesh.visible,false);assert.equal(b.mesh.visible,false);assert.deepEqual(batch.stats(),{draws:1,sourceMeshes:2,instances:4,groups:2});
    const visual=scene.children.find(o=>o.name==='Shared roadside static instance batches').children[0];assert.equal(visual.count,4);
    assert.deepEqual(visual.userData.instancePlacementIds.map(x=>[x.objectId,x.finishId,x.animationSeed]),[['A','finish-a',123],['A','finish-a',123],['B','finish-b',123],['B','finish-b',123]]);
    const mat=new T.Matrix4();visual.getMatrixAt(2,mat);assert.deepEqual(new T.Vector3().setFromMatrixPosition(mat).toArray(),[31,2,3]);
    b.o.visible=false;batch.sync([a.o,b.o]);assert.equal(visual.count,2);assert.equal(b.mesh.visible,true);assert.equal(a.o.userData.objectId,'A');
  }finally{batch.dispose();assert.equal(a.mesh.visible,true);a.mesh.dispose();b.mesh.dispose();g.dispose();m.dispose();}
});

import {authoredBikeRack,pavedPlacementBlocked} from '../assets/landscape-objects/placement-context.mjs';
test('reference forecourt bike rack substitutes only a safe complete existing set',()=>{
  const parked=[[10,0,20,0],[11,0,20,0],[12,0,20,0]],env={parked,ground:()=>0,clear:()=>true,roadDistance:()=>5};
  const rack=authoredBikeRack(env);assert.ok(rack);assert.equal(rack.kind,'bikes');assert.equal(rack.x,11);
  assert.equal(authoredBikeRack({...env,parked:parked.slice(0,2)}),null);
  assert.equal(authoredBikeRack({...env,cars:[[11,0,20,0]]}),null);
  assert.equal(authoredBikeRack({...env,clear:()=>false}),null);
  assert.equal(authoredBikeRack({...env,ground:x=>x*.3}),null);
});

test('mapped terrace can exempt its own table reservation but never a crossing access path',()=>{
  const terrace={a:[-3,0],b:[3,0],width:4,purpose:'terrace',terraceId:'osm:abc'},access={a:[0,-5],b:[0,5],width:1.45,purpose:'access'};
  const ignore={table:true,x:0,z:0,terraceId:'osm:abc'};
  assert.equal(pavedPlacementBlocked([terrace],0,0,ignore),false);
  assert.equal(pavedPlacementBlocked([terrace,access],0,0,ignore),true);
  assert.equal(pavedPlacementBlocked([terrace],0,0),true);
  assert.equal(pavedPlacementBlocked([terrace],2,0,ignore),false);
  assert.equal(pavedPlacementBlocked([{...terrace,terraceId:'osm:other'}],0,0,ignore),true);
  assert.equal(pavedPlacementBlocked([terrace],0,0,{table:true,x:0,z:0}),true);
  assert.equal(pavedPlacementBlocked([access],5,0,ignore),false);
});
