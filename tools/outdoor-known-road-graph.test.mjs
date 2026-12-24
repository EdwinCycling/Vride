import test from 'node:test';
import assert from 'node:assert/strict';
import {compileKnownRoadGraph as compileGraph,knownNodeId,routeKnownPath,repeatKnownTrack,combineKnownRoutes,findKnownLoops,findNearestKnownNodes} from '../assets/outdoor-known-road-graph.mjs';
const compileKnownRoadGraph=options=>compileGraph({maxEdgeMeters:2000,...options});
const p=(lon,lat,ele=null)=>[lon,lat,ele];
const track=(id,points,options={})=>({id,source:'owner-original-file',permission:true,world:'outdoor',segments:[{points,direction:'observed-forward',...options}]});
const node=(id,index,segment=0)=>knownNodeId(id,segment,index);
const junction=(id,...members)=>({id,confirmed:true,members:members.map(([trackId,pointIndex,segmentIndex=0])=>({trackId,pointIndex,segmentIndex}))});
const meta=(surface='paved',ferry=false)=>({surface,ferry,provenance:'owner-confirmed'});
test('recorded path coordinates exact, forward observed only, no reverse access presumed',()=>{
 const original=track('a',[p(0,0,10),p(.01,0,20),p(.02,0,15)],{edgeMetadata:[meta(),meta('unpaved',null)]});
 const frozen=JSON.stringify(original),g=compileKnownRoadGraph({tracks:[original]});
 const a=routeKnownPath(g,node('a',0),node('a',2));
 assert.equal(a.status,'known-route');assert.deepEqual(a.coordinates,original.segments[0].points);
 assert.equal(a.ascentMeters,10);assert.ok(a.surface.pavedPct>49&&a.surface.pavedPct<51);assert.equal(a.hasFerries,null);
 assert.equal(routeKnownPath(g,node('a',2),node('a',0)).status,'no-known-route');assert.equal(JSON.stringify(original),frozen);
});
test('confirmed two-way is separately authorized, closure exact and explicit',()=>{
 const input=track('a',[p(0,0),p(.01,0),p(.01,.01),p(0,0)],{direction:'confirmed-two-way',closureConfirmed:true});
 const g=compileKnownRoadGraph({tracks:[input]});
 assert.equal(routeKnownPath(g,node('a',1),node('a',0)).status,'known-route');
 const rpt=repeatKnownTrack(g,'a');assert.equal(rpt.closed,true);assert.equal(rpt.ascentMeters,null);assert.equal(rpt.surface.unknownPct,100);
 assert.equal(repeatKnownTrack(g,'a',{reverse:true}).status,'known-route');
 assert.throws(()=>compileKnownRoadGraph({tracks:[track('b',[p(0,0),p(.01,0)],{closureConfirmed:true})]}));
});
test('same-latlon crossing bridge never joins without exact confirmed shared node; conflicting height rejected',()=>{
 const a=track('a',[p(-.01,0,0),p(0,0,0),p(.01,0,0)]);
 const b=track('b',[p(0,-.01,10),p(0,0,10),p(0,.01,10)]);
 let g=compileKnownRoadGraph({tracks:[a,b]});
 assert.equal(routeKnownPath(g,node('a',0),node('b',2)).status,'no-known-route');
 assert.throws(()=>compileKnownRoadGraph({tracks:[a,b],junctions:[junction('cross',['a',1],['b',1])]}));
 const c=track('c',[p(0,-.01,0),p(.000001,0,0),p(0,.01,0)]);
 assert.throws(()=>compileKnownRoadGraph({tracks:[a,c],junctions:[junction('near',['a',1],['c',1])]}));
});
test('confirmed exact at-grade shared node permits combination, never extra straight connector',()=>{
 const a=track('a',[p(-.01,0,0),p(0,0,0)]),b=track('b',[p(0,0,0),p(0,.01,0)]);
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('j',['a',1],['b',0])]});
 const r=combineKnownRoutes(g,[{trackId:'a'},{trackId:'b'}]);
 assert.equal(r.status,'known-route');assert.deepEqual(r.coordinates,[p(-.01,0,0),p(0,0,0),p(0,.01,0)]);assert.equal(r.newRoadMeters,0);
 assert.equal(routeKnownPath(g,node('a',0),node('b',1)).status,'known-route');
 const no=compileKnownRoadGraph({tracks:[a,b]});assert.equal(combineKnownRoutes(no,[{trackId:'a'},{trackId:'b'}]).status,'no-known-route');
});
test('GPX track segment breaks remain separate unless explicit known connector exists',()=>{
 const a={id:'a',source:'owner-original-file',permission:true,world:'outdoor',segments:[{points:[p(0,0),p(.01,0)],direction:'observed-forward'},{points:[p(.01,0),p(.02,0)],direction:'observed-forward'}]};
 const g=compileKnownRoadGraph({tracks:[a]});assert.equal(repeatKnownTrack(g,'a').status,'discontinuous-track');assert.equal(routeKnownPath(g,node('a',0),node('a',1,1)).status,'no-known-route');
});
test('safe known-road loop via exact shared junction and disjoint outbound / return, distance filters',()=>{
 const a=track('a',[p(0,0),p(.01,0)],{direction:'confirmed-two-way'});
 const b=track('b',[p(.01,0),p(.005,.01),p(0,0)],{direction:'observed-forward'});
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('start',['a',0],['b',2]),junction('turn',['a',1],['b',0])]});
 const loops=findKnownLoops(g,{startNodeId:node('a',0),viaNodeIds:[node('a',1)],targetKm:3.6,tolerancePct:30});
 assert.equal(loops.length,1);assert.equal(loops[0].closed,true);assert.equal(loops[0].newRoadMeters,0);assert.equal(loops[0].coordinates.length,4);
 const only=compileKnownRoadGraph({tracks:[a]});assert.deepEqual(findKnownLoops(only,{startNodeId:node('a',0),viaNodeIds:[node('a',1)],targetKm:2.2,tolerancePct:30}),[]);
});
test('loop duplicate geometry across traces cannot masquerade as independent return',()=>{
 const a=track('a',[p(0,0),p(.01,0)]),b=track('b',[p(.01,0),p(0,0)]);
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('s',['a',0],['b',1]),junction('t',['a',1],['b',0])]});
 assert.deepEqual(findKnownLoops(g,{startNodeId:node('a',0),viaNodeIds:[node('a',1)],targetKm:2.2,tolerancePct:30}),[]);
});
test('known-road edits require explicit node IDs, no nearest coordinate auto snap',()=>{
 const g=compileKnownRoadGraph({tracks:[track('a',[p(0,0),p(.01,0),p(.02,0)],{direction:'confirmed-two-way'})]});
 const candidates=findNearestKnownNodes(g,[.0101,0],{maxDistanceMeters:50,limit:3});
 assert.equal(candidates[0].nodeId,node('a',1));assert.ok(candidates[0].distanceMeters>0);
 assert.equal(routeKnownPath(g,[0,0],node('a',2)).status,'unknown-node');
 const r=routeKnownPath(g,node('a',0),node('a',2),{viaNodeIds:[node('a',1)]});assert.equal(r.status,'known-route');assert.ok(r.distanceMeters>2000);
});
test('surface/ferry constraints reject unknown unless explicitly included as nonqualified',()=>{
 const a=track('a',[p(0,0),p(.01,0),p(.02,0)],{edgeMetadata:[meta(),{surface:'unpaved',ferry:false,provenance:'unverified'}]});
 const g=compileKnownRoadGraph({tracks:[a]});
 const normal=routeKnownPath(g,node('a',0),node('a',2));assert.equal(normal.surface.unknownPct,50);assert.equal(normal.hasFerries,null);
 assert.equal(routeKnownPath(g,node('a',0),node('a',2),{avoidFerries:true}).status,'no-known-route');
 assert.equal(routeKnownPath(g,node('a',0),node('a',2),{surfacePreference:'paved'}).status,'no-known-route');
 assert.equal(routeKnownPath(g,node('a',0),node('a',2),{avoidFerries:true,allowUnknown:true}).verification,'unknown-metadata');
});
test('invalid provenance, unconfirmed junction, invalid direction and duplicate IDs rejected',()=>{
 assert.throws(()=>compileKnownRoadGraph({tracks:[{...track('a',[p(0,0),p(.01,0)]),source:'strava-api'}]}));
 assert.throws(()=>compileKnownRoadGraph({tracks:[{...track('a',[p(0,0),p(.01,0)]),world:'virtual'}]}));
 assert.throws(()=>compileKnownRoadGraph({tracks:[track('a',[p(0,0),p(.01,0)],{direction:'unknown'})]}));
 const a=track('a',[p(0,0),p(.01,0)]);assert.throws(()=>compileKnownRoadGraph({tracks:[a,a]}));
 assert.throws(()=>compileKnownRoadGraph({tracks:[a],junctions:[{id:'x',confirmed:false,members:[{trackId:'a',segmentIndex:0,pointIndex:0},{trackId:'a',segmentIndex:0,pointIndex:1}]}]}));
});

