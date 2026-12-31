import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildWorldCatalogue} from '../assets/route-catalogue-worker.mjs';
import {loadCatalogueInWorker} from '../assets/route-catalogue-loader.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js?v=63';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js?v=67';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js?v=40';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js?v=3';
import {worldLibraryRoutes} from '../assets/route-library-data.mjs?v=21';

test('worker batches preserve world routes and time trials',async()=>{
 const sections={base:[],trials:[]},sizes=[];
 await buildWorldCatalogue((section,rows)=>{sections[section].push(...rows);sizes.push(rows.length);},{hillGateQA:false});
 const digest=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
 for(const [section,definitions,compile] of [
  ['base',WORLD_CIRCUITS,compileWorldCircuit],['trials',WORLD_TIME_TRIALS,compileWorldTimeTrial]
 ]){
  const expected=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions,compile,summarize:summarizeWorldCircuit});
  assert.equal(digest(sections[section]),digest(expected));
  assert.equal(structuredClone(sections[section]).length,expected.length);
 }
 assert.ok(sections.base.some(route=>route.id==='fjord-frost'));
 assert.ok(sizes.every(size=>size<=12));
});

test('loader reports batches and terminates the worker',async()=>{
 let terminated=false;const progress=[];
 class Worker {
  postMessage({task}){
   assert.equal(task,'world');
   queueMicrotask(()=>{
    this.onmessage({data:{type:'batch',section:'base',rows:[{id:'one'}]}});
    this.onmessage({data:{type:'done'}});
   });
  }
  terminate(){terminated=true;}
 }
 assert.deepEqual(await loadCatalogueInWorker('world',{WorkerClass:Worker,onBatch:event=>progress.push(event)}),{base:[{id:'one'}]});
 assert.deepEqual(progress,[{section:'base',index:0,rows:[{id:'one'}],loaded:1,total:null}]);
 assert.equal(terminated,true);
});

test('loader rejects unavailable, failed and stalled workers',async()=>{
 await assert.rejects(loadCatalogueInWorker('world',{WorkerClass:null}),/niet beschikbaar/);
 let terminated=0;
 class FailedWorker {
  postMessage(){queueMicrotask(()=>this.onmessage({data:{type:'error',message:'test failure'}}));}
  terminate(){terminated++;}
 }
 class StalledWorker {postMessage(){} terminate(){terminated++;}}
 await assert.rejects(loadCatalogueInWorker('world',{WorkerClass:FailedWorker}),/test failure/);
 await assert.rejects(loadCatalogueInWorker('world',{WorkerClass:StalledWorker,timeoutMs:10}),/te lang/);
 assert.equal(terminated,2);
});
