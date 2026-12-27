import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';import {makeRoadIndex} from '../assets/world-roadbed.js';import {planSimulatedCutWidths} from '../assets/simulated-road-structures.mjs';import {makeSimulatedTerrainCutIndex} from '../assets/simulated-terrain-cut.mjs';
import {glandonFullSourceAt,glandonFullProtectedRect,glandonFullTerrainBudget,glandonFullWaterBounds,planSimulatedGlandonFullRelativeTerrain,mountSimulatedGlandonFullRelativeTerrain} from '../assets/simulated-glandon-full-relative-terrain.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
async function fixture(id,g=619){const r=await loadSimulatedRoute(id,{fetcher}),w=g+1,step=r.size/g,half=r.size/2,grid={x0:-half,z0:-half,step,nx:g,nz:g},originalG=r.cells,originalW=originalG+1,originalStep=r.size/originalG;
 const demH=(x,z)=>{const f=v=>Math.min(originalG-1e-6,Math.max(0,(v+half)/originalStep)),fx=f(x),fz=f(z),ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,k=iz*originalW+ix,h=r.h;return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+originalW]*(1-u)+h[k+originalW+1]*u)*v;};
 const h=g===originalG?r.h:new Float32Array(w*w);if(g!==originalG)for(let iz=0;iz<w;iz++)for(let ix=0;ix<w;ix++)h[iz*w+ix]=demH(-half+ix*step,-half+iz*step);
 const ground=(x,z)=>{const f=v=>Math.min(g-1e-6,Math.max(0,(v+half)/step)),fx=f(x),fz=f(z),ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,k=iz*w+ix,a=h[k],b=h[k+w],c=h[k+w+1],d=h[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const points=r.road.map(([x,y,z])=>({x,y,z})),rows=points.map((q,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;return {...q,tx:dx/n,tz:dz/n,segmentId:'simulated',segmentProgressMeters:r.stations.stationAtRow(i),kind:'connector'};}),rights=rows.map(({tx,tz})=>({x:-tz,z:tx})),nearest=makeRoadIndex(rows).nearest,widths=planSimulatedCutWidths(points,rights,ground,nearest,r.length,r.stations.stationAtRow,{loop:false}),cut=makeSimulatedTerrainCutIndex(points,rights,{...grid,widths});return {r,h,origin:r.terrainOriginEPSG2154,points,ground,grid,cut};}


import {FRANCE_FOREST_COVER_SOURCE as source} from '../assets/simulated-france-forest-source.mjs';
import {planSimulatedFranceForest,franceForestBudget,franceForestOutsideCut,mountSimulatedFranceForest,makeFranceForestPineProxy,makeFranceForestBroadleaf} from '../assets/simulated-france-forest.mjs';
import {makeSimulatedSellaPine} from '../assets/simulated-sella-conifer.mjs';
import {planSimulatedHuezFarRelativeTerrain,combineRelativeTerrainPlans} from '../assets/simulated-huez-far-relative-terrain.mjs';

test('complete attributed source coverage, representative integer lattice and class counts only',()=>{
 assert.equal(source.sourceJobs.length,9);assert.equal(source.sourceJobs.reduce((a,j)=>a+j.numberMatched,0),2289);assert.equal(source.individualTreesSurveyed,false);assert.equal(source.sourceAbsoluteElevationImported,false);assert(source.sourceLicense.includes('Licence Ouverte'));let count=0;for(const r of source.regions){const b=Buffer.from(r.anchors,'base64');assert.equal(b.length,r.anchorCount*5);const seen=new Set(),counts={};for(let k=0;k<b.length;k+=5){const x=b.readInt16LE(k),z=b.readInt16LE(k+2),c=b[k+4];assert(c>=1&&c<=5);assert(!seen.has(x+':'+z));seen.add(x+':'+z);counts[c]=(counts[c]??0)+1;assert(Math.abs(x-Math.round(x/16)*16)<=3&&Math.abs(z-Math.round(z/16)*16)<=3);}assert.deepEqual(counts,r.anchorClasses);count+=r.anchorCount;}assert.equal(count,87144);
});
test('exact triangle cut-circle guard rejects interior and edge overlap, accepts outside',()=>{const grid={x0:0,z0:0,nx:1,nz:1,step:10},cut={nx:1,cells:new Map([[0,[[{x:1,z:1},{x:8,z:1},{x:1,z:8}]]]])};assert(!franceForestOutsideCut(2,2,.1,grid,cut));assert(!franceForestOutsideCut(4,5.5,.4,grid,cut));assert(franceForestOutsideCut(9,9,.5,grid,cut));});
const water=[-9774.986203499055,-4138.765832212074,-7632.4781096296065,-1429.4];
async function planFixture(id,detail){const g=detail<45?553:detail>=90?660:619,f=await fixture(id,g),base=f.ground,params={...f,detail,protectedRects:[water]},glandon=planSimulatedGlandonFullRelativeTerrain(params),huez=planSimulatedHuezFarRelativeTerrain(params),both=combineRelativeTerrainPlans(glandon,huez),ground=(x,z)=>both?.heightAt(x,z)??base(x,z),clearance=(x,z,padding)=>franceForestOutsideCut(x,z,padding,f.grid,f.cut);const start=performance.now(),p=planSimulatedFranceForest({...params,ground,clearance});return {f,p,ground,ms:performance.now()-start};}
function verify(q,detail){const {f,p,ground}=q;assert(p);const b=franceForestBudget(detail),index=makeRoadIndex(f.points.map((p,i)=>({...p,segmentId:'r',segmentProgressMeters:f.r.stations.stationAtRow(i)})),128),seen=new Set(),bins=new Map();assert(p.stats.total>100);for(const r of p.regions){const rb=r.region==='galibier'?franceForestBudget(100):b;assert(r.near<=rb.near&&r.mid<=rb.mid&&r.far<=rb.far);assert(r.pine>0&&r.broad>0);}
 for(const a of p.roots){assert(!seen.has(a.x+','+a.z));seen.add(a.x+','+a.z);assert.equal(a.y,ground(a.x,a.z));assert(Number.isFinite(a.y));assert(p.excludes(a.x,a.z));assert(franceForestOutsideCut(a.x,a.z,a.radius+2,f.grid,f.cut));assert(![water].some(b=>a.x+a.radius>=b[0]&&a.x-a.radius<=b[2]&&a.z+a.radius>=b[1]&&a.z-a.radius<=b[3]));const rb=a.region==='galibier'?franceForestBudget(100):b,hit=index.nearest(a.x,a.z,rb.farM),d=hit?.d;assert(d>=a.radius+7&&d<=rb.farM);const km=Math.floor(hit.segmentProgressMeters/1000);bins.set(km,(bins.get(km)??0)+1);}
 assert(bins.size>=8);console.log(f.r.simulation.id,'detail',detail,JSON.stringify(p.stats),'regions',JSON.stringify(p.regions),'kmBins',JSON.stringify([...bins].sort((a,b)=>a[0]-b[0])),'ms',Math.round(q.ms));
}
for(const [id,d] of [['sim-glandon-north-forward',35],['sim-glandon-north-forward',75],['sim-glandon-north-reverse',75],['sim-huez-classic-rifnel-forward',75],['sim-huez-classic-rifnel-reverse',75],['sim-huez-classic-rifnel-forward',100],['sim-marmotte-glandon',75]])test('actual France route source/slope/whole cut guard '+id+' '+d,async()=>{const q=await planFixture(id,d);verify(q,d);if(d===75&&id==='sim-marmotte-glandon')assert.deepEqual(q.p.regions.map(r=>r.region),['glandon','huez','galibier']);});
test('actual THREE full-volume proxy/high meshes with grounded trunk, bounded owner LOD',async()=>{
 for(const [g,radius] of [[makeFranceForestPineProxy(THREE),3.4],[makeFranceForestPineProxy(THREE,1),3.4],[makeSimulatedSellaPine(THREE,75),3.4],[makeSimulatedSellaPine(THREE,75,{variant:1}),3.4],[makeFranceForestBroadleaf(THREE,false),4],[makeFranceForestBroadleaf(THREE,true),4],[makeFranceForestBroadleaf(THREE,false,1),4],[makeFranceForestBroadleaf(THREE,true,1),4]]){const pos=g.attributes.position;for(let i=0;i<pos.count;i++)assert(Math.hypot(pos.getX(i),pos.getZ(i))<=radius);g.computeBoundingBox();assert(g.boundingBox.min.y<-.05&&g.boundingBox.max.y>5);assert(g.attributes.position.count>100);assert(g.attributes.position.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite));g.dispose();}
 const q=await planFixture('sim-huez-classic-rifnel-forward',75);verify(q,75);const scene=new THREE.Scene(),m=mountSimulatedFranceForest(THREE,scene,q.p),v=new THREE.Vector3(),mat=new THREE.Matrix4(),expected=new Map(q.p.roots.map(p=>[p.x+','+p.z,p]));scene.updateMatrixWorld(true);assert(m.stats.templates<=8);assert(m.stats.storedMatrices<=q.p.stats.total+q.p.stats.near);assert(m.stats.instancedBytes<=m.stats.storedMatrices*76);
 for(const chunk of m.group.children)for(const obj of chunk.children){assert(obj.isInstancedMesh);for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(obj.matrixWorld);const p=expected.get(Math.round(v.x)+','+Math.round(v.z));assert(p);assert(Math.abs(v.y-(p.y-.10))<.001);}}
 for(const p of [q.p.roots[0],q.p.roots.at(-1),{x:0,z:0}]){m.update(p.x,p.z);const vis=new Set();let highTriangles=0;for(const chunk of m.group.children)if(chunk.visible)for(const obj of chunk.children)if(obj.visible){if(obj.userData.forestDetail)highTriangles+=(obj.geometry.index?.count??obj.geometry.attributes.position.count)/3*obj.count;for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(obj.matrixWorld);const k=Math.round(v.x)+','+Math.round(v.z);assert(!vis.has(k),'source tree proxy and detail both visible');vis.add(k);}}assert(highTriangles<=q.p.budget.maxHighTriangles);}
 console.log('actual THREE mount',JSON.stringify(m.stats));m.dispose();assert.equal(scene.children.length,0);
});
import {mergeGeometries} from '../assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import {mountSimulatedScenery} from '../assets/simulated-scenery.mjs';
test('generic source replacement only rejects actually overlapping trees/houses; unchanged elsewhere',()=>{
 const points=Array.from({length:250},(_,i)=>({x:i*8,z:0})),args={points,nearest:()=>null,ground:()=>700,region:'france',detail:75,clearance:()=>true};
 const original=mountSimulatedScenery(THREE,mergeGeometries,new THREE.Scene(),args),same=mountSimulatedScenery(THREE,mergeGeometries,new THREE.Scene(),{...args,sourceForestExcludes:()=>false});
 const fingerprint=m=>{const a=[];m.group.traverse(o=>{if(o.isInstancedMesh)a.push(sha(Buffer.from(o.instanceMatrix.array.buffer)));});return a;};assert.deepEqual(fingerprint(original),fingerprint(same));assert.deepEqual(same.stats.sourceForestSuppressed,{trees:0,houses:0});
 // Exclusion callback represents actual new crowns near a single half of the route.
 const r=mountSimulatedScenery(THREE,mergeGeometries,new THREE.Scene(),{...args,sourceForestExcludes:(_x,z)=>z>0});assert(r.stats.sourceForestSuppressed.trees>0);const v=new THREE.Vector3(),mat=new THREE.Matrix4();r.group.updateMatrixWorld(true);r.group.traverse(o=>{if(!o.isInstancedMesh||!['pine','broad','house'].includes(o.userData.sceneryType))return;for(let i=0;i<o.count;i++){o.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(o.matrixWorld);assert(v.z<=0);}});
});

