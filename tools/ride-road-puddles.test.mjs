import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRoadPuddles} from '../assets/ride-road-puddles.mjs';
import {readFile} from 'node:fs/promises';

test('ride and service worker use the new puddle module cache key',async()=>{
 const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.ok(ride.includes("./assets/ride-road-puddles.mjs?v=2'"));
 assert.ok(sw.includes("'/assets/ride-road-puddles.mjs?v=2'"));
});
import {createWorldRoadLayout, createWorldRideSurface, WORLD_ROAD_LIFT} from '../assets/ride-surface.js';

const road = (s, lane, out) => Object.assign(out, {
  x: lane, y: .04 * s + .025 * lane * lane, z: s,
  lane, laneAvailable: 3 - Math.abs(lane)
});

function makeWetPuddles(station = 30) {
  const scene = new THREE.Scene();
  const puddles = createRoadPuddles(THREE, scene);
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, station, road);
  return {scene, puddles, mesh: scene.getObjectByName('Rain puddles')};
}

// Each patch contains a 5 by 9 grid and 4 by 8 pairs of triangles.
function patches(mesh) {
  const {geometry} = mesh;
  const position = geometry.getAttribute('position');
  const detail = geometry.getAttribute('aPuddle');
  const result = new Map();
  for (let patch = 0; patch < geometry.drawRange.count / (4 * 8 * 6); patch++) {
    const first = patch * 45;
    const seed = detail.getX(first);
    const points = [];
    for (let i = first; i < first + 45; i++) {
      points.push([position.getX(i), position.getY(i), position.getZ(i)]);
    }
    result.set(seed, points);
  }
  return result;
}

test('puddle shading has no time-driven glints or moving ripple pattern', () => {
  const {mesh, puddles} = makeWetPuddles();
  assert.ok(mesh);
  assert.doesNotMatch(mesh.material.vertexShader + mesh.material.fragmentShader, /\buTime\b/);
  puddles.dispose();
});

test('puddles conform to sloped, cambered pavement and stay inside its edges', () => {
  const {mesh, puddles} = makeWetPuddles(100);
  const all = patches(mesh);
  assert.ok(all.size > 3);
  const normals = mesh.geometry.getAttribute('normal');
  let i = 0;
  for (const points of all.values()) for (const [x, y, z] of points) {
    assert.ok(Math.abs(y - (.04 * z + .025 * x * x + .012)) < .00002);
    assert.ok(Math.abs(x) < 3);
    assert.ok(normals.getY(i++) > .9);
  }
  puddles.dispose();
});

test('puddles follow the actual world road ribbon surface', () => {
  const segment = {
    id: 'paved', from: 'a', to: 'b', kind: 'gpx-route', lengthMeters: 200,
    mapPoints: [[0, 0], [0, 200]], surfaceElevation: ratio => ratio * 8,
    surfaceVertexElevation: (_ratio, x, _z, y) => y + .03 * x
  };
  const layout = createWorldRoadLayout(segment, () => 0);
  const surface = createWorldRideSurface(new Map([[segment.id, layout]]));
  const sample = (s, lane, out) => surface.sample({id: segment.id, ratio: s / 200, direction: 1}, lane, out);
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, 100, sample, {length: 200});
  const all = patches(scene.getObjectByName('Rain puddles'));
  assert.ok(all.size > 3);
  for (const points of all.values()) for (const [x, y, z] of points) {
    assert.ok(Math.abs(y - (.04 * z + .03 * x + WORLD_ROAD_LIFT + .012)) < .0001);
  }
  puddles.dispose();
});

test('crossing a streaming cell preserves nearby patches and adds only distant ones', () => {
  const {mesh, puddles} = makeWetPuddles(179.9);
  const before = patches(mesh);
  puddles.update(0, 60, 1, 180.1, road);
  const after = patches(mesh);
  let shared = 0, changed = 0;
  for (const [seed, points] of before) {
    if (after.has(seed)) {
      assert.deepEqual(after.get(seed), points);
      shared++;
    } else {
      assert.ok(Math.abs(points[22][2] - 180) > 80);
      changed++;
    }
  }
  for (const [seed, points] of after) if (!before.has(seed)) {
    assert.ok(Math.abs(points[22][2] - 180) > 80);
    changed++;
  }
  assert.ok(shared > 2 && changed > 0);
  puddles.dispose();
});

