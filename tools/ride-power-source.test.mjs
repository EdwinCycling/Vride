import test from 'node:test';
import assert from 'node:assert/strict';
import { createRidePowerSource } from '../assets/ride-power-source.mjs';

test('external total wins, including zero, and falls back to fresh trainer data', () => {
  const source = createRidePowerSource(), trainer = {}, meter = {};
  source.connect('trainer:cps', trainer, 'Tacx'); source.connect('meter:total', meter, 'Pedals');
  source.observe('trainer:cps', trainer, 210, 1000); source.observe('meter:total', meter, 0, 1100, 48);
  assert.equal(source.read(1200).watts, 0); assert.equal(source.read(1200).balance, 48);
  source.observe('trainer:cps', trainer, 230, 3500);
  assert.equal(source.read(3701).source, 'trainer:cps');
  assert.equal(source.read(3701).watts, 230);
  source.observe('meter:total', meter, 250, 3800);
  assert.equal(source.read(3800).source, 'meter:total');
  source.disconnect('meter:total', meter); assert.equal(source.read(3800).watts, 230);
  assert.equal(source.read(6200), null);
});

test('separate sides require two fresh distinct connections and never double a total', () => {
  const source = createRidePowerSource(), trainer = {}, left = {}, right = {}, total = {};
  source.connect('trainer:ftms', trainer); source.observe('trainer:ftms', trainer, 180, 100);
  source.connect('meter:total', total); source.observe('meter:total', total, 310, 100);
  source.connect('meter:left', left); source.connect('meter:right', right); source.setMode('split');
  source.observe('meter:left', left, 100, 100);
  assert.equal(source.read(100).source, 'trainer:ftms');
  source.observe('meter:right', right, 150, 200);
  const pair = source.read(200); assert.equal(pair.watts, 250); assert.equal(pair.balance, 40); assert.equal(pair.at, 100);
  source.observe('trainer:ftms', trainer, 190, 2800); source.observe('meter:right', right, 170, 2800);
  assert.equal(source.read(2800).source, 'trainer:ftms');
  const replacement = {}; source.connect('meter:left', replacement);
  assert.equal(source.observe('meter:left', left, 999, 2900), false);
  source.observe('meter:left', replacement, 0, 2900);
  assert.notEqual(source.read(2900).token, pair.token);
  source.setMode('total'); assert.equal(source.read(2900).source, 'trainer:ftms');
});

test('trainer CPS and FTMS are alternatives, with stale token and out-of-order rejection', () => {
  const source = createRidePowerSource(), cps = {}, ftms = {}, newer = {};
  source.connect('trainer:cps', cps); source.connect('trainer:ftms', ftms);
  source.observe('trainer:cps', cps, 100, 100); source.observe('trainer:ftms', ftms, 200, 200);
  assert.equal(source.read(200).watts, 100);
  source.connect('trainer:cps', newer);
  assert.equal(source.observe('trainer:cps', cps, 999, 300), false);
  assert.equal(source.disconnect('trainer:cps', cps), false);
  source.observe('trainer:cps', newer, 150, 300);
  assert.equal(source.observe('trainer:cps', newer, 999, 250), false);
  assert.equal(source.observe('trainer:cps', newer, NaN, 400), false);
  assert.equal(source.read(400).watts, 150);
  source.disconnect('trainer:cps', newer); assert.equal(source.read(400).watts, 200);
});