test('differently sampled same-road outbound and return rejected by corridor overlap screening',()=>{
 const a=track('a',[p(0,0),p(.01,0)]),b=track('b',[p(.01,0),p(.007,0),p(.003,0),p(0,0)]);
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('s',['a',0],['b',3]),junction('t',['a',1],['b',0])]});
 assert.deepEqual(findKnownLoops(g,{startNodeId:node('a',0),viaNodeIds:[node('a',1)],targetKm:2.2,tolerancePct:30}),[]);
});
test('confirmed junction with small inconsistent GPS altitude keeps sources and unknown merged altitude',()=>{
 const a=track('a',[p(-.01,0,10),p(0,0,10)]),b=track('b',[p(0,0,11),p(0,.01,12)]);
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('j',['a',1],['b',0])]});
 const r=combineKnownRoutes(g,[{trackId:'a'},{trackId:'b'}]);
 assert.equal(r.coordinates[1][2],null);assert.equal(r.ascentMeters,null);assert.equal(r.junctionElevationUnknownCount,1);
 assert.equal(r.sourceEdges[0].originalEnd[2],10);assert.equal(r.sourceEdges[1].originalStart[2],11);
});
test('transitive joins cannot hide bridge altitude conflict through unknown elevations',()=>{
 const a=track('a',[p(-.01,0,0),p(0,0,0)]),b=track('b',[p(0,-.01),p(0,0)]),c=track('c',[p(0,.01,10),p(0,0,10)]);
 assert.throws(()=>compileKnownRoadGraph({tracks:[a,b,c],junctions:[junction('j',['a',1],['b',1]),junction('k',['b',1],['c',1])]}));
});
test('bounded automatic via discovery uses actual vertices and can find a recorded small loop',()=>{
 const a=track('a',[p(0,0),p(.01,0)],{direction:'confirmed-two-way'}),b=track('b',[p(.01,0),p(.005,.01),p(0,0)]);
 const g=compileKnownRoadGraph({tracks:[a,b],junctions:[junction('start',['a',0],['b',2]),junction('turn',['a',1],['b',0])]});
 const r=findKnownLoops(g,{startNodeId:node('a',0),targetKm:3.6,tolerancePct:30});assert.ok(r.length>0);assert.ok(r.every(x=>x.newRoadMeters===0&&x.closed));
});

