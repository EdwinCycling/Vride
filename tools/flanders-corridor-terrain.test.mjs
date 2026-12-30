import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFlandersCorridorField,buildFlandersCorridorFields} from '../assets/flanders-corridor-terrain.mjs';
const chain=(id,y,z)=>Array.from({length:501},(_,i)=>({x:8700+i*2.4,z,y,segmentId:id,kind:'gpx-route',segmentProgressMeters:i*2.4,tx:1,tz:0}));

test('separate steep sections keep independent, aligned terrain boundaries',()=>{
 const first=chain('tuesday-flanders-route',103.5,6630);
 const second=chain('tuesday-flanders-route',44,5477).map(p=>({...p,segmentProgressMeters:p.segmentProgressMeters+8000}));
 const base=(x,z)=>-25+x*.001+z*.002;
 const fields=buildFlandersCorridorFields({coarseHeightAt:base,coarseGrid:{x0:-20000,z0:-20000,step:40,nx:1000,nz:1000},worldSamples:[...first,...second]});
 assert.equal(fields.length,2);
 for(const field of fields){
  const {x0,x1,z0,z1}=field.hole;
  for(const [x,z] of [[x0,(z0+z1)/2],[x1,(z0+z1)/2],[(x0+x1)/2,z0],[(x0+x1)/2,z1]])
   assert.ok(Math.abs(field.heightAt(x,z)-base(x,z))<.00002);
 }
 assert.equal(fields[0].heightAt(8700,5477),null);
 assert.ok(fields[1].heightAt(8700,5477)<44);
});
test('bounded synthetic terrain restores the measured Flanders road without moving source or foreign levels',()=>{
 const samples=[...chain('tuesday-flanders-route',103.5,6630),...chain('bay-to-pienza-high',326,6641),...chain('test-lower-route',8,6670)];
 const before=JSON.stringify(samples),base=()=>-25,field=buildFlandersCorridorField({coarseHeightAt:base,coarseGrid:{x0:-20000,z0:-20000,step:40,nx:1000,nz:1000},worldSamples:samples});
 assert.ok(field);assert.equal(JSON.stringify(samples),before);for(const m of [9200,9250,9277,9300,9350])for(const d of [-3.25,0,3.25]){const h=field.heightAt(m,6630+d);assert.ok(h<103.5 && h>103.35,`${m}/${d}: ${h}`);}
 assert.ok(field.heightAt(9277,6670)<8);assert.ok(field.heightAt(9277,6641)<326);assert.equal(field.heightAt(field.hole.x0,6630),-25);assert.equal(field.heightAt(field.hole.x0-1,6630),null);assert.ok(field.audit.changed>0);assert.ok(field.audit.maxRaise<129);
});
test('fine tile matches coarse boundary on nonconstant planar terrain and avoids a new floating edge',()=>{
 const samples=chain('tuesday-flanders-route',103.5,6630),base=(x,z)=>-25+(x-9277)*.026+(z-6630)*.014;
 const field=buildFlandersCorridorField({coarseHeightAt:base,coarseGrid:{x0:-19300,z0:-19300,step:43,nx:1000,nz:1000},worldSamples:samples});
 for(let t=0;t<=20;t++){let f=t/20,x=field.hole.x0+(field.hole.x1-field.hole.x0)*f,z=field.hole.z0+(field.hole.z1-field.hole.z0)*f;for(const [a,b] of [[x,field.hole.z0],[x,field.hole.z1],[field.hole.x0,z],[field.hole.x1,z]])assert.ok(Math.abs(field.heightAt(a,b)-base(a,b))<.00002);}
 assert.ok(field.step<=3.5);assert.ok(field.grid<350);
});

test('world renderer mounts the same bounded terrain field it uses for surface sampling and excludes the coarse tile',async()=>{
 const {readFileSync}=await import('node:fs');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.ok(ride.includes("import {buildFlandersCorridorTerrain} from './assets/flanders-corridor-terrain.mjs?v=5'"));
 assert.ok(ride.includes('flandersCorridorTerrain=buildFlandersCorridorTerrain({THREE,noise:{fbm},coarseHeightAt:baseMeshH'));
 assert.ok(ride.includes('flandersCorridorTerrain.heightAt(x,z)'));
 assert.ok(ride.includes('flandersCorridorTerrain?.hole.contains(x,z)'));
 assert.ok(ride.includes('flandersCorridorTerrain.mount(scene,terrainMat,tGeo)'));
 assert.ok(sw.includes('/assets/flanders-corridor-terrain.mjs'));
});
