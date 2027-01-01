import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLibraryRoutes, inclineSeries, normalizeSearch } from '../assets/route-library-data.mjs';
test('normalized search and composable filters; unknown stats remain excluded only when bounded',()=>{
 const rows=[{name:'Toscane Piëtro',description:'wijnroute',terrain:'hills',surface:'road',type:'circuit',distanceMeters:15000,ascentMeters:500,maxGrade:7,estimatedSeconds:2460},{name:'Alpine Valley'}];
 assert.equal(normalizeSearch('PEÑa'),'pena');
 assert.deepEqual(filterLibraryRoutes(rows,{q:'pietro',minDistance:'10',maxDistance:'20',minAscent:'499',maxGrade:'7',duration:'middle',terrain:'hills',surface:'road',type:'circuit'}),rows.slice(0,1));
 assert.equal(filterLibraryRoutes(rows,{}).length,2);
 assert.equal(filterLibraryRoutes(rows,{minAscent:'0'}).length,1);
 assert.equal(filterLibraryRoutes(rows,{minDistance:'20',maxDistance:'10'}).length,0);
});
test('duration bands partition 30 and 60 without overlap',()=>{
 const rows=[29.99,30,60,60.1].map(minutes=>({estimatedSeconds:minutes*60}));
 assert.equal(filterLibraryRoutes(rows,{duration:'short'}).length,1);
 assert.equal(filterLibraryRoutes(rows,{duration:'middle'}).length,2);
 assert.equal(filterLibraryRoutes(rows,{duration:'long'}).length,1);
 assert.equal(filterLibraryRoutes([{minutes:41}],{duration:'unknown'}).length,1);
});
test('hundred metre grade window sensibly includes start and finish',()=>{
 const out=inclineSeries(1000,x=>x*.08);
 assert.equal(out[0].distance,0);
 assert.equal(out.at(-1).distance,1000);
 assert.ok(out.every(a=>Math.abs(a.grade-8)<1e-8));
});



test('all twelve French orientations have distinct truthful profiles and cannot start',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {normalizeClimbLibrary,filterLibraryRoutes}=await import('../assets/route-library-data.mjs');
 const bundle=JSON.parse(await readFile(new URL('../assets/route-library-marmotte.json',import.meta.url)));
 const routes=normalizeClimbLibrary(bundle);
 assert.equal(routes.length,12);
 assert.equal(new Set(routes.map(r=>r.id)).size,12);
 assert.equal(filterLibraryRoutes(routes,{direction:'down'}).length,6);
 assert.equal(filterLibraryRoutes(routes,{duration:'unknown'}).length,12);
 for(const a of routes){
  const b=routes.find(b=>a.start===b.end&&a.end===b.start);
  assert.ok(b);
  assert.ok(Math.abs(a.ascentMeters-b.descentMeters)<.02);
  assert.equal(a.startable,false);
  assert.equal(a.allowLeaderboard,false);
  assert.equal(a.realNativeId,null);
  assert.equal(a.profile[0].distance,0);
  assert.ok(Math.abs(a.profile.at(-1).distance-a.distanceMeters)<.01);
 }
 assert.ok(!JSON.stringify(bundle).includes('startXYZ'));
 const falseClaim=structuredClone(bundle.rows[0]);
 falseClaim.allowStart=true;
 falseClaim.nativeDirectionVerified=true;
 falseClaim.allowLeaderboard=true;
 falseClaim.realNativeId='unverified';
 assert.equal(normalizeClimbLibrary({...bundle,rows:[falseClaim]},{nativeIds:['unverified']})[0].startable,false);
});

