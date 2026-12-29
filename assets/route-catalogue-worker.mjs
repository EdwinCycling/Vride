// Catalogue geometry is calculated off the UI thread. Send small batches so
// transferring large profiles and maps also leaves time for input and painting.
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
export async function buildWorldCatalogue(send){
 const [{WORLD_MAP_GRAPH:graph},{WORLD_CIRCUITS,compileWorldCircuit},
  {WORLD_TIME_TRIALS,compileWorldTimeTrial},{summarizeWorldCircuit},
  {worldLibraryRoutes}]=await Promise.all([
   import('./world-map-graph.js?v=53'),import('./world-circuits.js?v=55'),
   import('./world-time-trials.js?v=28'),import('./world-route-comparison.js?v=2'),
   import('./route-library-data.mjs?v=18')
  ]);
 for(const [section,definitions,compile] of [
  ['base',WORLD_CIRCUITS,compileWorldCircuit],['trials',WORLD_TIME_TRIALS,compileWorldTimeTrial]
 ]){
  for(let i=0;i<definitions.length;i+=12){
   const rows=worldLibraryRoutes({graph,definitions:definitions.slice(i,i+12),compile,summarize:summarizeWorldCircuit});
   send(section,rows);
   await yieldTask();
  }
 }
}
export async function buildExtraCatalogue(send){
 const [{loadBetaRouteRows},{loadSimulatedRouteRows},{withSimulatedContinuations}]=await Promise.all([
  import('./beta-route-preview.mjs'),import('./simulated-routes.mjs?v=15'),import('./simulated-continuations.mjs?v=1')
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
   if(data.task==='world')await buildWorldCatalogue(send);
   else if(data.task==='extras')await buildExtraCatalogue(send);
   else throw Error('Onbekende routeberekening');
   self.postMessage({type:'done'});
  }catch(error){self.postMessage({type:'error',message:error?.message||String(error)});}
 };
}
