import test from 'node:test';
import assert from 'node:assert/strict';
import {openSkyStrength} from '../assets/landscape-sky.js';
test('fair-weather cloudbank fades with ambient night, restores daytime, and respects weather',()=>{
 const golden={dome:0,paint:0},rain={dome:1,paint:0},painted={dome:0,paint:1};
 assert.equal(openSkyStrength(golden,0),1);assert.equal(openSkyStrength(golden,.5),.5);assert.equal(openSkyStrength(golden,1),0);
 assert.equal(openSkyStrength(rain,0),0);assert.equal(openSkyStrength(rain,1),0);assert.equal(openSkyStrength(painted,0),0);
 assert.equal(openSkyStrength(golden,-1),1);assert.equal(openSkyStrength(golden,2),0);
});

test('periodic cloudbank lookup wraps longitude gradients rather than selecting a full-width mip',async()=>{
 const {readFile}=await import('node:fs/promises'),shader=await readFile(new URL('../assets/landscape-sky.js',import.meta.url),'utf8');
 assert.match(shader,/dx\.x-=floor\(dx\.x\+\.5\);dy\.x-=floor\(dy\.x\+\.5\)/);assert.match(shader,/texture2DGradEXT\(uCloudBank,uv,dx,dy\)/);assert.match(shader,/#else\s+vec3 cloud=texture2D\(uCloudBank,uv\)/);
 const wrap=d=>d-Math.floor(d+.5);assert(Math.abs(wrap(.01-.99)-.02)<1e-12);assert(Math.abs(wrap(.99-.01)+.02)<1e-12);assert.equal(wrap(.125),.125);
});
