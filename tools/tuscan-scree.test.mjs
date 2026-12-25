import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTuscanScree, mountTuscanScree } from '../assets/tuscan-scree.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
const samples = [{ segmentId: 'bay-to-pienza-high' }, { segmentId: 'pienza-close' }];
const fixture = {
  samples,
  nearest: () => ({ d: 190 }),
  ground: (x, z) => 380 + 0.8 * (x - 10500) + 0.7 * (z - 5710)
};
test('cliff outcrops are deterministic, slope aligned, bounded and completely distant from the road', () => {
  const p = planTuscanScree(fixture);
  assert.ok(p.length >= 18 && p.length <= 92, p.length);
  assert.deepEqual(p, planTuscanScree(fixture));
  for (const a of p) {
    assert.ok(a.x > 10210 && a.x < 10900 && a.z > 5390 && a.z < 6010);
    assert.ok(a.radius <= 24 && 190 - a.radius >= 90);
    assert.ok(a.normal.y < 0.85 && a.normal.y > 0.25);
    assert.equal(a.y, fixture.ground(a.x, a.z));
    assert.ok(a.burial > 0 && a.burial < a.height);
    assert.ok(a.rank >= 0 && a.rank <= 1);
  }
});
test('no rocks on flat/water/occupied/road or wrong-world terrain', () => {
  assert.deepEqual(planTuscanScree({ ...fixture, ground: () => 380 }), []);
  assert.deepEqual(planTuscanScree({ ...fixture, water: () => true }), []);
  assert.deepEqual(planTuscanScree({ ...fixture, nearest: () => ({ d: 88 }) }), []);
  assert.deepEqual(planTuscanScree({ ...fixture, samples: [samples[0]] }), []);
  const occupied = [{ x: 10555, z: 5700, radius: 1000 }];
  assert.deepEqual(planTuscanScree({ ...fixture, occupied }), []);
});
test('one low-poly instanced layer obeys range and graphics detail', () => {
  const p = planTuscanScree(fixture),
    scene = new THREE.Scene(),
    layer = mountTuscanScree(THREE, scene, p);
  layer.setDetail(100);
  layer.update(10540, 5710);
  let mesh;
  scene.traverse((o) => {
    if (o.isInstancedMesh) mesh = o;
  });
  assert.ok(mesh);
  assert.equal(mesh.count, p.length);
  assert.ok(mesh.visible);
  assert.ok(mesh.geometry.attributes.position.count / 3 <= 120);
  assert.ok(!mesh.castShadow);
  assert.equal(scene.children.length, 1);
  layer.setDetail(40);
  layer.update(10540, 5710);
  assert.ok(mesh.count < p.length && mesh.count > 0);
  layer.update(0, 0);
  assert.equal(mesh.visible, false);
});
