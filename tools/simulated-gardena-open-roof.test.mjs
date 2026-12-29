import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';import {graphicsProfile} from '../assets/graphics-settings.js';import * as S from '../assets/simulated-sella-fillets.mjs';import * as L from '../assets/simulated-sella-lower-pordoi.mjs';import * as W from '../assets/simulated-road-structures.mjs';import * as O from '../assets/simulated-sella-open-road-roof.mjs';import {makeRoadIndex} from '../assets/world-roadbed.js';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))}),density=graphicsProfile(85).terrainDensity,hash=b=>createHash('sha256').update(Buffer.from(b.buffer,b.byteOffset,b.byteLength)).digest('hex');
const source=O.GARDENA_OPEN_SOURCE;
const fullAndSectors=['sim-sellaronda-forward','sim-sellaronda-reverse','sim-sella-gardena-sella-forward','sim-sella-sella-gardena-reverse'];
async function fixture(id,detail=85){
 const r=await loadSimulatedRoute(id,{fetcher}),g=r.cells,w=g+1,step=r.size/g,half=r.size/2,H=r.h,d=graphicsProfile(detail).terrainDensity,dem=(x,z)=>{const f=v=>Math.min(g-1e-6,Math.max(0,(v+half)/step)),a=f(x),b=f(z),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*w+i;return(H[k]*(1-u)+H[k+1]*u)*(1-v)+(H[k+w]*(1-u)+H[k+w+1]*u)*v;},base=S.makeSellaRenderGround(r,dem,d),f=S.planAuditedSellaFillets(r.road,r.stations,{ground:base,origin:r.terrainOriginEPSG25832,id,loop:r.loop,additional:true});
 let p=f,raw=r.road,stations=r.stations,ground=base,mask=null,bridge=null;
 if(r.lowerPordoiRelease){const derived=L.planLowerPordoiDerivedProfile(r),l=L.prepareLowerPordoiCandidate(r,f,d,base,derived,S.makeSellaRenderGround(r,dem,1));assert(l);ground=(x,z)=>l.terrain.heightAt(x,z)??base(x,z);p=l.fillet;raw=l.profile.road;stations=l.stations;const structures=L.planLowerPordoiStructures({before:r.road,after:raw,loop:r.loop,groundBefore:base,groundAfter:ground,referenceGround:l.referenceGround,allowUpperTail:true});assert(structures);mask=structures.roof;bridge=structures.bridge;}
 const rights=S.sellaRawRights(p.points,r.loop),P=p.points.map(([x,y,z])=>({x,y,z}));mask??=W.planSimulatedAutomaticRoofs(raw.map(([x,y,z])=>({x,y,z})),S.sellaRawRights(raw,r.loop),ground);bridge??=W.planSimulatedBridges(raw.map(([x,y,z])=>({x,y,z})),ground).bridge;const renderBridge=S.mapSellaRawMask(bridge,stations,p.renderStations),roofs=S.mapSellaRawMask(mask,stations,p.renderStations),previous=O.planSellaVerifiedOpenRoofGuard(id,r.terrainOriginEPSG25832,P,{gardena:false}),guard=O.planSellaVerifiedOpenRoofGuard(id,r.terrainOriginEPSG25832,P),gardena=O.planGardenaOpenRoadRoofGuard(id,r.terrainOriginEPSG25832,P);assert(gardena);
 const index=makeRoadIndex(P.map((v,i)=>({...v,segmentId:'simulated',segmentProgressMeters:p.renderStations[i],kind:'connector'}))),widths=W.planSimulatedCutWidths(P,rights,ground,index.nearest,r.stations.lengthM,i=>p.renderStations[i],{loop:r.loop,foldGuardAtSpan:W.sourceSupplementaryCutFoldGuard(id,r.terrainOriginEPSG25832)});
 return{r,p,P,rights,ground,mask,roofs,previous,guard,gardena,widths,renderBridge};
}
function meshes(g){const nonroof=[],roofs=[];for(const m of g.children){const p=m.geometry?.attributes.position?.array;if(!p)continue;if(m.material?.color?.getHexString()==='625e55'){for(let i=0;i<p.length;i+=9)roofs.push(Array.from(p.slice(i,i+9)).join(','));}else nonroof.push([m.name,hash(p),m.geometry.attributes.normal?hash(m.geometry.attributes.normal.array):null,m.instanceMatrix?hash(m.instanceMatrix.array):null]);}return{nonroof,roofs};}
const roofObjects=g=>g.children.filter(m=>m.material?.color?.getHexString()==='625e55');
function dispose(g){const done=new Set();for(const m of g.children)for(const x of [m.geometry,m.material])if(x&&!done.has(x)){x.dispose();done.add(x);}}
let removedTotal=0;
for(const id of O.GARDENA_OPEN_ROUTES)test(id+': verified SS243 open-road mask, preserve source bridge and all other shelters',async()=>{
 const q=await fixture(id),{r,p,P,rights,ground,mask,roofs,previous,guard,gardena,widths,renderBridge}=q;
 assert(gardena.stats.maxDistanceM<=2);const expected=id==='sim-sellaronda-forward'?16:id==='sim-sellaronda-reverse'?17:26;
 let removed=0;const bridgeBefore=hash(renderBridge),sourceRows=[];
 for(let i=0;i<P.length-1;i++){
  const old=roofs[i]&&roofs[i+1]&&!previous?.isOpenSpan(i),now=roofs[i]&&roofs[i+1]&&!guard.isOpenSpan(i);
  if(old&&!now){assert(gardena.isOpenSpan(i));removed++;sourceRows.push(i);}
  else assert.equal(!!now,!!old);
 }
 assert.equal(removed,expected);removedTotal+=removed;
 assert.equal(hash(renderBridge),bridgeBefore);
 assert(guard.stats.gardena.sourceIds.includes(786165)&&guard.stats.gardena.sourceIds.includes(657559));
 if(fullAndSectors.includes(id)){
  const a=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:previous}),b=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:guard});assert.equal(a.tunnelCount-b.tunnelCount,expected);const ma=meshes(a.group),mb=meshes(b.group);assert.deepEqual(ma.nonroof,mb.nonroof);const retained=new Set(ma.roofs);assert(mb.roofs.every(t=>retained.has(t)));assert(mb.roofs.length<ma.roofs.length);
  for(let i=0;i<P.length-1;i++){const f=(i+.5)/(P.length-1),old=a.isShelteredAt(f);assert.equal(b.isShelteredAt(f),old&&!gardena.isOpenSpan(i));}
  const ba=W.mountSimulatedBridges(T,new T.Scene(),P,ground,renderBridge,rights),bb=W.mountSimulatedBridges(T,new T.Scene(),P,ground,renderBridge,rights),bridgeMeshes=g=>g.children.map(m=>[m.name,m.count,hash(m.instanceMatrix.array)]);assert.deepEqual(bridgeMeshes(ba.group),bridgeMeshes(bb.group));assert.equal(ba.slabs,bb.slabs);
  // Two official source bridge crossings, compare actual existing virtual deck ownership.
  const bridges=[[-1559.3,-2654.9],[-1515.6,-2715.0]].map(([x,z])=>{let i0=0,n=Infinity;for(let i=0;i<P.length;i++){const d=Math.hypot(P[i].x-x,P[i].z-z);if(d<n){n=d;i0=i;}}return {source:[x,z],row:i0,distanceM:n,station:p.renderStations[i0],bridgeRows:[renderBridge[Math.max(0,i0-1)],renderBridge[i0],renderBridge[Math.min(P.length-1,i0+1)]]};});
  console.log(JSON.stringify({id,oldRoofs:a.tunnelCount,retained:b.tunnelCount,removed,existingBridgeSlabs:ba.slabs,bridges}));dispose(a.group);dispose(b.group);dispose(ba.group);dispose(bb.group);
 }else console.log({id,removed,sourceBound:gardena.stats.maxDistanceM});
});
test('all audited variant instances counted, exact source link classes and coordinates, no unrelated scope',()=>{
 assert.equal(removedTotal,527);assert.equal(O.GARDENA_OPEN_ROUTES.length,21);assert.equal(source.licence,'CC0');assert.equal(source.transportSHA256,'63c318d1e8991a5b92619630d982e331e1fbc47e9611e6074d64d88f3599a3a0');
 assert.deepEqual(source.transportLinks.filter(x=>x.location===1).map(x=>[x.id,x.bridgeInventoryId]),[[786165,4048664],[657559,4048785]]);
 const id=O.GARDENA_OPEN_ROUTES[0],local=([x,z])=>({x:x-source.origin[0],z:source.origin[1]-z,y:2040}),w=source.windows[0],a=local(w.line[1]),b=local(w.line[2]),dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz),mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2},crossing=[{x:mid.x-dz/n*1.5,y:2040,z:mid.z+dx/n*1.5},{x:mid.x+dz/n*1.5,y:2040,z:mid.z-dx/n*1.5}];
 assert.equal(O.planGardenaOpenRoadRoofGuard('sim-sella-pordoi-campolongo-forward',source.origin,[a,b]),null);assert.equal(O.planGardenaOpenRoadRoofGuard(id,[source.origin[0]+1,source.origin[1]],[a,b]),null);assert(!O.planGardenaOpenRoadRoofGuard(id,source.origin,crossing).isOpenSpan(0));
});
test('runtime guard uses independent synthetic OFF, version pin and source attribution',async()=>{
 const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));
 assert(ride.includes("localTestParams?.get('qaGardenaOpenRoof')!=='off'"));assert(ride.includes('simulated-sella-open-road-roof.mjs?v=3')&&sw.includes('/assets/simulated-sella-open-road-roof.mjs?v=3'));assert(ride.includes('Provincia Autonoma di Bolzano TransportNetwork CC0'));assert(ride.includes('openRoadSourceGuard,automaticRoofRows:sellaAutomaticRoofRows'));assert(ride.includes('cuts.isShelteredAt(simulatedRenderStations.rowAtStation(s)'));
});