test('production catalogue reuses original circuits and time trials plus exact Gardena distance',async()=>{
 const {WORLD_CIRCUITS,compileWorldCircuit}=await import('../assets/world-circuits.js');
 const {summarizeWorldCircuit}=await import('../assets/world-route-comparison.js');
 const {WORLD_MAP_GRAPH}=await import('../assets/world-map-graph.js');
 const {WORLD_TIME_TRIALS,compileWorldTimeTrial}=await import('../assets/world-time-trials.js');
 const {worldLibraryRoutes}=await import('../assets/route-library-data.mjs');
 const circuits=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 const trials=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:WORLD_TIME_TRIALS,compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
 assert.equal(circuits.length,WORLD_CIRCUITS.filter(r=>!r.catalogHidden).length);
 assert.ok(circuits.some(r=>r.id==='total-all'));
 assert.ok(!circuits.some(r=>r.id==='four-gpx-grand-tour'));
 assert.ok(WORLD_CIRCUITS.some(r=>r.id==='four-gpx-grand-tour'));
 assert.ok(circuits.some(r=>r.id==='mountain-of-death'));
 assert.ok(!circuits.some(r=>r.id==='mountain-of-death-reverse'));
 assert.ok(WORLD_CIRCUITS.some(r=>r.id==='mountain-of-death-reverse'));
 assert.equal(circuits.find(r=>r.id==='windy-ride').name,'Windkloof – tegenwind (4–7 Bft)');
 assert.equal(circuits.find(r=>r.id==='windy-greenfell').name,'Windkloof & Greenfell – tegenwind (4–7 Bft)');
 assert.match(circuits.find(r=>r.id==='windy-greenfell').description,/10 km.*tegenwind/);
 assert.equal(trials.length,WORLD_TIME_TRIALS.filter(r=>!r.catalogHidden).length);
 assert.ok(trials.every(route=>route.id.startsWith('tt-')&&
  (route.originKey==='world-mountain'?['climb','descent','collection'].includes(route.type):route.type==='time-trial')));
 assert.ok(circuits.every(route=>route.originKey==='world-circuit'));
 const {readFile}=await import('node:fs/promises');
 const code=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(code,/gardenaGeometry.gardenaJoinedRoad\(THREE/);
 assert.match(code,/route.startable===false \|\| route.originKey==='climb'\)return/);
 assert.match(code,/estimateCatalogueRows\(missing,rider\)/);
 const eta=await readFile(new URL('../assets/catalogue-eta.mjs',import.meta.url),'utf8');
 assert.match(eta,/estimateRideEta\(\{\s*profile:route.profile,distanceMeters:route.distanceMeters/);
 const selectBody=code.slice(code.indexOf('async function applyRouteLibrarySelection'),code.indexOf('async function openRouteLibrary'));assert.match(selectBody,/await openIndoorPreparation\(active,\{\.\.\.options,timeTrial:active\.timeTrialEligible!==false&&options\.timeTrial===true,origin:\{kind:'library',routeId:route\.id\}\}\)/);assert.doesNotMatch(selectBody,/\$\('startRide'\)\.click\(\)/);
});

test('catalogue adapter never launches a stale selection on bad or unapplied IDs',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const code=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 const start=code.indexOf('async function applyRouteLibrarySelection'),end=code.indexOf('async function openRouteLibrary',start);
 const simulate=async(route,{card=true,apply=true,save=true,qa=false,options={},connections=[]}={})=>{
  const log=[],ctx={route, hillGateCatalogueActive:false, QA_SECTIONS:qa, QA_SECTION_IDS:new Set(['pordoi','hoek-f1','hoek-f1-molenslag-bypass','bourg-d211','telegraphe-d902']), selectedRoute:'leckhampton', worldMapCircuitId:'before',worldRouteSummaryById:new Map([['pienza',{}]]),clearPendingRideStart:()=>{},openWorldMapDialog:async()=>{},
   options,worldMapUi:{WORLD_MAP_GRAPH:{}},WORLD_CIRCUITS:{},compileWorldCircuit:()=>{},circuitContinuationIds:()=>connections,
   commitCircuitGoal:x=>log.push(['rounds',x.value]),setLapEndSelection:(id,mode)=>{if(mode==='stop')log.push(['stop',id]);},
   chooseWorldCircuit:id=>{if(apply)ctx.worldMapCircuitId=id;},saveWorldMapChoice:()=>{if(save)ctx.selectedRoute='world';return save;},
   routeCards:card?['gardena','pordoi'].map(id=>({dataset:{route:id},click:()=>{if(apply)ctx.selectedRoute=id;}})):[],
   getLibraryRoutes:async()=>[route],openIndoorPreparation:async()=>log.push('normal-stage'),
   $:()=>({click:()=>log.push('unexpected-start')})};
  await runInNewContext(code.slice(start,end)+";applyRouteLibrarySelection(route,'start',options);",ctx);
  return log;
 };
 assert.deepEqual(await simulate({type:'standalone',id:'unknown'}),[]);
 assert.deepEqual(await simulate({type:'standalone',id:'gardena'},{card:false}),[]);
 assert.deepEqual(await simulate({type:'standalone',id:'gardena'},{apply:false}),[]);
 assert.deepEqual(await simulate({type:'standalone',id:'gardena'}),['normal-stage']);
 assert.deepEqual(await simulate({type:'standalone',id:'pordoi'}),[]);
 assert.deepEqual(await simulate({type:'standalone',id:'pordoi'},{qa:true}),['normal-stage']);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'unknown'}),[]);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'pienza'},{apply:false}),[]);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'pienza'},{save:false}),[]);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'pienza'}),['normal-stage']);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'pienza'},{options:{combineRouteId:'imaginary'}}),[]);
 assert.deepEqual(await simulate({type:'circuit',originKey:'world-circuit',id:'pienza',rideOptions:{canSetRoundGoal:true}},{options:{roundGoal:3,afterGoal:'stop'}}),[['rounds',3],['stop','pienza'],'normal-stage']);
});

