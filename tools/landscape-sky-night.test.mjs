import test from 'node:test';
import assert from 'node:assert/strict';
import {openSkyStrength} from '../assets/landscape-sky.js';
test('fair-weather cloudbank fades with ambient night, restores daytime, and respects weather',()=>{
 const golden={dome:0,paint:0},rain={dome:1,paint:0},painted={dome:0,paint:1};
 assert.equal(openSkyStrength(golden,0),1);assert.equal(openSkyStrength(golden,.5),.5);assert.equal(openSkyStrength(golden,1),0);
 assert.equal(openSkyStrength(rain,0),0);assert.equal(openSkyStrength(rain,1),0);assert.equal(openSkyStrength(painted,0),0);
 assert.equal(openSkyStrength(golden,-1),1);assert.equal(openSkyStrength(golden,2),0);
});

test('clouds use world-space planes without longitude seams',async()=>{
 const {readFile}=await import('node:fs/promises');
 const sky=await readFile(new URL('../assets/landscape-sky.js',import.meta.url),'utf8');
 const clouds=await readFile(new URL('../assets/ride-cloud-layers.js',import.meta.url),'utf8');
 assert.doesNotMatch(sky,/uCloudBank/);
 assert.match(clouds,/planePoint\(d,2200\.\)/);
 assert.match(clouds,/planePoint\(d,4800\.\)/);
 assert.match(clouds,/planePoint\(d,8500\.\)/);
 assert.match(clouds,/uCamera\.xz\+d\.xz/);
});
