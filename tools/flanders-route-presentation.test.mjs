import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,findWorldTimeTrial} from '../assets/world-time-trials.js';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes,filterLibraryRoutes,isTimeTrialRoute} from '../assets/route-library-data.mjs';
import {routeEditorial} from '../assets/route-editorial.mjs';
import {isTimedWorldTrial} from '../assets/time-trial-support.mjs';
import {presentFlandersRoute} from '../assets/flanders-route-presentation.mjs';

const circuits=WORLD_CIRCUITS.filter(r=>r.flandersHills&&!r.catalogHidden);
const trials=WORLD_TIME_TRIALS.filter(r=>r.flandersHills&&!r.catalogHidden);
const graph=WORLD_MAP_GRAPH;

test('all Flemish catalogue entries name the hills on their own route',()=>{
 const regional=[...WORLD_CIRCUITS,...WORLD_TIME_TRIALS].filter(r=>r.region==='Vlaanderen'&&!r.catalogHidden);
 assert.ok(regional.length>=40);
 for(const route of regional){
  assert.ok(route.flandersHills?.length,route.id);
  for(const hill of route.flandersHills){
   assert.ok(route.description.includes(hill.name),route.id+' description');
   for(const language of ['nl','en','de'])
    assert.ok(routeEditorial(route,language).includes(hill.name),route.id+' '+language);
  }
 }
 assert.equal(circuits.find(r=>r.id==='flanders-network-north').name.includes('Kanarieberg'),true);
 assert.equal(circuits.find(r=>r.id==='flanders-network-north-reverse').flandersHills.every(h=>h.down===true),false);
 const forward=circuits.find(r=>r.id==='tuesday-group-ride-flanders');
 assert.deepEqual(forward.flandersHills,[{name:'Oude Kwaremont',down:false,passes:2},{name:'Paterberg',down:false,passes:2}]);
 const reverse=circuits.find(r=>r.id==='tuesday-group-ride-flanders-reverse');
 assert.deepEqual(reverse.flandersHills,[{name:'Paterberg',down:true,passes:2},{name:'Oude Kwaremont',down:true,passes:2}]);
});

test('Vlaanderen descents remain ordinary rides and cannot be started as time trials',()=>{
 const descents=trials.filter(r=>r.catalogueKind==='descent');
 assert.equal(descents.length,11);
 const rows=worldLibraryRoutes({graph,definitions:descents,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
 assert.equal(rows.length,descents.length);
 assert.deepEqual(filterLibraryRoutes(rows,{view:'time-trial'}),[]);
 assert.equal(filterLibraryRoutes(rows,{view:'descent',collection:'flanders'}).length,11);
 for(const route of descents){
  assert.equal(route.timeTrialEligible,false);
  assert.equal(isTimedWorldTrial(compileWorldTimeTrial(graph,route),true),false);
  assert.equal(isTimeTrialRoute(rows.find(r=>r.id===route.id)),false);
  assert.equal(findWorldTimeTrial(route.id)?.id,route.id);
 }
 assert.equal(isTimedWorldTrial({mountainRoute:true},true),true);
});

test('catalogue details preserve hill names, direction and search on the actual compiled routes',()=>{
 for(const [definitions,compile] of [[circuits,compileWorldCircuit],[trials,compileWorldTimeTrial]]){
  const rows=worldLibraryRoutes({graph,definitions,compile,summarize:summarizeWorldCircuit});
  assert.equal(rows.length,definitions.length);
  for(const row of rows){
   const source=definitions.find(r=>r.id===row.id);
   assert.deepEqual(row.flandersHills,source.flandersHills);
   for(const hill of row.flandersHills){
    assert.ok(routeEditorial(row,'nl').includes(hill.name),row.id);
    assert.ok(filterLibraryRoutes([row],{q:hill.name}).length,row.id+' search');
   }
  }
 }
 const original={id:'ordinary',name:'Ordinary',edges:['coast-west']};
 assert.equal(presentFlandersRoute(original,graph),original);
});
