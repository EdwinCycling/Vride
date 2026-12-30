import {createHash} from 'node:crypto';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {buildTuesdaySpiralTerrain} from '../assets/tuesday-spiral-terrain.mjs';
const rights=points=>points.map((_,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;return{x:-dz/n,z:dx/n};});
const circle=({cx=0,cz=0,rx=80,rz=60,n=120,twists=1}={})=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2*twists;return{x:cx+rx*Math.cos(a),z:cz+rz*Math.sin(a),y:80+i*.2+Math.cos(a)*4};});
const line=(id,x,z,dx,dz,y)=>{const points=Array.from({length:50},(_,i)=>({x:x+dx*i,z:z+dz*i,y:y+i*.15})),n=Math.hypot(dx,dz);return{id,points,rights:points.map(()=>({x:-dz/n,z:dx/n}))};};
const fixture=(name,points,connectors,center={x:0,z:0})=>({name,args:{THREE,points,rights:rights(points),connectors,center,coarseGrid:{x0:center.x-320,z0:center.z-320,step:20,nx:32,nz:32},coarseHeightAt:(x,z)=>86+.01*x-.04*z,fbm:(x,z)=>.5+.25*Math.sin(x*.31)*Math.cos(z*.27)}});
export const fixtures=[fixture('parallel passages and two connector owners',circle({n:160,twists:2}),[line('north',-100,30,4,0,85),line('south',-100,-30,4,0,83)]),fixture('translated negative bucket boundaries / symmetric ties',circle({cx:-325,cz:45,rx:75,rz:77,n:144}),[line('same-height-east',-275,-50,0,4,91),line('same-height-west',-375,-50,0,4,91)],{x:-325,z:45})];
const sha=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
export function digest(t){const material=new THREE.MeshBasicMaterial(),group=t.mesh(material),first=group.children[0].geometry,attributes={};for(const [k,v] of Object.entries(first.attributes))attributes[k]=sha(v.array);const tiles=group.children.map(c=>({i:sha(c.geometry.index.array),bounds:c.geometry.boundingSphere.toJSON?.()??[...c.geometry.boundingSphere.center,c.geometry.boundingSphere.radius],casts:c.castShadow,receives:c.receiveShadow}));for(const c of group.children)c.geometry.dispose();material.dispose();return {heights:sha(t.heights),field:sha(t.field),attributes,tiles: createHash('sha256').update(JSON.stringify(tiles)).digest('hex'),count:tiles.length,audit:t.audit};}
export const candidate=buildTuesdaySpiralTerrain;
import test from 'node:test';
import assert from 'node:assert/strict';
// Ordered hashes and audits of baseline 0c23b88 before second-query pruning.
const goldens=[
 {heights:'beb75dafcc53e0c1d173329b48b89a701d8ad95753f4b7fa1aeb15e45d8a0630',field:'a6921e548111b233fea4dde741ddf9282370861905c685aa1e6ac21a10b0c243',attributes:{position:'3fd5f021ee1d008ce556986ea4a686c040986512ad7bd62d91b3ba90aec1c8dc',uv:'32091a4a7e272a82a2b481e70d5c58a7b4818c9d350d49588806f80ffe4f98d2',normal:'548829eeea1eb557db8678c115758dc1c0905cfc364466f6b6bff3a6f26e716a',color:'6e4119518d99e2610e9f1dcad54bc80658ac77a5b02a3704ea057bb2646cefe2',aMix:'df120b0d0e670ce4719448694ecafbd852f83cd481b3495e002ffc8991acd339',aShade:'99e33b5782817951596ca260a2ace913190acd091e8960de3025a16124d8ac73'},tiles:'c8829e52b400295e7dd4a69004eb11c8ccd8793a5610597d769e1b9c7d8846d1',count:25,audit:{vertices:55225,grid:234,spacing:1.5384615384615385,coarseCells:18,fit:{changed:1955,deepest:15.975316556036718},sourceUnchanged:true}},
 {heights:'99e0f875c6173fe5aed6a3bfbca0e4f998bec79351454784b409e727a81dc19c',field:'39e718acf37f98706f9858d6d0f06e8e32a1a5a68ae3712b316d363a6aa8d42b',attributes:{position:'00f183731877b97111118b011e2b4c0993ce7af8485cb0e0365873c96405cb68',uv:'a17f64198350c291fbeb90b0a86df9589f05eb4d9f2737671dbb092881d5fc2f',normal:'16934cd35738079b2ef068b5e509995e4a4e2531f1916becd79737d09ec845f4',color:'6313b1b0a0f200add3ccff3075dc6b0085a9bf4b14034018c3f0c52f1b28e36c',aMix:'f2f962d3adeec885815cbff4ad0b3b4498f13ec223455fb2423650f896351266',aShade:'99e33b5782817951596ca260a2ace913190acd091e8960de3025a16124d8ac73'},tiles:'baf2d2b2153d5cf9ff7d76eaa63c2e17de28162795ba19bf185202c7e08f1d41',count:25,audit:{vertices:55225,grid:234,spacing:1.5384615384615385,coarseCells:18,fit:{changed:139,deepest:9.851938830242519},sourceUnchanged:true}},
];
for(const [i,f] of fixtures.entries())test(`spiral terrain buffers, geometry, tile bounds, and audit exact: ${f.name}`,()=>assert.deepEqual(digest(candidate(f.args)),goldens[i]));

import {readFileSync} from 'node:fs';
test('both actual spiral terrain entry points and shell use the updated source pin',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.equal((page.match(/\.\/assets\/tuesday-spiral-terrain\.mjs\?v=2/g)||[]).length,2);
 assert(!page.includes("import('./assets/tuesday-spiral-terrain.mjs')"));
 assert(sw.includes("'/assets/tuesday-spiral-terrain.mjs?v=3'"));assert(!sw.includes("'/assets/tuesday-spiral-terrain.mjs'"));
});
