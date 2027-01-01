import assert from 'node:assert/strict';
import test from 'node:test';
import { WARMUP_BIKE_CRANK_CENTER, warmupTacxBikeSvg } from '../assets/warmup-tacx-bike.mjs';

const svg = warmupTacxBikeSvg();
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const circle = name => {
  const tag = svg.match(new RegExp(`<circle class="${name}"[^>]*>`))?.[0];
  assert.ok(tag, `Missing ${name}`);
  const { cx, cy, r } = attributes(tag);
  return { x: Number(cx), y: Number(cy), radius: Number(r) };
};

test('direct-drive road bike has plausible wheelbase, chainstay and bottom-bracket drop', () => {
  const front = circle('warmup-front-tire');
  const rear = circle('warmup-rear-axle');
  const bracket = circle('warmup-bottom-bracket');
  const wheelRadius = front.radius + 3;
  assert.equal(front.y, rear.y);
  assert.ok((front.x - rear.x) / wheelRadius > 2.9 && (front.x - rear.x) / wheelRadius < 3.3);
  assert.ok(Math.hypot(bracket.x - rear.x, bracket.y - rear.y) / wheelRadius > 1.15);
  assert.ok(Math.hypot(bracket.x - rear.x, bracket.y - rear.y) / wheelRadius < 1.35);
  assert.ok((bracket.y - rear.y) / wheelRadius > .18 && (bracket.y - rear.y) / wheelRadius < .3);
  // The only full-size wheel is at the front. The rear axle is on the trainer.
  const largeCircles = [...svg.matchAll(/<circle\b[^>]*>/g)].map(([tag]) => attributes(tag))
    .filter(({ r }) => Number(r) > 30);
  assert.ok(largeCircles.length > 0);
  assert.ok(largeCircles.every(({ cx, cy }) => Number(cx) === front.x && Number(cy) === front.y));
});

test('crank and chainring share the bottom bracket and have opposite pedals', () => {
  const bracket = circle('warmup-bottom-bracket');
  assert.deepEqual(WARMUP_BIKE_CRANK_CENTER, { x: bracket.x, y: bracket.y });
  for (const name of ['warmup-crank', 'warmup-chainring']) {
    assert.match(svg, new RegExp(`class="${name}" transform="rotate\\(0 ${bracket.x} ${bracket.y}\\)"`));
  }
  const pedals = [...svg.matchAll(/<g transform="translate\((\d+) (\d+)\)"><g class="warmup-pedal">/g)]
    .map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
  assert.equal(pedals.length, 2);
  assert.equal(pedals[0].x + pedals[1].x, 2 * bracket.x);
  assert.equal(pedals[0].y + pedals[1].y, 2 * bracket.y);
  const crankLength = Math.hypot(pedals[0].x - bracket.x, pedals[0].y - bracket.y);
  assert.ok(crankLength / (circle('warmup-front-tire').radius + 3) > .43);
  assert.ok(crankLength / (circle('warmup-front-tire').radius + 3) < .57);
});
