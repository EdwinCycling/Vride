import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createLimburgRide} from '../../assets/limburg-matrix/ride-route.mjs';
import {buildRideMapModel} from '../../assets/ride-map-renderer.mjs';
import {loadSimulatedRoute} from '../../assets/simulated-routes.mjs';

const read=async p=>JSON.parse(await fs.readFile(new URL(p,import.meta.url),'utf8'));
const [matrix,descents,scene]=await Promise.all([
 read('../../assets/limburg-matrix/matrix.json'),read('../../assets/limburg-matrix/descents.json'),
 read('../../assets/limburg-matrix/scene/manifest.json')]);
const fetchFile=async u=>{try{return new Response(await fs.readFile(fileURLToPath(u)));}catch{return new Response(null,{status:404});}};

function checkHost(r){
 assert.ok(r.name&&Number.isFinite(r.size)&&Number.isInteger(r.cells));
 assert.equal(r.h.length,(r.cells+1)**2);
 assert.ok(r.road.length>1&&r.road.every(p=>p.length===3&&p.every(Number.isFinite)));
 assert.ok(Array.isArray(r.climbs)&&Array.isArray(r.profileClimbs));
 assert.ok(Array.isArray([...r.climbs,...r.profileClimbs]));
 const s=r.stations;
 for(const k of ['rowAtStation','stationAtRow','elevationAt','gradeAt'])assert.equal(typeof s[k],'function',k);
 for(const d of [0,s.lengthM/2,s.lengthM]){
  assert.ok(Number.isFinite(s.elevationAt(d))&&Number.isFinite(s.gradeAt(d)));
  assert.ok(Math.abs(s.stationAtRow(s.rowAtStation(d))-d)<.001);
 }
 assert.ok(r.osm&&['buildings','trees','lines'].every(k=>Array.isArray(r.osm[k])));
 assert.equal(typeof r.wood,'function');
 assert.equal(typeof r.credit,'string');
}

test('direct boot and selector preview agree for full, reverse and stage Limburg rides',()=>{
 for(const r of [
  createLimburgRide(matrix,descents,scene.streets,'limburgs-mooiste'),
  createLimburgRide(matrix,descents,scene.streets,'agr-klim-41-reverse'),
  createLimburgRide(matrix,descents,scene.streets,'agr-etappe-1')
 ]){
  checkHost(r);
  const sim=r.simulation;
  // Same access pattern as the route detail panel during a direct boot.
  assert.ok(sim.mapParts.flat().length>=2);
  assert.ok(sim.profile.map(p=>p.elevation).every(Number.isFinite));
  assert.ok(Number.isFinite(Number(sim.maxGrade.toFixed(1))));
  const map=buildRideMapModel([{id:'course',points:r.road.map(p=>[p[0],p[2]])}],()=> 'unknown');
  assert.equal(map.roads.length,1);
 }
});

test('existing full simulated ride supplies the common host fields',async()=>{
 const r=await loadSimulatedRoute('sim-marmotte-glandon',{fetcher:fetchFile});
 assert.ok(r.simulation.distanceMeters>100000);
 checkHost(r);
});

test('full matrix scene initializes and updates at representative stations without WebGL',async()=>{
 const gradient={addColorStop(){}};
 function canvas(){
  const c={width:1,height:1};
  const ctx=new Proxy({canvas:c,createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
   getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   measureText:s=>({width:String(s).length*8}),createPattern:()=>({})},
   {get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
  c.getContext=()=>ctx;return c;
 }
 const previousFetch=globalThis.fetch,previousDocument=globalThis.document;
 globalThis.fetch=fetchFile;
 globalThis.document={createElement:()=>canvas(),createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
 try{
  const {createMatrixWorld}=await import('../../assets/limburg-matrix/world.mjs');
  const w=await createMatrixWorld('limburgs-mooiste');
  for(const s of [0,3511,7095,38220,61990,77152,128250,130870]){
   w.update(s,1,s,w.camera);
   const p=w.sampleContact(s,0,false,{});
   assert.ok([p.x,p.y,p.z,p.tx,p.tz].every(Number.isFinite),String(s));
  }
 }finally{globalThis.fetch=previousFetch;globalThis.document=previousDocument;}
});
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../../ride.html',import.meta.url),'utf8');
const begin=html.indexOf("  if(routeKey==='custom'&&selectedSimulation){",html.indexOf('async function showRouteDetails('));
const end=html.indexOf('  if (QA_FULL_ROUTES',begin);
assert.ok(begin>=0&&end>begin);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const preview=new AsyncFunction('routeKey','selectedRoute','selectedSimulation','$','routeDistanceLabel','drawElevationProfile','getLibraryRoutes',html.slice(begin,end));
test('actual route-detail branch renders the direct Limburg boot metadata',async()=>{
 for(const r of [
  createLimburgRide(matrix,descents,scene.streets,'limburgs-mooiste'),
  createLimburgRide(matrix,descents,scene.streets,'agr-klim-41-reverse'),
  createLimburgRide(matrix,descents,scene.streets,'agr-etappe-1')
 ]){
  const nodes=new Map(),$=key=>{if(!nodes.has(key))nodes.set(key,{});return nodes.get(key);};
  let profile;
  await preview('custom','custom',r.simulation,$,String,p=>{profile=p;},async()=>[]);
  assert.match($('routeMap').innerHTML,/<polyline/);
  assert.ok(profile.length>=2&&profile.every(Number.isFinite));
  assert.match($('detailGrade').textContent,/%$/);
 }
});
