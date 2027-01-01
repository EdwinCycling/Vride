import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createLapPlanSelection,resolveLapPlanSelection} from '../assets/world-lap-plan.mjs';
import {circuitLapInfo,circuitLapCheckpoint,circuitLapGoalReached} from '../assets/world-circuit-lap-hud.js';
import {warmupPlan,warmupLabel,formatWarmupFinish} from '../assets/warmup-cockpit.mjs';
import {createRideEtaTracker} from '../assets/route-eta.mjs';
const code=(await readFile(new URL('../ride.html',import.meta.url),'utf8')).replaceAll('\r\n','\n');
const block=(a,b)=>{const i=code.indexOf(a),j=code.indexOf(b,i);assert.ok(i>=0&&j>i,`${a}..${b}`);return code.slice(i,j);};
const asJson=v=>JSON.parse(JSON.stringify(v));

test('route-scoped no-goal travels through real ride selection and survives a restart on the same loaded route',()=>{
 const store=new Map(),sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const source=block('const LAP_END_SESSION_KEY=', 'let activeLapStop =')+block('function currentLapRouteId()', 'function selectedLapRouteId(');
 const ctx={sessionStorage,worldSelectedCircuit:{id:'track-one'},COURSE:'world',createLapPlanSelection,resolveLapPlanSelection,readCircuitGoal:()=>5};
 const api=runInNewContext(source+";({set:setLapEndSelection,read:readLapSelection})",ctx);
 api.set('track-one','stop',false);
 assert.deepEqual(asJson(JSON.parse(store.get('vride-lap-end'))),{routeId:'track-one',goalEnabled:false,mode:'continue'});
 assert.deepEqual(asJson(api.read()),{goalEnabled:false,goal:null,mode:'continue',matched:true});
 assert.ok(store.has('vride-lap-end'),'warm-up must not consume the committed choice');
 assert.deepEqual(asJson(api.read({consume:true})),{goalEnabled:false,goal:null,mode:'continue',matched:true});
 assert.equal(store.has('vride-lap-end'),false);
 assert.deepEqual(asJson(api.read()),{goalEnabled:false,goal:null,mode:'continue',matched:true},'restart same route keeps its actual plan');
 ctx.worldSelectedCircuit={id:'pienza'};
 assert.deepEqual(asJson(api.read()),{goalEnabled:true,goal:5,mode:'continue',matched:false});
 api.set('pienza','stop',true);assert.deepEqual(asJson(api.read()),{goalEnabled:true,goal:5,mode:'stop',matched:true});
});

test('continuous warm-up has no finish distance, ascent or time but preserves verified route climbs',()=>{
 const eta={distanceMeters:10000,ascentMeters:500,estimatedSeconds:3600,estimateQuality:'personal'};
 const p=warmupPlan({unbounded:true,eta,climbs:[{name:'Hill',category:2},{name:'Hill',category:2},{name:'Unknown'}]});
 assert.equal(p.distanceMeters,null);assert.equal(p.ascentMeters,null);assert.equal(p.estimatedSeconds,null);assert.equal(p.laps,null);assert.equal(formatWarmupFinish(p.estimatedSeconds),null);assert.equal(p.climbs.length,1);
 assert.equal(warmupLabel('Unlimited laps','nl'),'Vrij doorrijden · geen einddoel');
 assert.equal(warmupLabel('Target time if starting now','nl'),'Tussendoeltijd bij start nu');
 const free=warmupPlan({free:true,eta,climbs:[{name:'Hill',category:2}]});assert.equal(free.estimatedSeconds,null);assert.deepEqual(free.climbs,[]);
 const bounded=warmupPlan({laps:3,mode:'continue',eta,climbs:[{name:'Hill',category:2}]});assert.equal(bounded.distanceMeters,10000);assert.equal(bounded.estimatedSeconds,3600);assert.equal(bounded.climbs.length,1);
});

