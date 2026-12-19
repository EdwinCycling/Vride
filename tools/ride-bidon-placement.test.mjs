import test from 'node:test';
import assert from 'node:assert/strict';
import { findNearbyBidonSpot } from '../assets/ride-roadside-life.js';

test('missed bidon spot relocates to the first safe station and returns its real position',()=>{
 const seen=[];
 const pick=at=>{seen.push(at);return at===1228?{x:2,z:5}:null;};
 assert.deepEqual(findNearbyBidonSpot(1200,1600,pick),{at:1228,spot:{x:2,z:5}});
 assert.ok(seen.every(at=>Math.abs(at-1200)<=60));
});
test('bidon fallback skips course start and finish and can leave an unsafe segment empty',()=>{
 const seen=[];
 assert.equal(findNearbyBidonSpot(18,76,at=>{seen.push(at);return null;}),null);
 assert.ok(seen.length>0&&seen.every(at=>at>=12&&at<64));
});
