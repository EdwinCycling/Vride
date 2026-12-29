import {withWorldMountainSlice} from '../world-mountain-catalogue.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VENTOUX_ROUTES,routeLegs,routeStats,sampleRoute,validateCompiled,validatePreview} from './study-model.mjs';
import {windComponents,advanceRide,rideConditions} from './ride-physics.mjs';
import {addVentouxWorldCandidate} from './world-adapter.mjs';
import {WORLD_MAP_GRAPH,VENTOUX_WORLD_CIRCUITS,VENTOUX_WORLD_TRIALS} from '../world-map-graph.js';
import {compileWorldCircuit} from '../world-circuits.js';
import {compileWorldTimeTrial} from '../world-time-trials.js';
import {buildWorldRouteGeometry} from '../world-route-geometry.js';
import {createWorldRouteRuntime} from '../world-route-runtime.js';
import {selectWorldExpeditionGraph} from '../world-map-graph.js';
import {ventouxCatalogue} from './world-catalogue.mjs';
const source=JSON.parse(readFileSync(new URL('./source.json',import.meta.url)));
// Synthetic candidates are applied to a copy without the installed real region.
function baseWorld(){
  const world=WORLD_MAP_GRAPH;
  return {...world,nodes:world.nodes.filter(n=>!n.id.startsWith('ventoux-node-')),
    segments:world.segments.filter(e=>!e.id.startsWith('ventoux-')),
    junctions:world.junctions.filter(n=>!n.id.startsWith('ventoux-node-')),
    startSegments:Object.fromEntries(Object.entries(world.startSegments).filter(([id])=>!id.startsWith('ventoux-node-')))};
}
test('three separate climbs, legal directions and closed foot loops',()=>{
  const results=VENTOUX_ROUTES.map(d=>routeLegs(source,d));
  assert.equal(results.filter(r=>r.definition.kind==='climb').length,3);
  assert.equal(results.filter(r=>r.closed).length,4);
  for(const [id,lo,hi] of [['bedoin-up',21000,22000],['malaucene-up',20500,21500],['sault-up',25000,26500]]){
    const r=results.find(r=>r.definition.id===id);assert.ok(r.lengthMeters>=lo&&r.lengthMeters<=hi);
    assert.equal(routeStats(r).category,null);
  }
  for(const r of results)for(let i=1;i<r.legs.length;i++)assert.equal(r.legs[i-1].to,r.legs[i].from);
  const triple=results.find(r=>r.definition.id==='three-summits');
  assert.equal(triple.legs.filter(l=>l.to===source.anchors.summit).length,3);
});
test('source contains geographic footprints and the mapped observatory',()=>{
  assert.equal(source.projection,'EPSG:2154');
  assert.ok(source.features.filter(f=>f.kind==='building').length>3000);
  assert.ok(source.features.some(f=>f.tags.name?.includes('Observatoire du Mont-Ventoux')));
  for(const kind of ['forest','wood','vineyard','scrub','bare_rock'])
    assert.ok(source.features.some(f=>f.kind===kind),'Ontbrekende habitat '+kind);
  for(const e of source.edges){
    assert.deepEqual(e.points[0],source.nodes[e.from].point);
    assert.deepEqual(e.points.at(-1),source.nodes[e.to].point);
    assert.ok(e.lengthMeters>0);
  }
});
test('missing LiDAR cannot be promoted to the world graph',()=>{
  assert.throws(()=>validateCompiled(source),/LiDAR/);
  assert.throws(()=>addVentouxWorldCandidate(WORLD_MAP_GRAPH,source),/LiDAR/);
});
// Synthetic heights are confined to tests and are never exported as route data.
function fixture(){
  const data=structuredClone(source),summit=data.nodes[data.anchors.summit].point;
  const height=n=>Math.max(250,1900-Math.hypot(data.nodes[n].point[0]-summit[0],data.nodes[n].point[1]-summit[1])*.12);
  data.schema='vride.ventoux.compiled.v1';data.terrain={sourceResolutionMeters:.5,tiles:[{id:'fixture'}]};
  for(const e of data.edges){
    e.elevationProfile=[[0,height(e.from)],[e.lengthMeters,height(e.to)]];
    e.sourceElevationProfile=e.elevationProfile.map(p=>[...p]);
  }return data;
}
test('synthetic fixtures cannot pass the production provenance gate',()=>{
  const data=fixture();assert.throws(()=>validateCompiled(data),/IGN-bron/);
  assert.throws(()=>addVentouxWorldCandidate(WORLD_MAP_GRAPH,data),/IGN-bron/);
});