test('quick filters reuse real duration thresholds and surveyed orientation without replacing other inputs',async()=>{
 const {toggleQuickRouteFilter,quickRouteFilterPressed}=await import('../assets/route-library.mjs');
 const sample=[{estimatedSeconds:1799,direction:'down',terrain:'flat'},{estimatedSeconds:1800,terrain:'flat'},{estimatedSeconds:3600,terrain:'hills'},{estimatedSeconds:3601,terrain:'mountain'},{estimatedSeconds:null,terrain:'flat'}];
 let f={q:'',surface:'',type:'',duration:'',terrain:'',direction:''};
 function click(key,val){f={...f,...toggleQuickRouteFilter(f,key,val)};}
 for(const [code,expected] of [['short',[sample[0]]],['middle',sample.slice(1,3)],['long',[sample[3]]]]){
  click('duration',code);assert.equal(quickRouteFilterPressed(f,'duration',code),true);
  assert.deepEqual(filterLibraryRoutes(sample,f),expected);
 }
 click('duration','long');assert.equal(f.duration,'');
 click('terrain','mountain');assert.deepEqual(filterLibraryRoutes(sample,f),[sample[3]]);
 click('direction','down');assert.deepEqual(filterLibraryRoutes(sample,f),[sample[0]]);
 assert.equal(f.terrain,'');assert.equal(quickRouteFilterPressed(f,'direction','down'),true);
 click('terrain','flat');assert.equal(f.direction,'');assert.equal(filterLibraryRoutes(sample,f).length,3);
 assert.equal(toggleQuickRouteFilter(f,'duration','invented'),null);
});

test('ride setup only accepts declared startable continuations and valid goals on actual loops',async()=>{
 const {normalizeRouteRideOptions}=await import('../assets/route-library.mjs');
 const loop={id:'circle',rideOptions:{canSetRoundGoal:true,connectionIds:['linked','closed','not-present','circle']}};
 const linked={id:'linked',rideOptions:{canSetRoundGoal:false}}, closed={id:'closed',startable:false,rideOptions:{canSetRoundGoal:true}};
 const rows=[loop,linked,closed];
 assert.deepEqual(normalizeRouteRideOptions(loop,rows),{canSetRoundGoal:true,invalidRoundGoal:false,roundGoal:null,afterGoal:'continue',combineRouteId:null});
 assert.deepEqual(normalizeRouteRideOptions(loop,rows,{roundGoalEnabled:true,roundGoal:'99',afterGoal:'stop'}),{canSetRoundGoal:true,invalidRoundGoal:false,roundGoal:99,afterGoal:'stop',combineRouteId:null});
 assert.equal(normalizeRouteRideOptions(loop,rows,{roundGoalEnabled:true,roundGoal:'0'}).invalidRoundGoal,true);
 assert.equal(normalizeRouteRideOptions(loop,rows,{roundGoalEnabled:true,roundGoal:'1.5'}).invalidRoundGoal,true);
 assert.equal(normalizeRouteRideOptions(loop,rows,{roundGoalEnabled:true,roundGoal:100}).invalidRoundGoal,true);
 assert.equal(normalizeRouteRideOptions(loop,rows,{combineRouteId:'closed'}).combineRouteId,null);
 assert.equal(normalizeRouteRideOptions(loop,rows,{combineRouteId:'circle'}).combineRouteId,null);
 assert.equal(normalizeRouteRideOptions(loop,rows,{combineRouteId:'not-present'}).combineRouteId,null);
 assert.deepEqual(normalizeRouteRideOptions(loop,rows,{roundGoalEnabled:true,roundGoal:2,afterGoal:'stop',combineRouteId:'linked'}),{canSetRoundGoal:false,invalidRoundGoal:false,roundGoal:null,afterGoal:'continue',combineRouteId:'linked'});
});

