import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import {loadSimulatedRoute,loadSimulatedRouteRows,validateSimulatedIndex} from '../assets/simulated-routes.mjs';
const read=async url=>JSON.parse(await readFile(url,'utf8'));
const sources=(await Promise.all(['coast','sellaronda','france'].map(async region=>validateBetaPackage(await read(new URL(`../assets/beta-route-packages/${region}/manifest.json`,import.meta.url)),region).routes))).flat();
const root=new URL('../assets/simulated-routes/',import.meta.url),fetcher=async url=>({ok:true,json:()=>read(url)});
const source=sources.find(r=>r.id==='beta-marmotte-glandon'),revision='marmotte-glandon-cuines-spur-v2';
test('hold source map and source gates remain untouched, virtual map bypasses exact duplicated spur',async()=>{
 const rows=await loadSimulatedRouteRows(sources,{fetcher}),f=rows.find(r=>r.id==='sim-marmotte-glandon'),r=rows.find(r=>r.id==='sim-reverse-marmotte-glandon');
 assert.equal(source.mapParts.length,1012);assert.equal(source.startable,false);assert.deepEqual(source.mapParts[295],source.mapParts[296].slice().reverse());
 assert.deepEqual(f.mapParts,[...source.mapParts.slice(0,295),...source.mapParts.slice(297)]);assert.equal(f.geometryRevision,revision);assert.equal(r.geometryRevision,revision+':reverse');
 assert.deepEqual(r.mapParts,f.mapParts.slice().reverse().map(p=>p.slice().reverse()));
 assert.equal(f.distanceMeters,175236.21);assert.equal(r.distanceMeters,f.distanceMeters);
});
test('all affected base/derived virtual routes share revised geometry, valid metrics and climb gates',async()=>{
 const idx=validateSimulatedIndex(await read(new URL('index.json',root)));const f=await loadSimulatedRoute('sim-marmotte-glandon',{fetcher});assert.equal(f.simulation.geometryRevision,revision);assert.equal(f.simulation.ascentMeters,5736.5);
 const ids=['sim-reverse-marmotte-glandon','sim-combo-marmotte-glandon-huez','sim-combo-marmotte-glandon-huez-return'];
 for(const id of ids){const route=await loadSimulatedRoute(id,{fetcher});assert.ok(route.simulation.geometryRevision?.startsWith(revision),id);assert.ok(route.road.length>0&&route.simulation.distanceMeters>0);assert(route.climbs.every(c=>c.summitMeters<route.simulation.distanceMeters&&c.profileKey.startsWith('simulated-climb-v1:'+id+':')));}
 assert(!idx.routes.find(r=>r.id==='sim-marmotte-croix').geometryRevision);
});
test('corrected physical route bypasses old endpoint and removes the artificial 179-degree reversal',async()=>{
 const region=await read(new URL('france.json',root)),route=await loadSimulatedRoute('sim-marmotte-glandon',{fetcher});
 const junction=[19694.7-region.centerX,-33809.205-region.centerZ],spurEnd=[19776.9-region.centerX,-33930.105-region.centerZ];
 const nearest=p=>Math.min(...route.road.map(q=>Math.hypot(q[0]-p[0],q[2]-p[1])));
 assert(nearest(junction)<5);assert(nearest(spurEnd)>140);
 let maxTurn=0;for(let i=1;i<route.road.length-1;i++){const a=route.road[i-1],b=route.road[i],c=route.road[i+1],ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-b[0],vz=c[2]-b[2];const radians=Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz));maxTurn=Math.max(maxTurn,radians*180/Math.PI);}
 assert(maxTurn<90,`unexpected reverse-like turn ${maxTurn}`);assert.equal(route.road[0][1],Math.fround(720.1));assert.equal(route.road.at(-1)[1],Math.fround(1852.1));
 const oldGlandon='simulated-climb-v1:sim-marmotte-glandon:glandon:7415.2:36767.7:a0093b8e';assert(!route.climbs.some(c=>c.profileKey===oldGlandon),'old geometry KOM key reused');
});

test('current shared route picker and activity preserve canonical revision for repaired SIM only',async()=>{const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');assert(ride.includes("import('./assets/simulated-routes.mjs?v=16')"));const worker=await readFile(new URL('../assets/route-catalogue-worker.mjs',import.meta.url),'utf8');assert.match(worker,/withSimulatedContinuations\(await loadSimulatedRouteRows\(beta\)\)/);assert(ride.includes('route-catalogue-loader.mjs?v=13')&&worker.includes('simulated-routes.mjs?v=16'));assert.match(ride,/simulatedRouteId:SIM_ROUTE_ID,\.\.\.\(real\.simulation\.geometryRevision\?\{simulatedRouteRevision:real\.simulation\.geometryRevision\}:\{\}\)/);assert(sw.includes('/assets/simulated-routes.mjs?v=16')&&sw.includes('/assets/simulated-continuations.mjs?v=1'));const {withSimulatedContinuations}=await import('../assets/simulated-continuations.mjs'),rows=withSimulatedContinuations(await loadSimulatedRouteRows(sources,{fetcher}));for(const id of ['sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-combo-marmotte-glandon-huez','sim-combo-marmotte-glandon-huez-return']){const selected=rows.find(x=>x.id===id),loaded=await loadSimulatedRoute(id,{fetcher});assert.equal(selected.geometryRevision,loaded.simulation.geometryRevision,id);assert.equal(selected.distanceMeters,loaded.simulation.distanceMeters,id);const {verifyD1091RuntimeMetadata}=await import('../assets/d1091-route-metadata.mjs'),{reconstructVirtualD1091}=await import('../assets/d1091-corridor-stage2.mjs'),sourcePacket=await read(new URL('../assets/d1091-corridor-review-source.json',import.meta.url)),terrainPacket=await read(new URL('../assets/d1091-stage2-terrain-source.json',import.meta.url)),metadata=await read(new URL('d1091-metadata.json',root)),p=reconstructVirtualD1091({source:sourcePacket,route:loaded,terrainSource:terrainPacket});assert.equal(selected.ascentMeters,verifyD1091RuntimeMetadata(metadata,loaded,p).ascentMeters,id);}assert.equal(rows.find(x=>x.id==='sim-marmotte-croix').geometryRevision,undefined);});
