import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js';
import {WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {sourceSellaCoverScope} from '../assets/simulated-sella-landuse-material.mjs';
import {sourceFranceCoverScope} from '../assets/simulated-france-worldcover-material.mjs';
import {preloadSimulatedRoute,loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES,simulatedClimbParts} from '../assets/simulated-route-catalogue.mjs';

const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');

test('shared world atlas starts before geometry and is consumed by the mount',()=>{
 const start=ride.indexOf('const landscapeAtlasRequest='),geometry=ride.indexOf('worldRouteGraph = worldRouteGeometryModule.buildWorldRouteGeometry(');
 const mount=ride.indexOf('sharedLandscapeAtlas=await landscapeAtlasRequest');
 assert.ok(start>0&&geometry>start&&mount>geometry);
 assert.match(ride,/landscapeAtlasRequest=WORLD_ROUTE&&!XMAS&&!FJORD_CIRCUIT\?loadLandscapeAtlas\(THREE\):null/);
});

test('Ventoux launch selection covers full and partial routes without preloading unrelated rides',()=>{
 const isVentoux=r=>r?.edges?.some(edge=>/^-?ventoux-(road|stage)-/.test(edge))??false;
 const ventoux=WORLD_TIME_TRIALS.filter(r=>r.id.startsWith('tt-ventoux'));
 assert.ok(ventoux.length>10&&ventoux.every(isVentoux));
 assert.ok(WORLD_CIRCUITS.some(isVentoux));
 assert.ok(WORLD_TIME_TRIALS.some(r=>!isVentoux(r)&&!r.id.includes('ventoux')));
 assert.match(ride,/ventouxLaunchDefinition\?\.edges\?\.some\(edge=>/);
 assert.match(ride,/ventouxWorldScene\?\.preload\(\)/);
});

test('simulated source loads retain the existing geographic scope checks',()=>{
 for(const [scope,region,key,origin] of [[sourceSellaCoverScope,'sellaronda','terrainOriginEPSG25832',[716527.4756763623,5155429.7860590685]],
  [sourceFranceCoverScope,'france','terrainOriginEPSG2154',[954495.8,6459032.305]]]){
  const real={simulation:{region},[key]:origin};
  assert.equal(scope(real,true,false,false),true);
  assert.equal(scope(real,true,true,false),false);
  assert.equal(scope(real,true,false,true),false);
  assert.equal(scope({...real,[key]:[0,0]},true,false,false),false);
 }
 assert.ok(ride.indexOf("import('./assets/simulated-sella-landuse-source.mjs?v=1')")<ride.indexOf('const sellaSourceCoverModule='));
 assert.ok(ride.indexOf("import('./assets/simulated-france-worldcover-source.mjs?v=1')")<ride.indexOf('const franceSourceCoverModule='));
});

test('all 30 simulated routes preload only their own region and share the launch request',async()=>{
 const root=new URL('../assets/simulated-routes/',import.meta.url);
 const index=JSON.parse(readFileSync(new URL('index.json',root),'utf8'));
 const regions=Object.fromEntries(['coast','france','sellaronda'].map(region=>[region,JSON.parse(readFileSync(new URL(region+'.json',root),'utf8'))]));
 const calls=[];
 const fetcher=async url=>{
  const name=url.pathname.split('/').at(-1);calls.push(name);
  return {ok:true,json:async()=>name==='index.json'?index:regions[name.replace('.json','')]};
 };
 for(const route of index.routes){
  calls.length=0;
  const a=preloadSimulatedRoute(route.id,{fetcher}),b=preloadSimulatedRoute(route.id,{fetcher});
  assert.equal(a,b,route.id);
  const source=await a;
  assert.equal(source.entry.id,route.id);
  assert.deepEqual(calls,['index.json',route.region+'.json']);
 }
 for(const route of [...SIMULATED_EXTRA_ROUTES,...simulatedClimbParts(index)]){
  calls.length=0;const source=await preloadSimulatedRoute(route.id,{fetcher});
  assert.deepEqual(calls,['index.json',source.entry.region+'.json'],route.id);
 }
 for(const region of ['coast','france','sellaronda']){
  const route=index.routes.find(r=>r.region===region);calls.length=0;
  await preloadSimulatedRoute(route.id,{fetcher});
  const loaded=await loadSimulatedRoute(route.id,{fetcher});
  assert.equal(loaded.simulation.id,route.id);
  assert.deepEqual(calls,['index.json',region+'.json']);
 }
});

test('failed source preloads can be retried',async()=>{
 let attempts=0;
 const fetcher=async()=>{attempts++;throw Error('offline');};
 await assert.rejects(preloadSimulatedRoute('sim-test',{fetcher}),/offline/);
 await assert.rejects(preloadSimulatedRoute('sim-test',{fetcher}),/offline/);
 assert.equal(attempts,2);
});

test('Marmotte source packets start before simulation reconstruction and are reused',()=>{
 const start=ride.indexOf('const d1091LaunchSources='),load=ride.indexOf('real = await simulation.loadSimulatedRoute(');
 assert.ok(start>0&&load>start);
 assert.match(ride,/\[sourceData,terrainData,forestData\]=await d1091LaunchSources/);
 assert.match(ride,/qaD1091Corridor'\)!=='off'/);
});