test('collection facets count the same filtered routes, preserve truthful availability and never invent rows',async()=>{
 const {routeCollectionRows}=await import('../assets/route-library-data.mjs');
 const road=(id,info)=>({id,name:id,surface:'road',...info});
 const rows=[
  road('hoek-f1',{region:'Nederland',estimatedSeconds:1100,map:[[0,0],[1,1]]}),
  road('hoek-f1-molenslag-bypass',{region:'Nederland',estimatedSeconds:1800}),
  road('gardena',{region:'Dolomieten',estimatedSeconds:2400,betaPackage:'sellaronda',mapParts:[[[0,0],[1,1]]]}),
  road('fake-coast-name',{region:'Nederland',estimatedSeconds:2600}),
  road('telegraphe-map',{region:'Franse Alpen',startable:false}),
  road('bos',{surface:'trail',estimatedSeconds:1799}),
  road('rondje',{surface:'mixed',estimatedSeconds:1770})
 ];
 const groups=routeCollectionRows(rows);
 assert.deepEqual(groups.map(r=>[r.id,r.count,r.startableCount]),[['dutch-coast',2,2],['sellaronda',1,1],['alps',2,1],['off-road',2,2]]);
 assert.strictEqual(groups[0].representative,rows[0]);
 assert.strictEqual(groups[1].representative,rows[2]);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'dutch-coast',duration:'short'}),[rows[0]]);
 const current={collection:'dutch-coast',duration:'short'};
 assert.equal(routeCollectionRows(rows,current).find(r=>r.id==='off-road').count,2);
 assert.equal(routeCollectionRows(rows,current).find(r=>r.id==='alps').count,0);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'unknown'}),[]);
 assert.deepEqual(routeCollectionRows(rows.slice(2)).map(g=>g.id),['sellaronda','alps','off-road']);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'sellaronda'}),[rows[2]]);
 assert.deepEqual(filterLibraryRoutes(rows,{duration:'short'}),[rows[0],rows[5],rows[6]]);
 assert.equal(routeCollectionRows(rows,{duration:'short'}).some(g=>g.id==='sellaronda'),true);
 assert.equal(routeCollectionRows(rows,{duration:'short'}).find(g=>g.id==='sellaronda').count,0);
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'short'}),[]);
});