test('streaming reuses existing surface samples instead of rebuilding every patch', () => {
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  let samples = 0;
  const counted = (...args) => { samples++; return road(...args); };
  puddles.update(1, 0, 1, 179.9, counted);
  const initial = samples;
  samples = 0;
  puddles.update(0, 1, 1, 180.1, counted);
  assert.ok(initial > 300);
  assert.ok(samples < initial / 2, `${samples} samples after ${initial} initial samples`);
  puddles.dispose();
});

test('loop seam keeps the same patches, with no duplicate surface layers', () => {
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  const length = 100, radius = length / (2 * Math.PI);
  const loop = (s, lane, out) => {
    const a = s / radius, r = radius - lane;
    assert.ok(s >= 0 && s < length);
    return Object.assign(out, {x: r * Math.cos(a), y: 0, z: r * Math.sin(a), lane, laneAvailable: 3 - Math.abs(lane)});
  };
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, length - .01, loop, {loopLength: length});
  const mesh = scene.getObjectByName('Rain puddles'), before = patches(mesh);
  assert.equal(before.size, mesh.geometry.drawRange.count / (4 * 8 * 6));
  puddles.update(0, 60, 1, .01, loop, {loopLength: length});
  const after = patches(mesh);
  assert.equal(after.size, before.size);
  for (const [seed, points] of before) assert.deepEqual(after.get(seed), points);
  puddles.dispose();
});

test('changed road geometry is resampled and invalid or unpaved sections are skipped', () => {
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  let offset = 0, kind = 'asphalt';
  const changing = (s, lane, out) => Object.assign(road(s, lane, out), {x: lane + offset, kind});
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, 100, changing);
  const mesh = scene.getObjectByName('Rain puddles'), before = patches(mesh);
  assert.ok(before.size > 0);
  offset = 20;
  puddles.update(0, 60, 1, 100, changing);
  const after = patches(mesh);
  for (const [seed, points] of after) {
    assert.ok(Math.abs(points[0][0] - before.get(seed)[0][0] - 20) < .00001);
  }
  kind = 'sand';
  puddles.update(0, 61, 1, 100, changing);
  assert.equal(mesh.geometry.drawRange.count, 0);
  puddles.dispose();
  assert.equal(scene.getObjectByName('Rain puddles'), undefined);
});

test('a short route diversion between the look-ahead probes updates its patches', () => {
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  let diversion = null;
  const branching = (s, lane, out) => {
    const p = road(s, lane, out);
    if (diversion !== null && Math.abs(s - diversion) < 3) p.x += 20;
    return p;
  };
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, 100, branching);
  const mesh = scene.getObjectByName('Rain puddles'), before = patches(mesh);
  const [seed, points] = [...before].find(([, p]) => p[22][2] > 125 && p[22][2] < 160);
  diversion = points[22][2];
  puddles.update(0, 60, 1, 100, branching);
  const after = patches(mesh).get(seed);
  assert.ok(after && Math.abs(after[22][0] - points[22][0] - 20) < .00001);
  puddles.dispose();
});

test('wetness fades on drying and never creates patches in dry weather', () => {
  const scene = new THREE.Scene(), puddles = createRoadPuddles(THREE, scene);
  const mesh = scene.getObjectByName('Rain puddles');
  puddles.update(1, 0, 0, 30, road);
  assert.equal(mesh.visible, false);
  for (let i = 0; i < 60; i++) puddles.update(1, i, 1, 30, road);
  const wet = mesh.material.uniforms.uWet.value;
  assert.ok(wet > 0 && mesh.visible);
  puddles.update(1, 61, 0, 30, road);
  assert.ok(mesh.material.uniforms.uWet.value < wet && mesh.visible);
  for (let i = 0; i < 310; i++) puddles.update(1, 62 + i, 0, 30, road);
  assert.equal(mesh.visible, false);
  puddles.dispose();
});
