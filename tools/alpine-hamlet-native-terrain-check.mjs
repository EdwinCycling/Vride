import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {buildNativeValleyTerrain} from '../assets/native-valley-terrain.mjs';
import {planSettlementKit,ALPINE_VALLEY_HAMLET,ALPINE_VALLEY_FARM} from '../assets/ride-settlement-kit.js';
const js=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),noiseImplementation=js.slice(js.indexOf('const hash = (x, y)'),js.indexOf('const smooth = (a, b, x)'));
const funcs=new Function(noiseImplementation+';return {fbm,ridged};')();const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(79),THREE.MathUtils.degToRad(-24)),sunFlat=new THREE.Vector3(sunDir.x,0,sunDir.z).normalize();
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)},samples=makeRoadSamples(graph.segments,h),ix=makeRoadIndex(samples),terrain=buildNativeValleyTerrain({THREE,noise:{...funcs,sunFlat},sunDir,coarseHeightAt:()=>40,coarseGrid:{x0:-9000,z0:-11000,step:25,nx:400,nz:440},worldSamples:samples});
const plan=planSettlementKit({samples,segments:graph.segments,ground:terrain.heightAt,near:ix.nearest,isWater:(x,z)=>terrain.heightAt(x,z)===null});const alpine=plan.filter(s=>s.style==='alpine');assert.equal(alpine.length,2);const farm=alpine.find(s=>s.id===ALPINE_VALLEY_FARM[0]);assert.ok(farm&&farm.objects.length===2&&farm.objects.some(o=>o.kind==='barn'));const site=alpine.find(s=>s.id===ALPINE_VALLEY_HAMLET[0]);assert.equal(site.id,ALPINE_VALLEY_HAMLET[0]);assert.ok(site.objects.filter(o=>o.kind==='house').length>=2);assert.ok(site.objects.some(o=>o.kind==='barn'));assert.ok(site.objects.every(o=>o.y-o.base<=1.55));assert.ok(site.yard.paths.some(p=>p.kind==='walk'));console.log(JSON.stringify(alpine.map(s=>({id:s.id,station:s.station,x:s.x,z:s.z,side:s.side,objects:s.objects,paths:s.yard.paths.map(p=>p.kind),fences:s.yard.fences.length,plants:s.yard.plants.length})),null,2));
import {mountSettlementKit} from '../assets/ride-settlement-kit.js';
const T={...THREE,TextureLoader:class{load(){return new THREE.Texture();}}},scene=new THREE.Scene(),layer=mountSettlementKit(T,scene,alpine);layer.setDetail(100);layer.update({x:site.x,z:site.z},0);scene.updateMatrixWorld(true);
const group=scene.getObjectByName('alpine hamlet '+site.id);assert.ok(group&&group.visible);const arch=group.children.filter(g=>g.name==='alpine house'||g.name==='alpine barn');assert.equal(arch.length,4);let meshes=0,instances=0;
for(const g of arch){g.traverse(o=>{if(o.isMesh){meshes++;instances+=o.isInstancedMesh?o.count:1;assert.ok(o.geometry.getAttribute('position').count>=3);assert.ok(o.matrixWorld.elements.every(Number.isFinite));}});const bounds=new THREE.Box3().setFromObject(g);assert.ok(bounds.max.y-bounds.min.y>5&&bounds.max.y-bounds.min.y<10);}
assert.ok(meshes>30&&meshes<100);assert.ok(instances>100);console.log('Native architecture CPU meshes',meshes,'instances',instances);
import {VALLEY_FRAME} from '../assets/native-valley-world.mjs';
import {nativeValleyContains} from '../assets/native-valley-terrain.mjs';
import {planNativeAlpineTrees,nativeAlpineYardAtlas,nativeYardBlocks} from '../assets/native-valley-tree-inventory.mjs';
let state=140437;const localRand=()=>((state=(state*1664525+1013904223)>>>0)/4294967296),rawTrees=[],rootCells=new Set();
for(let i=0;i<26000&&rawTrees.length<2100;i++){const x=(localRand()-.5)*2500,z=(localRand()-.5)*2500,p=VALLEY_FRAME.toWorld({x,z}),y=terrain.heightAt(p.x,p.z),nr=ix.nearest(p.x,p.z,120);if(nr&&nr.d<12||y>240||funcs.fbm(x/140+3,z/140+7,3)<.53)continue;const key=`${Math.floor(p.x/7)},${Math.floor(p.z/7)}`;if(rootCells.has(key))continue;rootCells.add(key);rawTrees.push([p.x,y,p.z,.9+localRand()*.7]);}
const inventory=planNativeAlpineTrees(rawTrees,{contains:nativeValleyContains,nearest:ix.nearest,occupied:alpine.flatMap(s=>s.objects),protectedLand:(x,z)=>alpine.some(s=>nativeYardBlocks(s,x,z))});
assert.ok(inventory.rows.length<=2100&&inventory.rows.length>1800);assert.ok(inventory.rows.every(r=>r.y<=240&&r.height>=3&&r.height<=22));assert.ok(Object.keys(inventory.stats.bySpecies).length>=6);assert.equal(inventory.stats.input,rawTrees.length);assert.equal(inventory.stats.input,inventory.stats.retained+inventory.stats.duplicate+inventory.stats.invalid+inventory.stats.protected+inventory.stats.aboveTreeLine);
const atlas=nativeAlpineYardAtlas(alpine);assert.equal(atlas.count,2);assert.equal(atlas.width,512);
const mask=(i,x,z)=>{const a=atlas.origins[i],px=Math.floor((x-a[0])/(atlas.span/atlas.size)),pz=Math.floor((z-a[1])/(atlas.span/atlas.size));return px<0||pz<0||px>=atlas.size||pz>=atlas.size?0:atlas.data[pz*atlas.width+i*atlas.size+px]};
for(let i=0;i<alpine.length;i++){assert.ok(alpine[i].objects.every(o=>mask(i,o.x,o.z)===255));assert.ok(alpine[i].yard.paths.every(p=>p.sections.every(q=>mask(i,q[1].x,q[1].z)===255)));assert.equal(mask(i,alpine[i].x,alpine[i].z),0);}
console.log('Native Valley dedicated tree seed CPU inventory',JSON.stringify(inventory.stats),'height range',Math.min(...inventory.rows.map(r=>r.height)),Math.max(...inventory.rows.map(r=>r.height)),'farm station',farm.station,'yard atlas masked pixels',atlas.data.filter(x=>x===255).length);