test('near tree anchors match tiled fallback positions, including negative world coordinates',()=>{
 const trees=[],kinds=new Set();
 const points=Array.from({length:250},(_,i)=>({x:i*8-1300,z:-510}));
 const model=mountSimulatedScenery(THREE,mergeGeometries,new THREE.Scene(),{
  points,nearest:()=>null,ground:()=>700,region:'france',detail:30,
  nearTreeLOD:{addEntry:entry=>trees.push(entry)},roadsideDetail:{add:(_,kind)=>kinds.add(kind)}
 });
 assert.ok(trees.length>10&&kinds.has('scrub'));
 model.group.updateMatrixWorld(true);
 for(const {mesh,index,worldPosition} of trees){
  const matrix=new THREE.Matrix4();
  mesh.getMatrixAt(index,matrix);
  const position=new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
  assert.ok(position.distanceTo(new THREE.Vector3(...worldPosition))<.001);
 }
});


import {createNearTreeLayer,TREE_NEAR_TRIANGLE_BUDGET} from '../assets/near-tree-lod.mjs';
import {floraLibrary} from '../assets/flora-library.mjs';
test('mapped forest pairs share one species entry and restore exact worlds through live detail transitions',async()=>{
 const raw=await readFile(new URL('../assets/flora-trees.bin',import.meta.url));
 const scene=new THREE.Scene(),lod=createNearTreeLayer(THREE,scene,{detail:30,treePack:floraLibrary(THREE,Uint8Array.from(raw).buffer)}),q=await planFixture('sim-glandon-north-forward',100),mounted=mountSimulatedFranceForest(THREE,scene,q.p,{nearTreeLOD:lod});
 scene.updateMatrixWorld(true);assert.equal(mounted.stats.lodRegistered,q.p.roots.length);
 const pairs=[],m4=new THREE.Matrix4(),v=new THREE.Vector3();for(const chunk of mounted.group.children){for(const mesh of chunk.children){if(mesh.userData.forestDetail)continue;const paired=chunk.children.find(d=>d.userData.forestDetail&&d.instanceMatrix.array.length===mesh.instanceMatrix.array.length&&d.userData.forestKind===mesh.userData.forestKind&&d.instanceMatrix.array.every((a,k)=>a===mesh.instanceMatrix.array[k]));if(paired){pairs.push({chunk,mesh,paired,original:mesh.instanceMatrix.array.slice()});}}}
 assert(pairs.length>0);const {mesh,paired,original}=pairs[0];mesh.getMatrixAt(0,m4);v.setFromMatrixPosition(m4).applyMatrix4(mesh.matrixWorld);const p=lod.probe(v.x,v.z,1)[0];assert(p&&Math.abs(v.y-p.y)<.001);assert(p.height>=5&&p.height<=16);assert.equal(q.p.roots.filter(p=>p.y>2350).length,0);
 for(const n of [30,55,85,90,100,30]){mounted.update(v.x,v.z);lod.setDetail(n);lod.update(v.x,v.z,{force:true});const active=lod.probe(v.x,v.z,1)[0];assert(active);if(n>=80){assert(active.hidden);assert(lod.stats().species.length);assert(lod.stats().triangles<=TREE_NEAR_TRIANGLE_BUDGET);assert.equal(mesh.instanceMatrix.array[0],0);assert.equal(paired.instanceMatrix.array[0],0);}else{assert(!active.hidden);assert.deepEqual(mesh.instanceMatrix.array,original);assert.deepEqual(paired.instanceMatrix.array,original);}}
 mounted.dispose();assert.equal(lod.probe(v.x,v.z,1).length,0);lod.dispose();
});
