import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRoadIndex } from '../assets/world-roadbed.js';
import { planStelvioGuardrail, planStelvioGuardrailRun } from '../assets/stelvio-guardrail.mjs';
const id = 'stelvio-ai-climb';
const road = (extra = []) =>
  makeRoadIndex([
    ...Array.from({ length: 51 }, (_, i) => ({
      x: i * 2,
      z: 0,
      y: i * 0.2,
      tx: 1,
      tz: 0,
      kind: 'gpx-climb',
      segmentId: id,
      segmentProgressMeters: i * 2
    })),
    ...extra
  ]);
const input = (index, groundHeight) => ({
  segmentId: id,
  station: 50,
  center: { x: 50, y: 5, z: 0, tx: 1, tz: 0 },
  index,
  groundHeight
});
const ground = (x, z) => x * 0.1 - Math.max(0, z - 4.8) * 0.6;
test('guardrail chooses downhill edge and bounds both feet and rail outside same road', () => {
  const p = planStelvioGuardrail(input(road(), ground));
  assert.ok(p);
  assert.equal(p.side, 1);
  assert.ok(p.a.z >= 4.4 && p.b.z >= 4.4);
  assert.ok(p.length <= 3.45);
  assert.ok(p.minRoadDistance >= 4.25);
  assert.ok(p.a.y !== p.b.y);
});
test('reject flat verges, elevated/ungrounded feet and unrelated nearby roads', () => {
  assert.equal(planStelvioGuardrail(input(road(), (x, z) => x * 0.1)), null);
  assert.equal(planStelvioGuardrail(input(road(), (x, z) => ground(x, z) - 2)), null);
  const other = Array.from({ length: 51 }, (_, i) => ({
    x: i * 2,
    z: 8,
    y: 5,
    tx: 1,
    tz: 0,
    kind: 'trail',
    segmentId: 'other',
    segmentProgressMeters: i * 2
  }));
  assert.equal(planStelvioGuardrail(input(road(other), ground)), null);
});
test('does not alter source or plan guards for other routes', () => {
  const index = road(),
    snapshot = JSON.stringify(index.points);
  assert.equal(planStelvioGuardrail({ ...input(index, ground), segmentId: 'other' }), null);
  assert.ok(planStelvioGuardrail(input(index, ground)));
  assert.equal(JSON.stringify(index.points), snapshot);
});

test('panels stay joined at all detail levels and end before a gap in the verge', () => {
  const full = planStelvioGuardrailRun(input(road(), ground));
  assert.equal(full.length, 9);
  for (let i = 1; i <= full.length; i++) {
    const visible = full.slice(0, i).sort((a, b) => a.station - b.station);
    const posts = visible.flatMap((p) => p.feet);
    assert.equal(new Set(posts.map((p) => p.x)).size, 2 * i);
    for (const foot of posts) assert.equal(foot.y, ground(foot.x, foot.z));
    for (let j = 1; j < visible.length; j++) {
      const a = visible[j - 1].b,
        b = visible[j].a;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-8);
    }
  }
  const bank = (x, z) => (x > 55 && x < 59 ? NaN : ground(x, z));
  const stopped = planStelvioGuardrailRun(input(road(), bank));
  assert.ok(stopped.length > 1 && stopped.length < 9);
  assert.ok(stopped.every((p) => p.b.x <= 55));
});
