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
import {buildWorldCatalogue} from '../assets/route-catalogue-worker.mjs';

const hill=hillGateRenderedGraph(buildWorldRouteGeometry(WORLD_MAP_GRAPH),true),old=createPineTrailheadRoundabout(hill);
const source=old.segments.find(s=>s.id==='pine-hollow-mtb'),segment=createPineTerrainLedSegment(source);
const graph={...old,segments:old.segments.map(s=>s===source?segment:s),pineTerrainLedRevision:PINE_TERRAIN_LED_REVISION};
const atlas=pineTrailheadAtlasGraph(hillGateAtlasGraph(WORLD_MAP_GRAPH,hill),graph);
const oldLength=source.lengthMeters,newLength=segment.lengthMeters;
test('all route and TT catalogue revisions and distances track only the re-authored Pine core',async()=>{
 const rows={base:[],trials:[]};await buildWorldCatalogue((s,r)=>rows[s].push(...r),{hillGateQA:true,pineTrailheadQA:true,pineTerrainLedQA:true});
 let affected=0,unaffected=0;
 for(const [section,defs,compile] of [['base',WORLD_CIRCUITS,compileWorldCircuit],['trials',WORLD_TIME_TRIALS,compileWorldTimeTrial]]){
  assert.equal(rows[section].length,defs.filter(d=>!d.catalogHidden).length);
  for(const d of defs){
   const a=compile(old,d),b=compile(graph,d),c=compile(atlas,d),count=b.legs.filter(l=>l.edgeId==='pine-hollow-mtb').length;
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