import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import {loadSimulatedRouteRows} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES} from '../assets/simulated-route-catalogue.mjs';
import {withSimulatedContinuations,resolveSimulatedContinuation,PRECOMPOSED_LABEL} from '../assets/simulated-continuations.mjs';

const read=async url=>JSON.parse(await readFile(url,'utf8'));
const root=new URL('../assets/beta-route-packages/',import.meta.url);
const fetcher=async url=>({ok:true,json:()=>read(url)});
const sources=(await Promise.all(['coast','sellaronda','france'].map(async region=>validateBetaPackage(await read(new URL(region+'/manifest.json',root)),region).routes))).flat();
const original=await loadSimulatedRouteRows(sources,{fetcher});
// Model the production ETA enrichment with distinct numbers so accidental use
// of the original segment is observable; no fabricated production ETA.
const rows=withSimulatedContinuations(original.map((r,i)=>({...r,estimatedSeconds:1000+i})));
const byId=id=>rows.find(r=>r.id===id);
const sella=SIMULATED_EXTRA_ROUTES.filter(r=>r.region==='sellaronda');

test('exactly 16 Sella plus 2 coast choices from same-direction start, immutable',()=>{
 assert.equal(sella.length,16);
 assert.equal(rows.reduce((n,r)=>n+r.rideOptions.connectionIds.length,0),18);
 assert(original.every(r=>r.rideOptions.connectionIds.length===0));
 for(const spec of sella)assert(byId(spec.legs[0]).rideOptions.connectionIds.includes(spec.id));
 assert.deepEqual(byId('sim-coast-hoeken-scheveningen').rideOptions.connectionIds,['sim-coast-hoeken-noordwijk']);
 assert.deepEqual(byId('sim-coast-noordwijk-scheveningen').rideOptions.connectionIds,['sim-coast-noordwijk-hoeken']);
 assert(rows.filter(r=>r.betaPackage==='france').every(r=>!r.rideOptions.connectionIds.length));
});
test('one canonical selection drives simulation, launch ID, ETA, climbs, route options',()=>{
 for(const base of rows)for(const id of base.rideOptions.connectionIds){
  const selection=resolveSimulatedContinuation(rows,base.id,id);
  assert(selection);const active=byId(id);
  assert.equal(selection.selectedSimulation,active);
  assert.equal(selection.routeId,active.id);
  assert.equal(selection.launch.simRoute,active.id);
  assert.equal(selection.launch.course,'custom');
  assert.equal(selection.selectedSimulation.estimatedSeconds,active.estimatedSeconds);
  assert.equal(selection.selectedSimulation.climbs,active.climbs);
  assert.equal(selection.canSetRoundGoal,false);
  assert.equal(selection.label,PRECOMPOSED_LABEL);
 }
 const ring=resolveSimulatedContinuation(rows,'sim-sellaronda-forward',null);
 assert.equal(ring.canSetRoundGoal,true);
 assert.equal(ring.launch.simRoute,ring.routeId);
 assert.equal(ring.label,null);
});
test('stale, invalid, wrong direction, cross-region, HOLD, duplicate and denied origin fail closed',()=>{
 const base='sim-coast-hoeken-scheveningen',good='sim-coast-hoeken-noordwijk';
 for(const bad of ['sim-coast-noordwijk-hoeken','sim-coast-scheveningen-noordwijk','sim-marmotte-glandon','unknown',base])assert.equal(resolveSimulatedContinuation(rows,base,bad),null);
 assert.equal(resolveSimulatedContinuation(rows,'unknown',good),null);
 const hold=rows.map(r=>r.id===good?{...r,startable:false}:r);
 assert.equal(resolveSimulatedContinuation(hold,base,good),null);
 assert.deepEqual(withSimulatedContinuations(hold).find(r=>r.id===base).rideOptions.connectionIds,[]);
 assert.equal(resolveSimulatedContinuation(rows.map(r=>r.id===good?{...r,availability:'hold'}:r),base,good),null);
 assert.equal(resolveSimulatedContinuation(rows.map(r=>r.id===good?{...r,betaPackage:'france'}:r),base,good),null);
 assert.equal(resolveSimulatedContinuation(rows.map(r=>r.id===good?{...r,originKey:'beta-preview'}:r),base,good),null);
 assert.equal(resolveSimulatedContinuation([...rows,byId(good)],base,good),null);
 const stale=rows.map(r=>r.id===base?{...r,rideOptions:{...r.rideOptions,connectionIds:[]}}:r);
 assert.equal(resolveSimulatedContinuation(stale,base,good),null);
});