test('survey work-in-progress is absent from both ordinary surfaces even with qaRoutes, and only explicit local qaSections can boot it',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const code=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 const gate=code.slice(code.indexOf('const QA_PORDOI ='),code.indexOf('const GARDENA ='));
 function open(course,flags='',localTestOrigin=true,testTrainerEnabled=false){
  const search='?course='+course+flags;
  return runInNewContext('const courseParams=new URLSearchParams(location.search);'+gate+';({QA_SECTIONS,COURSE,COURSE_PARAM});',{location:{search},localTestOrigin,testTrainerEnabled,URLSearchParams});
 }
 const sections=['pordoi','hoek-f1','hoek-f1-molenslag-bypass','bourg-d211','telegraphe-d902'];
 for(const id of sections){
  assert.equal(open(id,'&qaRoutes=1').COURSE_PARAM,null);
  assert.equal(open(id,'&qaSections=1').COURSE,'valley');
  assert.equal(open(id,'&qaRoutes=1&qaSections=1',false).COURSE,'valley');
  assert.equal(open(id,'&qaRoutes=1&qaSections=1').COURSE,id);
  assert.ok(code.includes('data-route="'+id+'" hidden'));
  assert.ok(code.includes('document.querySelector(\'[data-route="'+id+'"]\').hidden = !QA_SECTIONS;'));
 }
 for(const id of ['gardena','track','leckhampton','world'])assert.equal(open(id).COURSE,id);
 for(const id of ['france-glandon-qa','france-croix-qa']){assert.equal(open(id,'&qaFrance=1').COURSE_PARAM,null);assert.equal(open(id,'&qaFrance=1',false,true).COURSE_PARAM,null);assert.equal(open(id,'&qaFrance=1',true,true).COURSE,id);}
 assert.match(code,/<button class="route-card" data-route="track">/);
 assert.match(code,/const french=QA_SECTIONS\?await fetch\(/);
 assert.match(code,/if \(QA_SECTIONS\) \{\r?\n    const \[\{loadPordoiRoute\}/);
 assert.match(code,/data.standaloneLibraryRoute\(\{id:'gardena'/);
 assert.match(code,/await openWorldMapDialog\(\{renderOnly:true\}\)/);
});

test('quick ride settings validate weather and wind, gate peloton, and keep configured pacers intact',async()=>{
 const {normalizeQuickRideSettings}=await import('../assets/route-library.mjs');
 const requested={weather:'rain',windBeaufort:'4',worldWindFrom:'west',peloton:true,pacers:false};
 assert.deepEqual(normalizeQuickRideSettings(requested,{allowPeloton:true,allowPacers:true}),{...requested,windBeaufort:4,pacers:null});
 assert.deepEqual(normalizeQuickRideSettings(requested,{allowPeloton:false,allowPacers:true}),{...requested,windBeaufort:4,peloton:null});
 assert.deepEqual(normalizeQuickRideSettings({weather:'starry',windBeaufort:8,worldWindFrom:'invalid',peloton:'yes',pacers:'true'},{allowPeloton:true,allowPacers:true}),{weather:null,windBeaufort:null,worldWindFrom:null,peloton:null,pacers:null});
 assert.equal(normalizeQuickRideSettings({weather:'starry'},{allowStarry:true}).weather,'starry');
 assert.deepEqual(normalizeQuickRideSettings({windBeaufort:'0',worldWindFrom:'west'}),{weather:null,windBeaufort:0,worldWindFrom:null,peloton:null,pacers:null});
});

test('quick pre-start toggles reuse runtime controls and cannot enable a peloton on an incompatible selection',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const js=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 const start=js.indexOf('async function applyRouteLibrarySelection'),end=js.indexOf('async function openRouteLibrary',start);
 async function launch({allowed=true,matched=true,quickSettings=null}){
  const events=[],race={checked:false,disabled:!allowed};
  const ctx={route:{id:'r',type:'circuit',originKey:'world-circuit'},hillGateCatalogueActive:false,options:{quickSettings},WORLD_CIRCUITS:{},compileWorldCircuit:()=>{},worldMapUi:{WORLD_MAP_GRAPH:{}},
   openWorldMapDialog:async()=>{},clearPendingRideStart:()=>{},worldMapCircuitId:'before',worldRouteSummaryById:new Map([['r',{}]]),
   chooseWorldCircuit:id=>{if(matched)ctx.worldMapCircuitId=id;},saveWorldMapChoice:()=>{events.push(['race',race.checked]);return true;},selectedRoute:'world',
   applyLibraryQuickRideSettings:values=>events.push(['settings',values]),setLapEndSelection:()=>{},
   getLibraryRoutes:async()=>[ctx.route],openIndoorPreparation:async()=>events.push('stage'),
   $:id=>id==='worldRaceEnabled'?race:{click:()=>events.push('unexpected-start')}};
  await runInNewContext(js.slice(start,end)+";applyRouteLibrarySelection(route,'start',options);",ctx);
  return events;
 }
 const quickSettings={weather:'rain',windBeaufort:4,worldWindFrom:'west',peloton:true,pacers:null};
 assert.deepEqual(await launch({quickSettings}),[['race',true],['settings',quickSettings],'stage']);
 assert.deepEqual(await launch({allowed:false,quickSettings}),[['race',false],['settings',quickSettings],'stage']);
 assert.deepEqual(await launch({matched:false,quickSettings}),[]);
 assert.deepEqual(await launch({}),[['race',false],'stage']);
 const apply=js.slice(js.indexOf('function applyLibraryQuickRideSettings'),start);
 const settings={weather:'golden',windBeaufort:0,worldWindFrom:'north',pacersEnabled:true,pacers:[{enabled:true,watts:225},{enabled:false,watts:375}]};
 const calls=[];
 const {WEATHER_OPTIONS}=await import('../assets/ride-weather.mjs');
 const ctx={settings,weatherChoices:WEATHER_OPTIONS.map(([id])=>id),LAB:false,TELEGRAPHE:false,values:{...quickSettings,pacers:false},
  overrideFranceRouteWeatherByUser:()=>{},overrideSimulatedWeatherByUser:()=>calls.push(['simWeather','manual']),

  applyWeatherMode:weather=>{calls.push(['weather',weather]);settings.weather=weather;},
  setWindSetting:(key,value)=>{calls.push([key,value]);settings[key]=value;},setPacersEnabled:value=>{calls.push(['pacerMaster',value]);settings.pacersEnabled=value;}};
 runInNewContext(apply+';applyLibraryQuickRideSettings(values);',ctx);
 assert.deepEqual(calls,[['simWeather','manual'],['weather','rain'],['windBeaufort',4],['worldWindFrom','west'],['pacerMaster',false]]);
 assert.deepEqual(settings.pacers,[{enabled:true,watts:225},{enabled:false,watts:375}]);
});
test('sorts rides by exact estimated seconds in both directions, with unknown entries last',async()=>{
 const {orderRoutesByEta}=await import('../assets/route-library.mjs');
 const rows=[{id:'unknown'},{id:'early',estimatedSeconds:599},{id:'late',estimatedSeconds:601},{id:'tie',estimatedSeconds:599},{id:'empty',estimatedSeconds:null},{id:'zero',estimatedSeconds:0}];
 const ids=x=>x.map(r=>r.id);
 assert.deepEqual(ids(orderRoutesByEta(rows,'eta-asc')),['early','tie','late','unknown','empty','zero']);
 assert.deepEqual(ids(orderRoutesByEta(rows,'eta-desc')),['late','early','tie','unknown','empty','zero']);
 assert.deepEqual(ids(orderRoutesByEta(rows,'default')),ids(rows));
 assert.deepEqual(ids(rows),['unknown','early','late','tie','empty','zero']);
});

test('route plan preview follows the actual selected complete combination, and returns to the base when cleared',async()=>{
 const {WORLD_CIRCUITS,compileWorldCircuit}=await import('../assets/world-circuits.js');
 const {WORLD_MAP_GRAPH}=await import('../assets/world-map-graph.js');
 const {summarizeWorldCircuit}=await import('../assets/world-route-comparison.js');
 const {worldLibraryRoutes}=await import('../assets/route-library-data.mjs');
 const {circuitContinuationIds}=await import('../assets/world-lap-plan.mjs');
 const {resolveRoutePlanPreview}=await import('../assets/route-library.mjs');
 const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 const route=rows.find(x=>x.id==='sahara'), combo=rows.find(x=>x.id==='sahara-coast');
 route.rideOptions={canSetRoundGoal:true,connectionIds:circuitContinuationIds(WORLD_MAP_GRAPH,WORLD_CIRCUITS,compileWorldCircuit,route.id)};
 assert.equal(route.distanceMeters,10000);
 assert.ok(combo.distanceMeters>17000);
 assert.strictEqual(resolveRoutePlanPreview(route,rows,{combineRouteId:combo.id}),combo);
 assert.strictEqual(resolveRoutePlanPreview(route,rows,{combineRouteId:'imaginary'}),route);
 assert.strictEqual(resolveRoutePlanPreview(route,rows,{combineRouteId:''}),route);
 assert.strictEqual(resolveRoutePlanPreview(route,rows.map(x=>x===combo?{...x,startable:false}:x),{combineRouteId:combo.id}),route);
});


test('Specials include named special circuits and Papendal without duplicating Alps',async()=>{
 const {ROUTE_COLLECTIONS,filterLibraryRoutes}=await import('../assets/route-library-data.mjs');
 const {routeCountries,routeFlagMarkup,worldRouteCountries}=await import('../assets/route-countries.mjs');
 const {routeProfileArt}=await import('../assets/route-library.mjs');
 const rows=[{id:'windy-ride'},{id:'coral-passage'},{id:'emerald-canopy'},{id:'fjord-frost'},{id:'mountain-of-death',name:'Mountain of Death'},{id:'track-one',countryCodes:['NL'],originKey:'world-circuit'},{id:'pine-mtb'},{id:'gardena',betaPackage:'sellaronda'},{id:'glandon',region:'Franse Alpen'}];
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'specials'}),rows.slice(0,7));
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'alps'}),rows.slice(7));
 assert.deepEqual(filterLibraryRoutes(rows,{collection:'france'}),rows.slice(7));
 assert(!ROUTE_COLLECTIONS.some(g=>g.id==='france'));
 assert.deepEqual(worldRouteCountries(['track-loop']),['NL']);
 assert.deepEqual(routeCountries(rows[5]),['NL']);
 assert.match(routeFlagMarkup(rows[5]),/Nederland.*inspiratie/);
 assert.match(routeFlagMarkup({id:'live-profile-wall',originKey:'generated-profile'}),/Virtuele wereld/);
 assert.match(routeProfileArt({distanceMeters:100,profile:[{distance:0,elevation:0},{distance:100,elevation:10}]}),/Hoogteprofiel/);
 assert.match(routeProfileArt({id:'valley'}),/Vrije rit zonder vaste kaart/);
});