test('default graph rejects sparse GPS geometry over 250m instead of implying a road connection',()=>{
 assert.throws(()=>compileGraph({tracks:[track('a',[p(0,0),p(.01,0)])]}));
 const g=compileGraph({tracks:[track('a',[p(0,0),p(.001,0),p(.002,0)])]});
 assert.equal(routeKnownPath(g,node('a',0),node('a',2)).status,'known-route');
});
test('confirmed closure with contradictory small altitude yields no synthetic finish ramp',()=>{
 const g=compileKnownRoadGraph({tracks:[track('a',[p(0,0,10),p(.01,0,15),p(.01,.01,20),p(0,0,11)],{closureConfirmed:true})]});
 const r=repeatKnownTrack(g,'a');assert.equal(r.closed,true);assert.equal(r.ascentMeters,null);assert.equal(r.coordinates[0][2],null);assert.equal(r.coordinates.at(-1)[2],null);
 assert.equal(r.sourceEdges.at(-1).originalEnd[2],11);
});

test('tile4 bridge reports recorded known-only geometry, not current road verification, forecast or new tiles',async()=>{
 const {knownRouteToCreatorCandidate}=await import('../assets/outdoor-known-road-graph.mjs');
 const g=compileKnownRoadGraph({tracks:[track('a',[p(0,0),p(.01,0)],{edgeMetadata:[meta()]})]});
 const route=repeatKnownTrack(g,'a'),candidate=knownRouteToCreatorCandidate(route,{id:'local-one',speedKmh:25});
 assert.equal(candidate.roadVerified,null);assert.equal(candidate.currentAccessVerified,false);assert.equal(candidate.windFirstHalfHeadwindKmh,null);assert.equal(candidate.newTiles,null);assert.equal(candidate.newRoadMeters,0);assert.equal(candidate.plannedOnly,true);
 assert.equal(candidate.actualAscentMeters,null);assert.ok(Math.abs(candidate.durationSeconds-candidate.actualDistanceKm/25*3600)<1e-8);
});

test('tile4 adapter accepts original repeat or exact chosen node, no coordinate auto-snap, new roads remain unavailable',async()=>{
 const {planOfflineKnownRoutes}=await import('../assets/outdoor-known-road-graph.mjs');
 const a=track('a',[p(0,0),p(.01,0)],{direction:'confirmed-two-way',edgeMetadata:[meta()]});
 const g=compileKnownRoadGraph({tracks:[a]});
 const intent={kind:'outdoor-route-intent-v1',source:{kind:'ride',references:[{id:'a',source:'owner-original-file',permission:true,world:'outdoor'}]},start:[0,0],filters:{averageSpeedKmh:25,avoidFerries:true,surfacePreference:'paved',windStrategy:'headwind_first',shape:'loop',distanceKm:25,distanceTolerancePct:10}};
 const r=planOfflineKnownRoutes(g,{intent,discoverNew:true});assert.equal(r.routes.length,1);assert.equal(r.candidates[0].roadVerified,null);assert.ok(r.unavailableFeatures.includes('requested-unknown-roads-unavailable-offline'));assert.equal(r.locationRequests,0);
 const no=planOfflineKnownRoutes(g,{intent:{...intent,source:{kind:'new',references:[]},start:[.0001,0]},startNodeId:node('a',0),endNodeId:node('a',1)});
 assert.equal(no.status,'explicit-known-node-selection-required');
 const path=planOfflineKnownRoutes(g,{intent:{...intent,source:{kind:'new',references:[]}},startNodeId:node('a',0),endNodeId:node('a',1)});assert.equal(path.routes.length,1);
});
