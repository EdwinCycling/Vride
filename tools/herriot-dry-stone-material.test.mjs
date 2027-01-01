import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';
import {DRY_STONE_MATERIAL,DRY_STONE_REFLECTANCE_GAIN,DRY_STONE_OWNER_PROOF,dryStoneOwnerCanonical,verifiedDryStoneWallOwner,createScopedDryStoneKit,createSharedDryStoneMaterial,dryStonePilotOwner,dryStonePhase,dryStoneSurfaceAt,loadSharedDryStoneMaps} from '../assets/landscape-objects/dry-stone-material.mjs';
const dir=new URL('../assets/landscape-objects/cc0-materials/stacked-stone-wall/',import.meta.url),sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const fixture=()=>{const p=process.env.VRIDE_DRY_WALL_NATIVE_REPORT;if(!p)return JSON.parse(fs.readFileSync(new URL('./fixtures/herriot-dry-stone-wall-620.json',import.meta.url),'utf8')).owner;const r=JSON.parse(fs.readFileSync(p,'utf8'));return r.startAudit.ordinaryItems.find(dryStonePilotOwner);};
function meshData(root){const mesh=root.children[0];return {geometry:mesh.geometry,material:mesh.material};}
function snapshot(geo,name){const a=geo.attributes[name]?.array??geo.index.array;return sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength));}
const testMaps=()=>({albedo:new T.Texture(),normal:new T.Texture(),dispose(){this.albedo.dispose();this.normal.dispose();}});
async function compareOwner(item){
 assert.ok(dryStonePilotOwner(item));const points=item.points.map(([x,y,z])=>[x-item.x,y-item.y,z-item.z]),a=createHerriot(),b=createHerriot({dryStoneMaps:testMaps()});
 const ordinary=a.wall(points,{seed:item.animationSeed,high:item.high,lod:'far'}),treated=b.wall(points,{seed:item.animationSeed,high:item.high,lod:'far',dryStone:true}),again=b.wall(points,{seed:item.animationSeed,high:item.high,lod:'far',dryStone:true});
 const before=meshData(ordinary),after=meshData(treated),repeat=meshData(again);assert.equal(ordinary.children.length,treated.children.length);assert.equal(before.geometry.index.count,after.geometry.index.count);
 for(const a of ['position','normal','index'])assert.equal(snapshot(before.geometry,a),snapshot(after.geometry,a),'physical mesh changed: '+a);
 for(const a of ['uv','color']){assert.notEqual(snapshot(before.geometry,a),snapshot(after.geometry,a));assert.equal(snapshot(after.geometry,a),snapshot(repeat.geometry,a),'seed unstable');}
 assert.equal(after.material.userData.source,'cc0.polyhaven.stacked_stone_wall');assert.equal(after.material.displacementMap,null);assert.equal(treated.userData.dryStoneScan,true);
 const nearA=a.wall(points,{seed:item.animationSeed,high:item.high,lod:'near'}),nearB=b.wall(points,{seed:item.animationSeed,high:item.high,lod:'near',dryStone:true});assert.equal(nearA.children.length,nearB.children.length);for(let i=0;i<nearA.children.length;i++)for(const attr of ['position','normal','index','uv','color'])assert.equal(snapshot(nearA.children[i].geometry,attr),snapshot(nearB.children[i].geometry,attr),'near geometry/material changed');
 const bounds=()=>{after.geometry.computeBoundingBox();before.geometry.computeBoundingBox();return {before:before.geometry.boundingBox,after:after.geometry.boundingBox};};const bb=bounds();assert.deepEqual(bb.before.min.toArray(),bb.after.min.toArray());assert.deepEqual(bb.before.max.toArray(),bb.after.max.toArray());
 console.log('actual owner geometry',JSON.stringify({id:item.objectId,pathSamples:item.points.length,vertices:after.geometry.attributes.position.count,triangles:after.geometry.index.count/3,draws:treated.children.length,bounds:[bb.after.min.toArray(),bb.after.max.toArray()],hash:[snapshot(after.geometry,'position'),snapshot(after.geometry,'index')]}));
 await a.dispose();await b.dispose();
}
test('approved source provenance, 1K shared texture package <=1.5MiB, no other files',async()=>{const m=JSON.parse(fs.readFileSync(new URL('manifest.json',dir),'utf8'));assert.equal(m.id,DRY_STONE_MATERIAL.id);assert.equal(m.license,'CC0-1.0');assert.equal(m.distributionStatus,'redistributable-cc0');assert.deepEqual(m.metersPerTile,[2,2]);assert.equal(m.sourceLicense,'https://polyhaven.com/license');assert.deepEqual(fs.readdirSync(dir).sort(),['albedo.jpg','manifest.json','normal.jpg']);let bytes=0;for(const f of m.runtimeFiles){const b=fs.readFileSync(new URL(f.file,dir));assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256);assert.deepEqual(f.size,[1024,1024]);bytes+=b.length;}assert.ok(bytes<=1.5*1024*1024);const maps=await loadSharedDryStoneMaps(T,{loadAsync:async()=>new T.Texture()});assert.equal(maps.albedo.colorSpace,T.SRGBColorSpace);assert.equal(maps.normal.colorSpace,T.NoColorSpace);assert.equal(maps.albedo.wrapS,T.RepeatWrapping);maps.dispose();});
test('continuous metre UV and seed stable across course boundary, no random block resets',()=>{const phase=dryStonePhase('wall-620');assert.deepEqual(phase,dryStonePhase('wall-620'));assert.notDeepEqual(phase,dryStonePhase('wall-745'));const a=dryStoneSurfaceAt(22.5,.25,.6,'side',phase),b=dryStoneSurfaceAt(22.50001,.25,.6,'side',phase);assert.ok(Math.abs(a.uv[0]-b.uv[0])<.00001&&Math.abs(a.uv[1]-b.uv[1])<.00001&&Math.abs(a.tone-b.tone)<.00001);for(let s=0;s<76;s+=.2){const c=dryStoneSurfaceAt(s,.25,.6,'side',phase);assert.ok(c.tone>=.91&&c.tone<=.99);}});
test('production scope passes route identity through ordinary placement and has no QA flag',()=>{const html=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8'),runtime=fs.readFileSync(new URL('../assets/landscape-objects/placement-runtime.mjs',import.meta.url),'utf8'),stream=fs.readFileSync(new URL('../assets/landscape-objects/placement-stream.mjs',import.meta.url),'utf8');assert.ok(![html,runtime,stream].some(s=>s.includes('dryStoneWallQa')));assert.match(runtime,/routeId:config.routeId/);assert.match(stream,/createScopedDryStoneKit\(\{T,items,routeId,createHerriot,signal:herriotAbort\.signal/);assert.match(stream,/herriotAbort\.abort\(\)/);assert.match(stream,/dryStone:p===approvedDryStoneOwner/);assert.deepEqual(DRY_STONE_OWNER_PROOF.routeIds,['herriot-grand-tour','herriot-grand-tour-reverse']);assert.equal(dryStonePilotOwner({kind:'herriot-wall',segment:'herriot-dales-road',objectId:JSON.stringify(['herriot-dales-road','wall-620'])}),true);assert.equal(dryStonePilotOwner({kind:'herriot-wall',segment:'herriot-dales-road',objectId:'other'}),false);});

test('exact native owner SHA-256, 84 points, F/R only; mismatch or duplicate fails closed',async()=>{const owner=fixture();assert.ok(owner);assert.equal(owner.points.length,84);assert.equal(sha(dryStoneOwnerCanonical(owner)),DRY_STONE_OWNER_PROOF.sha256);const subtle=crypto.webcrypto.subtle;for(const route of DRY_STONE_OWNER_PROOF.routeIds)assert.equal(await verifiedDryStoneWallOwner([owner],route,subtle),owner);for(const route of ['world-free','herriot-other','pienza',''])assert.equal(await verifiedDryStoneWallOwner([owner],route,subtle),null);assert.equal(await verifiedDryStoneWallOwner([owner,owner],'herriot-grand-tour',subtle),null);assert.equal(await verifiedDryStoneWallOwner([owner,{objectId:owner.objectId}],'herriot-grand-tour',subtle),null);assert.equal(await verifiedDryStoneWallOwner([owner],'herriot-grand-tour',null),null);for(const field of ['assetId','animationSeed','x','y','height','near']){const changed={...owner,[field]:typeof owner[field]==='number'?owner[field]+.001:'wrong'};assert.equal(await verifiedDryStoneWallOwner([changed],'herriot-grand-tour',subtle),null,field);}const changed=structuredClone(owner);changed.points[10][1]+=.000001;assert.equal(await verifiedDryStoneWallOwner([changed],'herriot-grand-tour',subtle),null);assert.equal(await verifiedDryStoneWallOwner([{...owner,points:owner.points.slice(1)}],'herriot-grand-tour',subtle),null);const other={...owner,objectId:JSON.stringify(['herriot-dales-road','wall-other'])};assert.equal(await verifiedDryStoneWallOwner([other],'herriot-grand-tour',subtle),null);});
test('native existing 76m measured wall owner exact positions, indices, normals, draw count unchanged',async()=>{const owner=fixture();assert.ok(owner);assert.equal(owner.points.length,84);const len=owner.points.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-owner.points[i][0],p[2]-owner.points[i][2]),0);assert.ok(Math.abs(len-76.08373967484302)<.000001);await compareOwner(owner);});
// Replan the same physical wall from current .14 source samples, using the
// recorded native pre-existing ground Y only at the exact owner path points.
// This is an actual source/owner consistency test, not a fresh native render.
test('current .14 Dales source derives exact recorded native owner path and clearance',async()=>{
 const owner=fixture();assert.ok(owner);const [{WORLD_MAP_GRAPH,selectWorldExpeditionGraph},{buildWorldRouteGeometry},{createElevationProfileSampler},{makeRoadSamples,makeRoadIndex},{herriotCrossingFrames,herriotWaterProtection},{HERRIOT_PADS,herriotPadClearance},{herriotPlacementSites,planHerriotLandscape},{ObjectIndex}]=await Promise.all([
  import('../assets/world-map-graph.js'),import('../assets/world-route-geometry.js'),import('../assets/world-route-runtime.js'),import('../assets/world-roadbed.js'),import('../assets/james-herriot-water.mjs'),import('../assets/james-herriot-pads.mjs'),import('../assets/landscape-objects/herriot-placement.mjs'),import('../assets/landscape-objects/placement-engine.mjs')]);
 const graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set())),samplers=new WeakMap(),heightAt=(p,d)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(d);};
 const samples=makeRoadSamples(graph.segments.filter(e=>!e.mountainCatalogueManaged&&e.id.startsWith('herriot-')),heightAt),road=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url),'utf8'));
 const site=herriotPlacementSites(samples,frames,manifest).find(s=>s.type==='wall'&&s.segment===owner.segment&&s.anchor==='wall-620');assert.ok(site);assert.equal(site.station,620);assert.equal(site.length,78);assert.equal(site.offset,11);
 const key=(x,z)=>`${x.toFixed(6)}|${z.toFixed(6)}`,recorded=new Map(owner.points.map(([x,y,z])=>[key(x,z),y-.015]));
 const roadDistance=(x,z)=>{const n=road.nearest(x,z,50);return n?n.d-(samples[n.i].roadWidthMeters??7)/2:40;},env={index:new ObjectIndex(),ground:(x,z)=>recorded.get(key(x,z)),roadDistance,water:(x,z)=>herriotWaterProtection(frames,x,z,1)>.03,obstacleAt:(x,z)=>herriotPadClearance(x,z,0,HERRIOT_PADS)};
 const planned=planHerriotLandscape([site],samples,manifest,env,owner.season);assert.equal(planned.items.length,1,JSON.stringify(planned.decisions));const wall=planned.items[0];assert.equal(wall.objectId,owner.objectId);assert.equal(wall.segment,owner.segment);assert.equal(wall.station,owner.station);assert.deepEqual(wall.points,owner.points);assert.equal(sha(dryStoneOwnerCanonical(wall)),DRY_STONE_OWNER_PROOF.sha256);assert.equal(wall.animationSeed,owner.animationSeed);assert.equal(wall.width,owner.width);assert.equal(wall.depth,owner.depth);assert.equal(env.index.items.length,83);
 let minimum=Infinity,maxGrade=0;for(let i=0;i<wall.points.length;i++){const [x,y,z]=wall.points[i];minimum=Math.min(minimum,roadDistance(x,z));if(i){const [a,b,c]=wall.points[i-1];maxGrade=Math.max(maxGrade,Math.abs(y-b)/Math.hypot(x-a,z-c));}}
 assert.ok(minimum>=2&&maxGrade<=.6);console.log('current .14 wall source',JSON.stringify({id:wall.objectId,station:wall.station,physicalRoadSamples:samples.length,sourcePoints:wall.points.length,occupiedSegments:env.index.items.length,minCentreRoadClearanceM:minimum,maxPathGrade:maxGrade,replayedNativeY:true,pointsExact:true}));
});


