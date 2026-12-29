import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/0.160.0/build/three.module.js';
import {makeProvenceTree} from '../ventoux-runtime/provence-trees.mjs';

test('cedar and oak have distinct, finite, volumetric forms at both detail levels',()=>{
  for(const kind of ['cedar','oak','beech','aleppo','fir']){
    const high=makeProvenceTree(THREE,kind,true),low=makeProvenceTree(THREE,kind,false);
    for(const g of [high,low]){
      assert.ok([...g.attributes.position.array].every(Number.isFinite));
      assert.equal(g.attributes.alpineFoliage.count,g.attributes.position.count);
      assert.ok(g.attributes.alpineFoliage.array.includes(0));
      assert.ok(g.attributes.alpineFoliage.array.includes(1));
      g.computeBoundingBox();assert.ok(g.boundingBox.max.y>5);
    }
    assert.ok(high.index.count>low.index.count);
  }
  assert.throws(()=>makeProvenceTree(THREE,'unknown'));
});
