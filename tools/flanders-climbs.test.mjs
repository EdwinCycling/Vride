import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH as graph} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {worldLibraryRoutes} from '../assets/route-library-data.mjs';
import {worldMountainTrials,withWorldMountainSlice} from '../assets/world-mountain-catalogue.mjs';
import {FLANDERS_EDGE,FLANDERS_CLIMBS,getFlandersClimbs,flandersSurface,flandersRoadWidth,flandersClimbAscent} from '../assets/flanders-climbs.mjs';
import {roadDressing,roadDressingAttribute} from '../assets/world-road-materials.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {planFlandersSigns} from '../assets/landscape-objects/flanders-signs.mjs';
import {civicArchetype} from '../assets/settlement-architecture-variation.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';

const edge=graph.segments.find(e=>e.id===FLANDERS_EDGE);
test('recorded circuit exposes both climbs on both passages, with measured positive gain',()=>{
  const climbs=getFlandersClimbs(edge);
  assert.deepEqual(climbs.map(c=>c.name),['Oude Kwaremont','Paterberg','Oude Kwaremont','Paterberg']);
  assert.ok(climbs.every(c=>c.ascentMeters>40&&c.summitMeters>c.startMeters));
  assert.deepEqual(getFlandersClimbs(edge,'reverse'),[]);
  const route=WORLD_CIRCUITS.find(r=>r.id==='tuesday-group-ride-flanders');
  const row=worldLibraryRoutes({graph,definitions:[route],compile:compileWorldCircuit,summarize:()=>({surface:'road'})})[0];
  assert.deepEqual(row.climbs.map(c=>c.name),climbs.map(c=>c.name));
});
test('separate climb and descent courses reuse source windows and measured profiles',()=>{
  const trials=worldMountainTrials(graph,[]).filter(t=>t.id.startsWith('tt-mountain-'+FLANDERS_EDGE+'-'));
  assert.equal(trials.length,4);
  for(const name of ['Oude Kwaremont','Paterberg']){
    const up=trials.find(t=>t.name===name),down=trials.find(t=>t.name===name+' · afdaling');
    assert.ok(up&&down);
    const slice=withWorldMountainSlice(graph,up).segments.at(-1),c=FLANDERS_CLIMBS.find(c=>c.name===name);
    assert.equal(slice.sourceFrom,c.startMeters);assert.equal(slice.sourceTo,c.summitMeters);
    assert.equal(slice.climb.name,name);assert.ok(slice.climb.ascentMeters>40);
    assert.ok(flandersClimbAscent(slice,c)>40);
    assert.equal(flandersRoadWidth(slice,slice.lengthMeters/2),c.width);
  }
});
test('local cobbles, narrowing and paint changes do not affect unrelated roads',()=>{
  assert.equal(flandersRoadWidth(edge,1000),7);
  assert.equal(flandersRoadWidth(edge,8600),3.1);
  assert.equal(flandersRoadWidth(edge,4000),4.1);
  assert.equal(flandersSurface(edge,2600),null);
  assert.equal(flandersSurface(edge,8600).stone,1);
  assert.equal(roadDressing({id:'other',kind:'gpx-route'}),0);
  const uv=new Float32Array([0,100,1,100,0,860,1,860]);
  const a=roadDressingAttribute(edge,uv,7,edge.lengthMeters);
  assert.equal(a[2],0);assert.equal(a[10],1);assert.ok(Math.abs(a[8]-0)<1e-6);
  const simple={...edge,mapPoints:[[0,0],[edge.lengthMeters,0]]};
  const layout=createWorldRoadLayout(simple,()=>0);
  assert.ok(Math.abs(layout.row(8600/edge.lengthMeters).aLane-layout.row(8600/edge.lengthMeters).bLane-3.1)<1e-6);
  assert.ok(Math.abs(layout.row(1000/edge.lengthMeters).aLane-layout.row(1000/edge.lengthMeters).bLane-7)<1e-6);
});
test('signs use measured roadside reservations and reject blocked sites',()=>{
  // Flat fixture exercises placement guards only. Actual terrain is checked in browser QA.
  const samples=Array.from({length:200},(_,i)=>({segmentId:FLANDERS_EDGE,segmentProgressMeters:i*110,
    x:i*110,y:0,z:0,tx:1,tz:0}));
  const makeEnv=blocked=>({index:new ObjectIndex(),ground:()=>0,roadDistance:(x,z)=>Math.max(0,Math.abs(z)-3.5),
    obstacleAt:()=>blocked,water:()=>false});
  const good=planFlandersSigns({samples,edges:[edge],env:makeEnv(false),routeId:'test'});
  assert.equal(good.items.length,4);
  assert.equal(new Set(good.items.map(i=>i.objectId)).size,4);
  assert.equal(planFlandersSigns({samples,edges:[edge],env:makeEnv(true),routeId:'test'}).items.length,0);
  assert.equal(civicArchetype({id:FLANDERS_EDGE,style:'lowlands',type:'kwaremont'}),'kwaremont-church');
});

test('recorded and standalone roads apply cobble resistance at the same physical stations in either direction',()=>{
  const graphFor=e=>({nodes:[{id:e.from},{id:e.to}],segments:[e],junctions:[]});
  const trial=worldMountainTrials(graph,[]).find(t=>t.id.startsWith('tt-mountain-'+FLANDERS_EDGE+'-')&&t.name==='Paterberg');
  const slice=withWorldMountainSlice(graph,trial).segments.at(-1);
  for(const [e,station] of [[edge,8600],[slice,slice.lengthMeters/2]]){
    const make=reverse=>{const from=reverse?e.to:e.from,to=reverse?e.from:e.to;
      return createWorldRouteRuntime({graph:graphFor(e),startNodeId:from,direction:reverse?'reverse':'forward',
        itinerary:[{edgeId:e.id,fromNodeId:from,toNodeId:to,reverse}],finite:true});};
    const forward=make(false),reverse=make(true);
    assert.equal(forward.sampleAt(station).surfaceKind,'cobbles');
    assert.equal(reverse.sampleAt(e.lengthMeters-station).surfaceKind,'cobbles');
  }
  const forward=createWorldRouteRuntime({graph:graphFor(edge),startNodeId:edge.from});
  assert.notEqual(forward.sampleAt(2600).surfaceKind,'cobbles');
});
