import test from 'node:test';
import assert from 'node:assert/strict';
import { coastalDuneRise, coastalWaterRanges, coastalSwashOverlap, createWorldCoastline, patchCoastalWater } from '../assets/world-coast.js';
test('backshore dunes stay away from water, pavement and inland scenery',()=>{
 for(const z of [-20,0,22,148,220])assert.equal(coastalDuneRise(450,z,100),0);
 for(const d of [0,10,26])assert.equal(coastalDuneRise(450,78,d),0);
 const dunes=Array.from({length:18},(_,i)=>coastalDuneRise(i*37,76,108));
 assert.ok(Math.max(...dunes)>2&&Math.max(...dunes)<=9);
 assert.ok(new Set(dunes.map(n=>n.toFixed(2))).size>6);
});
test('surf fades sooner than shallow water, with calmer and narrower creek transitions',()=>{
 const {ocean,creek}=coastalWaterRanges;
 for(const {surf,shallow,deep} of [ocean,creek])assert.ok(surf>0&&surf<shallow&&shallow<deep);
 assert.ok(creek.shallow<ocean.shallow&&creek.surf<ocean.surf);
});

test('moving surf cannot reach the riding corridor even at maximum run-up',()=>{
 const road=[{x:0,z:1650},{x:800,z:1900},{x:-870,z:1710}];
 const edge=createWorldCoastline(road);
 assert.ok(coastalSwashOverlap>0&&coastalSwashOverlap<3);
 for(const p of road) assert.ok(edge(p.x)+25-coastalSwashOverlap-p.z>50);
});
test('shared water shader preserves Three hooks and binds live light, time and graphics detail',()=>{
 const shader={uniforms:{},vertexShader:'void main(){\n#include <begin_vertex>\n}',fragmentShader:'void main(){\n#include <color_fragment>\n}'};
 const live={time:{value:0},sky:{value:[.2,.3,.4]},sunDir:{value:[0,1,0]},sunAmount:{value:1},detail:{value:.67}};
 patchCoastalWater(shader,live);
 assert.strictEqual(shader.uniforms.uWaveTime,live.time);
 assert.strictEqual(shader.uniforms.uSeaDetail,live.detail);
 assert.match(shader.vertexShader,/#include <begin_vertex>/);
 assert.match(shader.vertexShader,/overlap=aOcean\*/);
 assert.match(shader.fragmentShader,/#include <color_fragment>/);
 assert.match(shader.fragmentShader,/if\(ocean>\.5\)/);
 assert.doesNotMatch(shader.fragmentShader,/sin\(roll\)/);
});
