import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadSimulatedRoute,loadSimulatedRouteRows} from '../assets/simulated-routes.mjs';
import {isD1091Route,verifyD1091RuntimeMetadata} from '../assets/d1091-route-metadata.mjs';import {reconstructVirtualD1091} from '../assets/d1091-corridor-stage2.mjs';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import {planLowerPordoiDerivedProfile} from '../assets/simulated-sella-lower-pordoi.mjs';
import {buildSimulatedClimbGates} from '../assets/simulated-climb-gates.mjs';
const read=async url=>JSON.parse(await readFile(url,'utf8'));
const cache=new Map();const fetcher=async url=>({ok:true,json:async()=>{if(!cache.has(url.href))cache.set(url.href,await read(url));return cache.get(url.href);}});
const sources=(await Promise.all(['coast','france','sellaronda'].map(async region=>validateBetaPackage(await read(new URL(`../assets/beta-route-packages/${region}/manifest.json`,import.meta.url)),region).routes))).flat();
const requests=[];const rows=await loadSimulatedRouteRows(sources,{fetcher:async url=>{requests.push(url.pathname.split('/').at(-1));return fetcher(url);}});
test('route picker loads only index, compact gate and reviewed D1091 metadata, no region geometry, 105 routes and 136 gates',()=>{
 assert.deepEqual(requests,['index.json','climbs.json','d1091-metadata.json']);assert.equal(rows.length,105);assert.equal(rows.filter(r=>r.climbs.length).length,70);assert.equal(rows.reduce((n,r)=>n+r.climbs.length,0),136);
});
test('every route-picker gate is exactly the corresponding runtime gate, including fingerprint and direction',async()=>{
 const [metadata,source,terrainSource]=await Promise.all(['../assets/simulated-routes/d1091-metadata.json','../assets/d1091-corridor-review-source.json','../assets/d1091-stage2-terrain-source.json'].map(p=>read(new URL(p,import.meta.url)))); for(const row of rows){const real=await loadSimulatedRoute(row.id,{fetcher}),model=real.lowerPordoiRelease?planLowerPordoiDerivedProfile(real):null,climbs=model?buildSimulatedClimbGates({routeId:row.id,road:model.road,stations:model.stations,landmarks:real.climbLandmarks,region:real.simulation.region}):real.climbs;assert.equal(!!model,!!row.lowerPordoiModel);if(model)assert.equal(row.geometryRevision,real.lowerPordoiRevision);assert.equal(row.distanceMeters,real.simulation.distanceMeters);assert.equal(row.ascentMeters,model?.ascentMeters??(isD1091Route(row.id)?verifyD1091RuntimeMetadata(metadata,real,reconstructVirtualD1091({source,route:real,terrainSource})).ascentMeters:real.simulation.ascentMeters));
 assert.equal(row.climbs.length,climbs.length,row.id);
 for(let i=0;i<row.climbs.length;i++){const c=climbs[i],g=row.climbs[i];
 const {start,end,lengthMeters,...rest}=g;
 assert.deepEqual(rest,{id:c.id,name:c.name,direction:c.direction,ascentMeters:c.ascentMeters,category:c.category,categoryStatus:c.categoryStatus,sourceKind:c.sourceKind,profileKey:c.profileKey},row.id);
 // Station arithmetic may differ by a sub-micrometre across V8 platforms.
 assert(Math.abs(start-c.startMeters)<=1e-6&&Math.abs(end-c.summitMeters)<=1e-6&&Math.abs(lengthMeters-c.lengthMeters)<=1e-6,row.id);
 }}
});
test('missing or invalid compact metadata does not hide a playable route or invent a category',async()=>{
 const baseline=await loadSimulatedRouteRows(sources,{fetcher,lowerPordoiProfile:false}),unavailable=await loadSimulatedRouteRows(sources,{lowerPordoiProfile:false,fetcher:async url=>url.pathname.endsWith('/climbs.json')?{ok:false}:fetcher(url)});assert.equal(unavailable.length,105);assert(unavailable.every(r=>r.startable&&!r.climbs.length));assert.deepEqual(baseline.map(r=>({...r,climbs:[]})),unavailable,'all pre-existing route metadata including profiles/ETA inputs stays identical');
 const stale=await loadSimulatedRouteRows(sources,{lowerPordoiProfile:false,fetcher:async url=>{if(!url.pathname.endsWith('/climbs.json'))return fetcher(url);const data=structuredClone(await read(url));data.routes['sim-sellaronda-forward'].distanceMeters+=1;data.routes['sim-sellaronda-reverse'].climbs[0].categoryStatus='official';return {ok:true,json:async()=>data};}});assert.equal(stale.find(r=>r.id==='sim-sellaronda-forward').climbs.length,0);assert.equal(stale.find(r=>r.id==='sim-sellaronda-reverse').climbs.length,0);assert.equal(stale.find(r=>r.id==='sim-marmotte-glandon').climbs.length,4);
});

test('generated catalogue is explicitly public-allowlisted and precached',async()=>{
 const [build,sw]=await Promise.all(['../tools/build-netlify.cjs','../sw.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.match(build,/simulatedAllowed=new Set\(\[[^\]]*'climbs.json'/);assert(sw.includes("'/assets/simulated-routes/climbs.json'"));
});
