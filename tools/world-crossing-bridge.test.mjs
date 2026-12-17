import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBorderlandsBridge} from '../assets/world-crossing-bridge.js';

// A straight-down view: the shorter upper deck crosses the lower N/S road.
const fake=(height,lowerShift=0)=>new Map([
  ['tuesday-border-close',{segment:{lengthMeters:3648},width:7,row:t=>{const x=t*3648-3633.8;return {a:[x,height,3.5],b:[x,height,-3.5]};}}],
  ['tuesday-border-route',{segment:{lengthMeters:30000},width:7,row:t=>{const z=t*30000-17572.8;return {a:[-3.5+lowerShift,0,z],b:[3.5+lowerShift,0,z]};}}]
]);

test('makes only the measured elevated deck visibly supported outside the lower pavement',()=>{
  const bridge=buildBorderlandsBridge(fake(4.91),()=>-1);
  assert.ok(bridge?.deck.length>0&&bridge?.abutments.length>0&&bridge?.parapets.length>0);
  assert.ok(bridge.headroom>4.4&&bridge.headroom<4.6);
  assert.equal(bridge.supports.length,2);
  assert.ok(bridge.supports.every(s=>s.clearance>4.65));
  assert.ok(bridge.deck.every(v=>Number.isFinite(v)));
});

test('does not place support under a crossing with inadequate or obstructed lower clearance',()=>{
  assert.equal(buildBorderlandsBridge(fake(3.2),()=>-1),null);
  assert.equal(buildBorderlandsBridge(fake(4.91,7.2),()=>-1),null);
});
