import test from 'node:test';
import assert from 'node:assert/strict';
import { humanLodPolicy, selectNearbyHumans } from '../assets/roadside-human-lod.mjs';
const actor = (id, x, z, key = 'clap', active = false) => ({
  id,
  spot: { x, z },
  human: { key, enabled: active }
});
test('automatic graphics tiers give bounded close human upgrades, highest FPS stays fallback and high retains old near capacity', () => {
  assert.deepEqual(humanLodPolicy(30), { cap: 0, radius: 0, release: 0 });
  for (const [detail, cap] of [
    [35, 1],
    [50, 2],
    [60, 2],
    [65, 3],
    [80, 4],
    [100, 6]
  ]) {
    const p = humanLodPolicy(detail);
    assert.equal(p.cap, cap);
    assert.ok(p.radius >= 24 && p.radius <= 60 && p.release > p.radius && p.release - p.radius <= 8);
  }
});
test('nearest eligible compiled humans selected globally, feeder gently prioritized, distant/unready actors never upgraded', () => {
  const actors = [
      actor('near', 5, 5, 'clap'),
      actor('feeder', 8, 5, 'feed'),
      actor('far', 90, 8, 'wave'),
      actor('unready', 1, 5, 'wave'),
      actor('mid', 17, 6, 'clap')
    ],
    origin = { x: 0, z: 0 },
    ready = (k) => k !== 'wave';
  assert.deepEqual(
    selectNearbyHumans(actors, origin, 35, ready).map((a) => a.id),
    ['near']
  );
  assert.deepEqual(
    selectNearbyHumans(actors, origin, 60, ready).map((a) => a.id),
    ['near', 'feeder']
  );
  assert.deepEqual(
    selectNearbyHumans(actors, origin, 100, ready).map((a) => a.id),
    ['near', 'feeder', 'mid']
  );
  assert.deepEqual(selectNearbyHumans(actors, origin, 20, ready), []);
  assert.deepEqual(selectNearbyHumans(actors, null, 60, ready), []);
});
test('hysteresis retains an existing detailed human only inside its release radius and never changes anchor or order of source', () => {
  const a = actor('stay', 25, 0, 'clap', true),
    b = actor('new', 26, 0, 'clap'),
    c = actor('outside', 40, 0, 'clap', true),
    list = [a, b, c],
    snapshot = JSON.stringify(list);
  assert.deepEqual(
    selectNearbyHumans(list, { x: 0, z: 0 }, 35, () => true).map((p) => p.id),
    ['stay']
  );
  assert.equal(JSON.stringify(list), snapshot);
});
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import { createRoadsideLife, planRoadsideLife } from '../assets/ride-roadside-life.js';
function humanFixture() {
  const scene = new THREE.Scene(),
    mounted = [],
    animations = [];
  let ready = false;
  const modelLibrary = {
    request() {},
    isPrepared() {
      return ready;
    },
    mount(key) {
      const body = new THREE.Group();
      body.name = 'vRide roadside ' + key;
      mounted.push(body);
      return {
        body,
        detailModel: true,
        animate(t, near) {
          animations.push([key, t, near]);
        },
        dispose() {}
      };
    }
  };
  const life = createRoadsideLife(THREE, {
    scene,
    roadAt: (m) => ({ x: m, y: 0, z: 0, tx: 1, tz: 0 }),
    groundAt: () => 0,
    roadClearance: (x, z) => Math.abs(z),
    modelLibrary
  });
  const root = scene.children[0];
  return {
    life,
    root,
    mounted,
    animations,
    setReady: (v) => {
      ready = v;
    }
  };
}
const crowdedId = Array.from({ length: 100 }, (_, i) => 'people-' + i).find(
  (id) => planRoadsideLife(id, 0).count >= 7
);
test('real human upgrade changes only presentation of the exact existing actor roots, without remounting or moving feet', () => {
  const f = humanFixture(),
    p = planRoadsideLife(crowdedId, 0),
    args = { rideId: crowdedId, position: p.position - 60, detail: 35, time: 1, humanPipeline: 'screen' };
  f.life.update(args);
  const roots = f.root.children[0].children.slice(),
    positions = roots.map((r) => r.position.toArray()),
    fallbackChildren = roots.map((r) => r.children.slice());
  assert.ok(roots.length >= 3);
  assert.equal(f.mounted.length, 0);
  f.setReady(true);
  for (let i = 0; i < 5; i++) f.life.update({ ...args, position: p.position - 10, time: 2 + i * 0.1 });
  assert.equal(f.mounted.length, 1);
  assert.deepEqual(f.root.children[0].children, roots);
  assert.deepEqual(
    roots.map((r) => r.position.toArray()),
    positions
  );
  assert.ok(f.animations.length > 0);
  const upgraded = roots.find((r) => r.children.includes(f.mounted[0]));
  assert.ok(upgraded && upgraded.position.y === 0 && Math.abs(upgraded.position.z) >= 4.4);
  const index = roots.indexOf(upgraded);
  assert.ok(fallbackChildren[index].every((c) => !c.visible));
  f.setReady(false);
  f.life.update({ ...args, position: p.position - 9, time: 3 });
  assert.deepEqual(f.root.children[0].children, roots);
  assert.ok(fallbackChildren[index].every((c) => c.visible));
  assert.equal(f.mounted[0].visible, false);
});
test('actual actor LOD respects per-tier caps and only mounts one new skeleton per update', () => {
  const p = planRoadsideLife(crowdedId, 0);
  for (const [detail, cap] of [
    [20, 0],
    [35, 1],
    [50, 2],
    [60, 2],
    [65, 3],
    [80, 4],
    [100, 6]
  ]) {
    const f = humanFixture();
    f.setReady(true);
    const args = {
      rideId: crowdedId,
      position: p.position,
      detail,
      time: 0,
      humanPipeline: detail < 55 ? 'screen' : 'composer'
    };
    f.life.update(args);
    assert.ok(f.mounted.length <= 1);
    const roots = f.root.children[0].children.slice();
    for (let i = 0; i < 10; i++) f.life.update({ ...args, time: 1 + i * 0.1 });
    assert.equal(f.mounted.length, cap);
    assert.deepEqual(f.root.children[0].children, roots);
  }
});
test('route loading stages only the three existing person templates sequentially, with graphics mode and deadline gate', async () => {
  const scene = new THREE.Scene(),
    calls = [];
  let concurrent = 0,
    maxConcurrent = 0;
  const lib = {
    request() {
      throw Error('No animal or indiscriminate request during person warmup');
    },
    async prepare(key, renderer, camera, targetScene, target, guard) {
      assert.equal(targetScene, scene);
      assert.ok(guard());
      calls.push([key, target]);
      maxConcurrent = Math.max(maxConcurrent, ++concurrent);
      await Promise.resolve();
      concurrent--;
      return true;
    },
    isPrepared() {
      return false;
    }
  };
  const life = createRoadsideLife(THREE, {
      scene,
      roadAt: (m) => ({ x: m, y: 0, z: 0, tx: 1, tz: 0 }),
      groundAt: () => 0,
      modelLibrary: lib
    }),
    renderer = { compileAsync() {} },
    camera = new THREE.PerspectiveCamera(),
    target = { name: 'composer' };
  assert.equal((await life.prepareHumans(renderer, camera, 30)).skipped, true);
  assert.equal(calls.length, 0);
  assert.deepEqual((await life.prepareHumans(renderer, camera, 60, target)).prepared, ['clap', 'wave', 'feed']);
  assert.deepEqual(
    calls.map((x) => x[0]),
    ['clap', 'wave', 'feed']
  );
  assert.ok(calls.every((x) => x[1] === target));
  assert.equal(maxConcurrent, 1);
  calls.length = 0;
  assert.deepEqual(
    (await life.prepareHumans(renderer, camera, 35, null, { canCompile: () => false })).prepared,
    []
  );
  assert.equal(calls.length, 0);
});
test('human model readiness is required for the exact active graphics pipeline', () => {
  const f = humanFixture(),
    p = planRoadsideLife(crowdedId, 0);
  f.setReady(false);
  const args = { rideId: crowdedId, position: p.position - 5, detail: 60, time: 0, humanPipeline: 'composer' };
  f.life.update(args);
  assert.equal(f.mounted.length, 0);
  assert.equal(f.life.audit().humanDetailed, 0);
});

