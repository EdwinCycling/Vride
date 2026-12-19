import test from 'node:test';
import assert from 'node:assert/strict';
import { alpineRetainingProfile } from '../assets/stelvio-road-support.js';
test('rock shelves leave pavement crown and terrain toe unchanged',()=>{
 for(const phase of [0,1,2.4,6.1]){
  assert.equal(alpineRetainingProfile(0,phase,1),0);
  assert.equal(alpineRetainingProfile(1,phase,1),1);
  const values=Array.from({length:101},(_,i)=>alpineRetainingProfile(i/100,phase,1));
  assert.ok(values.every((v,i)=>!i||v>=values[i-1]));
  assert.ok(values.some((v,i)=>Math.abs(v-i/100)>.027));
 }
});
test('retaining shape fades to old profile outside exposed high slopes',()=>{
 assert.equal(alpineRetainingProfile(.45,1.3,0),.45);
 assert.ok(Math.abs(alpineRetainingProfile(.45,1.3,.25)-.45)<Math.abs(alpineRetainingProfile(.45,1.3,1)-.45));
});
