import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {ObjectIndex,measurePlacement,placeMeasured,placementIdentity,tagPlacement} from '../assets/landscape-objects/placement-engine.mjs';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {worldPlacementEvents} from '../assets/landscape-objects/placement-runtime.mjs';
import {VillagePlacement} from '../assets/landscape-objects/village-placement.mjs';
import {RouteLifePlacement} from '../assets/landscape-objects/route-life-placement.mjs';
import {raceEvents,sourceSampler,physicalSight,villageCandidates} from '../assets/landscape-objects/placement-context.mjs';
import {planPlacedWildlife} from '../assets/landscape-objects/placement-wildlife.mjs';

const spec={width:2,depth:2,height:2},f={x:10,z:0,yaw:0};
const environment=(extra={})=>({index:new ObjectIndex(),ground:()=>0,roadDistance:(x)=>Math.max(0,Math.abs(x)-3.5),
  obstacleAt:()=>false,water:()=>false,walkMargin:.15,...extra});
test('real footprint, slope, water, sight and shared reservations reject unsafe sites',()=>{
  const env=environment();assert.ok(measurePlacement(f,spec,env).ok);
  assert.equal(measurePlacement(f,spec,environment({ground:x=>x*.2})).reason,'terrain relief');
  assert.equal(measurePlacement(f,spec,environment({water:()=>true})).reason,'water');
  assert.equal(measurePlacement({...f,x:4},spec,env).reason,'road or walking clearance');
  assert.equal(measurePlacement(f,spec,environment({obstacleAt:(x,z,y)=>y>3}),{sight:[{x:0,z:0,y:5}]}).reason,'sightline');
  assert.ok(placeMeasured('bench',f,spec,env).ok);
  assert.equal(placeMeasured('flowers',{...f,x:10.4},spec,env).reason,'reserved');
  assert.ok(placeMeasured('flowers',{...f,x:14},spec,env).ok);
});
test('scene probe measures existing meshes and individual instances',()=>{
  const scene=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  box.position.set(12,1,0);scene.add(box);
  const inst=new T.InstancedMesh(new T.BoxGeometry(1,1,1),box.material,2);
  inst.setMatrixAt(0,new T.Matrix4().makeTranslation(20,1,0));
  inst.setMatrixAt(1,new T.Matrix4().makeTranslation(100,1,0));scene.add(inst);
  const probe=createScenePlacementProbe(T,scene,{areas:[{x:15,z:0,radius:20}]});
  assert.equal(probe(12,0,.1,1.8),true);assert.equal(probe(20,0,.6,1.4),true);
  assert.equal(probe(16,0,.1,1.8),false);assert.equal(probe(12,0,3,4),false);
  box.geometry.dispose();inst.geometry.dispose();box.material.dispose();
});
test('village anchors are physical and require open tables, doors and paths',()=>{
  const env=environment(),p=new VillagePlacement(env),base={kind:'shade',place:'terrace',confirmed:true,
    segment:'village',station:100,x:12,z:0,yaw:0,doorClear:true,walkClear:true,open:true,table:true};
  for(const change of [{table:false},{open:false},{doorClear:false},{walkClear:false},{storm:true},{place:'mountain'}])
    assert.equal(new VillagePlacement(environment()).plan([{...base,...change}]).items.length,0);
  assert.equal(p.plan([base]).items.length,1);
  const samples=[{segmentId:'village',segmentProgressMeters:0,x:0,y:0,z:0,tx:0,tz:-1},
    {segmentId:'village',segmentProgressMeters:200,x:0,y:0,z:-200,tx:0,tz:-1}];
  const source=sourceSampler(samples),anchor={...base,place:'square',width:4,depth:4};
  assert.deepEqual(villageCandidates([anchor],source),villageCandidates([anchor],source));
  assert.equal(physicalSight(source,'village',100).length,6);
});
test('life requires verified context, spacing, and one fenced briefing',()=>{
  const env=environment(),planner=new RouteLifePlacement(env);
  const base={kind:'briefing',place:'cross',confirmed:true,special:true,fenced:true,walkClear:true,
    segment:'race',station:100,side:1,x:12,z:-100,yaw:0};
  const out=planner.plan([base,{...base,x:16,z:-1000,station:1000},
    {...base,kind:'hay',place:'field',x:20,z:-500,station:500,harvested:false,season:'winter'}]);
  assert.equal(out.items.filter(x=>x.kind==='briefing').length,1);
  assert.equal(out.items.filter(x=>x.kind==='hay').length,0);
});
test('summits, sprint and final finish use source stations in both directions and repeated laps',()=>{
  const edges=[{id:'a',lengthMeters:4000,sprints:[{id:'s',finishMeters:800}]}];
  const forDir=(_,dir)=>[{id:'top',summitMeters:dir==='forward'?3200:2700}];
  for(const reverse of [false,true]){
    const events=worldPlacementEvents({legs:[{edgeId:'a',reverse}]},edges,2,forDir);
    assert.equal(events.at(-1).station,8000);assert.equal(events.filter(x=>x.kind==='summit').length,2);
    assert.equal(events.find(x=>x.kind==='summit').station,reverse?2700:3200);
    assert.equal(events.find(x=>x.kind==='sprint').station,reverse?3200:800);
    assert.equal(events.filter(x=>x.kind==='finish').length,1);
  }
  assert.deepEqual(raceEvents({length:0}),[]);
});

