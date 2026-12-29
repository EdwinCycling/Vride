import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRideCooldown, cooldownSummary, cooldownDuration, cooldownCopy, COOLDOWN_GRADE } from '../assets/ride-cooldown.mjs';
import { createRideStravaUploads } from '../assets/ride-strava-uploads.mjs';

const sample = (cooldown, now, power, measuredAt = now, extra = {}) =>
  cooldown.update({ now, power, measuredAt, connected:true, visible:true, ...extra });

test('ten observed seconds without power complete the cool-down', () => {
  const c = createRideCooldown();
  assert.equal(c.start({now:1000, reason:'finish'}), true);
  assert.equal(c.start({now:1000}), false);
  assert.equal(sample(c,1000,0).remaining,10);
  for (let t=2000;t<11000;t+=1000) assert.equal(sample(c,t,0).complete,false);
  assert.equal(sample(c,11000,0).complete,true);
  assert.equal(c.stop().reason,'finish');
  assert.equal(c.active,false);
});

test('pedaling hides and resets the countdown, including a single positive watt', () => {
  const c=createRideCooldown();c.start({now:0});
  assert.equal(sample(c,0,0).remaining,10);
  assert.equal(sample(c,4000,0).remaining,10); // a stalled observer rearms the timer
  assert.equal(sample(c,5000,0).remaining,9);
  assert.equal(sample(c,6000,1).noPowerSince,null);
  assert.equal(sample(c,7000,0).remaining,10);
  assert.equal(sample(c,8000,75).noPowerSince,null);
  assert.equal(sample(c,9000,0).remaining,10);
  for(let t=10000;t<=19000;t+=1000) sample(c,t,0);
  assert.equal(c.get().complete,true);
});

test('a stale positive measurement cannot keep a ride open forever', () => {
  const c=createRideCooldown();c.start({now:1000});
  for(let t=1000;t<=11000;t+=1000) sample(c,t,150,1000);
  assert.equal(c.get().complete,true);
  assert.equal(c.get().powerFresh,false);
});

test('hidden tabs and long scheduler stalls cannot finish a ride in the background', () => {
  const c=createRideCooldown();c.start({now:0});
  sample(c,1000,0);sample(c,2000,0,2000,{visible:false});
  assert.equal(sample(c,90000,0).remaining,10);
  assert.equal(sample(c,100000,0).remaining,10);
  for(let t=101000;t<=110000;t+=1000) sample(c,t,0);
  assert.equal(c.get().complete,true);
});

test('a disconnected trainer counts down safely and the first power sample cancels it', () => {
  const c=createRideCooldown();c.start({now:0,save:false});
  assert.equal(sample(c,0,null,0,{connected:false}).powerFresh,false);
  assert.equal(sample(c,1000,null,0,{connected:false}).remaining,9);
  assert.equal(sample(c,2000,80).noPowerSince,null);
  assert.equal(c.stop().save,false);
});

test('summary is frozen independently of live values and durations format correctly', () => {
  const summary=cooldownSummary({durationSeconds:3723.8,distanceMeters:12345,ascentMeters:315},[{power:100},{power:200},{power:null}]);
  assert.deepEqual(summary,{durationSeconds:3723.8,distanceMeters:12345,ascentMeters:315,averagePower:150});
  assert.equal(cooldownDuration(3723.8),'1:02:03');
  assert.equal(cooldownDuration(63),'1:03');
  assert.equal(cooldownSummary({},[]).averagePower,null);
  assert.equal(COOLDOWN_GRADE,1);
  assert.equal(cooldownCopy('nl-NL').title,'Uitrijden');
});

test('Strava upload waits for processing and remembers success per owner and ride', async () => {
  const stored=new Map(), events=[];let submits=0,checks=0;
  const tracker=createRideStravaUploads({wait:async()=>{},onChange:x=>events.push(x.status),
    readConfirmed:(o,id)=>stored.get(o+id),writeConfirmed:(o,id,v)=>stored.set(o+id,v)});
  const options={owner:'a',id:'ride-1',submit:async()=>{submits++;return {uploadId:'7'};},
    check:async()=>{checks++;return checks===2?{activityId:123}:{uploadId:'7'};}};
  const first=tracker.run(options), second=tracker.run(options);
  assert.equal(first,second);
  assert.equal((await first).status,'uploaded');
  assert.equal(submits,1);assert.equal(checks,2);
  assert.equal(tracker.isBusy('a','ride-1'),false);
  assert.equal((await tracker.run(options)).activityId,'123');
  assert.equal(tracker.get('b','ride-1').status,'idle');
  assert.equal(tracker.get('a','ride-1').status,'uploaded');
  assert.equal(stored.get('aride-1'),'123');
  assert.ok(events.includes('processing'));
});

test('unknown uploads are checked without resubmitting and failed checks remain safe to retry', async () => {
  let submits=0,checks=0;
  const tracker=createRideStravaUploads({wait:async()=>{}});
  const options={owner:'a',id:'ride-2',submit:async()=>{submits++;return {status:'unknown',error:'Check Strava'};},
    check:async()=>{checks++;if(checks===1)throw Error('offline');return {activityId:456};}};
  assert.equal((await tracker.run(options)).status,'unknown');
  assert.equal((await tracker.run(options)).status,'unknown');
  assert.equal((await tracker.run(options)).status,'uploaded');
  assert.equal(submits,1);
});

test('persisted confirmations hide repeated uploads, while errors permit a retry', async () => {
  let calls=0;
  const tracker=createRideStravaUploads({readConfirmed:(owner,id)=>id==='done'?'987':null});
  assert.equal((await tracker.run({owner:'a',id:'done',submit:()=>{calls++;}})).status,'uploaded');
  const options={owner:'a',id:'new',submit:async()=>{if(++calls===1)throw Error('Not connected');return {activityId:'42'};},check:async()=>({})};
  assert.equal((await tracker.run(options)).status,'error');
  assert.equal((await tracker.run(options)).status,'uploaded');
  assert.equal(calls,2);
});

test('finish and manual stop use the cool-down before opening results and auto sync', () => {
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(html,/\$\('endRide'\)\.onclick=\(\)=>startRideCooldown\(\{reason:'manual'\}\)/);
  assert.match(html,/return startRideCooldown\(\{reason:'finish'\}\)/);
  assert.match(html,/const target = cooldown \? COOLDOWN_GRADE/);
  assert.match(html,/nativeEvidenceCapture\.settle\(segment\)/);
  assert.match(html,/activity\.paused=true;activity\.pausedAt=null;activity\.pauseReason='cooldown'/);
  assert.match(html,/function finishRideCooldown\(saveOverride\)/);
  const end=html.slice(html.indexOf('function finishRide(save)'),html.indexOf('function renderRideCooldown()'));
  assert.ok(end.indexOf('showResult(done,save,false)')>=0);
  assert.ok(end.indexOf('showResult(done,save,false)')<end.indexOf('void syncStrava(done)'));
  assert.match(html,/window\.vrideCompleteTimeTrial\?\.\(\)/);
  assert.doesNotMatch(html,/\$\('confirmEndRide'\)/);
});
