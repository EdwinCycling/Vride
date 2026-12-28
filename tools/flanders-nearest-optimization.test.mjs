import {createHash} from 'node:crypto';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {buildFlandersCorridorField,buildFlandersCorridorFields,buildFlandersCorridorTerrain} from '../assets/flanders-corridor-terrain.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const chain=(id,y,z,offset=0)=>Array.from({length:501},(_,i)=>({x:8700+i*2.4,z:z+Math.sin(i/50)*3,y:y+i*.02,segmentId:id,kind:'gpx-route',segmentProgressMeters:offset+i*2.4,tx:1,tz:0}));
const points=[...chain('tuesday-flanders-route',103.5,6630),...chain('tuesday-flanders-route',44,5477,8000),...chain('foreign-near',9,6670),...chain('foreign-near-2',120,5440)];
export const args={THREE,noise:{fbm:(x,z)=>.4+.3*Math.sin(x*z)},coarseHeightAt:(x,z)=>-25+x*.001+z*.002,coarseGrid:{x0:-20000,z0:-20000,step:40,nx:1000,nz:1000},worldSamples:points};
const sha=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
export const hashTerrain=t=>{const scene=new THREE.Scene(),mat=new THREE.MeshBasicMaterial(),meshes=t.mount(scene,mat),result={audit:t.audit,meshes:meshes.map(m=>({name:m.name,attr:Object.fromEntries(Object.entries(m.geometry.attributes).map(([k,v])=>[k,sha(v.array)])),indices:sha(m.geometry.index.array),receives:m.receiveShadow}))};for(const m of meshes)m.geometry.dispose();mat.dispose();return result;};
export const hashFields=fields=>fields.map(f=>({audit:f.audit,heights:sha(f.heights),grid:f.grid,W:f.W,step:f.step,hole:[f.hole.x0,f.hole.x1,f.hole.z0,f.hole.z1]}));
export const candidate=buildFlandersCorridorTerrain,candidateFields=buildFlandersCorridorFields;
const snapshot=v=>v?{...v}:null;
const tied=[...Array.from({length:64},(_,i)=>({x:i*3-96,z:-7,y:40+i*.5,segmentId:'left',kind:'road',segmentProgressMeters:i*3})),...Array.from({length:64},(_,i)=>({x:i*3-96,z:7,y:52+i*.5,segmentId:'right',kind:'road',segmentProgressMeters:i*3})),...Array.from({length:64},(_,i)=>({x:0,z:i*3-96,y:20+i*.5,segmentId:'cross',kind:'road',segmentProgressMeters:i*3}))];
test('memoized nearest preserves exact candidate order/ties/results with bounded cache and negative cells',()=>{
 const road=makeRoadIndex(tied,18),memo=road.memoizedNearestQueries({maxEntries:7,maxBuckets:31});
 for(let z=-160;z<=160;z+=6.5)for(let x=-160;x<=160;x+=5.5)for(const radius of [0,7,18,32,55,340]){
  assert.deepEqual(snapshot(memo.nearest(x,z,radius)),snapshot(road.nearest(x,z,radius)));const stats=memo.queryMemoStats();assert.ok(stats.entries<=7&&stats.buckets<=31);
 }
 assert.deepEqual(snapshot(memo.nearest(3,0,50)),snapshot(road.nearest(3,0,50)));
});
// Baseline 6edc1a6: both fields and every ordered mesh buffer, including the
// foreign lower/elevated road ownership and the separate tile boundaries.
const expectedFields=[{audit:{synthetic:true,sourceId:'tuesday-flanders-route',changed:69738,maxRaise:112.97047808554848,vertices:83521},heights:'6cfa692620f01f6bfde2c266f525ff089dcd155deacbb63c37534be988d3892a',grid:288,W:289,step:3.3333333333333335,hole:[8760,9720,6120,7080]},{audit:{synthetic:true,sourceId:'tuesday-flanders-route',changed:49314,maxRaise:66.87653533892453,vertices:83521},heights:'ed2f13aa31c5de9d4d01b40b2cb6b2f17fe37229a2f44a9f9a174fd5e15283ba',grid:288,W:289,step:3.3333333333333335,hole:[8200,9160,4960,5920]}];
const expectedMesh={audit:{synthetic:true,sourceId:'tuesday-flanders-route',changed:69738,maxRaise:112.97047808554848,vertices:167042,patches:2},meshes:[{name:'Flanders source-traced synthetic corridor terrain',attr:{position:'1c640931b13c72878205d3ac6921c4888269c6b1470bd4229778ab29a8265b37',uv:'02a067574a29d70821ab552cec5f2261b5c35c8e6c28ce750b0eb1f885756b31',color:'78c3e6a3c8f06ffdc479ee336b014ddb46be50852aaccff7c3b93b9d0f79b0cd',aMix:'d3282e27f058446c4ee8d7eb90519eeb303b2d38872626ef20a5744d3df1adc3',aShade:'728b2c7bf204c6e115130476dfa397f0c3f3df0324f8b34bd93351af234bf965',normal:'99459f0c3560a85b49bdf9eb2216e91c1aacd43c296c8e48478bb30ed8f59d0a'},indices:'566a08f7f721d83c3f4ec05f744002fdaca9f125a4c1ff6b10d175e5e6aaaf82',receives:true},{name:'Flanders source-traced synthetic corridor terrain',attr:{position:'b455a087de03ebcd3d8f9e27dca9cb0eb7f0080c5d1764abfabd25a8929cebf4',uv:'05e95138e9ba04fc575864e30cf7c7cc7a2cadc64b883df3187e35c97f4ca3fb',color:'d3cdefdabbc285d810c554edee089bc31450460bd9c0d14e6cc9f1ef36200c2c',aMix:'0cb4615ddc323f431b957eb78f97eed28f1bf2706234f06264b73fdeb510a1a8',aShade:'728b2c7bf204c6e115130476dfa397f0c3f3df0324f8b34bd93351af234bf965',normal:'c4761f5ead3777cdc2f9d80c25016aeeba39c4d28c7f672e998be9e2047210d8'},indices:'566a08f7f721d83c3f4ec05f744002fdaca9f125a4c1ff6b10d175e5e6aaaf82',receives:true}]};
test('Flanders memoized nearest produces exact baseline field, mesh, order and audit',()=>{assert.deepEqual(hashFields(candidateFields(args)),expectedFields);assert.deepEqual(hashTerrain(candidate(args)),expectedMesh);});
