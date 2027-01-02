import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../../assets/world-map-graph.js';
import {HELD_ALBULA_A,HELD_ALBULA_GRAPH} from './held-connector-fixture.mjs';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../../assets/world-time-trials.js';
import {isTimedWorldTrial} from '../../assets/time-trial-support.mjs';
import {worldRouteCountries} from '../../assets/route-countries.mjs';
import {albulaBufferTransition,albulaDeferredStart,albulaInitialPlacementScope} from '../../assets/albula-runtime/lifecycle.mjs';
import {createNativeStartReadiness,nativePlacementTilesSettled} from '../../assets/ventoux-runtime/native-start-readiness.mjs';
const ride=readFileSync(new URL('../../ride.html',import.meta.url),'utf8');
test('Albula road and rail own native terrain; only the verified connector tail enters the native scene',()=>{
 const active=WORLD_MAP_GRAPH.segments.filter(e=>e.id.startsWith('albula-'));assert.equal(active.length,5);assert(active.every(e=>e.mountainCatalogueManaged===true));
 const links=HELD_ALBULA_GRAPH.segments.filter(e=>e.id.startsWith('albula-'));
 assert.equal(links.length,7);
 const connector=links.find(e=>e.id==='albula-world-approach');assert.equal(connector.albulaCatalogueManaged,true);assert.notEqual(connector.mountainCatalogueManaged,true);
 assert(links.filter(e=>e!==connector).every(e=>e.mountainCatalogueManaged===true));
 assert.match(ride,/filter\(s=>!s.mountainCatalogueManaged\)/);
 assert.match(ride,/if\(!segment.mountainCatalogueManaged&&showWorldRoad/);
 const adapter=readFileSync(new URL('../../assets/albula-runtime/world-scene.mjs',import.meta.url),'utf8');
 assert.match(adapter,/createAlbulaConnectorNativeTail\(connector,/);
 assert.match(adapter,/if\(connectorTail\)data.edges=\[\.\.\.data.edges,connectorTail\]/);
 assert.match(adapter,/albulaConnectorTailProgress\(state,connectorLength,ALBULA_CONNECTOR_NATIVE_PREROLL_METERS\)/);
 assert.deepEqual(worldRouteCountries(['albula-road-1','albula-rail','albula-world-approach']),['CH']);
});
test('Both rail directions remain untimed and fixed in cabin through actual compiled route data',()=>{
 assert(!WORLD_TIME_TRIALS.some(t=>t.id.startsWith('tt-albula-trein')));const cab=HELD_ALBULA_A.trials.filter(t=>t.viewMode==='train');assert.equal(cab.length,2);
 for(const definition of cab){const trial=compileWorldTimeTrial(HELD_ALBULA_GRAPH,definition);assert.equal(trial.viewMode,'train');assert.equal(trial.timeTrialEligible,false);assert.equal(isTimedWorldTrial(trial,true),false);}
 assert.match(ride,/cameraModeButton.disabled=true;cameraModeButton.textContent='Camera: Treincabine'/);
 assert.match(ride,/isAlbulaCabinRide\(\)\?null:\{config:window.icsaActivity/);
});
test('Native loading fails closed instead of showing the generic world or starting before tile readiness',()=>{
 assert.match(ride,/const albulaPending=albulaOwnsFrame&&!albulaRendered/);
 assert.match(ride,/if\(!ventouxRendered&&!albulaOwnsFrame\)rideRenderGuard.render/);
 assert.match(ride,/if \(first && !albulaPending && !albulaPreparing && window.__ICSA_BOOT\)/);
 assert.match(ride,/nativeStart&&nativeStart!=='ready'\)\{\s*if\(trigger!=='pedal-threshold'\)/);
 assert.match(ride,/const paused = .*\|\| albulaWaiting/);
 assert.match(ride,/\},riding&&!paused\);/);
});
test('Deferred explicit start waits for native frame and cancels on disconnect, hidden setup, existing ride or error',()=>{
 const base={requested:true,connected:true,visible:true,active:false,status:'loading'};
 assert.equal(albulaDeferredStart(base),'wait');
 assert.equal(albulaDeferredStart({...base,status:'ready'}),'start');
 for(const patch of [{connected:false},{visible:false},{active:true},{status:'error'}])assert.equal(albulaDeferredStart({...base,...patch}),'cancel');
 assert.equal(albulaDeferredStart({...base,requested:false}),'none');
 assert.match(ride,/startActivityNow\('native-ready'\)/);
});
test('Native buffering pauses actual session clock and only resumes its own pause reason',()=>{
 const base={waiting:true,active:true,paused:false};
 assert.equal(albulaBufferTransition(base),'pause');
 assert.equal(albulaBufferTransition({...base,paused:true,reason:'manual'}),null);
 assert.equal(albulaBufferTransition({...base,waiting:false,paused:true,reason:'native-loading'}),'resume');
 assert.equal(albulaBufferTransition({...base,waiting:false,paused:true,reason:'manual'}),null);
 assert.equal(albulaBufferTransition({...base,waiting:false,paused:true,reason:'auto'}),null);
 assert.equal(albulaBufferTransition({...base,active:false}),null);
 assert.match(ride,/if\(action==='pause'\)setRidePaused\(true,'native-loading'\)/);
 assert.match(ride,/else if\(action==='resume'\)setRidePaused\(false,'native-loading'\)/);
});

test('Native startup waits for near source queue, context and three successful stable presentations; active buffering remains separate',()=>{
 const g=createNativeStartReadiness(),good={renderMs:15,sourceReady:true,streamSettled:true,contextReady:true,presented:true};
 assert.equal(g.observe({...good,now:0,streamSettled:false}),'loading');
 assert.equal(g.observe({...good,now:120,contextReady:false}),'loading');
 assert.equal(g.observe({...good,now:240}),'loading');
 assert.equal(g.observe({...good,now:360,renderMs:292}),'loading');
 assert.equal(g.observe({...good,now:480}),'loading');
 assert.equal(g.observe({...good,now:6000}),'loading'); // main-thread / OS stall resets streak
 assert.equal(g.observe({...good,now:6120}),'loading');
 assert.equal(g.observe({...good,now:6240}),'ready');
 assert.equal(g.status(6300),'ready');
 assert.equal(g.status(8000),'loading'); // stale presentation cannot start a ride
 assert.equal(g.observe({...good,now:8100,streamSettled:false}),'loading');
 g.reset();assert.equal(g.status(),'loading');
 assert.equal(g.observe({...good,now:1,presented:false}),'loading');
 assert.equal(g.observe({...good,now:90001,streamSettled:false}),'error');
 const absent=createNativeStartReadiness();
 assert.equal(absent.begin(100),'loading');assert.equal(absent.status(90099),'loading');
 assert.equal(absent.status(90100),'error'); // never presents, including a failed weather lease
 absent.reset();assert.equal(absent.status(100000),'loading');
 assert.equal(absent.observe({...good,now:100120,presented:false}),'loading');
 assert.equal(absent.observe({...good,now:100240}),'loading');
 assert.equal(absent.observe({...good,now:100360}),'loading');
 assert.equal(absent.observe({...good,now:100480}),'ready'); // normal idle ~100ms cadence
 absent.reset();assert.equal(absent.status(110000),'loading'); // visibility/suspend
 assert.equal(absent.observe({...good,now:110120}),'loading');
 const native=readFileSync(new URL('../../assets/ventoux-runtime/ride-scene.mjs',import.meta.url),'utf8');
 const owner=readFileSync(new URL('../../assets/albula-runtime/world-scene.mjs',import.meta.url),'utf8');
 assert.match(native,/streamSettled:\[...detailWanted\].every\(\(\[id,stride\]\)=>stride>2\|\|loaded.has/);
 assert.match(native,/contextReady:nativeContextReady,presented/);
 assert.match(owner,/scene.ready\(\)&&startup==='ready'/);
 assert.match(owner,/status\(\)\{return failed\?'error':scene\?\(scene.ready\(\)\?'ready':'loading'\)/);
 assert.match(ride,/albulaPreparing=albulaOwnsFrame&&!window.icsaActivity/);
 assert.match(ride,/if\(albulaPending\)renderer.clear\(\)/);
 const start=ride.slice(ride.indexOf('function startActivityNow('),ride.indexOf('window.vrideCompanionStartRide'));
 assert(start.indexOf("nativeStart&&nativeStart!=='ready'")<start.indexOf('window.beginIcsActivity();'));
 assert.match(start,/nativeStart&&nativeStart!=='ready'\)\{[\s\S]*?return false;/);
 assert.match(ride,/window.icsaElapsed=\(\)=>elapsed\+\(activity&&!activity.paused/);
});

import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {createVentouxPlacements,nativePlacementWindowKey} from '../../assets/landscape-objects/ventoux-placement.mjs';
import {resolveLapPlanSelection} from '../../assets/world-lap-plan.mjs';

test('standalone Swiss road preview only; exact selected lap mode and resident revision gate are not generic route restrictions',()=>{
 const s={state:{segmentId:'albula-road-5'},itinerary:{id:'albula-short-side-return',legs:[{edgeId:'albula-road-5'},{edgeId:'albula-road-5',reverse:true}]},active:false,cabin:false};
 assert.equal(albulaInitialPlacementScope(s),true);for(const q of [{active:true},{cabin:true},{state:{segmentId:'albula-rail'}},{state:{segmentId:'ventoux-road-1'}},{itinerary:null},{itinerary:{legs:[{edgeId:'albula-road-5'},{edgeId:'stelvio-link'}]}}])assert(!albulaInitialPlacementScope({...s,...q}));
 const config=(lap,route=s.itinerary.id)=>({routeId:route,variant:route,direction:'forward',season:'winter',laps:lap.goalEnabled?lap.goal:1,goalEnabled:lap.goalEnabled,planKey:`${route}:${lap.goalEnabled}:${lap.goal}`});
 const lap=resolveLapPlanSelection(s.itinerary.id,{routeId:s.itinerary.id,goalEnabled:true,mode:'stop'},3),same=resolveLapPlanSelection(s.itinerary.id,{routeId:s.itinerary.id,goalEnabled:true,mode:'stop'},3),newLap=resolveLapPlanSelection(s.itinerary.id,{routeId:s.itinerary.id,goalEnabled:false},3);
 const a={spec:{id:'a'},stride:1},b={spec:{id:'b'},stride:2},origin=[100,200];const key=nativePlacementWindowKey(config(lap),[a,b],origin);
 assert.equal(nativePlacementWindowKey(config(same),[b,a],origin),key);assert.notEqual(nativePlacementWindowKey(config(newLap),[a,b],origin),key);assert.notEqual(nativePlacementWindowKey(config(lap,'another'),[a,b],origin),key);assert.notEqual(nativePlacementWindowKey(config(lap),[a,{...b,stride:1}],origin),key);assert.notEqual(nativePlacementWindowKey(config(lap),[a,b],[100,201]),key);
 const good={contextReady:true,queue:[],pending:new Set(),wanted:new Map([['a',1],['b',2]]),loaded:new Map([['a',a],['b',{...b,stride:1}]])};assert(nativePlacementTilesSettled(good));for(const q of [{contextReady:false},{pending:new Set(['b'])},{queue:['b']},{wanted:new Map()},{loaded:new Map([['a',a]])},{loaded:new Map([['a',a],['b',{...b,stride:4}]])}])assert(!nativePlacementTilesSettled({...good,...q}));
 const g=createNativeStartReadiness({timeoutMs:1000}),frame={renderMs:15,sourceReady:true,streamSettled:true,contextReady:true,presented:true};
 for(const now of [0,100,200,300])assert.equal(g.observe({...frame,now,placementReady:false}),'loading');assert.equal(g.observe({...frame,now:400,placementReady:true}),'loading');assert.equal(g.observe({...frame,now:500,placementReady:true}),'loading');assert.equal(g.observe({...frame,now:600,placementReady:true}),'ready');g.reset();assert.equal(g.observe({...frame,now:700,placementReady:false}),'loading');assert.equal(g.status(1700),'error');
 const source=readFileSync(new URL('../../assets/ventoux-runtime/ride-scene.mjs',import.meta.url),'utf8');assert.match(source,/placementReady=!preparingPlacement\|\|startupPlacementSettled\(\)&&placements.readyFor/);assert.match(source,/placementStartKey!==placements.windowKey\(config\)/);assert.match(ride,/Aankleding voorbereiden/);assert.match(ride,/readLapSelection\(\{consume:true\}\)/);assert.match(ride,/invalidateAlbulaPlacementStartup\(\)/);
});

test('actual native placement adapter prepares one plan before activity and reuses it on repeat/active start; changes and hidden disposal invalidate readiness',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),tile={spec:{id:'2784_1162'},stride:1,mappedLand:[],heightAt:()=>0,habitatAt:()=>null,pathBlocked:()=>false};const tiles=new Map([[tile.spec.id,tile]]);let at=0;
 const p=createVentouxPlacements(T,scene,{offset:[0,0],tileAt:()=>tile,tiles,nearest:()=>({distance:30}),now:()=>at});
 const config={routeId:'albula-short-side-return',variant:'albula-short-side-return',direction:'forward',season:'winter',laps:3,goalEnabled:true,planKey:'three-laps',samples:[],anchors:[],blocks:[],forest:[],habitats:[],events:[],countryCodes:['CH']};
 const input={config,frameAt:()=>null,progress:0,detail:100,time:0,wind:0};p.update(input,camera);assert(!p.readyFor(config));at=701;p.update(input,camera);assert(p.readyFor(config));assert.equal(p.audit().builds,1);p.update({...input,config:{...config}},camera);assert(p.readyFor(config));assert.equal(p.audit().builds,1);
 const next={...config,laps:1,goalEnabled:false,planKey:'unbounded'};assert(!p.readyFor(next));p.update({...input,config:next},camera);assert(!p.readyFor(next));at+=701;p.update({...input,config:next},camera);assert(p.readyFor(next));assert.equal(p.audit().builds,2);
 const newRoute={...next,routeId:'albula-long-side-return',variant:'albula-long-side-return',planKey:'another'};assert(!p.readyFor(newRoute));
 tiles.set(tile.spec.id,{...tile,stride:2});assert(!p.readyFor(next));p.update({...input,config:next},camera);at+=701;p.update({...input,config:next},camera);assert(p.readyFor(next));assert.equal(p.audit().builds,3);
 p.dispose();assert(!p.readyFor(next));p.update(null,camera);assert(!p.readyFor(next));p.update({...input,config:next},camera);at+=701;p.update({...input,config:next},camera);assert(p.readyFor(next));assert.equal(p.audit().builds,4);p.dispose();
});

test('Swiss route sources remain available in settings, on the ride and beside route details',async()=>{
 const {ALBULA_ATTRIBUTION_HTML,isAlbulaGeographicSource}=await import('../../assets/albula-runtime/attribution.mjs');const {routeProvenance}=await import('../../assets/route-editorial.mjs');
 const {WORLD_CIRCUITS,compileWorldCircuit}=await import('../../assets/world-circuits.js');const {ALBULA_WORLD_CIRCUITS,ALBULA_WORLD_TRIALS}=await import('../../assets/world-map-graph.js');const {worldLibraryRoutes}=await import('../../assets/route-library-data.mjs');const {summarizeWorldCircuit}=await import('../../assets/world-route-comparison.js');
 const rows=[...worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit}),...worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:ALBULA_WORLD_TRIALS,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit})];assert.equal(rows.length,16);assert(rows.every(isAlbulaGeographicSource));assert.equal(WORLD_CIRCUITS.filter(r=>r.id.startsWith('albula-')).length,4);
 assert.match(ALBULA_ATTRIBUTION_HTML,/© OpenStreetMap contributors/);assert.match(ALBULA_ATTRIBUTION_HTML,/© swisstopo/);assert.match(ALBULA_ATTRIBUTION_HTML,/https:\/\/www.openstreetmap.org\/copyright/);assert.match(ALBULA_ATTRIBUTION_HTML,/\/assets\/albula-runtime\/NOTICE.md/);
 for(const row of rows)for(const lang of ['nl','en','de']){const text=routeProvenance(row,lang);assert.match(text,/swisstopo/);assert.doesNotMatch(text,/IGN/);}
 assert(!isAlbulaGeographicSource({geographicSource:'ign-osm'}));assert.match(routeProvenance({geographicSource:'ign-osm'}),/IGN/);
 const lib=readFileSync(new URL('../../assets/route-library.mjs',import.meta.url),'utf8'),notice=readFileSync(new URL('../../assets/albula-runtime/NOTICE.md',import.meta.url),'utf8'),doc=readFileSync(new URL('../../docs/albula-study.md',import.meta.url),'utf8');
 assert.match(lib,/if\(isAlbulaGeographicSource\(route\)\)return ALBULA_ATTRIBUTION_HTML/);assert.match(lib,/class="rl-source-note"/);assert.doesNotMatch(lib,/class="rl-provenance"/);
 const sources=ride.split('id="panelSources"')[1].split('id="panelExport"')[0];
 assert.match(sources,/openstreetmap\.org\/copyright/);assert.match(sources,/swisstopo\.admin\.ch/);assert.match(sources,/\/assets\/albula-runtime\/NOTICE\.md/);
 assert.match(ride,/id="albulaRideCredit" role="note"/);assert.match(ride,/if\(isAlbulaGeographicSource\(trial\|\|circuit\)\).*credit.hidden=false/);assert.doesNotMatch(ride,/body\.clean[^\n]*#albulaRideCredit/);
 assert.match(notice,/© OpenStreetMap contributors/);assert.match(notice,/ODbL 1.0/);assert.match(notice,/© swisstopo/);assert.match(notice,/compiled\/source-manifest\.json/);assert.match(notice,/compiled\/osm-source\.json\.gz/);assert.match(doc,/Zestien zelfstandige/);assert.match(doc,/geen aansluiting op de overige wereldkaart en geen selecteerbare treinrit/);
});

test('standalone Albula assets start loading before host geometry, using the existing single loader',()=>{
 const native=readFileSync(new URL('../../assets/albula-runtime/world-scene.mjs',import.meta.url),'utf8');
 assert.match(native,/preload\(\)\{load\(\);\}/);
 assert.match(native,/if\(loading\|\|failed\)return/);
 const preload=ride.indexOf('if(isAlbulaGeographicSource(albulaLaunchDefinition))albulaWorldScene?.preload()');
 const geometry=ride.indexOf('worldRouteGraph = worldRouteGeometryModule.buildWorldRouteGeometry');
 assert(preload>0&&geometry>preload);
 assert.match(ride,/albulaLaunchTrial\s*\? WORLD_MAP_MODULE\.ALBULA_WORLD_TRIALS\.find/);
 assert.match(ride,/if\(isAlbulaGeographicSource\(albulaLaunchDefinition\)\)albulaWorldScene\?\.preload\(\)/);
});
