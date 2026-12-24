import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as terrain from '../assets/pienza-hills-bedding.mjs';
import {terrainHeightAt} from '../assets/world-mountain-terrain.js';
import {makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
const ids=['border-finish-to-pienza-low','border-start-to-pienza-low'];
const worldSize=2000,gridSize=40,step=50;
const road=(id,z,y)=>Array.from({length:101},(_,i)=>({x:-500+10*i,z,y,tx:1,tz:0,kind:'gpx-connector',segmentId:id,segmentProgressMeters:6000+10*i}));
const samples=[...road(ids[0],0,280),...road(ids[1],94,301),...road('foreign-source-road',720,100)];
const sample=(H,x,z)=>terrainHeightAt(H,gridSize,worldSize,x,z);
test('cuts excessive authored terrain into a broad continuous two-level shoulder without changing unrelated roads or geometry',()=>{
 const H=new Float32Array((gridSize+1)**2).fill(420),original=JSON.stringify(samples);
 const audit=terrain.shapeTuscanConnectorValley({heights:H,gridSize,worldSize,samples});
 assert.ok(audit.maxCut>100);assert.ok(audit.changed>0);assert.equal(JSON.stringify(samples),original);
 assert.equal(sample(H,0,700),420,'foreign grid touching sourced road is protected');
 assert.equal(sample(H,0,-1000),420,'outer world untouched');
 assert.ok(sample(H,0,-100)<315, 'low road receives a shallow shoulder not a cliff');
 assert.ok(sample(H,0,150)<330, 'upper road shoulder not towering');
 fitRoadbed({heights:H,gridSize,worldSize,samples:samples.slice(0,202)});
 for(const r of samples.slice(0,202).filter(p=>Math.abs(p.x)<100))for(const side of [-3.5,0,3.5])assert.ok(sample(H,r.x,r.z+side)<=r.y-.3,'pavement clear');
 for(let z=-250;z<250;z+=50)assert.ok(Math.abs(sample(H,0,z+50)-sample(H,0,z))<27,'bounded shoulder');
});
test('synthetic Tuscan upper and lower connectors get screened solid support where the coarse grid has gaps',()=>{
 const index=makeRoadIndex(samples);const chunks=buildStelvioRoadSupports({samples,index,groundHeight:()=>275});
 for(const id of ids){const entries=chunks.filter(x=>x.segmentId===id);assert.ok(entries.length&&entries.some(x=>x.supported>0),id);}
 assert.ok(!chunks.some(x=>x.segmentId==='foreign-source-road'));
});
