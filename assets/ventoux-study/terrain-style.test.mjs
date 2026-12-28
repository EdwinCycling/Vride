import test from 'node:test';
import assert from 'node:assert/strict';
import {landNoise,terrainAppearance,triangleHeight,roadCutWeight,contextAppearance} from './terrain-style.mjs';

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

test('road grading preserves the measured slopes beyond the verge',()=>{
  assert.equal(roadCutWeight(0),1);
  assert.equal(roadCutWeight(3.6),1);
  assert.ok(roadCutWeight(7)>0&&roadCutWeight(7)<1);
  assert.equal(roadCutWeight(10.5),0);
  assert.equal(roadCutWeight(Infinity),0);
});

test('distant cover blends continuously and excludes woodland above the tree line',()=>{
  assert.equal(contextAppearance(8500,-2500,1000,.1).blend,0);
  assert.equal(contextAppearance(25000,-2500,2400,.1).woodland,0);
  const a=contextAppearance(20000,0,800,.15),b=contextAppearance(20000.01,0,800,.15);
  assert.equal(a.blend,1);assert.ok(Math.abs(a.woodland-b.woodland)<.001);
  assert.ok(a.meadow>=0&&a.meadow<=1&&a.woodland>=0&&a.woodland<=1);
});
