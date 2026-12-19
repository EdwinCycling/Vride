import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const ride=(await readFile(new URL('../ride.html',import.meta.url),'utf8')).replaceAll('\r\n','\n');
const block=(a,b)=>{const i=ride.indexOf(a), j=ride.indexOf(b,i); assert.ok(i>=0&&j>i); return ride.slice(i,j);};
const sameRideSelection=runInNewContext(block('function sameRideSelection(', 'function loadedRideSearch(')+';sameRideSelection',{URLSearchParams});
test('equivalent route settings do not reload the trainer connection',()=>{
  assert.equal(sameRideSelection('?course=world&route=coast-short','?start=coast-start&direction=forward&course=world&route=coast-short&race=0&raceDifficulty=below'),true);
  assert.equal(sameRideSelection('?course=world&trial=tt-coast-sprint','?course=world&trial=tt-coast-sprint&race=0'),true);
});
test('routes, directions and race difficulty really change the ride',()=>{
  const base='?course=world&start=coast-start&route=coast-short';
  assert.equal(sameRideSelection(base,base+'&direction=reverse'),false);
  assert.equal(sameRideSelection(base,'?course=world&route=pine-hollow-mtb'),false);
  assert.equal(sameRideSelection(base,'?course=world&trial=tt-coast-sprint'),false);
  assert.equal(sameRideSelection(base+'&race=1&raceDifficulty=below',base+'&race=1&raceDifficulty=above'),false);
  assert.equal(sameRideSelection('?course=custom&gpxReload=1','?course=custom&gpxReload=2'),false);
});
function mock({connected=false,same=true}={}) {
  const events=[], elems={routeTransition:{hidden:true,style:{}},bt:{click:()=>events.push('pair')}};
  const ctx={location:{search:'?course=world'},navigator:{bluetooth:{}},bike:{dev:connected?{gatt:{connected:true}}:null},
    waitingForPedalStart:false,personalizedName:()=>'',sessionStorage:{setItem(){}},
    $:id=>elems[id] ||= {addEventListener:(_name,fn)=>ctx.click=fn},
    selectedRideSearch:()=>'?course=world&route=next',loadedRideSearch:()=>'?course=world',
    sameRideSelection:()=>same,loadRideSelection:()=>events.push('load'),
    rememberPendingRideStart:()=>events.push('remember'),updateRouteContinuityNote:()=>events.push('note'),
    startPendingRideAfterTrainerReconnect:()=>events.push('start'),startActivityNow:()=>events.push('pedal')};
  runInNewContext(block('function loadSelectedRideBeforePairing()', "$('startRide').addEventListener('click', () => {") + block("$('startRide').addEventListener('click', () => {",'const btLabel ='),ctx);
  ctx.click();
  return events;
}
test('first load the requested route, only then pair on that page',()=>{
  assert.deepEqual(mock({connected:true,same:false}),['load']);
  assert.deepEqual(mock({connected:false,same:false}),['load']);
  assert.deepEqual(mock({connected:false,same:true}),['remember','pair','note']);
  assert.deepEqual(mock({connected:true,same:true}),['remember','start']);
});
test('reconnect overlay and feedback exist, pair choice stays on same selected route',()=>{
  assert.match(ride,/id="routeTransition" role="status"/);
  assert.match(ride,/id="routeContinuityNote" role="status"/);
  assert.match(block('function startPendingRideAfterTrainerReconnect()', 'const pendingRideStartOnLoad'),/if \(!sameRideSelection\(loadedRideSearch\(\), selectedRideSearch\(\)\)\) return false/);
  assert.match(block('function startPendingRideAfterTrainerReconnect()', 'const pendingRideStartOnLoad'),/!bike.dev\?\.gatt\?\.connected/);
});

test('the separate trainer button also loads the final route before opening Bluetooth', () => {
  const events=[];
  const elems={routeTransition:{hidden:true},bt:{click:()=>events.push('pair')}};
  const ctx={bike:{dev:null},$:id=>elems[id] ||= {addEventListener:(_name,fn)=>ctx.click=fn},
    loadSelectedRideBeforePairing:()=>{events.push('route');return true;}};
  runInNewContext(block("$('landingTrainer').addEventListener", 'function keepLocalTestTrainer'),ctx);
  ctx.click();
  assert.deepEqual(events,['route']);
  ctx.loadSelectedRideBeforePairing=()=>false;
  ctx.click();
  assert.deepEqual(events,['route','pair']);
});

test('local simulator can resolve an initial route before the helper source is reached',()=>{
  const helper=block('function keepLocalTestTrainer(', '// Compare what the world');
  const run=enabled=>runInNewContext("const result = keepLocalTestTrainer('?course=world&route=leuven-city');\n"+helper+'\nresult;', {URLSearchParams,testTrainerEnabled:enabled});
  assert.equal(run(true),'?course=world&route=leuven-city&testTrainer=1');
  assert.equal(run(false),'?course=world&route=leuven-city');
});
