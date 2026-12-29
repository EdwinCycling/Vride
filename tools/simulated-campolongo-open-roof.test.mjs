import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';import {graphicsProfile} from '../assets/graphics-settings.js';import * as S from '../assets/simulated-sella-fillets.mjs';import * as L from '../assets/simulated-sella-lower-pordoi.mjs';import * as W from '../assets/simulated-road-structures.mjs';import * as O from '../assets/simulated-sella-open-road-roof.mjs';import {makeRoadIndex} from '../assets/world-roadbed.js';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))}),density=graphicsProfile(85).terrainDensity,hash=b=>createHash('sha256').update(Buffer.from(b.buffer,b.byteOffset,b.byteLength)).digest('hex');
const source=O.CAMPOLONGO_OPEN_SOURCE;
const proofs={
 'sim-sellaronda-forward':{station:44426,rawRoofRows:41,roofSpans:28,camera:[4186.541652245416,1816.3995144054686,950.8179225894758],q:[-.0331472925999274,-.13851132378174924,-.004638611916862197,.9897951068064005],pixels:[[450,25],[650,35],[830,60],[900,100],[1100,65],[650,125]]},
 'sim-sellaronda-reverse':{station:7075,rawRoofRows:42,roofSpans:29,camera:[4199.856520503773,1817.6939639217749,941.0471066756122],q:[-.07229975378740472,.698379670884343,.07126791998032406,.7084909770027532],pixels:[[450,25],[650,35],[830,60],[250,60],[650,125]]},
 'sim-sella-pordoi-campolongo-forward':{station:12235,rawRoofRows:14,roofSpans:12},
 'sim-sella-campolongo-pordoi-reverse':{station:1040,rawRoofRows:14,roofSpans:12}
};
async function fixture(id,detail=85,gardena=false){
 const r=await loadSimulatedRoute(id,{fetcher}),g=r.cells,w=g+1,step=r.size/g,half=r.size/2,H=r.h,d=graphicsProfile(detail).terrainDensity,dem=(x,z)=>{const f=v=>Math.min(g-1e-6,Math.max(0,(v+half)/step)),a=f(x),b=f(z),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*w+i;return(H[k]*(1-u)+H[k+1]*u)*(1-v)+(H[k+w]*(1-u)+H[k+w+1]*u)*v;},base=S.makeSellaRenderGround(r,dem,d),f=S.planAuditedSellaFillets(r.road,r.stations,{ground:base,origin:r.terrainOriginEPSG25832,id,loop:r.loop,additional:true});
 let p=f,raw=r.road,stations=r.stations,ground=base,mask=null;
 if(r.lowerPordoiRelease){const derived=L.planLowerPordoiDerivedProfile(r),l=L.prepareLowerPordoiCandidate(r,f,d,base,derived,S.makeSellaRenderGround(r,dem,1));assert(l);ground=(x,z)=>l.terrain.heightAt(x,z)??base(x,z);p=l.fillet;raw=l.profile.road;stations=l.stations;mask=L.planLowerPordoiStructures({before:r.road,after:raw,loop:r.loop,groundBefore:base,groundAfter:ground,referenceGround:l.referenceGround,allowUpperTail:true})?.roof;assert(mask);}
 const rights=S.sellaRawRights(p.points,r.loop),P=p.points.map(([x,y,z])=>({x,y,z}));mask??=W.planSimulatedAutomaticRoofs(raw.map(([x,y,z])=>({x,y,z})),S.sellaRawRights(raw,r.loop),ground);const roofs=S.mapSellaRawMask(mask,stations,p.renderStations),previous=O.planSellaVerifiedOpenRoofGuard(id,r.terrainOriginEPSG25832,P,{campolongo:false,gardena}),guard=O.planSellaVerifiedOpenRoofGuard(id,r.terrainOriginEPSG25832,P,{gardena}),camp=O.planCampolongoOpenRoadRoofGuard(id,r.terrainOriginEPSG25832,P);assert(camp);
 const index=makeRoadIndex(P.map((v,i)=>({...v,segmentId:'simulated',segmentProgressMeters:p.renderStations[i],kind:'connector'}))),widths=W.planSimulatedCutWidths(P,rights,ground,index.nearest,r.stations.lengthM,i=>p.renderStations[i],{loop:r.loop,foldGuardAtSpan:W.sourceSupplementaryCutFoldGuard(id,r.terrainOriginEPSG25832)});
 return{r,p,P,rights,ground,mask,roofs,previous,guard,camp,widths};
}
function meshes(g){const nonroof=[],roofs=[];for(const m of g.children){const p=m.geometry?.attributes.position?.array;if(!p)continue;if(m.material?.color?.getHexString()==='625e55'){for(let i=0;i<p.length;i+=9)roofs.push(Array.from(p.slice(i,i+9)).join(','));}else nonroof.push([m.name,hash(p),m.geometry.attributes.normal?hash(m.geometry.attributes.normal.array):null,m.instanceMatrix?hash(m.instanceMatrix.array):null]);}return{nonroof,roofs};}
const roofObjects=g=>g.children.filter(m=>m.material?.color?.getHexString()==='625e55');
function dispose(g){const done=new Set();for(const m of g.children)for(const x of [m.geometry,m.material])if(x&&!done.has(x)){x.dispose();done.add(x);}}
for(const id of Object.keys(proofs))test(id+': exact physical roof removal, source walls, pavement, shelter and other structures unchanged',async()=>{
 const q=await fixture(id),{r,p,P,rights,ground,mask,roofs,previous,guard,camp,widths}=q,f=proofs[id];assert.equal(mask.reduce((v,n)=>v+n,0),f.rawRoofRows);assert.equal(camp.stats.sourceId,265116);assert(camp.stats.maxDistanceM<=4.5);
 const before=JSON.stringify(P),beforeWidths=JSON.stringify(widths),a=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:previous}),b=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:guard});assert.equal(a.tunnelCount,f.roofSpans);assert.equal(a.tunnelCount-b.tunnelCount,12);
 const ma=meshes(a.group),mb=meshes(b.group);assert.deepEqual(ma.nonroof,mb.nonroof);const retained=new Set(ma.roofs);assert(mb.roofs.every(t=>retained.has(t)));assert(mb.roofs.length<ma.roofs.length);assert.equal(JSON.stringify(P),before);assert.equal(JSON.stringify(widths),beforeWidths);
 let removed=0;for(let i=0;i<P.length-1;i++){const fraction=(i+.5)/(P.length-1),old=a.isShelteredAt(fraction),fixed=b.isShelteredAt(fraction);assert.equal(fixed,old&&!camp.isOpenSpan(i));if(old&&!fixed){removed++;assert(guard.isOpenSpan(i));}}
 assert.equal(removed,12);const idx=S.makeSellaRenderStations(p,r.stations).rowAtStation(f.station);assert(a.isShelteredAt(idx/(P.length-1)));assert(!b.isShelteredAt(idx/(P.length-1)));
 if(f.camera){const camera=new T.PerspectiveCamera(62,1360/900,.05,9000);camera.position.fromArray(f.camera);camera.quaternion.fromArray(f.q);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);a.group.updateMatrixWorld(true);b.group.updateMatrixWorld(true);const ray=new T.Raycaster();for(const [x,y] of f.pixels){ray.setFromCamera(new T.Vector2(x/1289*2-1,1-y/853*2),camera);const hit=ray.intersectObjects(roofObjects(a.group),false)[0];assert(hit&&hit.distance>8&&hit.distance<14);assert(!ray.intersectObjects(roofObjects(b.group),false).some(h=>h.distance<20),'native black overhead ray remains');}}
 console.log({id,sourceSpans:camp.stats.sourceSpans,boundM:camp.stats.maxDistanceM,oldRoofs:a.tunnelCount,newRoofs:b.tunnelCount,removed,previousShelfStillProtected:!previous||guard.stats.sourceId===previous.stats.sourceId,screenRays:f.pixels?.length??0});dispose(a.group);dispose(b.group);
});
// Additional route-specific proof: identical Veneto source windows, no widening.
const variants={
 'sim-combo-sella-sella-pordoi-campolongo':24259.21,
 'sim-combo-sella-sella-pordoi-campolongo-return':1044.92,
 'sim-combo-sella-pordoi-campolongo-gardena':12250.31,
 'sim-combo-sella-pordoi-campolongo-gardena-return':16187.7,
 'sim-combo-sella-gardena-sella-pordoi-campolongo':35349.27,
 'sim-combo-sella-gardena-sella-pordoi-campolongo-return':1044.51,
 'sim-combo-sella-sella-pordoi-campolongo-gardena':24251.22,
 'sim-combo-sella-sella-pordoi-campolongo-gardena-return':16188.74,
 'sim-combo-sella-pordoi-campolongo-gardena-sella':12247.17,
 'sim-combo-sella-pordoi-campolongo-gardena-sella-return':27280.35,
 'sim-combo-sella-sella-pordoi-campolongo-gardena-sella':24246.18,
 'sim-combo-sella-sella-pordoi-campolongo-gardena-sella-return':27283.3,
 'sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi':12248.41,
 'sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi-return':39280.81,
 'sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo':50513.46,
 'sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo-return':1044.37,
 'sim-sella-pass-pordoi-campolongo-forward':2960.97
};
test('exact expanded ID allowlist',()=>assert.deepEqual(O.CAMPOLONGO_OPEN_ROUTES,[...Object.keys(proofs),...Object.keys(variants)]));
for(const [id,station] of Object.entries(variants))test(id+': 12 duplicate Campolongo roofs only, Gardena and all nonroof geometry unchanged',async()=>{
 const {r,p,P,rights,ground,roofs,previous,guard,camp,widths}=await fixture(id,85,true);assert(camp.stats.maxDistanceM<=4.5);assert.equal(camp.stats.sourceId,265116);
 const a=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:previous}),b=W.mountSimulatedCutWalls(T,new T.Scene(),P,rights,ground,{automaticRoofRows:roofs,widths,safeCutNormals:true,openRoadSourceGuard:guard});
 assert.equal(a.tunnelCount-b.tunnelCount,12);const ma=meshes(a.group),mb=meshes(b.group);assert.deepEqual(ma.nonroof,mb.nonroof);const retained=new Set(ma.roofs);assert(mb.roofs.every(t=>retained.has(t)));
 let removed=0;for(let i=0;i<P.length-1;i++){const f=(i+.5)/(P.length-1),old=a.isShelteredAt(f),fixed=b.isShelteredAt(f);assert.equal(fixed,old&&!camp.isOpenSpan(i));if(old&&!fixed){removed++;assert(guard.isOpenSpan(i));}}assert.equal(removed,12);
 const idx=S.makeSellaRenderStations(p,r.stations).rowAtStation(station);assert(a.isShelteredAt(idx/(P.length-1)));assert(!b.isShelteredAt(idx/(P.length-1)));
 console.log({id,boundM:camp.stats.maxDistanceM,oldRoofs:a.tunnelCount,newRoofs:b.tunnelCount,removed});dispose(a.group);dispose(b.group);
});
test('exact source attribution and official road classification, no route/datum or perpendicular-crossing expansion',()=>{
 assert.equal(source.id,265116);assert.equal(source.sede,1);assert.equal(source.flgSt,0);assert.equal(source.licence,'IODL 2.0');assert.equal(source.sourceSHA256,'2a5a9058c4b2c7b37fd576d9a245fc0ae21cfdac6f52f1b40ef2bfc6baba0600');
 const id=O.CAMPOLONGO_OPEN_ROUTES[0],local=([x,z])=>({x:x-source.origin[0],z:source.origin[1]-z,y:1815}),w=source.windows[0],a=local(w.line[4]),b=local(w.line[5]),dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz),mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2},crossing=[{x:mid.x-dz/n*3,y:1815,z:mid.z+dx/n*3},{x:mid.x+dz/n*3,y:1815,z:mid.z-dx/n*3}];
 assert.equal(O.planCampolongoOpenRoadRoofGuard('sim-sella-gardena-sella-forward',source.origin,[a,b]),null);assert.equal(O.planCampolongoOpenRoadRoofGuard(id,[source.origin[0]+1,source.origin[1]],[a,b]),null);assert(!O.planCampolongoOpenRoadRoofGuard(id,source.origin,crossing).isOpenSpan(0));assert(!O.planCampolongoOpenRoadRoofGuard(id,source.origin,[a,{x:5000,y:1815,z:a.z}]).isOpenSpan(0));
});
test('runtime guard uses independent synthetic OFF, version pin and propagated source attribution',async()=>{
 const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));
 assert(ride.includes("localTestParams?.get('qaCampolongoOpenRoof')!=='off'"));assert(ride.includes('simulated-sella-open-road-roof.mjs?v=4')&&sw.includes('/assets/simulated-sella-open-road-roof.mjs?v=4'));assert(ride.includes('source.authority')&&ride.includes('source.metadata'));assert(ride.includes('openRoadSourceGuard,automaticRoofRows:sellaAutomaticRoofRows'));assert(ride.includes('cuts.isShelteredAt(simulatedRenderStations.rowAtStation(s)'));
});
