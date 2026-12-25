import test from 'node:test';
import assert from 'node:assert/strict';
import {liveRidersHudState} from '../assets/live-riders-hud-policy.mjs';
import {readFile} from 'node:fs/promises';
const ready={launcherVisible:false,rideActive:true,uid:'own',sharing:true,connectionKnown:true,connected:true,rosterLoaded:true,error:false,riders:[{id:'other:1'}]};
test('ride HUD is visible only with actual current authenticated live roster, opt-in and active ride',()=>{
 assert.deepEqual(liveRidersHudState(ready),{visible:true,riders:ready.riders});
 for(const field of ['rideActive','sharing','connectionKnown','connected','rosterLoaded']){
  const state=liveRidersHudState({...ready,[field]:false});assert.equal(state.visible,false,field);if(field!=='rideActive')assert.deepEqual(state.riders,[],field);
 }
 for(const patch of [{uid:null},{error:true},{riders:[]},{riders:undefined}])assert.equal(liveRidersHudState({...ready,...patch}).visible,false);
});
test('launcher keeps account and consent controls available regardless of roster; stale roster is never exposed',()=>{
 const s=liveRidersHudState({...ready,launcherVisible:true,sharing:false});assert.equal(s.visible,true);assert.deepEqual(s.riders,[]);
 assert.equal(liveRidersHudState({launcherVisible:true}).visible,true);
 assert.deepEqual(liveRidersHudState({...ready,connected:false}).riders,[]);
 assert.deepEqual(liveRidersHudState({...ready,error:true}).riders,[]);
});
test('runtime hooks are event driven and the manual account dialog is not a displayed empty HUD',async()=>{
 const a=await readFile(new URL('../account-ui.js',import.meta.url),'utf8'),r=await readFile(new URL('../ride.html',import.meta.url),'utf8'),css=await readFile(new URL('../assets/ride-hud-layout.css',import.meta.url),'utf8');
 assert.match(a,/liveRidersHudState\(/);assert.match(a,/box\.hidden\s*=\s*!state\.visible/);assert.match(a,/window\.vrideOtherRiders\s*=\s*state\.riders/);
 assert.match(a,/window\.addEventListener\('vride-live-ride-state', renderLiveStatus\)/);assert.match(a,/accountDialog\.showModal\(\)/);assert.match(a,/accountDialog\.addEventListener\('close'/);assert.match(a,/accountSlot\.append\(accountDetails\)/);assert.match(r,/id="openLiveSharingSettings"/);assert.match(r,/window\.vrideOpenLiveSharing\(\)/);
 assert.match(a,/generation !== presenceGeneration/);assert.match(a,/window\.addEventListener\('vride-auth-state-changing', \(\) => \{ uid = null; sharing\.checked = false; stop\(\)/);
 assert.match(r,/window\.icsaActivity = activity;\s*setLiveRideHudActive\(/);assert.match(r,/activity\.openCourseFinished = true;\s*setLiveRideHudActive\(false\)/);assert.match(r,/window\.icsaActivity = null;\s*setLiveRideHudActive\(false\)/);
 assert.match(css,/#onlineRidersPanel\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});
