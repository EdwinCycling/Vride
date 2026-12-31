import test from 'node:test';
import assert from 'node:assert/strict';
import {STRADE_2021} from '../assets/strade-bianche-2021.mjs';
import {createStradeReviewRuntime} from '../assets/strade-bianche-review-runtime.mjs';

// Deliberately synthetic, metre-scale geometry for runtime tests only.
const profile=()=>({id:STRADE_2021.id,status:'HOLD',lengthM:100000,
  stations:[0,50000,100000],road:[[0,100,0],[30000,200,40000],[80000,150,40000]],
  rideHeights:[100,200,150],verticalDatum:'test-datum',
  lidarEvidence:{routeSha256:'a'.repeat(64),profileSha256:'b'.repeat(64)}});
const surfaces=()=>[{from:0,to:40000,kind:'limestone-gravel'},
  {from:40000,to:99000,kind:'asphalt'},{from:99000,to:100000,kind:'cobbles'}];

test('isolated Strade review uses the existing finite world runtime',()=>{
  const ride=createStradeReviewRuntime(profile(),surfaces());
  assert.equal(ride.status,'HOLD');
  assert.equal(ride.getState().routeDistanceMeters,100000);
  assert.deepEqual([ride.sampleAt(50000).x,ride.sampleAt(50000).y,ride.sampleAt(50000).z],[30000,200,40000]);
  assert.equal(ride.sampleAt(100).surfaceKind,'limestone-gravel');
  assert.equal(ride.sampleAt(40000).surfaceKind,'asphalt');
  assert.equal(ride.sampleSurfaceAt(99999).surfaceKind,'cobbles');
  assert.equal(ride.sampleAt(200000).x,80000);
  assert.equal(ride.advance(100001).state.finished,true);
  assert.equal(ride.getState().remainingDistanceMeters,0);
});

test('isolated review rejects missing evidence, gaps and distorted distances',()=>{
  assert.throws(()=>createStradeReviewRuntime({...profile(),lidarEvidence:null},surfaces()),/LiDAR/);
  const gap=surfaces();gap[1].from++;assert.throws(()=>createStradeReviewRuntime(profile(),gap),/wegdek/);
  const wrong=profile();wrong.road[1][0]+=5000;
  assert.throws(()=>createStradeReviewRuntime(wrong,surfaces()),/bronlijn/);
  assert.throws(()=>createStradeReviewRuntime({...profile(),status:'READY'},surfaces()));
});
