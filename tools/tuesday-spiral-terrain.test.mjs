import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const root=process.env.VRIDE_TEST_ROOT||new URL('../',import.meta.url).href;
const base=root.startsWith('file:')?root:`file:///${root.replaceAll('\\','/')}/`;
const THREE=await import(new URL('assets/vendor/three/0.160.0/build/three.module.js',base));
const {WORLD_TUESDAY_LOOP}=await import(new URL('assets/world-tuesday-loop.js',base));
const {createNativeLoop}=await import(new URL('assets/native-loop-region.mjs',base));
const {buildTuesdaySpiralTerrain}=await import('../assets/tuesday-spiral-terrain.mjs');
const src=WORLD_TUESDAY_LOOP.points, xs=src.map(p=>p[0]),zs=src.map(p=>p[2]),cx=(Math.max(...xs)+Math.min(...xs))/2,cz=(Math.max(...zs)+Math.min(...zs))/2;
const p=src.map(([x,y,z])=>[x-cx,y+100,z-cz]),road=[];
for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/5));for(let j=0;j<n;j++)road.push(a.map((x,k)=>x+(b[k]-x)*j/n));}road.push(p.at(-1));
const loop=createNativeLoop(THREE,road,{id:'world-tuesday'}),pts=loop.samples,N=pts.length;
const rights=pts.map((p,i)=>{const a=pts[(i-1+N)%N],b=pts[(i+1)%N],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);return {x:-dz/n,z:dx/n};});
const coarse={x0:-1700,z0:-1700,step:3400/173,nx:173,nz:173};
// Deliberately coarse and steep but continuous backing. It must not alter source height.
const ground=(x,z)=>100+.015*x+.03*z,terrain=buildTuesdaySpiralTerrain({THREE,points:pts,rights,coarseGrid:coarse,coarseHeightAt:ground,fbm:()=>.5});
test('Native spiral exact length, 11 successively shorter source ramps, physically closed',()=>{assert.ok(Math.abs(loop.lengthM-13789.780857694075)<1e-8);assert.deepEqual(loop.sample(0),loop.sample(loop.lengthM));assert.equal(WORLD_TUESDAY_LOOP.climbs[0].summitMeters,6800);assert.equal(WORLD_TUESDAY_LOOP.sourceProfile.maxMeters,416.8);let count=0,lengths=[],start=null;for(let s=25;s<6800;s+=5){const grade=(loop.sample(s+25).y-loop.sample(s-25).y)*2;if(grade>=4&&start===null)start=s;if(grade<4&&start!==null){if(s-start>=40){count++;lengths.push(s-start);}start=null;}}assert.equal(count,11);assert.ok(lengths.every((v,i)=>!i||v<lengths[i-1]));});
test('Fine terrain gives support and no intrusion at all sampled native road centers and edges',()=>{const before=JSON.stringify(road);for(let i=0;i<N;i++){const p=pts[i],r=rights[i];for(const d of [-3.45,0,3.45]){const h=terrain.heightAt(p.x+r.x*d,p.z+r.z*d),gap=p.y-h;assert.ok(gap>=.04&&gap<.25,`${i} ${d} gap ${gap}`);}}assert.equal(JSON.stringify(road),before);});
test('Patch boundary matches the coarse terrain and is absent beyond it',()=>{const {ox,oz,size}=terrain;for(let j=0;j<=100;j++){const v=size*j/100;for(const [x,z] of [[ox+v,oz],[ox+v,oz+size],[ox,oz+v],[ox+size,oz+v]])assert.ok(Math.abs(terrain.heightAt(x,z)-ground(x,z))<1e-4);}assert.equal(terrain.heightAt(ox-1,oz),null);assert.ok(terrain.audit.vertices<400000);});
import {planMountainDeathScenery} from '../assets/mountain-death-scenery.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
test('Mountain scenery also grounds on the actual source-aligned spiral terrain, not just a synthetic flat fixture',()=>{
 const samples=pts.map((p,i)=>({...p,segmentId:'death',kind:'road',segmentProgressMeters:i}));samples.push({...samples[0],segmentProgressMeters:samples.length});
 const idx=makeRoadIndex(samples),nearest=(x,z,r)=>idx.nearest(x,z,r),ground=(x,z)=>terrain.heightAt(x,z);
 const plan=planMountainDeathScenery({frameAt:m=>loop.sample(m),length:loop.lengthM,ground,nearest,detail:35});
 assert.ok(plan.rocks.length>100&&plan.grasses.length>50);assert.ok(plan.rocks.some(r=>r.kind==='outcrop'));assert.ok(plan.rocks.some(r=>r.snow));
 for(const rock of plan.rocks)for(const p of rock.base){assert.ok(p[1]<ground(p[0],p[2]));assert.ok(nearest(p[0],p[2],38).d>=5.2);}
 for(const grass of plan.grasses)for(const blade of grass.blades)for(const p of blade.base)assert.ok(p[1]<ground(p[0],p[2]));
 for(const station of [1000,3500,6700,6805,8000])assert.ok(plan.rocks.some(r=>Math.abs(r.station-station)<65),station);
});
