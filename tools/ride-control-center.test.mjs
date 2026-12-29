import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {normalizePacerPercent,scaledPacerWatts} from '../assets/ride-control-center.mjs';

test('pacer percentage is bounded, stepped and applied to every base power',()=>{
  assert.equal(normalizePacerPercent(undefined),100);
  assert.equal(normalizePacerPercent(null),100);
  assert.equal(normalizePacerPercent(2),50);
  assert.equal(normalizePacerPercent(199),150);
  assert.equal(normalizePacerPercent(108),110);
  assert.deepEqual([160,170,180].map(w=>scaledPacerWatts(w,110)),[176,187,198]);
});
test('ride menu uses configured metrics, live grade, real steering and unsaved finish',async()=>{
  const html=await readFile(new URL('../ride.html',import.meta.url),'utf8');
  const menu=await readFile(new URL('../assets/ride-control-center.mjs',import.meta.url),'utf8');
  assert.match(html,/settings\.handlebarMetrics\.slice\(0,settings\.handlebarCount\)/);
  assert.match(html,/baseWatts = scaledPacerWatts/);
  assert.match(html,/currentGrade:known\?profile\.currentGrade:null/);
  assert.match(html,/landing\.classList\.remove\('hidden'\);setClean\(false\)/);
  assert.match(html,/window\.vrideCompanionChooseDirection\(choice\.choiceId\?\?side,junction\.id\)/);
  assert.match(menu,/\['computer','selected','all','map','climb','controls'\]/);
});
