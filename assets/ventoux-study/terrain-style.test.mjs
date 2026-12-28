import test from 'node:test';
import assert from 'node:assert/strict';
import {landNoise,terrainAppearance,triangleHeight} from './terrain-style.mjs';

test('placed objects follow the rendered terrain triangles at every LOD',()=>{
  assert.equal(triangleHeight(0,10,20,50,.25,.25),7.5);
  assert.equal(triangleHeight(0,10,20,50,.75,.75),32.5);
  assert.equal(triangleHeight(0,10,20,50,1,1),50);
  assert.equal(triangleHeight(0,10,20,50,.5,.5),15);
});

test('land variation is continuous across tile boundaries and deterministic',()=>{
  assert.equal(landNoise(-17.2,33.6),landNoise(-17.2,33.6));
  assert.ok(Math.abs(landNoise(1-1e-5,3.8)-landNoise(1+1e-5,3.8))<.0001);
  for(let i=-20;i<20;i++)assert.ok(landNoise(i*.31,i*.79)>=0&&landNoise(i*.31,i*.79)<=1);
});

test('summit scree and steep exposed slopes differ from cultivated ground',()=>{
  const valley=terrainAppearance(40,70,380,.1,'vineyard');
  const summit=terrainAppearance(40,70,1890,.2,'bare_rock');
  const cliff=terrainAppearance(40,70,600,1.3,null);
  assert.ok(valley.rock<.15);
  assert.ok(summit.rock>.9);
  assert.ok(cliff.rock>.7);
  assert.ok(terrainAppearance(40,70,600,1.3,'forest').rock<cliff.rock);
  assert.deepEqual(valley,terrainAppearance(40,70,380,.1,'vineyard'));
});