test('grouped source climbs use the route summit without duplicate leg events',()=>{
  const itinerary={legs:[{edgeId:'a'},{edgeId:'b'},{edgeId:'c'}],
    groupedClimbs:[{id:'group',end:2000,consumedLegIndices:[0,1]}]};
  const edges=['a','b','c'].map(id=>({id,lengthMeters:1000}));
  const events=worldPlacementEvents(itinerary,edges,2,()=>[{id:'top',summitMeters:500}]);
  assert.deepEqual(events.filter(e=>e.kind==='summit').map(e=>e.station),[2000,2500,5000,5500]);
});
test('shared plans reuse physical placements over laps, cache by route and preserve finish metadata',()=>{
  const entries=new Map(),storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],
    getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
  const length=6000,frameAt=s=>s<0||s>length*2?null:{x:0,y:0,z:-(s%length),yaw:0,halfWidth:3.5};
  const config={routeId:'flat',direction:'forward',variant:'loop',version:'test',storage,frameAt,
    events:raceEvents({length,laps:2,climbs:[{id:'hill',summitMeters:3500}],sprints:[{id:'s',finishMeters:2200}]}),
    ...environment()};
  const a=createPlacementPlan(config),b=createPlacementPlan(config);
  assert.equal(b.cacheHit,true);assert.equal(JSON.stringify(a.items),JSON.stringify(b.items));
  assert.equal(a.items.filter(x=>x.kind==='briefing').length,1);
  const finish=a.items.find(x=>x.kind==='inflatable');assert.ok(finish);assert.equal(finish.goalStation,12000);
  assert.equal(finish.finishId,'flat:finish');
  const arch=a.items.find(x=>x.kind==='arch'&&x.event==='summit');assert.ok(arch);
  assert.equal(arch.passStations.length,2);
  const reverse=createPlacementPlan({...config,direction:'reverse',frameAt:s=>{
    const p=frameAt(s);return p&&{...p,z:-length-p.z,yaw:Math.PI};}});
  assert.equal(reverse.cacheHit,undefined);assert.equal(entries.size,2);
  const root=new T.Group();root.add(new T.Group());tagPlacement(root,finish);
  root.traverse(o=>assert.equal(o.userData.finishId,'flat:finish'));
  assert.deepEqual(placementIdentity(finish),placementIdentity({...finish,lap:2}));
});
test('wildlife requires regional habitat and shares collision reservations',()=>{
  const env=environment(),habitats=Array.from({length:100},(_,i)=>({edge:'forest',biome:'forest',range:'tall',
    x:20,z:-i*150,station:i*150}));
  const sourceAt=(_,station)=>({x:0,z:-station,tx:0,tz:-1});
  const result=planPlacedWildlife(habitats,sourceAt,env,()=>['deer','sheep']);
  assert.ok(result.items.length>0);assert.ok(result.items.every(x=>['deer','sheep'].includes(x.species)));
  for(const i of result.items)assert.ok(env.index.conflict(i));
  assert.equal(planPlacedWildlife(habitats,sourceAt,environment(),()=>['gull']).items.length,0);
});
