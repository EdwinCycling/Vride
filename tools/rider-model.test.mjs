import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';

// Exercise the same model builder used by pacers and multiplayer riders.
const source = readFileSync(new URL('../ride.html', import.meta.url), 'utf8');
const start = source.indexOf('const pacerUnitCylinder =');
const end = source.indexOf('function updatePacerArms(', start);
assert.ok(start >= 0 && end > start, 'rider model source is available');
const canvasContext = new Proxy({createRadialGradient: () => ({addColorStop: () => {}})}, {get: (target, key) => target[key] ?? (() => {})});
const { makePacerCyclist, pacerGeo, KIT_OPTIONS } = vm.runInNewContext(
  source.slice(start, end) + '\n;({makePacerCyclist,pacerGeo,KIT_OPTIONS})',
  {
    THREE, V3: THREE.Vector3, TRACK_ROUTE: true, scene: new THREE.Scene(), activeGraphicsProfile: {shadowsEnabled:true},
    mkPose: () => ({p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3()}),
    document: {createElement: () => ({getContext: () => canvasContext})}
  }
);

test('rider bottles sit inside the frame and follow the seat tube in every kit', () => {
  const seat = new THREE.Vector3(0, .845, -.205);
  const crank = new THREE.Vector3(0, .43, -.045);
  const tubeAxis = seat.clone().sub(crank).normalize();
  for (const kit of KIT_OPTIONS) {
    const model = makePacerCyclist(`bottle-${kit.id}`, kit.id);
    const bottles = model.bike.children.filter(mesh => mesh.geometry === pacerGeo.bottle);
    assert.equal(bottles.length, 1);
    const bottle = bottles[0];
    assert.ok(Math.abs(bottle.position.x) < .005, `${kit.id}: bottle protrudes beside the legs`);
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(bottle.quaternion);
    assert.ok(axis.dot(tubeAxis) > .999, `${kit.id}: bottle leans sideways instead of following the frame`);
    const tubeZ = crank.z + (bottle.position.y - crank.y) * tubeAxis.z / tubeAxis.y;
    assert.ok(bottle.position.y > crank.y + .1 && bottle.position.y < seat.y - .1);
    assert.ok(bottle.position.z > tubeZ + .04 && bottle.position.z < tubeZ + .09,
      `${kit.id}: bottle must be mounted just ahead of the seat tube`);
  }
});
