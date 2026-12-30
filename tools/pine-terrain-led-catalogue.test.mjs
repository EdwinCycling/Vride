import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {hillGateRenderedGraph,hillGateAtlasGraph} from '../assets/hill-gate-graph-provider.mjs';
import {createPineTrailheadRoundabout,pineTrailheadAtlasGraph} from '../assets/pine-trailhead-roundabout.mjs';
import {createPineTerrainLedSegment,PINE_TERRAIN_LED_REVISION} from '../assets/pine-terrain-led-layout.mjs';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {preparePublicWindyBay,windyBayCatalogueGraph} from '../assets/windy-bay-graph-provider.mjs';
import {isWindyBayNamed} from '../assets/windy-bay-mode.mjs';
import {buildWorldCatalogue} from '../assets/route-catalogue-worker.mjs';

const hill=hillGateRenderedGraph(buildWorldRouteGeometry(WORLD_MAP_GRAPH),true),old=createPineTrailheadRoundabout(hill);
const source=old.segments.find(s=>s.id==='pine-hollow-mtb'),segment=createPineTerrainLedSegment(source);
const graph={...old,segments:old.segments.map(s=>s===source?segment:s),pineTerrainLedRevision:PINE_TERRAIN_LED_REVISION};
const atlas=windyBayCatalogueGraph(pineTrailheadAtlasGraph(hillGateAtlasGraph(WORLD_MAP_GRAPH,hill),graph),graph);
const oldLength=source.lengthMeters,newLength=segment.lengthMeters;
test('all route and TT catalogue revisions and distances track only the re-authored Pine core',async()=>{
 const rows={base:[],trials:[]};await buildWorldCatalogue((s,r)=>rows[s].push(...r),{hillGateQA:true,pineTrailheadQA:true,pineTerrainLedQA:true});
 let affected=0,unaffected=0;
 for(const [section,defs,compile] of [['base',WORLD_CIRCUITS,compileWorldCircuit],['trials',WORLD_TIME_TRIALS,compileWorldTimeTrial]]){
  assert.equal(rows[section].length,defs.filter(d=>!d.catalogHidden).length);
  for(const d of defs){
   const named=section==='base'&&isWindyBayNamed(d.id),a=named?preparePublicWindyBay({graph:old,circuit:d}).compiled:compile(old,d),b=named?preparePublicWindyBay({graph,circuit:d}).compiled:compile(graph,d),c=compile(atlas,d),count=b.legs.filter(l=>l.edgeId==='pine-hollow-mtb').length;
   if(count){affected++;assert.ok(b.courseRevision.includes(PINE_TERRAIN_LED_REVISION));assert.notEqual(b.recordKey,a.recordKey);assert.ok(Math.abs((b.distanceMeters-a.distanceMeters)-count*(newLength-oldLength))<1e-6,d.id);}
   else{unaffected++;assert.equal(b.courseRevision,a.courseRevision,d.id);assert.equal(b.distanceMeters,a.distanceMeters,d.id);}
   assert.equal(c.distanceMeters,b.distanceMeters,d.id);assert.equal(c.courseRevision,b.courseRevision,d.id);assert.equal(c.recordKey,b.recordKey,d.id);assert.equal(b.start,a.start,d.id);
   const item=rows[section].find(r=>r.id===d.id);if(item){assert.equal(item.distanceMeters,b.distanceMeters,d.id);assert.equal(item.startNodeId,b.start,d.id);}
  }
 }
 assert.ok(affected>0&&unaffected>0);
});
test('both Pine loop directions and finite core traverse exact revised length and checkpoints',()=>{
 const d=WORLD_CIRCUITS.find(c=>c.id==='pine-mtb');
 const f=compileWorldCircuit(graph,d),r=compileWorldCircuit(graph,{...d,id:'pine-mtb-led-reverse',edges:['-pine-hollow-mtb']});
 assert.ok(f.courseRevision.includes(PINE_TERRAIN_LED_REVISION));assert.ok(r.courseRevision.includes(PINE_TERRAIN_LED_REVISION));
 const coreF=compileWorldCircuit(graph,{id:'led-core-f',start:segment.from,physicalGraphRoute:true,pineTrailheadMigrated:true,edges:[segment.id]},{allowOpen:true}),coreR=compileWorldCircuit(graph,{id:'led-core-r',start:segment.to,physicalGraphRoute:true,pineTrailheadMigrated:true,edges:['-'+segment.id]},{allowOpen:true});
 for(const course of [f,r,coreF,coreR]){
  const rt=createWorldRouteRuntime({graph,startNodeId:course.start,itinerary:course.legs,finite:!course.closed});
  let progress=0;
  while(progress<course.distanceMeters-1e-7){
   const step=Math.min(23.7,course.distanceMeters-progress),next=progress+step,preview=rt.sampleAt(next);
   rt.advance(step,{cadenceRpm:85,elapsedMs:1000});const state=rt.getState();
   assert.ok(Math.abs(state.progressMeters-next)<1e-6);
   assert.ok(Math.hypot(preview.x-state.position.x,preview.z-state.position.z)<1e-4);
   assert.ok(Math.abs(preview.y-state.position.y)<1e-4);
   progress=next;
  }
  if(!course.closed){assert.equal(rt.getState().finished,true);assert.ok(Math.abs(rt.getState().routeDistanceMeters-course.distanceMeters)<1e-6);}else assert.equal(rt.getState().finished,false);
 }
 assert.ok(Math.abs(coreF.distanceMeters-coreR.distanceMeters)<1e-6);assert.ok(Math.abs(coreF.distanceMeters-segment.lengthMeters)<1e-6);
});
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
test('terrain-led width and tangent meet both untouched roundabout tail pavement anchors',()=>{
 const cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
 const layout=createWorldRoadLayout(segment,h);
 for(const a of [graph.pineTrailheadRoundabout.arms['mtb-start'],graph.pineTrailheadRoundabout.arms['mtb-finish']]){
  const tail=graph.segments.find(s=>s.id===a.tailId),row=createWorldRoadLayout(tail,h,{junctionRanges:[[0,1]]}).row(1),sourceRow=layout.row(a.reverse?1:0);
  const [p,q]=a.reverse?[sourceRow.b,sourceRow.a]:[sourceRow.a,sourceRow.b];
  assert.ok(Math.hypot(...p.slice(0,3).map((v,i)=>v-row.a[i]))<1e-5);
  assert.ok(Math.hypot(...q.slice(0,3).map((v,i)=>v-row.b[i]))<1e-5);
 }
});

