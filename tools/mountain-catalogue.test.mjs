import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,withWorldMountainSlice} from '../assets/world-time-trials.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {worldLibraryRoutes,filterLibraryRoutes,isRideSelectionOption,isTimeTrialRoute} from '../assets/route-library-data.mjs';
import {routeCountries,routeFlagMarkup,worldRouteCountries} from '../assets/route-countries.mjs';
import {groupLibraryRoutes} from '../assets/route-library.mjs';
import {SIMULATED_EXTRA_ROUTES,simulatedClimbParts} from '../assets/simulated-route-catalogue.mjs';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const mountainTrials=WORLD_TIME_TRIALS.filter(r=>r.id.startsWith('tt-mountain-'));

test('every generated mountain course is unique, connected and finishable',()=>{
 assert(mountainTrials.some(r=>r.catalogueKind==='combination'));
 assert(mountainTrials.some(r=>r.mountainSlice&&r.name.includes('1e helft')));
 assert.equal(new Set(WORLD_TIME_TRIALS.map(r=>r.id)).size,WORLD_TIME_TRIALS.length);
 const paths=new Set();
 for(const trial of mountainTrials){
  const compiled=compileWorldTimeTrial(graph,trial);
  assert(compiled.distanceMeters>0&&compiled.ascentMeters>=0,trial.id);
  assert.notEqual(compiled.start,compiled.finishNodeId,trial.id);
  assert.equal(new Set(compiled.legs.map(l=>l.edgeId)).size,compiled.legs.length,trial.id);
  if(trial.catalogueKind==='combination'){
   const path=trial.edges.join('|');assert(!paths.has(path),trial.id);paths.add(path);
  }
  if(trial.mountainSlice){
   const parent=graph.segments.find(e=>e.id===trial.mountainSlice.edgeId);
   assert(trial.mountainSlice.from>=0&&trial.mountainSlice.to<=parent.lengthMeters,trial.id);
   assert(Math.abs(compiled.distanceMeters-(trial.mountainSlice.to-trial.mountainSlice.from))<1e-6);
  }
 }
});

test('a sliced climb and its descent use the same parent road in opposite directions',()=>{
 const up=mountainTrials.find(r=>r.id==='tt-mountain-stelvio-ai-climb-main-a-up');
 const down=mountainTrials.find(r=>r.id==='tt-mountain-stelvio-ai-climb-main-a-down');
 for(const trial of [up,down]){
  const compiled=compileWorldTimeTrial(graph,trial),augmented=withWorldMountainSlice(graph,trial);
  const runtime=createWorldRouteRuntime({graph:augmented,startNodeId:compiled.start,itinerary:compiled.legs,finite:true});
  const a=runtime.sampleAt(0),b=runtime.sampleAt(compiled.distanceMeters-0.01);
  assert([a.x,a.y,a.z,b.x,b.y,b.z].every(Number.isFinite));
  assert.equal(runtime.advance(compiled.distanceMeters+1).state.finished,true);
 }
 assert.deepEqual(up.mountainSlice,down.mountainSlice);
 assert.notEqual(up.start,down.start);
 assert.equal(graph.segments.some(e=>e.id===up.edges[0].replace(/^-/ ,'')),false);
});

test('countries, flags, time trials and filters share the same library',()=>{
 const rows=worldLibraryRoutes({graph,definitions:WORLD_TIME_TRIALS.filter(r=>r.mountainSlice),
  compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
 const italy=rows.find(r=>r.id==='tt-mountain-stelvio-ai-climb-main-a-up');
 assert.deepEqual(routeCountries(italy),['IT']);
 assert.match(routeFlagMarkup(italy),/aria-label="Itali/);
 assert.deepEqual(worldRouteCountries([{edgeId:'leuven-city-route'},{edgeId:'pienza-route'}]),['BE','IT']);
 const unknown={id:'virtual',type:'standalone'};
 assert.deepEqual(routeCountries(unknown),[]);
 const items=[...rows,unknown];
 assert(filterLibraryRoutes(items,{country:'IT',view:'climb'}).includes(italy));
 assert(filterLibraryRoutes(items,{view:'time-trial'}).includes(italy)); // Mountain trials retain their climb category and show the time-trial badge.
 const unassigned=filterLibraryRoutes(items,{country:'unassigned'});
 assert(unassigned.includes(unknown)&&unassigned.every(r=>routeCountries(r).length===0));
 assert(filterLibraryRoutes(items,{q:'italie'}).includes(italy));
 assert(items.filter(isRideSelectionOption).length===items.length);
 const grouped=groupLibraryRoutes(items);
 const eligible=rows.filter(isTimeTrialRoute);
 assert.deepEqual(grouped.find(g=>g.key==='time-trials').rows.map(r=>r.id),eligible.map(r=>r.id));
 const timed={id:'tt-test',type:'time-trial',originKey:'time-trial'};
 assert.deepEqual(groupLibraryRoutes([...items,timed]).find(g=>g.key==='time-trials').rows.map(r=>r.id),[...eligible,timed].map(r=>r.id));
});

test('all simulated combinations and climb halves load from the reviewed local sources',async()=>{
 const cache=new Map();
 const fetcher=async url=>{
  const key=String(url);
  if(!cache.has(key))cache.set(key,JSON.parse(await readFile(url,'utf8')));
  return {ok:true,json:async()=>cache.get(key)};
 };
 const index=JSON.parse(await readFile(new URL('../assets/simulated-routes/index.json',import.meta.url),'utf8'));
 const halves=simulatedClimbParts(index).filter(p=>p.label);
 assert(halves.some(p=>p.id.includes('glandon')));
 for(const spec of [...SIMULATED_EXTRA_ROUTES,...halves]){
  const course=await loadSimulatedRoute(spec.id,{fetcher});
  assert(course.road.length>2,spec.id);
  assert(course.road.every(p=>p.every(Number.isFinite)),spec.id);
 }
});
