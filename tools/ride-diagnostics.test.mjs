import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRideDiagnostics, DIAGNOSTIC_KEY} from '../assets/ride-diagnostics.js';
import {readFile} from 'node:fs/promises';
test('the trace survives route loads, is bounded, and omits account and device data',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const first=createRideDiagnostics({storage,version:'test',now:()=>1000});
  first.add('bluetooth-picked',{phase:'pair',uid:'private',token:'secret',deviceId:'serial'});
  const next=createRideDiagnostics({storage,version:'test',now:()=>2000});
  next.add('pedal-wait',{threshold:150});
  assert.deepEqual(JSON.parse(next.report()).events.map(e=>e.event),['bluetooth-picked','pedal-wait']);
  assert.doesNotMatch(next.report(),/private|secret|serial/);
  for(let i=0;i<80;i++)next.add('load',{elapsed:i});
  assert.equal(JSON.parse(data.get(DIAGNOSTIC_KEY)).length,48);
});
test('world selection goes straight to the chosen ride when a trainer is not yet attached',async()=>{
  const h=await readFile(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(h,/function saveWorldMapChoice\(\)[\s\S]*?worldMapDialog'\)\.close\(\);\s*\/\/[^\n]*\n\s*if \(!bike.dev\?\.gatt\?\.connected\) loadSelectedRideBeforePairing\(\);/);
  assert.match(h,/if \(now - pedalStartAboveSince >= 2000\) startActivityNow\('pedal-threshold'\)/);
});

test('frame pacing captures sparse hitches even when the typical frame is near 60 FPS',async()=>{
 const {createFramePacingReport}=await import('../assets/ride-frame-pacing.js');
 const pacing=createFramePacingReport({windowMs:103});
 assert.equal(pacing.record({now:0,delta:200,at:0}),null);
 for(const t of [16,32,48,64]){assert.equal(pacing.record({now:t,delta:16,at:t}),null);pacing.endFrame(2,7,1);}
 pacing.snapshot(90,91);
 const metrics=pacing.record({now:110,delta:46,at:900});
 assert.equal(metrics.frameP50,16);
 assert.equal(metrics.frameP99,46);
 assert.equal(metrics.slowFrames25,1);
 assert.equal(metrics.slowFrames50,0);
 assert.equal(metrics.worstAtMeters,900);
 assert.equal(metrics.precedingRenderMs,7);
 assert.equal(metrics.slowCheckpointFrames,1);
 assert.equal(metrics.maxCheckpointMs,1);
 pacing.reset();
 assert.equal(pacing.record({now:1000,delta:890,at:900}),null);
});
test('a worst frame can occur independently of checkpoints',async()=>{
 const {createFramePacingReport}=await import('../assets/ride-frame-pacing.js');
 const pacing=createFramePacingReport({windowMs:150});
 pacing.record({now:0,delta:16,at:0});
 pacing.snapshot(8,9);
 pacing.record({now:16,delta:16,at:16});
 pacing.endFrame(8,12,4);
 const metrics=pacing.record({now:153,delta:137,at:70});
 assert.equal(metrics.slowCheckpointFrames,0);
 assert.equal(metrics.slowFrames50,1);
 assert.equal(metrics.precedingSceneMs,8);
});
