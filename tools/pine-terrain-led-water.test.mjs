import test from 'node:test';
import assert from 'node:assert/strict';
import {createPineTerrainLedWaterField} from '../assets/pine-terrain-led-water.mjs';
test('bridge channel cut retains both bearing shelves on the same natural terrain',()=>{
 const b={x:0,z:0,tx:0,tz:1,roadY:206,deckLengthMeters:4.6,streamWidthMeters:28,waterDropMeters:.72,channelDepthMeters:2.6};
 const field=createPineTerrainLedWaterField(()=>205.38,null,[b]);
 assert.ok(Math.abs(field.height(0,0)-202.68)<1e-8);
 assert.equal(field.height(0,1.95),205.38);
 assert.equal(field.height(0,-1.95),205.38);
 assert.equal(field.height(40,0),205.38);
 for(let i=0;i<100;i++)assert.ok(Number.isFinite(field.height(i*.1-5,0)));
});
test('pond has a level floor and a contained rim without changing clear land',()=>{
 const p={x:0,z:0,tx:1,tz:0,nx:0,nz:1,radiusAlongMeters:48,radiusAcrossMeters:30,basinDepthMeters:6,waterDepthMeters:1.1};
 const field=createPineTerrainLedWaterField((x,z)=>150+.02*x+.03*z,p,[]);
 assert.equal(field.height(0,0),field.basin.floor);
 assert.ok(field.height(0,29)>field.basin.water);
 assert.equal(field.height(0,36),151.08);
 assert.equal(field.height(100,0),152);
});