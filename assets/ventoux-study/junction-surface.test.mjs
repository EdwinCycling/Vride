import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mappedJunctions,junctionRadius,junctionHeight,junctionCut,junctionSurface} from './junction-surface.mjs';

const data=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));
test('mapped junctions have smooth finite surfaces and buried verge edges',()=>{
  const junctions=mappedJunctions(data.edges);
  assert.ok(junctions.some(j=>j.id===data.anchors.reynard));
  for(const j of junctions){
    const surface=junctionSurface(j);
    for(const values of Object.values(surface))assert.ok(values.every(Number.isFinite),j.id);
    for(const i of surface.indices)assert.ok(i>=0&&i<surface.positions.length/3);
    for(const i of surface.vergeIndices)assert.ok(i>=0&&i<surface.vergePositions.length/3);
    for(let i=0;i<72;i++){
      const a=i*2*Math.PI/72,r=junctionRadius(j,a);
      assert.ok(r>=3.1&&r<=7,j.id);
      assert.ok(Number.isFinite(junctionHeight(j,j.x+Math.cos(a)*r,j.z+Math.sin(a)*r)));
    }
    assert.equal(junctionCut(j,j.x,j.z),1);
    assert.equal(junctionCut(j,j.x+20,j.z),0);
  }
});
