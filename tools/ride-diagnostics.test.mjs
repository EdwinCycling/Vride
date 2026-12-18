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
