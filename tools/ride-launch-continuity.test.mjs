import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readAtlasStandalone } from '../assets/world-atlas-picker.js';
const ride=(await readFile(new URL('../ride.html',import.meta.url),'utf8')).replaceAll('\r\n','\n');
const block=(a,b)=>{const i=ride.indexOf(a), j=ride.indexOf(b,i); assert.ok(i>=0&&j>i); return ride.slice(i,j);};
const sameRideSelection=runInNewContext(block('function sameRideSelection(', 'function loadedRideSearch(')+';sameRideSelection',{URLSearchParams,readAtlasStandalone});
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
  assert.equal(sameRideSelection('?course=leckhampton&via=atlas','?via=atlas&course=leckhampton'),true);
  assert.equal(sameRideSelection('?course=leckhampton&via=atlas','?course=valley&via=atlas'),false);
  assert.equal(sameRideSelection('?course=custom','?course=custom&via=atlas'),true);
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
  const run=(enabled,qa=false,initial='',sections=false,stage=false,route='?course=world&route=leuven-city')=>runInNewContext("const result = keepLocalTestTrainer(route);\n"+helper+'\nresult;', {URLSearchParams,route,courseParams:new URLSearchParams(initial),testTrainerEnabled:enabled,QA_PORDOI:qa,QA_PORDOI_HAIRPIN:false,QA_PORDOI_UPPER:false,QA_PORDOI_CREST:false,QA_PORDOI_OPEN:qa&&sections&&new URLSearchParams(initial).get('qaPordoiOpen')==='1',QA_PORDOI_MASE:qa&&sections&&new URLSearchParams(initial).get('qaPordoiMase')==='1',QA_PORDOI_EAST:qa&&sections&&new URLSearchParams(initial).get('qaPordoiEast')==='1',QA_SECTIONS:sections,QA_BOURG_B3:qa&&sections&&new URLSearchParams(initial).get('qaGrandMaison')==='1'&&new URLSearchParams(initial).get('qaLowerMeadow')==='1'&&new URLSearchParams(initial).get('qaBourgB3')==='1',QA_BOURG_B4:qa&&sections&&new URLSearchParams(initial).get('qaBourgB4')==='1'&&new URLSearchParams(initial).get('qaBourgB3')==='1'&&new URLSearchParams(initial).get('qaGrandMaison')==='1'&&new URLSearchParams(initial).get('qaLowerMeadow')==='1',QA_BOURG_B5:qa&&sections&&['qaBourgB5','qaBourgB4','qaBourgB3','qaGrandMaison','qaLowerMeadow'].every(k=>new URLSearchParams(initial).get(k)==='1'),QA_BOURG_B6:qa&&sections&&['qaBourgB6','qaBourgB5','qaBourgB4','qaBourgB3','qaGrandMaison','qaLowerMeadow'].every(k=>new URLSearchParams(initial).get(k)==='1'),QA_BOURG_B7:qa&&sections&&['qaBourgB7','qaBourgB6','qaBourgB5','qaBourgB4','qaBourgB3','qaGrandMaison','qaLowerMeadow'].every(k=>new URLSearchParams(initial).get(k)==='1'),QA_BOURG_B8:qa&&sections&&['qaBourgB8','qaBourgB7','qaBourgB6','qaBourgB5','qaBourgB4','qaBourgB3','qaGrandMaison','qaLowerMeadow'].every(k=>new URLSearchParams(initial).get(k)==='1'),QA_BOURG_B9:qa&&sections&&['qaBourgB9','qaBourgB8','qaBourgB7','qaBourgB6','qaBourgB5','qaBourgB4','qaBourgB3','qaGrandMaison','qaLowerMeadow'].every(k=>new URLSearchParams(initial).get(k)==='1'),QA_PORDOI_SNOW_STUDY:qa&&sections&&new URLSearchParams(initial).get('qaPordoiSnowStudy')==='1',QA_KIJKDUIN_WATER:qa&&sections&&enabled&&stage==='f1-nwb-kijkduin-island'&&new URLSearchParams(initial).get('qaKijkduinWater')==='1',QA_KIJKDUIN_BUILDINGS:qa&&sections&&enabled&&stage==='f1-nwb-kijkduin-island'&&new URLSearchParams(initial).get('qaKijkduinBuildings')==='1',QA_GARDENA_FINE_DTM:qa&&sections&&new URLSearchParams(initial).get('qaColfoscoForest')==='1'&&new URLSearchParams(initial).get('qaGardenaFineDtm')==='1',QA_GARDENA_TERRACE:qa&&sections&&new URLSearchParams(initial).get('qaColfoscoForest')==='1'&&new URLSearchParams(initial).get('qaGardenaTerrace')==='1',QA_COLFOSCO_FOREST:qa&&sections&&new URLSearchParams(initial).get('qaColfoscoForest')==='1',QA_COAST_BOULEVARD:qa&&sections&&new URLSearchParams(initial).get('qaCoastBoulevard')==='1',QA_LOWMEADOW:qa&&sections&&new URLSearchParams(initial).get('qaGrandMaison')==='1'&&new URLSearchParams(initial).get('qaLowerMeadow')==='1',QA_GRANDMAISON:qa&&sections&&new URLSearchParams(initial).get('qaGrandMaison')==='1',SCHELPENDAAL:Boolean(stage),F1_NWB_STAGE:typeof stage==='string'&&stage.startsWith('f1-nwb-')?stage:null,F1_NOORD:['f1-noord','f1-noord-long'].includes(stage),F1_NOORD_LONG:stage==='f1-noord-long',localTestParams:new URLSearchParams(initial)});
  assert.equal(run(true),'?course=world&route=leuven-city&testTrainer=1');
  assert.equal(run(false),'?course=world&route=leuven-city');
  assert.equal(run(false,true),'?course=world&route=leuven-city&qaRoutes=1');
  assert.equal(run(false,true,'',true),'?course=world&route=leuven-city&qaRoutes=1&qaSections=1');
  assert.equal(run(false,true,'',true,true),'?course=world&route=leuven-city&qaRoutes=1&qaSections=1');
  assert.equal(run(false,true,'',true,true,'?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&qaRoutes=1&qaSections=1&qaStage=schelpendaal');
  assert.equal(run(false,true,'',true,'f1-noord','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&qaRoutes=1&qaSections=1&qaStage=f1-noord');
  assert.equal(run(false,true,'',true,'f1-noord'),'?course=world&route=leuven-city&qaRoutes=1&qaSections=1');
  assert.equal(run(false,true,'',true,'f1-noord-long','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&qaRoutes=1&qaSections=1&qaStage=f1-noord-long');
  assert.equal(run(false,true,'',true,'f1-noord-long'),'?course=world&route=leuven-city&qaRoutes=1&qaSections=1');
  assert.equal(run(false,true,'',true,'f1-nwb-600955163','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&qaRoutes=1&qaSections=1&qaStage=f1-nwb-600955163');
  assert.equal(run(false,true,'',true,'f1-nwb-600955163'),'?course=world&route=leuven-city&qaRoutes=1&qaSections=1');
  assert.equal(run(true,true,'qaPordoiEast=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1&qaPordoiEast=1');
  assert.equal(run(true,true,'qaGrandMaison=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1');
  assert.equal(run(true,true,'qaPordoiMase=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1&qaPordoiMase=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1&qaBourgB8=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1&qaBourgB8=1');
  assert.equal(run(true,true,'qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1&qaBourgB8=1&qaBourgB9=1',true,false,'?course=croix-d926'),'?course=croix-d926&testTrainer=1&qaRoutes=1&qaSections=1&qaGrandMaison=1&qaLowerMeadow=1&qaBourgB3=1&qaBourgB4=1&qaBourgB5=1&qaBourgB6=1&qaBourgB7=1&qaBourgB8=1&qaBourgB9=1');
  assert.equal(run(true,true,'qaPordoiOpen=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1&qaPordoiOpen=1');
  assert.equal(run(true,true,'qaPordoiOpen=1&qaPordoiLandmarks=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1&qaPordoiOpen=1&qaPordoiLandmarks=1');
  assert.equal(run(true,true,'qaPordoiLandmarks=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1');
  assert.equal(run(false,true,'qaCoastBoulevard=1',true,false,'?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&qaRoutes=1&qaSections=1&qaCoastBoulevard=1');
  assert.equal(run(false,false,'qaCoastBoulevard=1',false,false,'?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass');
  assert.equal(run(true,true,'qaColfoscoForest=1',true,false,'?course=gardena'),'?course=gardena&testTrainer=1&qaRoutes=1&qaSections=1&qaColfoscoForest=1');
  assert.equal(run(false,false,'qaColfoscoForest=1',false,false,'?course=gardena'),'?course=gardena');
  assert.equal(run(true,true,'qaColfoscoForest=1&qaGardenaTerrace=1',true,false,'?course=gardena'),'?course=gardena&testTrainer=1&qaRoutes=1&qaSections=1&qaColfoscoForest=1&qaGardenaTerrace=1');
  assert.equal(run(true,true,'qaColfoscoForest=1&qaGardenaFineDtm=1',true,false,'?course=gardena'),'?course=gardena&testTrainer=1&qaRoutes=1&qaSections=1&qaColfoscoForest=1&qaGardenaFineDtm=1');
  assert.equal(run(true,true,'qaKijkduinBuildings=1',true,'f1-nwb-kijkduin-island','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&testTrainer=1&qaRoutes=1&qaSections=1&qaKijkduinBuildings=1&qaStage=f1-nwb-kijkduin-island');
  assert.equal(run(false,false,'qaKijkduinBuildings=1',false,false,'?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass');
  assert.equal(run(true,true,'qaKijkduinWater=1',true,'f1-nwb-kijkduin-island','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&testTrainer=1&qaRoutes=1&qaSections=1&qaKijkduinWater=1&qaStage=f1-nwb-kijkduin-island');
  assert.equal(run(true,true,'qaCoastDunes=1&qaKijkduinSeam=1',true,'f1-nwb-kijkduin-island','?course=hoek-f1-molenslag-bypass'),'?course=hoek-f1-molenslag-bypass&testTrainer=1&qaRoutes=1&qaSections=1&qaCoastDunes=1&qaKijkduinSeam=1&qaStage=f1-nwb-kijkduin-island');
  assert.equal(run(true,true,'qaPordoiSnowStudy=1',true,false,'?course=pordoi'),'?course=pordoi&testTrainer=1&qaRoutes=1&qaSections=1&qaPordoiSnowStudy=1');
  assert.equal(run(false,false,'qaPordoiSnowStudy=1',false,false,'?course=pordoi'),'?course=pordoi');
  assert.equal(run(true,true,'testSpeedKmh=40&audit=time&arbitrary=skip'),'?course=world&route=leuven-city&testTrainer=1&testSpeedKmh=40&audit=time&qaRoutes=1');
});
