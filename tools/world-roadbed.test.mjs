import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoadSamples, makeRoadIndex, fitRoadbed, buildVergeMask, auditRoadbed, vergeClear} from '../assets/world-roadbed.js';
import {terrainHeightAt} from '../assets/world-mountain-terrain.js';
const vertex=(x,y,z,id='test',kind='gpx-route',station=0)=>({x,y,z,segmentId:id,kind,segmentProgressMeters:station,tx:1,tz:0});
const heightAt=(profile,d)=>10+d/50;

test('straight two-point GPX closings supply continuous frames, even between endpoints',()=>{
 const s={id:'close',kind:'gpx-connector',lengthMeters:1770,mapPoints:[[0,0],[1770,0]],elevationProfile:[[0,10],[1770,45.4]]};
 const points=makeRoadSamples([s],heightAt);assert.ok(points.length>=444);assert.deepEqual([points[0].x,points.at(-1).x],[0,1770]);
 for(let i=1;i<points.length;i++)assert.ok(points[i].x-points[i-1].x<=4.001);
 const road=makeRoadIndex(points).nearest(888.3,1.9);assert.ok(Math.abs(road.d-1.9)<1e-8);assert.ok(Math.abs(road.y-27.766)<1e-8);
});
test('geometry/movement can share canonical optical frames while recorded profile remains untouched',()=>{
 const s={id:'a',kind:'gpx-route',lengthMeters:10,mapPoints:[[0,0],[10,0]],elevationProfile:[[0,2],[10,8]]},source=JSON.stringify(s);
 const points=makeRoadSamples([s],heightAt,4,(_seg,r)=>({x:r*10,y:15,z:2,tx:1,tz:0}));assert.equal(points.at(-1).y,15);assert.equal(points[0].z,2);assert.equal(JSON.stringify(s),source);
});
test('terrain is cut for every road, including the lowest crossing and true road edges on coarse triangles',()=>{
 const gridSize=15,worldSize=900,heights=new Float32Array((gridSize+1)**2).fill(210);
 const low={id:'low',kind:'gpx-route',lengthMeters:140,mapPoints:[[-70,-32],[70,32]],elevationProfile:[]};
 const p=makeRoadSamples([low],(_p,d)=>50+d*.05), over=Array.from({length:31},(_,i)=>({...vertex(0,170,-60+i*4,'bridge'),tx:0,tz:1}));
 fitRoadbed({heights,gridSize,worldSize,samples:[...p,...over]});const a=auditRoadbed({heights,gridSize,worldSize,samples:[...p,...over]});
 assert.ok(a.every(x=>x.intrusions===0&&x.minClearance>=.32));assert.equal(heights[0],210);assert.ok(terrainHeightAt(heights,gridSize,worldSize,0,0)<55);
 // No lowering of a pre-existing valley where the road is elevated.
 const lower=new Float32Array(16*16).fill(10);fitRoadbed({heights:lower,gridSize,worldSize,samples:p});assert.ok(lower.every(h=>h===10));
});
test('local meadow stencil excludes repeated roads, hidden switchbacks and a 9 m athletics track; empty land still grows grass',()=>{
 const p=[vertex(-8,5,-2,'a'),vertex(-4,5,-2,'a'),vertex(0,5,-2,'a'),vertex(4,5,-2,'a'),vertex(8,5,-2,'a'),vertex(-8,30,11,'t','track'),vertex(8,30,11,'t','track')];const idx=makeRoadIndex(p),size=64,step=1,data=new Uint8Array(size*size);buildVergeMask(data,size,step,-32,-32,idx);
 const get=(x,z)=>data[(z+32)*size+x+32];for(const [x,z] of [[0,-2],[2,1],[-2,7],[1,15]])assert.ok(get(x,z)<=12,`${x},${z}`);assert.ok(get(0,-29)>230);assert.equal(idx.nearest(0,8).kind,'track');
});

// Exercise the exact production ride pose / telemetry assignment. A screen-space road
// deck (and, in particular, a sand surface) must never be written to the activity file.
test('export/HUD elevation remains recorded while optical camera is on canonical road or real sand',async()=>{
 const {readFile}=await import('node:fs/promises');const h=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 const functionSource=h.slice(h.indexOf('function at(s, out) {'),h.indexOf('const mkPose ='));
 const assignment=h.match(/telemetry\.live\.elevation = [^;]+;/)[0];
 const run=new Function('WORLD_ROUTE','worldRouteRuntime','opticalRideY','out','telemetry',functionSource+'const pose=at(10,out);'+assignment+'return [pose.p.y,telemetry.live.elevation];');
 const vec=()=>({set(x,y,z){Object.assign(this,{x,y,z});return this;},normalize(){return this;}});
 const mocked={sampleAt:d=>({x:d,y:24,z:0,elevationMeters:18})};
 for(const height of [24,11.4])assert.deepEqual(run(true,mocked,()=>height,{p:vec(),t:vec(),r:vec()},{live:{}}),[height,18]);
});

test('a grind verge on a higher near-parallel return cannot create a wall in the other lane',()=>{
 const p=[];for(let x=-15;x<=15;x+=2)p.push(vertex(x,12.7,0,'road','gpx-route',x+15));for(let x=-15;x<=15;x+=2)p.push(vertex(x,14,5,'road','gpx-route',8800+x));const idx=makeRoadIndex(p);
 assert.equal(vergeClear(idx,{cx:0,cz:5,ex:0,ez:1.5,fx:0,fz:-2,y:14,tx:1,tz:0,station:8800,id:'road'}),false);
 assert.equal(vergeClear(idx,{cx:0,cz:5,ex:0,ez:8.5,fx:0,fz:11,y:14,tx:1,tz:0,station:8800,id:'road'}),true);
});
test('an already-safe sloping hillside is preserved rather than carved into a flat ledge',()=>{
 const H=new Float32Array(11*11);for(let z=0;z<11;z++)for(let x=0;x<11;x++)H[z*11+x]=79.3+(-250+x*50)*.1;
 const old=H.slice(),p=Array.from({length:61},(_,i)=>vertex(-60+i*2,80+(-60+i*2)*.1,3,'r','gpx-route',i*2));
 fitRoadbed({heights:H,gridSize:10,worldSize:500,samples:p});assert.deepEqual(H,old);
});