test('candidate connects to the existing world without changing its graph',()=>{
  const old=JSON.stringify(WORLD_MAP_GRAPH.nodes.map(n=>n.id)),data=fixture();
  const {graph,routes,worldConnector}=addVentouxWorldCandidate(baseWorld(),data,{allowSynthetic:true});
  assert.equal(JSON.stringify(WORLD_MAP_GRAPH.nodes.map(n=>n.id)),old);
  assert.ok(graph.segments.some(e=>e.id===worldConnector&&e.from==='border-pienza-south-junction'));
  for(const r of routes){
    const result=compileWorldCircuit(graph,r,{allowOpen:r.catalogueKind!=='loop'});
    assert.ok(result.distanceMeters>0,r.id);
    assert.equal(result.closed,r.catalogueKind==='loop',r.id);
    if(r.id==='ventoux-bedoin-up'){assert.equal(r.category,'mountain');assert.ok(r.climbCategory);}
  }
  for(const e of graph.segments.filter(e=>e.id.startsWith('ventoux-')&&e.nativePoseAt)){
    const from=graph.nodes.find(n=>n.id===e.from),to=graph.nodes.find(n=>n.id===e.to);
    const a=e.nativePoseAt(0),b=e.nativePoseAt(e.lengthMeters);
    assert.ok(Math.hypot(a.x-from.worldPosition[0],a.z-from.worldPosition[1])<.01);
    assert.ok(Math.hypot(b.x-to.worldPosition[0],b.z-to.worldPosition[1])<.01);
    assert.ok(Math.abs(a.y-from.elevationMeters)<.1&&Math.abs(b.y-to.elevationMeters)<.1);
    assert.ok(Number.isFinite(e.nativeGradeAt(e.lengthMeters/2)));
  }
});
test('partial previews can be inspected but cannot enter the world graph',()=>{
  const preview=fixture();
  preview.schema='vride.ventoux.preview.v1';
  preview.previewRoutes=[{id:'preview',kind:'preview',parts:['bedoin-reynard']}];
  assert.equal(validatePreview(preview),preview);
  assert.throws(()=>validateCompiled(preview),/LiDAR/);
  assert.throws(()=>addVentouxWorldCandidate(WORLD_MAP_GRAPH,preview),/LiDAR/);
  preview.edges[0].elevationProfile[0][1]=NaN;
  assert.throws(()=>validatePreview(preview),/proefprofiel/);
});
test('profile, wind bearing and dynamics use the direction of travel',()=>{
  assert.deepEqual(windComponents([0,0],[0,10],0,5),{tail:5,cross:0});
  assert.ok(Math.abs(windComponents([0,0],[10,0],90,5).tail+5)<1e-8);
  const r=routeLegs(fixture(),VENTOUX_ROUTES[0]),s=sampleRoute(r,0);
  assert.ok(Number.isFinite(s.height));
  const c=rideConditions(r,100,{windBearing:90,windSpeed:3});
  assert.ok(Number.isFinite(advanceRide(4,.05,c)));
  assert.ok(advanceRide(4,.05,{grade:.15,wind:{tail:0,cross:0},curveSpeed:16},{watts:60})<4);
});

test('categorized climbs use measured profile length and height',()=>{
  const edge={lengthMeters:20000,points:[[0,0],[20000,0]],elevationProfile:[[0,300],[20000,1900]]};
  const r={definition:{kind:'climb'},lengthMeters:20000,legs:[{edge,reverse:false,start:0}]};
  const stats=routeStats(r);assert.equal(stats.category,'HC');assert.equal(stats.netMeters,1600);
  assert.equal(stats.ascentMeters,1600);
});

test('Ventoux catalogue routes compile and drive on the shared world graph',()=>{
  const {graph,routes,starts}=addVentouxWorldCandidate(baseWorld(),fixture(),{allowSynthetic:true});
  const {circuits,trials}=ventouxCatalogue(routes,graph);
  assert.equal(starts.length,4);assert.equal(circuits.length,5);assert.equal(trials.length,24);
  for(const start of starts)assert.ok(graph.startSegments[start.id]);
  const geometry=buildWorldRouteGeometry(selectWorldExpeditionGraph(graph,new Set()));
  for(const route of [...circuits,...trials]){
    const compiled=trials.includes(route)?compileWorldTimeTrial(geometry,route):compileWorldCircuit(geometry,route);
    const runtime=createWorldRouteRuntime({graph:withWorldMountainSlice(geometry,route),startNodeId:route.start,itinerary:compiled.legs,finite:trials.includes(route)});
    const first=runtime.getState(),middle=runtime.advance(compiled.distanceMeters/2).state;
    assert.ok(Number.isFinite(first.position.y)&&Number.isFinite(middle.position.y),route.id);
    const end=runtime.advance(compiled.distanceMeters/2+.1).state;
    if(trials.includes(route))assert.equal(end.finished,true,route.id);
    else assert.equal(end.currentNodeId,route.start,route.id);
  }
});