test('route picker rounds displayed route lengths, including sub-km routes, without changing metres',async()=>{
 const {routeDistanceLabel}=await import('../assets/route-library.mjs');
 assert.equal(routeDistanceLabel(73669),'74 km');
 assert.equal(routeDistanceLabel(335),'<1 km');
 assert.equal(routeDistanceLabel(1200500),'1.201 km');
 assert.equal(routeDistanceLabel(0),'0 km');
 assert.equal(routeDistanceLabel(undefined),'—');
});


test('all planned indoor route totals share whole-km display helpers, without modifying live distances',async()=>{
 const {routeDistanceLabel,routeDistanceValue,routeProfileStationLabel}=await import('../assets/route-distance-format.mjs');
 const {readFileSync}=await import('node:fs');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.equal(routeDistanceLabel(73669),'74 km');
 assert.equal(routeDistanceLabel(250),'<1 km');
 assert.equal(routeDistanceValue(1200500),'1.201');
 assert.equal(routeProfileStationLabel(750,3000),'750 m');
 for(const source of ["$('warmupDistance').textContent=data.distanceMeters===null?'—':routeDistanceLabel(data.distanceMeters,lang)","dist=x=>Number.isFinite(x)?routeDistanceLabel(x)","$('detailDistance').textContent=routeDistanceLabel(row.distanceMeters)","${routeDistanceLabel(summary.distanceMeters)}","routeDistanceValue(selectedTimeTrial.distanceMeters)","routeDistanceLabel(customSaved.distanceKm*1000)"]){assert.ok(ride.includes(source),source);}
 assert.ok(ride.includes("format(a.distanceMeters == null?null:a.distanceMeters / 1000, 'km', 2)"),'Recorded activity retains precise distance');
 assert.ok(ride.includes('number(progress / 1000)'),'Live progress retains precision');
});
test('virtual themed circuits use honest country references and combine multiple regions',async()=>{
 const {worldRouteCountries,routeFlagMarkup,matchesRouteCountry}=await import('../assets/route-countries.mjs');
 const route={originKey:'world-circuit',countryCodes:worldRouteCountries(['pine-hollow-mtb','-sahara-dunes','windy-canyon','track-loop'])};
 assert.deepEqual(route.countryCodes,['AT','LY','ES','NL']);
 for(const country of ['AT','LY','ES','NL'])assert(matchesRouteCountry(route,country));
 assert.match(routeFlagMarkup(route),/Oostenrijk.*inspiratie/);
 assert.match(routeFlagMarkup(route),/Libië.*inspiratie/);
 assert.match(routeFlagMarkup(route),/Spanje.*inspiratie/);
 assert.match(routeFlagMarkup(route),/Nederland.*inspiratie/);
 assert.equal((routeFlagMarkup(route).match(/class="rl-country"/g)||[]).length,4);
});


