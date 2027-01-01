import test from 'node:test';
import assert from 'node:assert/strict';
import {openSkyStrength} from '../assets/landscape-sky.js';
test('fair-weather cloudbank fades with ambient night, restores daytime, and respects weather',()=>{
 const golden={dome:0,paint:0},rain={dome:1,paint:0},painted={dome:0,paint:1};
 assert.equal(openSkyStrength(golden,0),1);assert.equal(openSkyStrength(golden,.5),.5);assert.equal(openSkyStrength(golden,1),0);
 assert.equal(openSkyStrength(rain,0),0);assert.equal(openSkyStrength(rain,1),0);assert.equal(openSkyStrength(painted,0),0);
 assert.equal(openSkyStrength(golden,-1),1);assert.equal(openSkyStrength(golden,2),0);
});

test('one shared volumetric cloud renderer uses advected world-space samples',async()=>{
 const {readFile}=await import('node:fs/promises');
 const sky=await readFile(new URL('../assets/landscape-sky.js',import.meta.url),'utf8');
 const clouds=await readFile(new URL('../assets/ride-cloud-layers.js',import.meta.url),'utf8');
 const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 assert.doesNotMatch(sky,/uCloudBank/);
 assert.doesNotMatch(clouds,/marchLayer\(/);
 assert.match(clouds,/new T\.InstancedMesh\(cellGeometry,material,CLOUD_CELL_LIMIT\)/);
 assert.match(clouds,/float b=dot\(vCellEye,ray\),c=dot\(vCellEye,vCellEye\)-1\.,d=b\*b-c/);
 assert.match(clouds,/cloudWeatherProfile\(weather=\{\}\)/);
 assert.match(clouds,/o\.x\+=v\.x\*dt\*speed\[key\]/);
 assert.match(clouds,/const qualityTarget=cloudQualityBudget\(detail\)\.quality/);
 assert.match(clouds,/liveCells=planCloudCells\(transition,camera\.position,drift/);
 assert.match(ride,/updateWindDirection\(frameNow\);\s*rideCloudLayers\.update\(uTime\.value,camera,visualWx,lights\.night,windState\.direction,settings\.windBeaufort,settings\.graphicsDetail\)/);
});