import { readFileSync } from 'node:fs';
test('optional human prewarm cannot yield before ride start state and final engine dependencies initialize', () => {
  const html = readFileSync(new URL('../ride.html', import.meta.url), 'utf8'),
    start = html.indexOf('async function warmRoadsideHumans()'),
    prewarm = html.indexOf('await warmRoadsideHumans();', start),
    climb = html.indexOf('let worldClimbActive = null', start),
    final = html.indexOf('let rideTimeWasActive=false;', start),
    tick = html.indexOf('\ntick();', start);
  assert.ok(start >= 0 && climb > start && final > climb && prewarm > final && tick > prewarm);
  assert.ok(html.includes('canCompile:()=>!window.icsaActivity||window.icsaActivity.paused'));
});

import { prepareRoadsideActorDraw } from '../assets/ride-roadside-models.js';
test('one-pixel actor draw touches only its actor and original lights, restores target, scissor, viewport and shadow state even on error', () => {
  const scene = new THREE.Scene(),
    ordinary = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()),
    light = new THREE.DirectionalLight(),
    body = new THREE.Group(),
    face = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()),
    cam = new THREE.PerspectiveCamera();
  scene.add(ordinary, light);
  body.add(face);
  let viewport = new THREE.Vector4(3, 4, 800, 400),
    scissor = new THREE.Vector4(9, 8, 7, 6),
    scissorOn = false,
    target = { old: true },
    renderCount = 0,
    fail = false;
  const renderer = {
    autoClear: true,
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getViewport: (v) => v.copy(viewport),
    getScissor: (v) => v.copy(scissor),
    getScissorTest: () => scissorOn,
    getRenderTarget: () => target,
    setRenderTarget: (t) => {
      target = t;
    },
    setViewport: (...v) => {
      viewport = v.length === 1 ? v[0].clone() : new THREE.Vector4(...v);
    },
    setScissor: (...v) => {
      scissor = v.length === 1 ? v[0].clone() : new THREE.Vector4(...v);
    },
    setScissorTest: (v) => {
      scissorOn = v;
    },
    render: (s, c) => {
      renderCount++;
      assert.ok(
        s === scene &&
          target === null &&
          scissorOn &&
          viewport.z === 1 &&
          viewport.w === 1 &&
          !renderer.autoClear &&
          !renderer.shadowMap.autoUpdate &&
          !renderer.shadowMap.needsUpdate
      );
      assert.ok(face.layers.test(c.layers) && light.layers.test(c.layers) && !ordinary.layers.test(c.layers));
      if (fail) throw Error('simulated WebGL failure');
    }
  };
  const actor = { body, animate() {} };
  const checkRestore = () => {
    assert.equal(body.parent, null);
    assert.equal(face.layers.mask, 1);
    assert.equal(light.layers.mask, 1);
    assert.equal(ordinary.layers.mask, 1);
    assert.deepEqual(target, { old: true });
    assert.deepEqual(viewport.toArray(), [3, 4, 800, 400]);
    assert.deepEqual(scissor.toArray(), [9, 8, 7, 6]);
    assert.equal(scissorOn, false);
    assert.equal(renderer.autoClear, true);
    assert.equal(renderer.shadowMap.autoUpdate, true);
    assert.equal(renderer.shadowMap.needsUpdate, true);
  };
  assert.ok(prepareRoadsideActorDraw(THREE, actor, renderer, cam, scene, null, () => true));
  checkRestore();
  fail = true;
  assert.equal(
    prepareRoadsideActorDraw(THREE, actor, renderer, cam, scene, null, () => true),
    false
  );
  checkRestore();
  assert.equal(
    prepareRoadsideActorDraw(THREE, actor, renderer, cam, scene, null, () => false),
    false
  );
  ordinary.layers.enable(30);
  assert.equal(
    prepareRoadsideActorDraw(THREE, actor, renderer, cam, scene, null, () => true),
    false
  );
  assert.equal(renderCount, 2);
});

test('summit reservation consumes the same global human cap before the ordinary roadside actors', () => {
  const f = humanFixture(),
    p = planRoadsideLife(crowdedId, 0);
  f.setReady(true);
  const args = {
    rideId: crowdedId,
    position: p.position,
    detail: 60,
    time: 1,
    humanPipeline: 'composer',
    humanReservation: 2
  };
  f.life.update(args);
  assert.equal(f.life.audit().humanDetailed, 0);
  f.life.update({ ...args, humanReservation: 1, time: 2 });
  assert.equal(f.life.audit().humanDetailed, 1);
  assert.equal(f.life.isHumanPrepared('wave', 'composer'), true);
  f.life.update({ ...args, humanReservation: 2, time: 3 });
  assert.equal(f.life.audit().humanDetailed, 0);
});