test('route catalogue editorial copy is concrete and keeps provenance separate in Dutch, English and German',async()=>{
 const {routeEditorial,routeProvenance}=await import('../assets/route-editorial.mjs');
 const examples=[{id:'sim-marmotte-glandon',name:'La Marmotte via Glandon',betaPackage:'france',description:'Berijdbare simulatie op de bronkaart',originKey:'simulated-route'},{id:'track-one',name:'Papendal · atletiekbaan',originKey:'world-circuit'}, {id:'sim-croix-east-forward-part-2',name:'Croix de Fer · tweede deel',betaPackage:'france',type:'climb'}, {id:'coral-passage',name:'Coral Passage',originKey:'world-circuit'}, {id:'tt-mountain-combo-xxx',name:'Greenfell & Stelvio',type:'time-trial',originKey:'time-trial'}];
 const banned=/berijdbare simulatie|controleer echte wegen|virtueel aangevuld|testtraject|QA|geometry revision/i;
 for(const row of examples)for(const language of ['nl','en','de']){const copy=routeEditorial(row,language);assert(copy.length>30);assert(!banned.test(copy),copy);}
 assert.match(routeEditorial(examples[0],'nl'),/Glandon.*Galibier/);
 assert.match(routeEditorial(examples[1],'en'),/Papendal athletics track/);
 assert.match(routeEditorial(examples[2],'nl'),/Croix de Fer.*klimritme/);
 assert.match(routeEditorial(examples[3],'de'),/Unterwassertunnel/);
 assert.match(routeEditorial(examples[4],'nl'),/tijdrit van start tot finish/);
 assert.match(routeProvenance(examples[0],'nl'),/Geen routeadvies voor buiten/);
 assert.notEqual(routeEditorial(examples[0],'en'),routeEditorial(examples[0],'de'));
});

test('Papendal keeps its approved appealing title and main copy, with explicit accuracy note only in collapsed provenance',async()=>{
 const {routeEditorial,routeProvenance}=await import('../assets/route-editorial.mjs');const {readFileSync}=await import('node:fs');const route={id:'track-one',name:'Papendal · atletiekbaan',originKey:'world-circuit'};
 for(const [lang,expected] of [['nl','geen exacte weergave'],['en','not an exact recreation'],['de','keine exakte Nachbildung']]){assert.ok(routeProvenance(route,lang).includes(expected));assert(!routeEditorial(route,lang).includes(expected));}
 assert.equal(route.id,'track-one');assert.equal(route.name,'Papendal · atletiekbaan');assert.match(routeEditorial(route,'en'),/Papendal athletics track/);const data=readFileSync(new URL('../assets/route-library-data.mjs',import.meta.url),'utf8'),library=readFileSync(new URL('../assets/route-library.mjs',import.meta.url),'utf8');assert(data.includes("route.id==='track-one'?'Papendal · atletiekbaan'"));assert(library.includes('<details class="rl-panel rl-provenance">'));assert(library.includes('escape(routeProvenance(r,window.ICSA_I18N?.language))'));
});


