import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {planSimulatedCutWidths} from '../assets/simulated-road-structures.mjs';
import {makeSimulatedTerrainCutIndex} from '../assets/simulated-terrain-cut.mjs';
import {makeSellaRenderGround,planAuditedSellaFillets,makeSellaRenderStations,sellaRawRights} from '../assets/simulated-sella-fillets.mjs';
import {graphicsProfile} from '../assets/graphics-settings.js';
import {planSimulatedPordoi} from '../assets/simulated-pordoi.mjs';
import {planSimulatedSellaValley} from '../assets/simulated-sella-valley.mjs';
import {planSellaWoodland} from '../assets/simulated-sella-woodland.mjs';
import {planSellaVillageExpansion} from '../assets/simulated-sella-village-expansion.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {planSellaRidge} from '../assets/simulated-sella-ridge.mjs';
import {planSellaRoadsideRelief} from '../assets/simulated-sella-roadside-relief.mjs';
import {planSellaEastFlank} from '../assets/simulated-sella-east-flank.mjs';
import {planSellaGroundRetention} from '../assets/simulated-sella-retain-ground.mjs';
import {planSellaNearCutDatum} from '../assets/simulated-sella-near-cut-datum.mjs';
import {planLowerPordoiDerivedProfile,prepareLowerPordoiCandidate} from '../assets/simulated-sella-lower-pordoi.mjs';
import {planSellaPastureFlocks} from '../assets/simulated-sella-pasture.mjs';
import {mountPordoiCoppi,planPordoiCoppi,PORDOI_COPPI} from '../assets/simulated-pordoi-coppi.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
function dem(r){const g=r.cells,W=g+1,step=r.size/g,half=r.size/2,H=r.h;return(x,z)=>{let ix=(x+half)/step,iz=(z+half)/step,a=Math.floor(ix),b=Math.floor(iz),u=ix-a,v=iz-b,k=b*W+a;return(H[k]*(1-u)+H[k+1]*u)*(1-v)+(H[k+W]*(1-u)+H[k+W+1]*u)*v;};}
const rows=(a,s)=>a.map(([x,y,z],i)=>({x,y,z,segmentId:'simulated',segmentProgressMeters:s.stationAtRow(i)}));
test('current complete Sella source and exact render-axis/cut guards in both directions',async()=>{
 for(const direction of ['forward','reverse']){
 const id='sim-sellaronda-'+direction,r=await loadSimulatedRoute(id,{fetcher}),g=makeSellaRenderGround(r,dem(r),graphicsProfile(85).terrainDensity),baseline=planAuditedSellaFillets(r.road,r.stations,{ground:g,origin:r.terrainOriginEPSG25832,id,loop:true}),lower=prepareLowerPordoiCandidate(r,baseline,graphicsProfile(85).terrainDensity,g,planLowerPordoiDerivedProfile(r),makeSellaRenderGround(r,dem(r),1)),f=lower?.fillet??baseline,routeRoad=lower?.profile.road??r.road,routeStations=lower?.stations??r.stations,st=makeSellaRenderStations(f,routeStations),P=rows(f.points,st),R=sellaRawRights(f.points,true),index=makeRoadIndex(P),raw=makeRoadIndex(rows(routeRoad,routeStations)),n=Math.round(r.cells*graphicsProfile(85).terrainDensity),grid={x0:-r.size/2,z0:-r.size/2,nx:n,nz:n,step:r.size/n},lowerGround=(x,z)=>lower?.terrain.heightAt(x,z)??g(x,z),widths=planSimulatedCutWidths(P,R,lowerGround,index.nearest,r.length,st.stationAtRow,{loop:true}),pos=new Float32Array((n+1)*(n+1)*3);for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=grid.x0+i*grid.step,z=grid.z0+j*grid.step;pos.set([x,g(x,z),z],(j*(n+1)+i)*3);}const ret=planSellaGroundRetention({id,points:P,widths,grid,positions:pos,length:r.length,stationAtRow:st.stationAtRow}),cut=makeSimulatedTerrainCutIndex(P,R,{...grid,widths,retainSpan:ret?.retainSpan}),clearance=(x,z,padding)=>{const near=index.nearest(x,z,24);if(!near)return true;const i=Math.round(st.rowAtStation(near.segmentProgressMeters));return near.d>(near.side<0?widths.left[i]:widths.right[i])+padding;};
 lower?.terrain.attachCut(cut);const ridge=planSellaRidge({id,origin:r.terrainOriginEPSG25832,points:rows(routeRoad,routeStations),ground:g,sourceBaseline:dem(r),grid,cut,detail:85}),side=planSellaRoadsideRelief({origin:r.terrainOriginEPSG25832,ground:g,grid,cut,blockedCells:ridge?.cells,detail:85}),flank=planSellaEastFlank({id,origin:r.terrainOriginEPSG25832,points:rows(routeRoad,routeStations),ground:g,grid,cut,blockedRidge:ridge?.cells,blockedSide:side?.cells,detail:85}),datum=planSellaNearCutDatum({origin:r.terrainOriginEPSG25832,ground:g,grid,cut,points:P,rights:R,widths,rawPoints:rows(routeRoad,routeStations),rawRights:sellaRawRights(routeRoad,true),existing:[ridge,side,flank],detail:85}),ground=(x,z)=>lower?.terrain.heightAt(x,z)??ridge?.heightAt(x,z)??side?.heightAt(x,z)??flank?.heightAt(x,z)??datum?.heightAt(x,z)??g(x,z);
 const valley=planSimulatedSellaValley({origin:r.terrainOriginEPSG25832,nearest:raw.nearest,ground,clearance,detail:85}),pordoi=planSimulatedPordoi({origin:r.terrainOriginEPSG25832,road:routeRoad,stations:routeStations,nearest:raw.nearest,ground,clearance}),w=planSellaWoodland({origin:r.terrainOriginEPSG25832,nearest:index.nearest,ground,grid,cut,clearance,excluded:(x,z)=>!!valley?.excludes(x,z)||!!pordoi?.excludes(x,z)}),v=planSellaVillageExpansion({origin:r.terrainOriginEPSG25832,nearest:index.nearest,ground,clearance,grid,cut,excluded:(x,z)=>!!valley?.excludes(x,z)||!!pordoi?.excludes(x,z)||!!w?.excludes(x,z,2),detail:85});
 const pasture=planSellaPastureFlocks({origin:r.terrainOriginEPSG25832,nearest:index.nearest,ground,clearance,excluded:(x,z,pad)=>!!valley?.excludes(x,z)||!!pordoi?.excludes(x,z)||!!w?.excludes(x,z,pad)||!!v?.excludes(x,z)});
 const q=planPordoiCoppi({id,origin:r.terrainOriginEPSG25832,nearest:index.nearest,ground,clearance,grid,cut,excluded:(x,z)=>!!valley?.excludes(x,z)||!!pordoi?.excludes(x,z)||!!w?.excludes(x,z,2)||!!v?.excludes(x,z)||!!pasture?.excludes(x,z,1)});
 console.log(direction,'anchor',q?.stationM,'clearance',q?.minRoadM,'relief',q?.groundReliefM,'lower source',!!lower,'fine owners',q?.samples.map(p=>[lower?.terrain.heightAt(p.x,p.z),ridge?.heightAt(p.x,p.z),side?.heightAt(p.x,p.z),flank?.heightAt(p.x,p.z),datum?.heightAt(p.x,p.z)]));assert(q,'current source site is rejected');assert.equal(q.samples.length,9);assert.equal(q.x,PORDOI_COPPI.epsg25832[0]-r.terrainOriginEPSG25832[0]);assert(q.samples.every(p=>clearance(p.x,p.z,1)));assert(q.groundReliefM<=.9);assert(q.minRoadM>=10);assert.equal(q.artworkReproduced,false);assert(q.samples.every(p=>p.y===ground(p.x,p.z)));const scene=new THREE.Scene(),doc={createElement:()=>({getContext:()=>({clearRect(){},beginPath(){},arc(){},stroke(){},moveTo(){},lineTo(){},fillText(){}})})},m=mountPordoiCoppi(THREE,scene,q,doc);scene.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(m.group);assert(box.min.y<q.groundMinM&&box.max.y-q.y<3);assert.equal(m.group.children.length,5);const front=m.group.children[3],back=m.group.children[4];assert.equal(front.material.side,THREE.FrontSide);assert.equal(back.rotation.y,Math.PI);m.update(q.x+660,q.z);assert(!m.group.visible);m.update(q.x,q.z);assert(m.group.visible);m.dispose();assert.equal(scene.children.length,0);
 }
});
test('fail closed on changed scope, obstruction, cut, or missing/steep ground',()=>{
 const o=[716527.4756763623,5155429.7860590685],base={id:'sim-sellaronda-forward',origin:o,nearest:()=>({d:14,segmentProgressMeters:32000}),ground:()=>2200,clearance:()=>true,grid:{x0:-10e3,z0:-10e3,step:100,nx:200,nz:200},cut:{cells:new Map()}};
 assert(planPordoiCoppi(base));for(const patch of [{id:'sim-ventoux'},{origin:[0,0]},{ground:()=>NaN},{ground:x=>x},{clearance:()=>false},{excluded:()=>true},{nearest:()=>({d:8,segmentProgressMeters:32000})}])assert.equal(planPordoiCoppi({...base,...patch}),null);
 const x=PORDOI_COPPI.epsg25832[0]-o[0],z=o[1]-PORDOI_COPPI.epsg25832[1],i=Math.floor((x+1e4)/100),j=Math.floor((z+1e4)/100),cut={cells:new Map([[j*200+i,[[{x:x-10,z:z-10},{x:x+10,z:z-10},{x,z:z+10}]]]])};assert.equal(planPordoiCoppi({...base,cut}),null);
});
