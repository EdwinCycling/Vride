import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../assets/world-map-graph.js';
import {expeditionCircuits} from '../assets/expedition-routes.mjs';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit,WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
const ids=['coral-passage','emerald-canopy','fjord-frost'];
const select=def=>new Set(ids.filter(id=>def.edges.some(e=>e.replace(/^-/,'')===id)));
const cache=new Map();
function graphFor(active){const key=[...active].join(',');if(!cache.has(key))cache.set(key,buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,active)));return cache.get(key);}
const reverse=def=>({...def,edges:[...def.edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e)});
const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8');
test('launcher uses the same filtered road, node and junction graph',()=>{
 assert.match(ride,/WORLD_MAP_MODULE\.selectWorldExpeditionGraph\(graphSource,expeditionIds\)/);
 const sourceNodes=WORLD_MAP_GRAPH.nodes.map(n=>n.id), sourceSegments=WORLD_MAP_GRAPH.segments.map(s=>s.id);
 for(let mask=0;mask<8;mask++){
  const active=new Set(ids.filter((_,i)=>mask&(1<<i))),graph=selectWorldExpeditionGraph(WORLD_MAP_GRAPH,active);
  const edges=new Set(graph.segments.map(s=>s.id));
  const connected=new Set(graph.segments.flatMap(s=>[s.from,s.to]));
  for(const node of graph.nodes)assert.ok(connected.has(node.id),`${mask}: isolated ${node.id}`);
  for(const j of graph.junctions){assert.ok(connected.has(j.id));for(const b of [...(j.branches??[]),...(j.reverseBranches??[])])assert.ok(edges.has(b.edge));}
  for(const id of ids){
   assert.equal(edges.has(id),active.has(id));assert.equal(edges.has(id+'-access'),active.has(id));
   assert.equal(graph.nodes.some(n=>n.id===id+'-fork'),active.has(id));
   assert.equal(graph.junctions.some(n=>n.id===id+'-fork'),active.has(id));
  }
  assert.doesNotThrow(()=>createWorldRouteRuntime({graph,startNodeId:'coast-start'}));
 }
 assert.deepEqual(WORLD_MAP_GRAPH.nodes.map(n=>n.id),sourceNodes);assert.deepEqual(WORLD_MAP_GRAPH.segments.map(s=>s.id),sourceSegments);
});
for(const def of [...expeditionCircuits,WORLD_CIRCUITS.find(c=>c.id==='coast-short')])test(def.id+' actual launcher subset initializes and traverses both directions',()=>{
 const graph=graphFor(select(def));
 for(const plan of [def,reverse(def)]){
  const c=compileWorldCircuit(graph,plan),rt=createWorldRouteRuntime({graph,startNodeId:c.start,itinerary:c.legs});
  for(const leg of c.legs){const state=rt.getState();assert.equal(state.segmentId,leg.edgeId);assert.equal(state.fromNodeId,leg.fromNodeId);assert.equal(state.toNodeId,leg.toNodeId);rt.advance(state.segmentLengthMeters);}
  assert.equal(rt.getState().segmentId,c.legs[0].edgeId);assert.ok(Math.abs(rt.getState().progressMeters-c.distanceMeters)<.001);
 }
});


test('current launcher, catalogue and trial imports use the same graph revision and public cache',async()=>{const [sw,circuits,trials]=await Promise.all(['../sw.js','../assets/world-circuits.js','../assets/world-time-trials.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));for(const [file,revision] of [['world-map-graph.js',65],['world-circuits.js',70],['world-time-trials.js',46]]){const key=file+'?v='+revision;assert.ok(ride.includes(key)&&sw.includes('/assets/'+key));assert.ok(!ride.includes(file+'?v='+(revision-1)));}assert.ok(circuits.includes('world-map-graph.js?v=65'));assert.ok(trials.includes('world-map-graph.js?v=65')&&trials.includes('world-circuits.js?v=70'));});

test('current expedition climate and apron dependencies share fresh public cache revisions',async()=>{
 const keys={'route-climate.mjs':4,'world-junctions.js':19,'expedition-floor.mjs':2,'fjord-scene.mjs':9,'jungle-scene.mjs':5,'expedition-scene.mjs':12,'ride-surface.js':34,'world-route-geometry.js':36,'world-cut-banks.js':21,'world-connector-detours.js':15,'expedition-routes.mjs':14,'world-map-graph.js':65,'world-circuits.js':70,'world-time-trials.js':46};
 const sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
 const parents={'ride.html':['route-climate.mjs','world-junctions.js','expedition-scene.mjs','ride-surface.js','world-route-geometry.js','world-cut-banks.js','world-connector-detours.js','world-map-graph.js','world-circuits.js','world-time-trials.js'],'assets/expedition-scene.mjs':['expedition-floor.mjs','fjord-scene.mjs','jungle-scene.mjs'],'assets/fjord-scene.mjs':['expedition-floor.mjs'],'assets/jungle-scene.mjs':['expedition-floor.mjs'],'assets/ride-surface.js':['world-junctions.js'],'assets/world-route-geometry.js':['world-junctions.js'],'assets/expedition-routes.mjs':['world-route-geometry.js'],'assets/world-connector-detours.js':['world-route-geometry.js'],'assets/world-cut-banks.js':['ride-surface.js'],'assets/world-map-graph.js':['expedition-routes.mjs'],'assets/world-circuits.js':['expedition-routes.mjs','world-map-graph.js'],'assets/world-time-trials.js':['world-map-graph.js','world-circuits.js']};
 for(const [parent,deps] of Object.entries(parents)){const content=await readFile(new URL('../'+parent,import.meta.url),'utf8');for(const file of deps){const key=file+'?v='+keys[file];assert.ok(content.includes(key),parent+' -> '+key);assert.ok(sw.includes('/assets/'+key),key);}}
});

test('current paved gate movement and contact dependency pins use the same release shell',async()=>{
 const [runtime,records,circuits,cut,sw]=await Promise.all(['../assets/world-route-runtime.js','../assets/ride-climb-records.js','../assets/world-circuits.js','../assets/world-cut-banks.js','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));
 for(const [src,key] of [[runtime,'expedition-junction-trajectory.mjs?v=5'],[records,'world-route-runtime.js?v=44'],[circuits,'world-route-runtime.js?v=44'],[cut,'ride-surface.js?v=34']]){assert.ok(src.includes(key),key);assert.ok(sw.includes('/assets/'+key),key);}
 for(const key of ['world-route-runtime.js?v=44','ride-climb-records.js?v=19','ride-surface.js?v=34','world-cut-banks.js?v=21','world-circuits.js?v=70','world-time-trials.js?v=46'])assert.ok(ride.includes(key)&&sw.includes('/assets/'+key),key);
});
