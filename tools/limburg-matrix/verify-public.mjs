import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {limburgCatalogue} from '../../assets/limburg-matrix/catalogue.mjs';
import {isRideSelectionOption,isTimeTrialRoute,ROUTE_COLLECTIONS} from '../../assets/route-library-data.mjs';
import {estimateRouteSummary} from '../../assets/catalogue-eta.mjs';
const require=createRequire(import.meta.url);
const {allowed}=require('./public-assets.cjs');
const root=path.resolve('output/netlify-public');
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const src=path.resolve('assets/limburg-matrix'),pub=path.join(root,'assets/limburg-matrix');
for(const folder of ['assets/limburg-matrix','assets/limburg-ride']){
 async function walk(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
   const p=path.join(dir,entry.name);
   if(entry.isDirectory())await walk(p);
   else assert.ok(allowed.has(path.relative(root,p).split(path.sep).join('/')),'Unexpected '+p);
  }
 }
 await walk(path.join(root,folder));
}
for(const file of allowed)await fs.access(path.join(root,file));
await assert.rejects(fs.access(path.join(root,'.vride-local')));
await assert.rejects(fs.access(path.join(root,'tools/limburg-matrix')));
const sm=await read(path.join(src,'matrix.json')),pm=await read(path.join(pub,'matrix.json'));
assert.ok(!('crossingReview' in pm)&&!('alignment' in pm)&&!('sourceSha256' in pm));
assert.deepEqual(pm.points,sm.points.map(p=>p.slice(0,4)));
assert.ok(pm.points.every(p=>p.length===4)&&pm.columns.length===4);
await assert.rejects(fs.access(path.join(pub,'NOTICE.txt')));
const sd=await read(path.join(src,'descents.json')),pd=await read(path.join(pub,'descents.json'));
const ss=await read(path.join(src,'scene/manifest.json')),ps=await read(path.join(pub,'scene/manifest.json'));
const {limburgCatalogue:publicCatalogue}=await import(pathToFileURL(path.join(pub,'catalogue.mjs')));
const original=limburgCatalogue(sm,sd,ss.streets),rows=publicCatalogue(pm,pd,ps.streets);
assert.equal(rows.length,206);
assert.deepEqual(rows.map(r=>[r.id,r.name,r.distanceMeters,r.ascentMeters]),original.map(r=>[r.id,r.name,r.distanceMeters,r.ascentMeters]));
assert.equal(new Set(rows.map(r=>r.id)).size,206);
const collection=ROUTE_COLLECTIONS.find(c=>c.id==='amstel-gold-race');
for(const r of rows){
 assert.ok(isRideSelectionOption(r)&&collection.matches(r)&&r.startable);
 assert.ok(r.distanceMeters>0&&r.ascentMeters>=0&&r.profile.length>=2);
 assert.ok(rows.some(x=>x.id===r.id+(r.qaDirection==='forward'?'-reverse':'') )||r.qaDirection==='reverse');
}
const samples=rows.filter(r=>r.qaDirection==='forward'&&['route','etappe','halve-rit','finishrit'].includes(r.partKind));
for(const r of samples){
 const eta=estimateRouteSummary(r,{});
 assert.ok(Number.isFinite(eta.estimatedSeconds)&&eta.estimatedSeconds>0&&eta.estimatedSeconds<86400,r.id);
 console.log(r.id,Math.round(r.distanceMeters/10)/100+' km',Math.round(eta.estimatedSeconds/60)+' min');
}
console.log('Public package:',allowed.size,'files; 103 physical entries / 206 directions; 32 visible >=10km; dedicated time trials:',rows.filter(isTimeTrialRoute).length);
// Exercise the actual public route loader using only files in the built package.
const oldFetch=globalThis.fetch;
globalThis.fetch=async url=>new Response(await fs.readFile(fileURLToPath(url)));
try{
 const {loadMatrixCatalogue}=await import(pathToFileURL(path.join(pub,'catalogue.mjs')));
 const visible=await loadMatrixCatalogue();assert.equal(visible.length,32);assert.ok(visible.every(r=>r.distanceMeters>=10000&&Number.isFinite(estimateRouteSummary(r,{}).estimatedSeconds)));
 const {loadLimburgRide}=await import(pathToFileURL(path.join(pub,'ride-route.mjs')));
 for(const id of ['limburgs-mooiste','limburgs-mooiste-reverse','agr-etappe-3','agr-klim-41-reverse']){
  const r=await loadLimburgRide(id);assert.ok(r.stations.lengthM>0&&!r.loop);
 }
}finally{globalThis.fetch=oldFetch;}
console.log('Built route loader and reverse samples passed.');

if(process.argv.includes('--placements')){
 const {gunzipSync}=await import('node:zlib');
 const {adaptDesignedMatrix}=await import('../../assets/limburg-matrix/model-adapter.mjs');
 const {createMatrixModel}=await import('../../assets/limburg-ride/model.mjs');
 const {unpackTerrain,createTerrainStore}=await import('../../assets/limburg-ride/preview-model.mjs');
 const {planPreviewPlacement}=await import('../../assets/limburg-ride/preview-placement.mjs');
 const bytes=gunzipSync(await fs.readFile(path.join(pub,'scene/terrain.bin.gz')));
 const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const terrain=createTerrainStore();
 for(const tile of unpackTerrain(buffer,ps))terrain.add(tile);
 const [buildings,fences,sideRoads]=await Promise.all(['buildings','fences','side-roads'].map(n=>read(path.join(pub,'scene',n+'.json'))));
 const data=adaptDesignedMatrix(pm),model=createMatrixModel(data);
 const {items,decisions}=planPreviewPlacement({data,model,terrain,buildings,fences,sideRoads,routeId:'limburgs-mooiste'});
 const end=model.length;
 const near=items.filter(p=>Math.abs(p.station-end)<65);
 const flowers=items.filter(p=>p.kind==='flowers');
 console.log('Finish placements within 65 m:',Object.fromEntries([...new Set(near.map(p=>p.kind))].map(k=>[k,near.filter(p=>p.kind===k).length])));
 console.log('Measured planted frontage groups:',flowers.length);
 console.log('Finish decisions:',decisions.filter(d=>d.kind==='finish').map(d=>({ok:d.ok,reason:d.reason})));
}

const publicNotice=await fs.readFile(path.join(pub,'NOTICE.html'),'utf8');
assert.ok(publicNotice.includes('Open Database License 1.0')&&publicNotice.includes('zero-2-0'));
const downloads=[...publicNotice.matchAll(/href="([^"]+)" download/g)].map(m=>m[1]);
assert.equal(downloads.length,10);
for(const name of downloads){
 assert.ok(!name.includes('..')&&!name.includes(':'),name);
 await fs.access(path.join(pub,name));
}
console.log('Public data-license download links verified.');
