import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {buildNativeValleyTerrain} from '../assets/native-valley-terrain.mjs';
import {planSettlementKit,ALPINE_VALLEY_HAMLET} from '../assets/ride-settlement-kit.js';
const js=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),noiseImplementation=js.slice(js.indexOf('const hash = (x, y)'),js.indexOf('const smooth = (a, b, x)'));
const funcs=new Function(noiseImplementation+';return {fbm,ridged};')();const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(79),THREE.MathUtils.degToRad(-24)),sunFlat=new THREE.Vector3(sunDir.x,0,sunDir.z).normalize();
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m)},samples=makeRoadSamples(graph.segments,h),ix=makeRoadIndex(samples),terrain=buildNativeValleyTerrain({THREE,noise:{...funcs,sunFlat},sunDir,coarseHeightAt:()=>40,coarseGrid:{x0:-9000,z0:-11000,step:25,nx:400,nz:440},worldSamples:samples});
const plan=planSettlementKit({samples,segments:graph.segments,ground:terrain.heightAt,near:ix.nearest,isWater:(x,z)=>terrain.heightAt(x,z)===null});const alpine=plan.filter(s=>s.style==='alpine');assert.equal(alpine.length,1);const site=alpine[0];assert.equal(site.id,ALPINE_VALLEY_HAMLET[0]);assert.ok(site.objects.filter(o=>o.kind==='house').length>=2);assert.ok(site.objects.some(o=>o.kind==='barn'));assert.ok(site.objects.every(o=>o.y-o.base<=1.55));assert.ok(site.yard.paths.some(p=>p.kind==='walk'));console.log(JSON.stringify(alpine.map(s=>({id:s.id,station:s.station,x:s.x,z:s.z,side:s.side,objects:s.objects,paths:s.yard.paths.map(p=>p.kind),fences:s.yard.fences.length,plants:s.yard.plants.length})),null,2));
import {mountSettlementKit} from '../assets/ride-settlement-kit.js';
const T={...THREE,TextureLoader:class{load(){return new THREE.Texture();}}},scene=new THREE.Scene(),layer=mountSettlementKit(T,scene,alpine);layer.setDetail(100);layer.update({x:site.x,z:site.z},0);scene.updateMatrixWorld(true);
const group=scene.getObjectByName('alpine hamlet '+site.id);assert.ok(group&&group.visible);const arch=group.children.filter(g=>g.name==='alpine house'||g.name==='alpine barn');assert.equal(arch.length,4);let meshes=0,instances=0;
for(const g of arch){g.traverse(o=>{if(o.isMesh){meshes++;instances+=o.isInstancedMesh?o.count:1;assert.ok(o.geometry.getAttribute('position').count>=3);assert.ok(o.matrixWorld.elements.every(Number.isFinite));}});const bounds=new THREE.Box3().setFromObject(g);assert.ok(bounds.max.y-bounds.min.y>5&&bounds.max.y-bounds.min.y<10);}
assert.ok(meshes>30&&meshes<100);assert.ok(instances>100);console.log('Native architecture CPU meshes',meshes,'instances',instances);