test('wall-only .14 patch pins runtime/stream and does not precache texture pack',()=>{
 const html=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),runtime=fs.readFileSync(new URL('../assets/landscape-objects/placement-runtime.mjs',import.meta.url),'utf8'),build=fs.readFileSync(new URL('../tools/build-netlify.cjs',import.meta.url),'utf8');
 assert.ok(html.includes('placement-runtime.mjs?v=13')&&sw.includes('placement-runtime.mjs?v=13'));assert.ok(runtime.includes('placement-stream.mjs?v=7')&&sw.includes('placement-stream.mjs?v=7'));assert.ok(Number(sw.match(/icsa-shell-v(\d+)/)?.[1])>=590&&sw.includes('dry-stone-material.mjs'));assert.ok(!sw.includes('cc0-materials/stacked-stone-wall/'));assert.ok(runtime.includes('water,frameAt,storage,privateMouth,roadSurfaceY'));assert.ok(build.includes('!source.startsWith(cc0MaterialRoot+path.sep)||wallAllowed.has(source)'));assert.ok(build.includes('Shared wall material exceeds 1.5 MiB'));
 assert.ok(!html.includes('cc0ScanTrial')&&!html.includes('herriotDatumTrial')&&!runtime.includes('fabProvider')&&!runtime.includes('scanProvider'));
});

