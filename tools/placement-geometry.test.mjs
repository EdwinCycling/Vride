
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {supportPlane,measurePlacement,ObjectIndex,tagPlacement,placementIdentity} from '../assets/landscape-objects/placement-engine.mjs';
import {nativePlacementSamples} from '../assets/landscape-objects/placement-runtime.mjs';
import {routeFixture} from './placement-route-fixtures.mjs';
import {worldPlacementEvents} from '../assets/landscape-objects/placement-runtime.mjs';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {sourceSampler,localPlacementSources} from '../assets/landscape-objects/placement-context.mjs';
import {nativePlacementIdentity} from '../assets/landscape-objects/ventoux-placement.mjs';

test('native tile origin changes preserve physical identity and finish metadata',()=>{
  const p={kind:'inflatable',routeId:'ventoux',event:'finish',x:10,z:20};
  const a=nativePlacementIdentity(p,[100,200]);
  const b=nativePlacementIdentity({...p,x:5,z:10},[105,210]);
  assert.deepEqual(a,b);assert.equal(a.finishId,'ventoux:finish');
});

test('duplicate native samples and local village clusters keep canonical locations',()=>{
  const p=(s,x=0)=>({x,y:0,z:-s,tx:0,tz:-1,segmentId:'edge',segmentProgressMeters:s});
  const sample=sourceSampler([p(0),p(10),p(20),p(10,2),p(0),p(20)]);
  assert.equal(sample('edge',10).x,2);
  assert.equal(sample('edge',15).z,-15);
  const buildings=[0,12,24,150].map(z=>({use:'residential',bounds:{minX:18,maxX:24,minZ:z,maxZ:z+6}}));
  const context=localPlacementSources({buildings,trees:[],samples:[],segment:'edge',
    nearest:(x,z)=>({x:0,z,d:x,segmentProgressMeters:Math.abs(z)})});
  assert.equal(context.anchors.length,3);
  assert.equal(context.blocks.length,7);
  assert.ok(context.anchors.every(a=>a.confirmed&&a.place==='village'&&a.segment==='edge'));
});

test('sloped support planes accept graded pads and reject uneven or steep terrain',()=>{
  const f={x:20,z:0,yaw:0},spec={width:2,depth:2.5,height:2};
  const env={index:new ObjectIndex(),ground:(x,z)=>x*.03+z*.10,roadDistance:()=>20,obstacleAt:()=>false};
  const plane=supportPlane(f,2,2.5,env.ground);
  assert.ok(Math.abs(plane.slopeZ-.10)<1e-8);
  assert.equal(measurePlacement(f,spec,env).reason,'terrain relief');
  const aligned=measurePlacement(f,spec,env,{align:true});
  assert.ok(aligned.ok);assert.ok(Math.abs(aligned.tilt.z-.1)<1e-8);
  assert.equal(measurePlacement(f,spec,{...env,ground:(x,z)=>z*.3},{align:true}).reason,'terrain grade');
  assert.equal(measurePlacement(f,spec,{...env,ground:(x,z)=>z*.1+(x===20?1:0)},{align:true}).reason,'terrain relief');
});

test('native sources sample real canonical geometry and preserve merged identities',()=>{
  const edge={id:'ventoux-road-1',lengthMeters:19,nativePoseAt:s=>({x:s,y:s*.1,z:0,tx:1,tz:0})};
  const p=nativePlacementSamples([edge]);assert.equal(p.length,4);assert.equal(p.at(-1).segmentProgressMeters,19);
  assert.ok(p.every(v=>v.segmentId===edge.id&&v.tx===1));
  const root=new T.Group(),child=new T.Group();
  child.userData={objectId:'existing-child',animationSeed:42,finishId:'original-finish'};root.add(child);
  tagPlacement(root,{kind:'inflatable',routeId:'r',event:'finish',x:0,z:0});
  assert.equal(child.userData.objectId,'existing-child');assert.equal(child.userData.animationSeed,42);
  assert.equal(child.userData.finishId,'original-finish');
  assert.equal(placementIdentity({kind:'x',x:1,z:1,animationSeed:123}).animationSeed,123);
});

test('flat and mountain fixtures produce measured finish groups and neutral shelters',()=>{
  for(const [id,laps] of [['tt-stelvio-pass',1],['track-one',2]]){
    const f=routeFixture(id,laps),events=worldPlacementEvents(f.route,f.graph.segments,laps,
      (e,d)=>d==='forward'&&e.climb?[e.climb]:[]);
    const plan=createPlacementPlan({routeId:id,frameAt:f.frameAt,ground:f.ground,roadDistance:f.roadDistance,events});
    const finish=plan.items.find(p=>p.kind==='inflatable');
    assert.ok(finish,id);assert.equal(finish.goalStation,f.length*laps);assert.ok(finish.tilt);
    assert.ok(plan.items.filter(p=>p.kind==='briefing').length<=1);
    if(id==='track-one'){
      assert.ok(plan.items.some(p=>p.kind==='canopy'&&p.fenced&&p.label==='vRide'));
      assert.ok(plan.items.some(p=>p.kind==='barrier'&&p.fenced));
    }
  }
});