import {createWorldRideSurface} from '../assets/ride-surface.js';
import {mergePineTrailheadPavement} from '../assets/world-junctions.js';
test('re-authored Pine F/R physical wheel fits through every 2m checkpoint',()=>{
 const cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)};
 const layouts=new Map(graph.segments.filter(e=>e.pineRoundaboutPhysical||e.pineTrailheadSource).map(e=>[e.id,createWorldRoadLayout(e,h,{junctionRanges:e.pineRoundaboutPhysical?[[0,1]]:[]})]));
 const clippers=new Map();mergePineTrailheadPavement(layouts,clippers);const surface=createWorldRideSurface(layouts,{clippers,aprons:new Map()});
 const d=WORLD_CIRCUITS.find(c=>c.id==='pine-mtb');let fits=0,misses=[];
 for(const reverse of [false,true]){const p=compileWorldCircuit(graph,reverse?{...d,edges:['-pine-hollow-mtb']}:d),r=createWorldRouteRuntime({graph,startNodeId:p.start,itinerary:p.legs});
  for(let m=.65;m<=p.distanceMeters-.65;m+=2){const ref=r.sampleSurfaceAt(m);for(const lane of [-.3,0,.3]){
   const x=surface.sample(ref,lane,{}),fit={};if(!x||!surface.fitBicycle(ref,lane,1,fit,k=>[r.sampleSurfaceAt(Math.max(0,m-k)),r.sampleSurfaceAt(Math.min(p.distanceMeters,m+k))])||Math.abs((fit.laneUsed??lane)-lane)>1e-7){if(misses.length<10)misses.push({reverse,m,lane,ref,fit});}else fits++;
  }}
 }
 console.log('Pine terrain-led F/R physical wheel fits',fits);
 assert.equal(misses.length,0,JSON.stringify(misses));
});

test('Pine public trailhead and opt-in terrain do not change either certified named Windy course',()=>{
 for(const d of WORLD_CIRCUITS.filter(r=>isWindyBayNamed(r.id))){
  const live=preparePublicWindyBay({graph:hill,circuit:d}).compiled;
  for(const candidate of [old,graph]){const next=preparePublicWindyBay({graph:candidate,circuit:d}).compiled;assert.equal(next.distanceMeters,live.distanceMeters,d.id);assert.equal(next.recordKey,live.recordKey,d.id);assert.equal(next.start,live.start,d.id);}
 }
});