test('recommended and complete-route prominence uses the exact 8 km boundary, retaining short rides',async()=>{
 const {groupLibraryRoutes,isRecommendedLength,MIN_RECOMMENDED_METERS}=await import('../assets/route-library.mjs');
 const long={id:'exact-boundary',type:'circuit',distanceMeters:8000};
 const rounded={id:'rounded-to-8',type:'circuit',distanceMeters:7999};
 const tiny={id:'track-one',type:'circuit',distanceMeters:1000};
 const generated={id:'live-profile-flat',type:'standalone',distanceMeters:3000,durationPerLap:true,originKey:'generated-profile'};
 const sourceShort={id:'sim-short',type:'standalone',distanceMeters:7500,originKey:'simulated-route'};
 const timed={id:'tt-short',type:'time-trial',distanceMeters:4000};
 const sourceLong={id:'sim-long',type:'standalone',distanceMeters:8100,originKey:'simulated-route'};
 const rows=[long,rounded,tiny,generated,sourceShort,timed,sourceLong];
 assert.equal(MIN_RECOMMENDED_METERS,8000);assert(isRecommendedLength(long));assert(!isRecommendedLength(rounded));assert(isRecommendedLength(tiny));
 const defaultGroups=groupLibraryRoutes(rows,{deferShort:true});
 const flat=defaultGroups.flatMap(g=>g.rows);assert.equal(flat.length,rows.length);assert.equal(new Set(flat).size,rows.length);
 for(const g of defaultGroups.filter(g=>['simulated','recommended'].includes(g.key)))assert(g.rows.every(isRecommendedLength));
 assert.equal(defaultGroups.at(-1).key,'short');assert.deepEqual(new Set(defaultGroups.at(-1).rows.map(r=>r.id)),new Set([rounded,generated,sourceShort,timed].map(r=>r.id)));
 const filteredGroups=groupLibraryRoutes([timed]);assert.equal(filteredGroups[0].key,'time-trials');assert.deepEqual(filteredGroups[0].rows,[timed]);
 assert.equal(groupLibraryRoutes([tiny])[0].key,'recommended');
});


test('temporary atlas picker pause guards user entry and preserves internal WORLD circuit preparation',async()=>{
 const {readFileSync}=await import('node:fs');
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),library=readFileSync(new URL('../assets/route-library.mjs',import.meta.url),'utf8');
 assert.match(ride,/WORLD_ATLAS_SELECTION_ENABLED=false/);
 assert.match(ride,/if\(!renderOnly&&!WORLD_ATLAS_SELECTION_ENABLED\)return openRouteLibrary/);
 assert.match(ride,/await openWorldMapDialog\(\{renderOnly:true\}\)/);
 assert.match(ride,/allowWorldMap:WORLD_ATLAS_SELECTION_ENABLED/);
 assert.match(library,/allowWorldMap\?'<button[^>]+data-rl-action="map"/);
 assert.match(library,/case 'map':if\(!allowWorldMap\)break/);
 assert.match(ride,/id="worldMapDialog"/);
});


test('a fixed expedition can prepare from its graph fork without making every node a free start',async()=>{
 const {WORLD_MAP_GRAPH,WORLD_MAP_START_OPTIONS}=await import('../assets/world-map-graph.js');const {WORLD_CIRCUITS,isWorldCircuit}=await import('../assets/world-circuits.js');
 const {readFileSync}=await import('node:fs');const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 for(const id of ['coral-passage','emerald-canopy','fjord-frost']){const route=WORLD_CIRCUITS.find(r=>r.id===id);assert(isWorldCircuit(WORLD_MAP_GRAPH,route));assert(WORLD_MAP_GRAPH.nodes.some(n=>n.id===route.start));assert(!WORLD_MAP_START_OPTIONS.some(n=>n.id===route.start));}
 const legacy=WORLD_CIRCUITS.find(r=>r.id==='coast-short');assert(isWorldCircuit(WORLD_MAP_GRAPH,legacy));assert(WORLD_MAP_START_OPTIONS.some(n=>n.id===legacy.start));
 assert.match(ride,/fixedStart=compiled\?worldMapUi\.WORLD_MAP_GRAPH\.nodes\.find/);
 assert.match(ride,/compiled\?\.start\?\?worldMapStartId/);
});
