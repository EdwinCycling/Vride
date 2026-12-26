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
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';

test('all 18 choices actually load existing same-region continuous axes at every constituent passage',async()=>{
 const memo=new Map();const get=async id=>{if(!memo.has(id))memo.set(id,loadSimulatedRoute(id,{fetcher}));return memo.get(id);};
 const nearest=(road,p)=>{let best={distance:Infinity};for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1))),distance=Math.hypot(a[0]+t*dx-p[0],a[2]+t*dz-p[2]);if(distance<best.distance)best={distance,row:i-1+t,y:a[1]+t*(b[1]-a[1])};}return best;};
 for(const row of rows)for(const id of row.rideOptions.connectionIds){
  const actual=await get(id),spec=sella.find(r=>r.id===id);
  const parts=spec?.legs??[row.id];
  assert.equal(actual.loop,false,id);assert.equal(actual.simulation.region,row.betaPackage,id);
  const first=await get(parts[0]),a=first.road[0],b=actual.road[0];
  assert(Math.hypot(a[0]-b[0],a[2]-b[2])<3,id+' start mismatch');
  let previous=0;
  for(const partId of parts.slice(0,spec?-1:1)){
   const part=await get(partId),end=part.road.at(-1),p=nearest(actual.road,end),s=actual.stations.stationAtRow(p.row);
   assert(p.distance<3,id+' XY join '+p.distance);assert(Math.abs(end[1]-p.y)<3,id+' elevation join');
   assert(s>previous+64&&s<actual.stations.lengthM-64,id+' unphysical join order');previous=s;
   for(const offset of [-64,-25,-8,0,8,25,64]){
    const station=s+offset,raw=actual.stations.elevationAt(station),grade=actual.stations.gradeAt(station);
    assert(Number.isFinite(raw)&&Number.isFinite(grade)&&Math.abs(grade)<25,id+' invalid profile transition');
    assert(Math.abs(actual.stations.stationAtRow(actual.stations.rowAtStation(station))-station)<1e-6,id+' bad chainage');
   }
  }
 }
});
import {normalizeRouteRideOptions,resolveRoutePlanPreview,restoreRouteRideOptions} from '../assets/route-library.mjs';

test('actual route-library preview and return retain canonical combo; stale injected option is not a valid selection',()=>{
 for(const row of rows)for(const id of row.rideOptions.connectionIds){
  const active=byId(id),raw={combineRouteId:id,roundGoalEnabled:true,roundGoal:3,afterGoal:'stop'};
  assert.equal(resolveRoutePlanPreview(row,rows,raw),active);
  assert.deepEqual(normalizeRouteRideOptions(row,rows,raw),{canSetRoundGoal:false,invalidRoundGoal:false,roundGoal:null,afterGoal:'continue',combineRouteId:id});
  const restored=restoreRouteRideOptions(row,rows,{roundGoal:3,afterGoal:'stop',combineRouteId:id});
  assert.equal(restored.combineRouteId,id);assert.equal(restored.roundGoalEnabled,false);
 }
 const bad='sim-marmotte-glandon',id='sim-coast-hoeken-scheveningen';
 const spoofed=rows.map(r=>r.id===id?{...r,rideOptions:{...r.rideOptions,connectionIds:[...r.rideOptions.connectionIds,bad]}}:r),base=spoofed.find(r=>r.id===id);
 assert.equal(normalizeRouteRideOptions(base,spoofed,{combineRouteId:bad}).combineRouteId,null);
 assert.equal(resolveSimulatedContinuation(spoofed,id,bad),null);
});
