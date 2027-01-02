import {HILL_GATE_PUBLIC_REVISION,hillGateAtlasGraph,hillGateRenderedGraph} from './hill-gate-graph-provider.mjs?v=3';
import {PINE_TRAILHEAD_PUBLIC_REVISION} from './pine-trailhead-roundabout.mjs?v=2';
import {circuitContinuationIds} from './world-lap-plan.mjs?v=4';
import {harmonizeWorldRouteElevations} from './world-elevation-harmonize.mjs?v=1';
import {worldClimbCoverage} from './terrain-climb-detection.mjs?v=1';
import {worldCircuitEtaIdentity} from './route-eta.mjs?v=4';
import {isWindyBayNamed} from './windy-bay-mode.mjs?v=1';
// Catalogue geometry is calculated off the UI thread. Send small batches so
// transferring large profiles and maps also leaves time for input and painting.
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
export async function buildWorldCatalogue(send,{hillGateQA=!!HILL_GATE_PUBLIC_REVISION,seedLimit=null,pineTrailheadQA=!!PINE_TRAILHEAD_PUBLIC_REVISION,pineTerrainLedQA=false}={}){
 const [{WORLD_MAP_GRAPH:raw},{WORLD_CIRCUITS,compileWorldCircuit,isWorldRoadCircuit},
  {WORLD_TIME_TRIALS,compileWorldTimeTrial},{summarizeWorldCircuit},
  {worldLibraryRoutes}]=await Promise.all([
   import('./world-map-graph.js?v=66'),import('./world-circuits.js?v=71'),
   import('./world-time-trials.js?v=47'),import('./world-route-comparison.js?v=3'),
   import('./route-library-data.mjs?v=28')
  ]);
 const [geometry,windy]=await Promise.all([import('./world-route-geometry.js?v=37'),import('./windy-bay-graph-provider.mjs?v=3')]);
 const physical=geometry.buildWorldRouteGeometry(raw);harmonizeWorldRouteElevations(physical);
 const hill=hillGateRenderedGraph(physical,hillGateQA);let rendered=hill,graph=raw;
 if(hillGateQA){graph=hillGateAtlasGraph(raw,hill);if(pineTrailheadQA){const pine=await import('./pine-trailhead-roundabout.mjs?v=2');rendered=pine.createPineTrailheadRoundabout(hill);if(pineTerrainLedQA){const led=await import('./pine-terrain-led-layout.mjs?v=2');rendered={...rendered,segments:rendered.segments.map(s=>s.id==='pine-hollow-mtb'?led.createPineTerrainLedSegment(s):s),pineTerrainLedRevision:led.PINE_TERRAIN_LED_REVISION};}graph=pine.pineTrailheadAtlasGraph(graph,rendered);}graph=windy.windyBayCatalogueGraph(graph,rendered);}
 for(const [section,definitions,compile] of [
  ['base',seedLimit?WORLD_CIRCUITS.filter(r=>!r.catalogHidden).slice(0,seedLimit):WORLD_CIRCUITS,compileWorldCircuit],...(!seedLimit?[['trials',WORLD_TIME_TRIALS,compileWorldTimeTrial]]:[])
 ]){
  for(let i=0;i<definitions.length;i+=12){
   const rows=worldLibraryRoutes({graph,definitions:definitions.slice(i,i+12),compile,summarize:summarizeWorldCircuit});
   for(const row of rows){
    const definition=definitions.find(d=>d.id===row.id);
    const special=section==='base'&&hillGateQA&&isWindyBayNamed(row.id)?windy.preparePublicWindyBay({graph:rendered,circuit:definition}):null;
    const course=special?.compiled??compile(rendered,definition);
    const source=special?.graph??(section==='trials'?(await import('./world-time-trials.js?v=47')).withWorldMountainSlice({...rendered,nodes:[...rendered.nodes],segments:[...rendered.segments]},course):rendered);
    if(section==='base'){const eta=worldCircuitEtaIdentity(source,course);if(eta){row.etaCourseRevision=eta.courseRevision;row.etaRecordKey=eta.recordKey;}}
    const profiles=worldClimbCoverage(source,course.legs,{loop:section==='base'}).generated
      .filter(c=>!(row.climbs??[]).some(n=>c.startMeters<n.end&&c.summitMeters>n.start));
    row.climbs=[...(row.climbs??[]),...profiles.map(c=>({id:c.id,name:c.name,start:c.startMeters,end:c.summitMeters,categoryStatus:'profile'}))].sort((a,b)=>a.start-b.start);
   }
   if(hillGateQA&&section==='base')for(const row of rows){const definition=WORLD_CIRCUITS.find(r=>r.id===row.id);row.rideOptions={canSetRoundGoal:true,canUsePeloton:isWorldRoadCircuit(graph,definition),connectionIds:circuitContinuationIds(graph,WORLD_CIRCUITS,compileWorldCircuit,row.id)};}
   send(section,rows);
   await yieldTask();
  }
 }
}
export async function buildExtraCatalogue(send){
 const [{loadBetaRouteRows},{loadSimulatedRouteRows},{withSimulatedContinuations}]=await Promise.all([
  import('./beta-route-preview.mjs?v=3'),import('./simulated-routes.mjs?v=18'),import('./simulated-continuations.mjs?v=1')
 ]);
 const beta=await loadBetaRouteRows();
 for(let i=0;i<beta.length;i+=12){send('beta',beta.slice(i,i+12));await yieldTask();}
 const simulations=withSimulatedContinuations(await loadSimulatedRouteRows(beta));
 for(let i=0;i<simulations.length;i+=12){send('simulations',simulations.slice(i,i+12));await yieldTask();}
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'){
 self.onmessage=async({data})=>{
  try{
   const send=(section,rows)=>self.postMessage({type:'batch',section,rows});
   if(data.task==='world'||data.task==='world-seed')await buildWorldCatalogue(send,{hillGateQA:typeof data.hillGateQA==='boolean'?data.hillGateQA:undefined,seedLimit:data.task==='world-seed'?20:null,pineTrailheadQA:typeof data.pineTrailheadQA==='boolean'?data.pineTrailheadQA:undefined,pineTerrainLedQA:data.pineTerrainLedQA===true});
   else if(data.task==='extras')await buildExtraCatalogue(send);
   else throw Error('Onbekende routeberekening');
   self.postMessage({type:'done'});
  }catch(error){self.postMessage({type:'error',message:error?.message||String(error)});}
 };
}