test('native-measured local reflectance calibration leaves source, normal and geometry independent',()=>{
 const maps=testMaps(),m=createSharedDryStoneMaterial(T,maps);
 assert.deepEqual(m.color.toArray(),DRY_STONE_REFLECTANCE_GAIN);
 assert.equal(m.map,maps.albedo);assert.equal(m.normalMap,maps.normal);
 assert.deepEqual(m.normalScale.toArray(),[.58,.58]);assert.equal(m.displacementMap,null);
 // Existing source JPEG channel maxima 216/207/200 (decoded original derivative).
 // SRGB-to-linear, then the local reflectance gain: never over-unity.
 const max=new T.Color().setRGB(216/255,207/255,200/255,T.SRGBColorSpace).multiply(m.color);
 assert.ok(max.toArray().every(v=>v>0&&v<1));
 assert.ok(DRY_STONE_REFLECTANCE_GAIN[1]>DRY_STONE_REFLECTANCE_GAIN[0]);
 m.dispose();maps.dispose();
});
function trackedTexture(){const t=new T.Texture();let count=0;t.dispose=()=>count++;return {t,count:()=>count};}
function deferred(){let resolve,reject;const promise=new Promise((ok,bad)=>{resolve=ok;reject=bad});return {promise,resolve,reject};}
const flush=()=>new Promise(ok=>setImmediate(ok));
test('one unresolved map times out; completed and late textures dispose exactly once',async()=>{
 const albedo=trackedTexture(),normal=trackedTexture(),late=deferred();let calls=0;
 const result=loadSharedDryStoneMaps(T,{loadAsync:url=>{calls++;return url.endsWith('albedo.jpg')?Promise.resolve(albedo.t):late.promise;}},{timeoutMs:15});
 await assert.rejects(result,/deadline/);assert.equal(calls,2);assert.equal(albedo.count(),1);assert.equal(normal.count(),0);late.resolve(normal.t);await flush();assert.equal(normal.count(),1);
});
test('partial rejection releases a late successful sibling immediately; good maps dispose idempotently',async()=>{
 const albedo=trackedTexture(),normal=trackedTexture(),late=deferred();
 const result=loadSharedDryStoneMaps(T,{loadAsync:url=>url.endsWith('albedo.jpg')?late.promise:Promise.reject(Error('network'))},{timeoutMs:1000});
 await assert.rejects(result,/network/);late.resolve(albedo.t);await flush();assert.equal(albedo.count(),1);
 const a=trackedTexture(),b=trackedTexture(),maps=await loadSharedDryStoneMaps(T,{loadAsync:url=>Promise.resolve(url.endsWith('albedo.jpg')?a.t:b.t)});maps.dispose();maps.dispose();assert.equal(a.count(),1);assert.equal(b.count(),1);assert.equal(normal.count(),0);
});
test('disposed stream during source await creates no orphan kit and releases both late images',async()=>{
 const controller=new AbortController(),a=trackedTexture(),b=trackedTexture(),aa=deferred(),bb=deferred(),started=deferred();let calls=0,kits=0;
 const pending=createScopedDryStoneKit({T,items:[fixture()],routeId:'herriot-grand-tour',signal:controller.signal,createHerriot:()=>{kits++;return {};},loadMaps:()=>loadSharedDryStoneMaps(T,{loadAsync:url=>{if(++calls===2)started.resolve();return url.endsWith('albedo.jpg')?aa.promise:bb.promise;}},{signal:controller.signal,timeoutMs:1000})});
 await started.promise;aa.resolve(a.t);await flush();controller.abort();assert.deepEqual(await pending,{kit:null,owner:null});assert.equal(kits,0);assert.equal(a.count(),1);bb.resolve(b.t);await flush();assert.equal(b.count(),1);
});
test('scope mismatch never digests or loads; eligible network failure creates only ordinary kit',async()=>{
 const owner=fixture();let digests=0,loads=0,kits=0,errors=0;assert.equal(await verifiedDryStoneWallOwner([owner],'herriot-swaledale',{digest(){digests++;throw Error('wrong route');}}),null);assert.equal(digests,0);
 const factory=({dryStoneMaps})=>{assert.equal(dryStoneMaps,null);kits++;return {ordinary:true};},loader=async()=>{loads++;throw Error('network');};
 assert.deepEqual(await createScopedDryStoneKit({T,items:[owner],routeId:'herriot-swaledale',createHerriot:factory,loadMaps:loader}),{kit:{ordinary:true},owner:null});assert.equal(loads,0);
 assert.deepEqual(await createScopedDryStoneKit({T,items:[owner],routeId:'herriot-grand-tour',createHerriot:factory,loadMaps:loader,onFailure:()=>errors++}),{kit:{ordinary:true},owner:null});assert.equal(loads,1);assert.equal(kits,2);assert.equal(errors,1);
});
test('late injected map result after stream retirement is disposed without calling factory',async()=>{
 const controller=new AbortController(),mapsReady=deferred(),started=deferred();let kits=0,releases=0;const result=createScopedDryStoneKit({T,items:[fixture()],routeId:'herriot-grand-tour',signal:controller.signal,createHerriot:()=>{kits++;return{};},loadMaps:()=>{started.resolve();return mapsReady.promise;}});await started.promise;controller.abort();mapsReady.resolve({dispose(){releases++;}});assert.deepEqual(await result,{kit:null,owner:null});assert.equal(kits,0);assert.equal(releases,1);
});