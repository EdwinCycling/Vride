import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {SIMULATED_HUEZ_SOURCE} from '../assets/simulated-huez-source.mjs';
import {planSimulatedHuezScenery} from '../assets/simulated-huez-scenery.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
const load=id=>loadSimulatedRoute(id,{fetcher});
const source=SIMULATED_HUEZ_SOURCE;
function runtimeFixture(r){
 const roadIndex=makeRoadIndex(r.road.map(([x,y,z],i)=>({x,y,z,segmentId:'simulated',segmentProgressMeters:r.stations.stationAtRow(i)})));
 // Same triangle interpolation as ride.html's baseMeshH (not a bilinear guess).
 const ground=(x,z)=>{const g=r.cells,w=g+1,f=v=>Math.min(g-1e-6,Math.max(0,(v+r.size/2)/(r.size/g))),fx=f(x),fz=f(z),ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,k=iz*w+ix,h=r.h,a=h[k],b=h[k+w],c=h[k+w+1],d=h[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 return {origin:r.terrainOriginEPSG2154,nearest:roadIndex.nearest,ground,clearance:(x,z,padding)=>{const near=roadIndex.nearest(x,z,24);return !near||near.d>4.05+padding;}};
}

test('compact landmark data matches approved held public Huez packet exactly',async()=>{
 const raw=await readFile(new URL('../assets/beta-route-packages/france/huez417.json',import.meta.url));const original=JSON.parse(raw);
 assert.equal(createHash('sha256').update(raw).digest('hex'),source.sourceSha256);
 assert.deepEqual(source.church,original.sourceChurch);
 assert.equal(source.authoredCrowd.length,159);assert(source.sourceHeld&&!original.physicalRoadSupport&&!original.trainer);
 assert.deepEqual(source.authoredCrowd,original.sourceCrowd.flatMap(z=>z.anchors.filter(a=>a.authoredEventSpectator).map(a=>({xy:a.xy,zoneId:z.id,authoredEventSpectator:true}))));
});

test('Huez mapped church and authored crowd fit virtual route and directions without changing roads',async()=>{
 for(const id of ['sim-huez-classic-rifnel-forward','sim-huez-classic-rifnel-reverse','sim-marmotte-glandon','sim-marmotte-croix','sim-reverse-marmotte-glandon','sim-combo-marmotte-glandon-huez','sim-combo-marmotte-glandon-huez-return']){
  const real=await load(id),before=JSON.stringify(real.road),input=runtimeFixture(real),p=planSimulatedHuezScenery(input);
  assert(p?.church?.ring.length>=4,id+': church plan');assert(p.actors.length>0&&p.actors.length<=159,id+': safe crowd');assert(p.flags.length<=21);
  const [oe,on]=input.origin;assert.deepEqual(p.church.ring,source.church.sourceFootprintXYZ[0][0].slice(0,-1).map(([e,n])=>[e-oe,on-n]));
  for(const a of p.actors){assert(a.offset>=6);assert(Number.isFinite(a.y));assert.equal(a.y,input.ground(a.x,a.z));assert(a.footGround.every(Number.isFinite));assert(p.excludes(a.x,a.z));}
  assert(p.church.grounds.every(Number.isFinite));assert(p.church.roofMin>Math.max(...p.church.grounds));assert(p.excludes(...p.church.center));assert.equal(before,JSON.stringify(real.road));
 }
 for(const id of ['sim-telegraphe-north-forward','sim-glandon-north-forward','sim-sellaronda-forward','sim-coast-hoeken-noordwijk']){const r=await load(id);assert.equal(planSimulatedHuezScenery(runtimeFixture(r)),null,id);}
});

test('unsafe virtual source clearance suppresses rather than moves actors or church',async()=>{
 const r=await load('sim-huez-classic-rifnel-forward'),input=runtimeFixture(r);
 const p=planSimulatedHuezScenery({...input,clearance:()=>false});assert(p);assert.equal(p.church,null);assert.equal(p.actors.length,0);assert.equal(p.flags.length,0);assert.equal(p.excludes(...p.center),false);
});

test('only actual virtual French ride wires mapped scene into grounded scenery and current offline shell',async()=>{
 const [html,loader,scenery,sw]=await Promise.all(['../ride.html','../assets/simulated-routes.mjs','../assets/simulated-huez-scenery.mjs','../sw.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert(loader.includes("entry.region==='france'?[938000+region.centerX,6443000-region.centerZ]:null"));
 assert(html.includes('origin:real.terrainOriginEPSG2154,nearest:index.nearest,ground:meshH,clearance:outsideCut'));
 assert(html.includes('outsideCut(x,z,3.5)&&!huezPlan?.excludes(x,z)'));
 assert(html.includes('updateSimulatedScenery(pose.p.x,pose.p.z,uTime.value,st.s,pose.t.x,pose.t.z)'));
 const huez=html.match(/import\('\.\/assets\/(simulated-huez-scenery\.mjs\?v=\d+)'\)/),data=scenery.match(/from '\.\/(simulated-huez-source\.mjs\?v=\d+)'/);
 assert(huez&&data);assert(sw.includes('/assets/'+huez[1])&&sw.includes('/assets/'+data[1]));
 for(const path of ['scene/huez-church.mjs','scene/huez-dutch-crowd.mjs','sella/sella-roof-facets.mjs','croix/summit-monument.mjs'])assert(sw.includes('/assets/beta-route-packages/france/'+path),path);
});
