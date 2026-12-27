import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeValleyBaseHeight} from '../assets/native-loop-region.mjs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const noise=new Function(html.slice(html.indexOf('const hash = (x, y)'),html.indexOf('const smooth = (a, b, x)'))+';return {fbm,ridged};')();
const smooth=(a,b,v)=>{const u=Math.max(0,Math.min(1,(v-a)/(b-a)));return u*u*(3-2*u);};
function old(x,z,{fbm,ridged,sunFlat}) {const r=Math.hypot(x,z)||1;return 40+(fbm(x/300+5,z/300+9)-.5)*110+(fbm(x/60,z/60,4)-.5)*14+(ridged(x/120+7,z/120+3,3)-.25)*14+smooth(720,1500,r)*(1-.92*smooth(.55,.95,(x*sunFlat.x+z*sunFlat.z)/r))*(90+fbm(x/420+40,z/420,5)*400+ridged(x/300+11,z/300+5)*300+ridged(x/75,z/75,3)*55);}
test('Native fictitious valley ridge softening retains exact inner landscape, lower ridge angular acceleration and mountain envelope',()=>{
const ctx={...noise,sunFlat:{x:.8,z:.6}},s=3200/192,stats={old2:0,new2:0,oldMax:-Infinity,newMax:-Infinity,oldMin:Infinity,newMin:Infinity,maxDelta:0,meanDelta:0,n:0};
for(let x=-1600;x<=1600;x+=s)for(let z=-1600;z<=1600;z+=s){const a=old(x,z,ctx),b=nativeValleyBaseHeight(x,z,ctx),r=Math.hypot(x,z);assert.ok(Number.isFinite(b));if(r<=720){assert.equal(b,a);continue;}if(r<1100||Math.max(Math.abs(x),Math.abs(z))>1400)continue;for(const [dx,dz] of [[s,0],[0,s]]){const ad=old(x-dx,z-dz,ctx)-2*a+old(x+dx,z+dz,ctx),bd=nativeValleyBaseHeight(x-dx,z-dz,ctx)-2*b+nativeValleyBaseHeight(x+dx,z+dz,ctx);stats.old2+=ad*ad;stats.new2+=bd*bd;stats.n++;}stats.oldMax=Math.max(stats.oldMax,a);stats.newMax=Math.max(stats.newMax,b);stats.oldMin=Math.min(stats.oldMin,a);stats.newMin=Math.min(stats.newMin,b);stats.maxDelta=Math.max(stats.maxDelta,Math.abs(a-b));stats.meanDelta+=Math.abs(a-b);}
stats.oldRms=Math.sqrt(stats.old2/stats.n);stats.newRms=Math.sqrt(stats.new2/stats.n);stats.meanDelta/=stats.n/2;console.log('Native Valley ridge CPU',stats);
assert.ok(stats.newRms<stats.oldRms*.85);assert.ok(stats.newMax>stats.oldMax*.9);assert.ok(stats.maxDelta<65);
});
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {VALLEY_NATIVE,VALLEY_FRAME,VALLEY_CONNECTOR_IDS} from '../assets/native-valley-world.mjs';
import {buildNativeValleyTerrain,valleyRegionBase} from '../assets/native-valley-terrain.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples} from '../assets/world-roadbed.js';
test('Native and coarse terrain share exact candidate height closure; actual source route stays supported',()=>{
const ctx={...noise,sunFlat:{x:.8,z:.6}},sunDir={x:.4,y:.75,z:.5},g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),fs=new WeakMap(),h=(p,d)=>{if(!fs.has(p))fs.set(p,createElevationProfileSampler(p));return fs.get(p)(d);},samples=makeRoadSamples(g.segments,h),coarse=(x,z)=>valleyRegionBase(x,z,ctx,35),t=buildNativeValleyTerrain({THREE,noise:ctx,sunDir,coarseHeightAt:coarse,coarseGrid:{x0:-21000,z0:-21000,step:50,nx:840,nz:840},worldSamples:samples});
let biggestPositive=-Infinity,biggestNegative=Infinity,n=0;for(let d=0;d<VALLEY_NATIVE.lengthM;d+=3){const p=VALLEY_FRAME.toWorld(VALLEY_NATIVE.sample(d)),v=t.heightAt(p.x,p.z)-p.y;biggestPositive=Math.max(biggestPositive,v);biggestNegative=Math.min(biggestNegative,v);assert.ok(v<=.02);n++;}console.log('Native Valley exact-noise road samples',n,biggestNegative,biggestPositive);
for(let z=t.hole.z0;z<=t.hole.z1;z+=50){assert.ok(Math.abs(t.heightAt(t.hole.x0,z)-coarse(t.hole.x0,z))<.002);assert.ok(Math.abs(t.heightAt(t.hole.x1,z)-coarse(t.hole.x1,z))<.002);}
assert.ok([...t.geometry.attributes.normal.array,...t.geometry.attributes.color.array].every(Number.isFinite));
});