test('real IGN routes are installed and usable in the shared world',()=>{
  const real=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));
  assert.equal(validateCompiled(real).terrain.tiles.length,169);
  assert.equal(VENTOUX_WORLD_CIRCUITS.length,5);
  assert.equal(VENTOUX_WORLD_TRIALS.length,24);
  const graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()));
  for(const route of [...VENTOUX_WORLD_CIRCUITS,...VENTOUX_WORLD_TRIALS]){
    const finite=VENTOUX_WORLD_TRIALS.includes(route);
    const plan=finite?compileWorldTimeTrial(graph,route):compileWorldCircuit(graph,route);
    const ride=createWorldRouteRuntime({graph:withWorldMountainSlice(graph,route),startNodeId:route.start,itinerary:plan.legs,finite});
    assert.ok(Number.isFinite(ride.advance(plan.distanceMeters*.75).state.position.y),route.id);
    const end=ride.advance(plan.distanceMeters*.25+.1).state;
    if(finite)assert.equal(end.finished,true,route.id);
    else assert.equal(end.currentNodeId,route.start,route.id);
  }
});

test('free rides respect one-way roads and stop at a dead end',()=>{
  const graph={nodes:[{id:'a',x:0,y:0},{id:'b',x:100,y:0}],
    segments:[{id:'ab',from:'a',to:'b',lengthMeters:100,mapPoints:[[0,0],[100,0]],
      elevationProfile:[[0,10],[100,10]],allowedDirections:{forward:true,reverse:false}}],
    junctions:[],startSegments:{a:'ab'}};
  const ride=createWorldRouteRuntime({graph,startNodeId:'a'});
  assert.equal(ride.turnAround().reason,'one-way');
  assert.equal(ride.advance(101).state.finished,true);
  assert.equal(ride.advance(20).state.finished,true);
  assert.throws(()=>createWorldRouteRuntime({graph,startNodeId:'b'}),/permitted road/);
});

import {worldLibraryRoutes,filterLibraryRoutes} from '../route-library-data.mjs';
import {summarizeWorldCircuit} from '../world-route-comparison.js';
test('Ventoux climbs and descents are searchable in France with measured climb categories',()=>{
  const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:VENTOUX_WORLD_TRIALS.filter(r=>!r.id.includes('-stage-')),compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
  assert.equal(rows.length,6);
  assert.equal(filterLibraryRoutes(rows,{q:'Mont Ventoux',country:'FR'}).length,6);
  assert.equal(filterLibraryRoutes(rows,{view:'climb'}).length,3);
  assert.equal(filterLibraryRoutes(rows,{view:'descent'}).length,3);
  for(const row of rows.filter(r=>r.type==='climb')){
    assert.equal(row.climbs.length,1,row.id);assert.equal(row.climbs[0].category,'HC');
    assert.equal(row.climbs[0].end,row.distanceMeters);assert.equal(row.climbs[0].categoryStatus,'source-derived');
  }
});

test('Ventoux loops retain each categorized climb at its own station',()=>{
  const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:VENTOUX_WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
  assert.equal(filterLibraryRoutes(rows,{q:'Mont Ventoux',country:'FR'}).length,5);
  const triple=rows.find(r=>r.id==='ventoux-three-summits');
  assert.equal(triple.climbs.length,3);
  for(const [i,c] of triple.climbs.entries()){
    assert.equal(c.category,'HC');assert.ok(c.end>c.start&&c.end<=triple.distanceMeters+.1);
    if(i)assert.ok(c.start>=triple.climbs[i-1].end);
  }
});

import {landscapeAssessment} from '../route-landscape-rating.mjs';
import {routeEditorial,routeProvenance} from '../route-editorial.mjs';
import {routeFlagMarkup} from '../route-countries.mjs';
test('Ventoux catalogue uses mapped landscape sections and explains their provenance',()=>{
  const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:VENTOUX_WORLD_TRIALS,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
  for(const r of rows){
    const total=r.landscapeLegs.reduce((n,l)=>n+l.lengthMeters,0),a=landscapeAssessment(r);
    assert.ok(Math.abs(total-r.distanceMeters)<.1,r.id);assert.ok(a.stars>=1&&a.stars<=5,r.id);
    if(!r.id.includes('-stage-'))assert.ok(a.features.includes('bos')&&a.features.includes('hooggebergte en rots'),r.id);
    assert.ok(!routeFlagMarkup(r).includes('inspiratie'));assert.match(routeProvenance(r),/IGN LiDAR HD/);
    assert.match(routeEditorial(r),/ook als tijdrit/);assert.doesNotMatch(routeEditorial(r),/Een tijdrit van start tot finish/);
  }
});
