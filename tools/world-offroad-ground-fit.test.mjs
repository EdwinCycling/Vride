import test from 'node:test';
import assert from 'node:assert/strict';
import {fitRouteGround,terrainHeightAt} from '../assets/world-mountain-terrain.js';

test('fits raised and sunken off-road points on the rendered triangles without touching distant ground',()=>{
  for(const [kind,y,offset] of [['trail',12,.6],['sand',-5,.2]]) {
    const heights=new Float32Array(21*21), samples=[{x:1.3,z:2.7,y,kind}];
    fitRouteGround({heights,gridSize:20,worldSize:200,samples,passes:50});
    assert.ok(Math.abs(terrainHeightAt(heights,20,200,1.3,2.7)-(y-offset))<.02);
    assert.equal(terrainHeightAt(heights,20,200,80,80),0);
  }
});
