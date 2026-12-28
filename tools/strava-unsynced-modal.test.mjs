import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {stravaUnsyncedModalDecision,stravaUnsyncedDismissKey,stravaUnsyncedCopy} from '../assets/strava-unsynced-modal.mjs';

const base={uid:'owner-A',dismissed:false};
test('shows only for a confirmed, fresh status where Strava sync is not enabled and no Strava rides exist',()=>{
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:false,syncEnabled:false,stravaRideCount:0}}),'show');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false,stravaRideCount:0}}),'show');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:false}}),'show','not connected and count unknown');
});
test('never shows when sync is enabled, even with zero Strava rides',()=>{
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:true,stravaRideCount:0}}),'skip');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:true,stravaRideCount:1755}}),'skip');
});
test('does not claim unsynced when Strava rides were synced before',()=>{
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false,stravaRideCount:1755}}),'skip');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false},counts:{strava:12}}),'skip','falls back to archive counts');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false}}),'skip','connected, sync off, count unknown');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false,countsDeferred:true}}),'wait');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:false,syncEnabled:false,countsDeferred:true}}),'wait');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false,countsDeferred:true},counts:{strava:0}}),'show');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:false,syncEnabled:false,countsDeferred:true},counts:{strava:42}}),'skip');
});
test('waits while status is loading or only cached; skips signed-out, dismissed, QA and test trainer',()=>{
  assert.equal(stravaUnsyncedModalDecision({...base,status:null}),'wait');
  assert.equal(stravaUnsyncedModalDecision({...base,status:{connected:true,syncEnabled:false,cached:true,stravaRideCount:0}}),'wait');
  assert.equal(stravaUnsyncedModalDecision({...base,uid:null,status:{connected:false}}),'skip');
  assert.equal(stravaUnsyncedModalDecision({...base,dismissed:true,status:{connected:false}}),'skip');
  assert.equal(stravaUnsyncedModalDecision({...base,privateQa:true,status:{connected:false}}),'skip');
  assert.equal(stravaUnsyncedModalDecision({...base,testTrainer:true,status:{connected:false}}),'skip');
});
test('dismissal key is per owner and copy is Dutch + English as requested',()=>{
  assert.notEqual(stravaUnsyncedDismissKey('a'),stravaUnsyncedDismissKey('b'));
  assert.equal(stravaUnsyncedDismissKey(null),null);
  const nl=stravaUnsyncedCopy('nl'),en=stravaUnsyncedCopy('en');
  assert.equal(nl.title,'Strava nog niet gesynchroniseerd');
  assert.equal(nl.body,'Je Strava-ritten zijn nog niet gesynchroniseerd. Je ziet daarom alleen lokaal gereden vRide-data in je Analyse en Training.');
  assert.equal(nl.settings,'Strava aanzetten in Instellingen');assert.equal(nl.continue,'Doorgaan zonder Strava');
  assert.equal(en.title,'Strava not synced yet');
  assert.equal(en.body,'Your Strava rides are not synced yet, so only locally ridden vRide data is shown in Analysis and Training.');
  assert.equal(en.settings,'Enable Strava in Settings');assert.equal(en.continue,'Continue without Strava');
  assert.equal(stravaUnsyncedCopy('de').title,en.title);
});
test('ride.html wires the prompt into Analyse and Training and opens Strava settings',async()=>{
  const s=await readFile(new URL('../ride.html',import.meta.url),'utf8');
  for(const t of ['id="stravaUnsyncedDialog"','strava-unsynced-modal.mjs?v=2',"maybeShowStravaUnsyncedModal('analysis')","maybeShowStravaUnsyncedModal('training')",
    "vride-strava-home-status","sessionStorage.setItem(key,'1')","activeSettingsTab='devices';openSettings();requestAnimationFrame(()=>$('stravaSettings')?.scrollIntoView",
    'trainingWorkspace.close()','PRIVATE_SOURCE_QA||testTrainerEnabled){stravaUnsyncedPending=null'])assert.ok(s.includes(t),t);
  const css=await readFile(new URL('../assets/landing-primary.css',import.meta.url),'utf8');assert.ok(css.includes('#stravaUnsyncedDialog'));
  assert.match(s,/\/assets\/landing-primary\.css\?v=\d+/);
});
