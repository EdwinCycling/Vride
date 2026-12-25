import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placePinePond} from '../assets/pine-pond-placement.mjs';

const frame={x:0,z:0,tx:1,tz:0};
const spec={side:1,offsetMeters:54,radiusAlongMeters:48,radiusAcrossMeters:30};
const line=(id,z)=>[{segmentId:id,kind:'trail',x:-100,z},{segmentId:id,kind:'trail',x:100,z}];

test('preserves a clear original basin and its orientation',()=>{
  const pond=placePinePond(frame,spec,line('original',0));
  assert.equal(pond.x,0);
  assert.equal(pond.z,54);
  assert.deepEqual([pond.tx,pond.tz,pond.nx,pond.nz],[1,0,-0,1]);
});

test('moves the basin when a distant switchback crosses its protected shore',()=>{
  const roads=[...line('original',0),...line('switchback',54)];
  const pond=placePinePond(frame,spec,roads);
  assert.ok(pond);
  assert.notDeepEqual([pond.x,pond.z],[0,54]);
  // Both full line segments, including the space between endpoints, are protected.
  for(const z of [0,54]){
    const dx=Math.max(0,Math.abs(pond.x)-100);
    const normalized=Math.hypot(dx/(48*1.2+6.5*48/30),Math.abs(z-pond.z)/(30*1.2+6.5));
    assert.ok(normalized>1);
  }
});

test('never places a basin on forbidden land or joins separate road segments',()=>{
  assert.equal(placePinePond(frame,spec,[],()=>false),null);
  assert.equal(placePinePond(null,spec,[]),null);
  const separate=[{segmentId:'a',x:-100,z:54},{segmentId:'b',x:100,z:54}];
  assert.equal(placePinePond(frame,spec,separate).z,54);
});
