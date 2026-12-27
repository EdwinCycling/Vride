import {readFile} from 'node:fs/promises';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {mergeGeometries} from '../assets/vendor/three/0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {mountSimulatedScenery} from '../assets/simulated-scenery.mjs';
import {makeSimulatedSellaPine} from '../assets/simulated-sella-conifer.mjs';
import {planAuditedCoastFillets,makeCoastRenderStations} from '../assets/simulated-coast-fillets.mjs';
import {planSimulatedCutWidths} from '../assets/simulated-road-structures.mjs';
import {makeSimulatedTerrainCutIndex} from '../assets/simulated-terrain-cut.mjs';
import {createCoastHabitat} from '../assets/simulated-coast-habitat.mjs';
import {applySceneryDensity} from '../assets/scenery-density.mjs';
import {franceForestOutsideCut} from '../assets/simulated-france-forest.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
export async function inspectGenericTrees(id,detail=75,{withCuts=false,mount=mountSimulatedScenery,coastHabitat=undefined}={}){
 const r=await loadSimulatedRoute(id,{fetcher}),g=r.cells,w=g+1,step=r.size/g,half=r.size/2,region=r.simulation.region;
 const ground=(x,z)=>{const f=v=>Math.min(g-1e-6,Math.max(0,(v+half)/step)),fx=f(x),fz=f(z),ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz,k=iz*w+ix,h=r.h;return u+v<=1?h[k]+(h[k+1]-h[k])*u+(h[k+w]-h[k])*v:h[k+w+1]+(h[k+w]-h[k+w+1])*(1-u)+(h[k+1]-h[k+w+1])*(1-v);};
 const ctrl=r.road.map(([x,y,z])=>({x,y,z}));const fillet=region==='coast'?planAuditedCoastFillets(r.road,r.stations,{ground}):null,actual=fillet?fillet.points.map(([x,y,z])=>({x,y,z})):ctrl;
 const nearest=makeRoadIndex(actual.map((p,i)=>({...p,segmentId:'r',segmentProgressMeters:i})),128).nearest,scene=new THREE.Scene(),entries=[],density=[];
 const grid={x0:-half,z0:-half,step,nx:g,nz:g},stations=fillet?makeCoastRenderStations(fillet,r.stations):r.stations;
 let cut=null;
 if(withCuts){const rights=actual.map((p,i)=>{const a=actual[Math.max(0,i-1)],b=actual[Math.min(actual.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;return {x:-dz/n,z:dx/n};});const widths=planSimulatedCutWidths(actual,rights,ground,nearest,r.length,stations.stationAtRow,{loop:false});cut=makeSimulatedTerrainCutIndex(actual,rights,{...grid,widths});}
 const clearance=(x,z)=>!cut||franceForestOutsideCut(x,z,3.5,grid,cut);
 const habitat=coastHabitat===undefined?(region==='coast'?createCoastHabitat(r.terrainOriginEPSG28992):null):coastHabitat;const layer=mount(THREE,mergeGeometries,scene,{points:ctrl,nearest,ground,region,detail,clearance,terrainOrigin:r.terrainOriginEPSG28992??r.terrainOriginEPSG2154??r.terrainOriginEPSG25832,pineGeometry:makeSimulatedSellaPine,sourceForestExcludes:()=>false,coastHabitat:habitat,registerDensity:(mesh,kind)=>density.push({mesh,maxCount:mesh.count,kind}),nearTreeLOD:{addEntry:e=>entries.push(e)}});
 const t=[],m=new THREE.Matrix4(),v=new THREE.Vector3(),s=new THREE.Vector3();layer.group.updateMatrixWorld(true);
 layer.group.traverse(o=>{if(!o.isInstancedMesh||!['pine','broad'].includes(o.userData.sceneryType))return;let radius=0;const pos=o.geometry.attributes.position;o.geometry.computeBoundingBox();for(let i=0;i<pos.count;i++)radius=Math.max(radius,Math.hypot(pos.getX(i),pos.getZ(i)));for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);s.setFromMatrixScale(m);const height=o.geometry.boundingBox.max.y*s.y,d=nearest(v.x,v.z,30)?.d??30;t.push({x:v.x,y:v.y+.10,z:v.z,kind:o.userData.sceneryType,height,radius:radius*s.x,d});}});
 const full=density.reduce((n,p)=>n+p.mesh.count,0);applySceneryDensity(density,{sceneryDensity:.35,propDensity:.35});const reduced=density.reduce((n,p)=>n+p.mesh.count,0);applySceneryDensity(density,{sceneryDensity:1,propDensity:1});const restored=density.reduce((n,p)=>n+p.mesh.count,0);
 const peak=Math.max(...t.map(p=>p.y)),treeLine=region==='coast'?300:2150,keys=new Set(t.map(p=>`${Math.round(p.x*100)}:${Math.round(p.z*100)}`));
 return {id,detail,total:t.length,registered:entries.length,peak,aboveTreeLine:t.filter(p=>p.y>treeLine).length,canopyRoadEnvelope:t.filter(p=>p.d<p.radius+3.5).length,duplicateRoots:t.length-keys.size,habitat:layer.stats.habitat,forbiddenRoots:habitat?t.filter(p=>[1,2,3,7,8,9,10].includes(habitat.at(p.x,p.z))).length:null,density:{full,reduced,restored},cutEnvelope:cut?t.filter(p=>!franceForestOutsideCut(p.x,p.z,p.radius,grid,cut)).length:null,minHeight:Math.min(...t.map(p=>p.height)),maxHeight:Math.max(...t.map(p=>p.height)),trees:t,entries};
}
if(process.argv[1]?.endsWith('simulated-tree-inventory.mjs'))for(const id of ['sim-galibier-north-forward','sim-galibier-north-reverse','sim-glandon-north-forward','sim-sellaronda-forward','sim-sellaronda-reverse','sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken']){const {trees,entries,...summary}=await inspectGenericTrees(id,75,{withCuts:process.argv.includes("--cuts")});console.log(JSON.stringify(summary));}
