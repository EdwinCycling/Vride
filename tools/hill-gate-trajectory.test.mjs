import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {previewRideCorner} from '../assets/ride-cornering.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(graph.segments.map(e=>[e.id,e]));
const plan=c=>compileWorldCircuit(graph,c),runtime=c=>createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});
const forward=plan({id:'hill-proof',name:'QA',start:'hill-summit',edges:['greenfell-descent','-stelvio-gate-to-hill','stelvio-gate-to-hill','-greenfell-descent']});
const rt=runtime(forward),join=6994,reverseJoin=6994+2800*2;
const named=['all-climbs','scenic-wind-pine-stelvio','ultimate'];
test('only the exact planned Greenfell descent–Alpine Fork turn receives the optical path, preserving route distance and source profile',()=>{
 assert.equal(forward.distanceMeters,6994*2+2800*2);
 for(const id of named){const c=plan(WORLD_CIRCUITS.find(x=>x.id===id)),r=runtime(c),i=c.legs.findIndex((l,k)=>l.edgeId==='greenfell-descent'&&c.legs[k+1]?.edgeId==='stelvio-gate-to-hill');assert.ok(i>=0,id);const station=c.legs.slice(0,i+1).reduce((s,l)=>s+(l.routeLengthMeters??map.get(l.edgeId).lengthMeters),0);assert.ok(r.sampleSurfaceAt(station).hillTurn,id);assert.equal(r.sampleSurfaceAt(station-12).hillTurn,undefined);assert.equal(r.sampleSurfaceAt(station+12).hillTurn,undefined);}
 const free=createWorldRouteRuntime({graph,startNodeId:'hill-summit'});assert.equal(free.sampleSurfaceAt(join).hillTurn,undefined);
 const normal=runtime(plan({id:'other-hill',name:'QA',start:'hill-gate',edges:['greenfell-climb','greenfell-descent']}));assert.equal(normal.sampleSurfaceAt(6800).hillTurn,undefined);
 for(let m=-11;m<=11;m+=.25){const f=rt.sampleSurfaceAt(join+m).hillTurn,b=rt.sampleSurfaceAt(reverseJoin-m).hillTurn;assert.ok(f&&b);assert.ok(Math.hypot(f.x-b.x,f.z-b.z)<1e-8);assert.ok(Math.hypot(f.tx+b.tx,f.tz+b.tz)<1e-8);assert.ok(Math.abs(rt.sampleAt(join+m).elevationMeters-rt.sampleAt(reverseJoin-m).elevationMeters)<1e-8);}
 assert.equal(rt.sampleSurfaceAt(join-11.01).hillTurn,undefined);
 assert.equal(rt.sampleSurfaceAt(join+11.01).hillTurn,undefined);
});
test('existing Hill Gate pavement and fan—not a synthesized terrain line—support the entire optical path and both tyres',()=>{
 const cache=new WeakMap(),h=(p,d)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(d);};
 const hubs=connectStreetFanLevels(graph,h),ids=graph.segments.filter(e=>[e.from,e.to].includes('hill-gate')).map(e=>e.id),layouts=new Map(graph.segments.filter(e=>ids.includes(e.id)).map(e=>[e.id,createWorldRoadLayout(e,h,{junctionRanges:[[0,.01],[.99,1]]})])),clips=new Map();
 mergeStreetFanPavement(layouts,hubs,clips);
 const surface=createWorldRideSurface(layouts,{aprons:hubs,clippers:clips});
 for(const seam of [join,reverseJoin])for(let m=-11;m<=11;m+=.25)for(const lane of [-1,0,1]){const ref=rt.sampleSurfaceAt(seam+m),p=surface.sample(ref,lane,{}),fit={};assert.ok(p?.hillTurn,JSON.stringify({seam,m,lane}));assert.ok(Math.abs(p.y-100.12)<.001);assert.ok(surface.fitBicycle(ref,lane,1,fit)&&fit.grounded,JSON.stringify({seam,m,lane,fit}));}
});
test('curvature becomes gradual without shifting signed route gradients or affecting other paths',()=>{
 const points=Array.from({length:89},(_,i)=>rt.sampleSurfaceAt(join-11+i*.25).hillTurn);
 let maxAngle=0,minRadius=Infinity;
 for(let i=1;i<points.length-1;i++){const a=points[i-1],p=points[i],b=points[i+1],d1=Math.hypot(p.x-a.x,p.z-a.z),d2=Math.hypot(b.x-p.x,b.z-p.z),d3=Math.hypot(b.x-a.x,b.z-a.z),cross=Math.abs((p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x));if(cross>1e-8)minRadius=Math.min(minRadius,d1*d2*d3/(2*cross));maxAngle=Math.max(maxAngle,Math.abs(Math.atan2(a.tx*p.tz-a.tz*p.tx,a.tx*p.tx+a.tz*p.tz))*180/Math.PI);}
 assert.ok(minRadius>3.5,minRadius);assert.ok(maxAngle<4,maxAngle);
 const frame=m=>rt.sampleAt(Math.max(0,m)),curve=previewRideCorner(frame,join-5,25/3.6),approach=previewRideCorner(frame,join-30,25/3.6);assert.ok(curve.maxSpeed<25/3.6&&approach.maxSpeed>curve.maxSpeed,JSON.stringify({curve,approach}));
 const tt=plan({id:'pine-stelvio-qa',name:'QA',start:'pine-trailhead',edges:['pine-trailhead-to-hill','-stelvio-gate-to-hill','stelvio-gate-to-hill','-pine-trailhead-to-hill']});assert.equal(runtime(tt).sampleSurfaceAt(map.get('pine-trailhead-to-hill').lengthMeters).hillTurn,undefined);
});
import {compileAllWorldTimeTrials,WORLD_TIME_TRIALS,withWorldMountainSlice} from '../assets/world-time-trials.js';
test('the current published circuit and time-trial catalogue preserves the verified hill turn across all combined plans',()=>{
 const scopes=[];
 for(const c of WORLD_CIRCUITS.map(plan).concat(compileAllWorldTimeTrials(graph))){
  const runtimeGraph=withWorldMountainSlice(graph,WORLD_TIME_TRIALS.find(t=>t.id===c.id));const edgeMap=new Map(runtimeGraph.segments.map(e=>[e.id,e]));
  const r=createWorldRouteRuntime({graph:runtimeGraph,startNodeId:c.start,itinerary:c.legs,finite:c.type==='time-trial'});let m=0;
  for(let i=0;i<c.legs.length-1;i++){const l=c.legs[i];m+=l.routeLengthMeters??edgeMap.get(l.edgeId).lengthMeters;if(r.sampleSurfaceAt(m).hillTurn)scopes.push([c.id,m,l.edgeId,c.legs[i+1].edgeId]);}
 }
 assert.deepEqual(scopes.map(v=>v[0]).sort(),['all-climbs','fjord-frost-stelvio','scenic-wind-pine-stelvio','scenic-wind-pine-stelvio-return','tt-mountain-combo-4pkaf6','tt-mountain-combo-mw6006','tt-scenic-greenfell-stelvio','tt-scenic-greenfell-stelvio-return','ultimate']);
 assert.ok(scopes.every(v=>[v[2],v[3]].sort().join('|')===['greenfell-descent','stelvio-gate-to-hill'].sort().join('|')),JSON.stringify(scopes));
 const tt=compileAllWorldTimeTrials(graph).find(c=>c.id==='tt-coast-to-stelvio');
 assert.ok(tt);const t=createWorldRouteRuntime({graph,startNodeId:tt.start,itinerary:tt.legs,finite:true});assert.equal(t.sampleSurfaceAt(16900).hillTurn,undefined);
});
