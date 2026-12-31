import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {mergeGeometries} from '../assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {createCoastHabitat} from '../assets/simulated-coast-habitat.mjs';
import {planCoastFurniture,mountCoastFurniture} from '../assets/simulated-coast-furniture.mjs';
import {COAST_FURNITURE_META as source,COAST_FURNITURE_POINTS as old} from '../assets/simulated-coast-furniture-source.mjs';
import {COAST_EXTRA_FURNITURE_META as meta,COAST_EXTRA_FURNITURE_POINTS as extras} from '../assets/simulated-coast-extra-furniture-source.mjs';
import {planSimulatedCoastCity} from '../assets/simulated-coast-city.mjs';
import {COAST_KIJKDUIN_CITY_SOURCE} from '../assets/simulated-coast-kijkduin-city-source.mjs';
import {planCoastNorthCities,planCoastNorthNearCities} from '../assets/simulated-coast-north-cities.mjs';
import {planScheveningenLighthouse} from '../assets/simulated-coast-scheveningen-lighthouse.mjs';
import {planKeeperHomes} from '../assets/simulated-coast-keeper-homes.mjs';
import {planGedenknaald} from '../assets/simulated-coast-gedenknaald.mjs';
import {planSimulatedCoastHarbour} from '../assets/simulated-coast-harbour.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
const ids=JSON.parse(await readFile(new URL('../assets/simulated-routes/index.json',import.meta.url),'utf8')).routes.filter(r=>r.region==='coast').map(r=>r.id);
function fixture(r,id){
 const idx=makeRoadIndex(r.road.map(([x,y,z],i)=>({x,y,z,segmentId:'simulated',segmentProgressMeters:r.stations.stationAtRow(i)}))),half=r.size/2,g=r.cells,w=g+1,step=r.size/g,ground=(x,z)=>{const fx=(x+half)/step,fz=(z+half)/step;if(fx<0||fz<0||fx>=g||fz>=g)return NaN;const ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,k=iz*w+ix,h=r.h;return u+v<=1?h[k]+(h[k+1]-h[k])*u+(h[k+w]-h[k])*v:h[k+w+1]+(h[k+w]-h[k+w+1])*(1-u)+(h[k+1]-h[k+w+1])*(1-v);};
 const origin=r.terrainOriginEPSG28992,habitat=createCoastHabitat(origin),clearance=(x,z,padding)=>!idx.nearest(x,z,4.05+padding);
 return{id,origin,nearest:idx.nearest,ground,clearance,habitat,road:r.road,stations:r.stations};
}
test('one context-approved BGT point ID, source hash, live route shape/paving/owners test',async()=>{
 assert.equal(meta.sourceManifestSHA256,source.sourceManifestSHA256);
 assert.equal(extras.length,1);assert.deepEqual(extras[0],[78102.62,456824.89,'mailbox','G0518.107e75757e2b46c88e61c5284c7d5466']);
 assert.equal(new Set([...old,...extras].map(p=>p[3])).size,1149);
 // Compare exact production planner against the earlier full, native-reviewed
 // six-source candidate. Replace only the imported data; all planner code is identical.
 const original=await readFile(new URL('../assets/simulated-coast-furniture.mjs',import.meta.url),'utf8');
 const full=[
 [74318.30,453060.36,'posterColumn','G0518.fcb8ea5528deb4fae0402a0a313c2f1b'],
 [74423.43,453106.37,'mailbox','G0518.fcb8ea552459b4fae0402a0a313c2f1b'],
 [75110.42,454007.48,'mailbox','G0518.88550e198ff04d7a8d2e072c969e34a3'],
 ...extras,
 [78302.01,457767.36,'mailbox','G0518.08d6e6f19953653ae0502a0a313c2ff8'],
 [79163.19,458645.67,'mailbox','G0518.08d6e6f1996c653ae0502a0a313c2ff8']
 ];
 const transformed=original.replace(/^import .*extraPoints.*;$/m,`const extraPoints=${JSON.stringify(full)};`).replace('./simulated-coast-furniture-source.mjs',new URL('../assets/simulated-coast-furniture-source.mjs',import.meta.url).href);
 const fullPlanner=(await import('data:text/javascript;base64,'+Buffer.from(transformed).toString('base64'))).planCoastFurniture;
 let count=0;for(const id of ids){
  const r=await loadSimulatedRoute(id,{fetcher}),f=fixture(r,id);
  const owners=[planSimulatedCoastCity(f),planSimulatedCoastCity({...f,sourceData:COAST_KIJKDUIN_CITY_SOURCE}),planCoastNorthCities(f),planCoastNorthNearCities(f),planScheveningenLighthouse(f),planKeeperHomes(f),planGedenknaald(f),planSimulatedCoastHarbour(f)];
  const excluded=(x,z)=>owners.some(p=>!!p?.excludes?.(x,z));
  const plan=planCoastFurniture({...f,excluded}),newItems=plan.items.filter(p=>extras.some(a=>a[3]===p.id));
  const prior=fullPlanner({...f,excluded});
  const held=new Set(full.filter(p=>p[3]!==extras[0][3]).map(p=>p[3]));
  assert.deepEqual(plan.items,prior.items.filter(p=>!held.has(p.id)),`all existing and chosen owners/matrices identical ${id}`);
  count+=newItems.length;assert.equal(newItems.length,plan.stats.additionalAccepted);
  for(const p of newItems){
   const a=extras.find(a=>a[3]===p.id);assert.deepEqual(a.slice(0,2),p.sourceRD);
   const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
   for(const [x,z] of [[0,0],[-p.width/2,-p.depth/2],[-p.width/2,p.depth/2],[p.width/2,-p.depth/2],[p.width/2,p.depth/2]]){
    const X=p.x+x*c+z*s,Z=p.z-x*s+z*c;
    assert.equal(f.habitat.at(X,Z),9);assert.ok(f.clearance(X,Z,.30)&&!excluded(X,Z));assert.ok(f.ground(X,Z)>=p.y);
   }
  }
  console.log(id,JSON.stringify(newItems.map(p=>({id:p.id,type:p.type,station:p.station,d:p.d,rd:p.sourceRD}))));
 }
 assert.ok(count>=4);
});
test('new models inside reserved footprint, existing batches and no duplicate owner identity',()=>{
 const scene=new T.Scene(),items=[{id:'m',type:'mailbox',x:10,y:2,z:5,yaw:0,tint:1},{id:'p',type:'posterColumn',x:12,y:2,z:9,yaw:0,tint:1}],batches=[];
 mountCoastFurniture(T,mergeGeometries,scene,{items,stats:{}},{registerDensity:m=>batches.push(m)});
 assert.equal(batches.length,2);
 for(const m of batches){const mail=m.name.includes('mailbox'),g=m.geometry;g.computeBoundingBox();const b=g.boundingBox,w=mail?.66:.88,d=mail?.44:.88,h=mail?1.43:2.24;
  assert.ok(b.min.x>=-w/2-.00001&&b.max.x<=w/2+.00001&&b.min.z>=-d/2-.00001&&b.max.z<=d/2+.00001&&b.min.y>=-.00001&&b.max.y<=h+.00001);
  assert.ok(g.attributes.position.count/3<=700);
 }
});