test('ETA pipeline uses no denominator for continuous and free rides and retains a finite target',()=>{
 let sampled=0;
 const ctx={WORLD_ROUTE:true,worldSelectedCircuit:{id:'track-one'},LOOP_ROUTE:false,selectedWorldItinerary:()=>({distanceMeters:1000,surface:'road'}),
  COURSE:'world',settings:{},DEFAULT_SETTINGS:{},readCircuitGoal:()=>7,sampleRideEtaProfile:()=>{sampled++;return [];},estimateRideEta:x=>x,
  worldTrialTimed:false,window:{},etaRiderSnapshot:()=>({rider:{}})};
 const eta=runInNewContext(block('function etaHudPlan(activity)', 'function etaHudValue(')+';etaHudPlan',ctx);
 assert.equal(eta({lapGoalEnabled:false}),null);assert.equal(sampled,0,'continuous must not estimate an arbitrary two laps');
 const blank=createRideEtaTracker(eta({lapGoalEnabled:false})).update({distanceMeters:3000,movingSeconds:120,finished:false});
 assert.deepEqual(blank,{etaSeconds:null,distancePct:null,ascentPct:null,etaPct:null});
 const finite=eta({lapGoalEnabled:true,lapGoal:3});assert.equal(finite.laps,3);assert.equal(finite.distanceMeters,1000);
 ctx.worldSelectedCircuit=null;ctx.selectedWorldItinerary=()=>null;assert.equal(eta({}),null);
});

test('actual circuit HUD never invents a goal after two unbounded laps and reports finite continue or stop honestly',()=>{
 const els={},activity={lapGoalEnabled:false};const window={icsaActivity:activity,icsaElapsed:()=>120};
 const ctx={window,$:id=>els[id]??={hidden:false,textContent:''},worldTranslate:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]),formatLapTime:n=>String(n),
  circuitLapInfo,circuitLapCheckpoint,circuitLapGoalReached,readCircuitGoal:()=>2,readLapSelection:()=>({goal:null,goalEnabled:false}),
  circuitLapDisplayActivity:null,circuitLapPrevious:null,circuitLapNoticeEnds:0,circuitLapStartSeconds:0};
 const render=runInNewContext(block('function renderCircuitLapProgress(', 'function updateAllCircuitLapDisplay(')+';renderCircuitLapProgress',ctx);
 render(1990,1000,'Track',1000);render(2010,1000,'Track',1300);
 assert.match(els.worldCircuitProgress.textContent,/Lap 3/);assert.doesNotMatch(els.worldCircuitProgress.textContent,/Goal|goal/);assert.match(els.worldCircuitCheckpoint.textContent,/Lap 2 complete/);assert.doesNotMatch(els.worldCircuitCheckpoint.textContent,/goal/i);
 window.icsaActivity={lapGoalEnabled:true,lapGoal:2,lapEndMode:'continue'};render(1990,1000,'Track',2000);render(2010,1000,'Track',2300);
 assert.match(els.worldCircuitProgress.textContent,/Lap goal reached/);assert.match(els.worldCircuitCheckpoint.textContent,/Keep riding!/);
 window.icsaActivity={lapGoalEnabled:true,lapGoal:2,lapEndMode:'stop',lapGoalFinished:true};render(2000,1000,'Track',2600);
 assert.match(els.worldCircuitProgress.textContent,/Lap 2/);assert.match(els.worldCircuitProgress.textContent,/1.0 \/ 1.0 km/);assert.match(els.worldCircuitCheckpoint.textContent,/Lap goal reached/);
});

test('actual launcher writes the round-goal selection from its option rather than reusing stored legacy goal',async()=>{
 const log=[];const route={type:'circuit',originKey:'world-circuit',id:'track-one',rideOptions:{canSetRoundGoal:true}};
 const ctx={route,QA_SECTIONS:false,QA_FULL_ROUTES:false,hillGateCatalogueActive:false,selectedRoute:'world',worldMapCircuitId:'before',worldRouteSummaryById:new Map([['track-one',{}]]),clearPendingRideStart:()=>{},openWorldMapDialog:async()=>{},worldMapUi:{WORLD_MAP_GRAPH:{}},WORLD_CIRCUITS:{},compileWorldCircuit:()=>{},circuitContinuationIds:()=>[],
  commitCircuitGoal:x=>log.push(['rounds',x.value]),setLapEndSelection:(...x)=>log.push(['lap',...x]),chooseWorldCircuit:id=>{ctx.worldMapCircuitId=id;},saveWorldMapChoice:()=>true,
  getLibraryRoutes:async()=>[route],openIndoorPreparation:async()=>log.push('normal-stage'),$:()=>({})};
 const select=runInNewContext(block('async function applyRouteLibrarySelection(', 'async function openRouteLibrary(')+';applyRouteLibrarySelection',ctx);
 await select(route,'start',{roundGoal:null,afterGoal:'continue'});assert.deepEqual(log,[['lap','track-one','continue',false],'normal-stage']);log.length=0;
 await select(route,'start',{roundGoal:3,afterGoal:'stop'});assert.deepEqual(log,[['rounds',3],['lap','track-one','stop',true],'normal-stage']);
});
