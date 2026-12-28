import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createStravaAutoSync,createMemoryAutoStore,autoSyncTileText,rideFingerprint,compactCheckpoints,AUTO_SYNC_INTERVAL_MS,DETAIL_CACHE_TTL_MS} from '../assets/strava-auto-sync.mjs';
import {stravaTileModel} from '../assets/strava-sync.mjs';

const START=Date.parse('2026-12-20T08:00:00Z');
const row=(id,extra={})=>({id:'strava-export-'+id,source:'strava-api',type:'outdoor',routeName:'Rit '+id,day:'2026-12-20',
  startedAt:new Date(START+Number(String(id).slice(-3))*60000).toISOString(),distanceMeters:1000,movingSeconds:100,elapsedSeconds:100,...extra});
const N=101,time=Array.from({length:N},(_,i)=>i);
function detail(r,{streams={time,distance:time.map(i=>i*10),heartrate:time.map(()=>140)},locations=[]}={}){
  return {ok:true,status:200,data:{activity:{source:'strava-api',id:r.id,stravaActivityId:r.id.slice(14),startedAt:r.startedAt,
    distanceMeters:r.distanceMeters,movingSeconds:r.movingSeconds,elapsedSeconds:r.elapsedSeconds,stravaDetailMetadata:{calories:null}},streams,locations,
    rateLimit:{readUsage15Min:1,readLimit15Min:100,readUsageDaily:1,readLimitDaily:1000}}};
}
function memoryStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
function harness({rows=[row(1),row(2)],status={syncEnabled:true},respond=null,index=async()=>({status:'done',added:0}),store=createMemoryAutoStore(),checkpoints=memoryStorage(),clock={t:START}}={}){
  const h={owner:'ownerA',status,rows,fetched:[],indexCalls:0,timers:[],phases:[],store,checkpoints,clock,mapCalls:0};
  h.sync=createStravaAutoSync({getOwner:()=>h.owner,getStatus:()=>h.status,
    runIndex:async(uid,opts)=>{h.indexCalls++;return index(uid,opts);},listRides:async()=>h.rows,
    fetchDetails:async(id,uid)=>{h.fetched.push(id);const r=h.rows.find(x=>x.id==='strava-export-'+id);return respond?respond(id,r,h):detail(r);},
    store,checkpoints,now:()=>clock.t,sleep:async()=>{},pace:0,
    setTimer:(fn,ms)=>{const t={fn,ms,at:clock.t+ms};h.timers.push(t);return t;},clearTimer:t=>{const i=h.timers.indexOf(t);if(i>=0)h.timers.splice(i,1);}});
  h.sync.subscribe(s=>h.phases.push(s.phase));
  h.fire=async()=>{const t=h.timers.shift();clock.t=Math.max(clock.t,t.at);t.fn();await new Promise(r=>setTimeout(r,0));while(h.sync.isRunning())await new Promise(r=>setTimeout(r,1));};
  return h;
}

test('weather and detail temperature survive missing sensor streams and remain owner scoped',async()=>{
 const r=row(1),store=createMemoryAutoStore();let owner='ownerA';
 const sync=createStravaAutoSync({getOwner:()=>owner,getStatus:()=>({syncEnabled:true}),
  runIndex:async()=>({status:'done'}),listRides:async()=>[r],store,checkpoints:memoryStorage(),
  fetchDetails:async()=>{const response=detail(r,{streams:null,locations:[{kind:'start',at:START}]});
   response.data.activity.stravaDetailMetadata={averageTemperatureC:7};return response;},
  lookupPlaces:async()=>[{kind:'start',place:{name:'Utrecht',source:'BAG'}}],
  lookupWeather:async()=>({checkpoints:[{kind:'start',observation:{temperatureC:6},station:{name:'De Bilt'}}]}),
  setTimer:()=>1,clearTimer:()=>{}});
 await sync.start();
 assert.equal(sync.getResults(owner).length,0);
 const [weather]=sync.getWeatherResults(owner);
 assert.equal(weather.metadata.averageTemperatureC,7);
 assert.equal(weather.checkpoints[0].temperatureC,6);
 assert.equal(weather.checkpoints[0].ridePointAt,new Date(START).toISOString());
 assert.equal((await store.list(owner))[0].checkpoints[0].geoPlace,'Utrecht');
 owner='ownerB';assert.deepEqual(sync.getWeatherResults('ownerA'),[]);sync.reset();
});

test('startup with sync off does nothing; sync on runs index, details and calculation',async()=>{
  const off=harness({status:{syncEnabled:false}});await off.sync.start();
  assert.equal(off.sync.state.phase,'disabled');assert.equal(off.indexCalls,0);assert.deepEqual(off.fetched,[]);
  const h=harness();await h.sync.start();
  assert.equal(h.indexCalls,1);assert.deepEqual(h.fetched.sort(),['1','2']);
  for(const p of ['indexing','details','calculating','done'])assert(h.phases.includes(p),p);
  assert.ok(h.phases.indexOf('indexing')<h.phases.indexOf('details'));
  const s=h.sync.state;assert.equal(s.processed,2);assert.equal(s.remaining,0);assert.equal(s.owner,'ownerA');
  assert.equal(h.sync.getResults('ownerA').length,2);
  // Second cycle: cached results are reused, nothing is fetched again.
  await h.sync.cycle();assert.equal(h.indexCalls,2);assert.equal(h.fetched.length,2);
});

test('new and updated rides are processed; deleted rides are purged from the cache',async()=>{
  const h=harness();await h.sync.start();
  h.rows=[row(1,{distanceMeters:1005,routeName:'Renamed'}),row(3)];
  h.respond=null;await h.sync.cycle();
  assert.deepEqual(h.fetched.slice(2).sort(),['1','3']);
  const ids=(await h.store.list('ownerA')).map(e=>e.id).sort();assert.deepEqual(ids,['strava-export-1','strava-export-3']);
  assert.equal((await h.store.list('ownerA')).find(e=>e.id==='strava-export-1').fingerprint,rideFingerprint(h.rows[0]));
});

test('missing sensors stay null, 404 rides are not retried (no 7-day expiry), long and duplicate IDs are exact',async()=>{
  const long='9007199254740993';
  const h=harness({rows:[row(1),row(1),row(long),row(4)],respond:(id,r)=>id==='4'?{ok:false,status:404}:detail(r,{streams:{time,heartrate:time.map(()=>150)}})});
  await h.sync.start();
  assert.deepEqual(h.fetched.sort(),['1','4',long].sort(),'duplicate rows fetch once; long ID kept as exact decimal text');
  const entries=await h.store.list('ownerA');
  const one=entries.find(e=>e.id==='strava-export-1');
  assert.ok(one.analysis.power.every(p=>p.watts===null),'no power stream -> null, never 0');
  assert.equal(entries.find(e=>e.id==='strava-export-4').unavailable,true);
  assert.equal(h.sync.state.unavailable,1);
  await h.sync.cycle();assert.equal(h.fetched.length,3,'unavailable ride is not refetched every cycle');
  // No time-based expiry: even long after 7 days nothing is fetched again while the ride is unchanged.
  h.clock.t+=400*24*60*60*1000;await h.sync.cycle();assert.equal(h.fetched.length,3,'checked rides stay valid permanently');
  assert.equal((await h.store.list('ownerA')).length,3,'nothing is purged because of age');
  // A changed ride (other fingerprint) is fetched again.
  h.rows=h.rows.map(r=>r.id==='strava-export-4'?{...r,distanceMeters:r.distanceMeters+50}:r);
  await h.sync.cycle();assert.equal(h.fetched.length,4,'changed ride is re-checked');
});

test('startup checks once and manual check remains available without map consent or state',async()=>{
  const h=harness();await h.sync.start();
  assert.equal(h.timers.length,0);h.clock.t+=AUTO_SYNC_INTERVAL_MS;h.sync.resume();await settle();assert.equal(h.indexCalls,1);
  await h.sync.cycle();assert.equal(h.indexCalls,2);assert.equal(h.sync.state.phase,'done');
  assert.equal(h.timers.length,0,'no successful periodic re-arm');
  // ride.html wires the processor directly; the map-bound updater is no longer used for sync.
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.match(html,/createStravaAutoSync\(/);assert.doesNotMatch(html,/createStravaMapUpdater\(/);
  assert.doesNotMatch(html.match(/function ensureStravaAutoSync[\s\S]*?\n}\n/)[0],/map/i);
});

test('account isolation: logout or account switch stops work and clears tile state',async()=>{
  let release;const gate=new Promise(r=>release=r);
  const h=harness({respond:async(id,r)=>{await gate;return detail(r);}});
  const run=h.sync.start();await new Promise(r=>setTimeout(r,5));
  assert.equal(h.sync.state.phase,'details');
  h.owner='ownerB';h.sync.reset();release();await run;
  assert.equal(h.sync.state.owner,null);assert.equal(h.sync.state.phase,'idle');
  assert.deepEqual(h.sync.snapshotFor('ownerB'),{owner:null,phase:'idle'});
  assert.deepEqual(h.sync.getResults('ownerA'),[]);assert.deepEqual(h.sync.getResults('ownerB'),[]);
  assert.equal(h.timers.length,0);
  assert.deepEqual(await h.store.list('ownerB'),[]);
  const tile=stravaTileModel({status:{connected:true,syncEnabled:true},auto:h.sync.snapshotFor('ownerB')});
  assert.notEqual(tile.badge,'Details ophalen');
});

test('429 pauses with a visible wait time and resumes after restart from the saved checkpoint',async()=>{
  const checkpoints=memoryStorage(),store=createMemoryAutoStore(),clock={t:START};let limited=true;
  const respond=(id,r)=>id==='2'&&limited?{ok:false,status:429,retryAt:START+600000}:detail(r);
  const h=harness({checkpoints,store,clock,respond});await h.sync.start();
  assert.equal(h.sync.state.phase,'waiting');assert.equal(h.sync.state.retryAt,START+600000);
  assert.match(autoSyncTileText(h.sync.state).when,/hervat om/);
  // App closed and reopened before the pause ends: no Strava request until retryAt.
  h.sync.reset();limited=false;
  const again=harness({checkpoints,store,clock,respond});await again.sync.start();
  assert.equal(again.sync.state.phase,'waiting');assert.equal(again.sync.state.resumed,true);assert.equal(again.indexCalls,0);
  assert.equal(again.timers[0].at,START+600000);
  await again.fire();assert.equal(again.sync.state.phase,'done');assert.deepEqual(again.fetched,['2','1'],'ride 2 (newest, hit the 429) and ride 1 (not reached yet) are fetched');
});

test('near the Strava read limit the processor pauses before a 429',async()=>{
  const h=harness({respond:(id,r)=>{const d=detail(r);d.data.rateLimit={readUsage15Min:97,readLimit15Min:100};return d;}});
  await h.sync.start();assert.equal(h.sync.state.phase,'waiting');assert.equal(h.fetched.length,1);assert.ok(h.sync.state.retryAt>START);
});

test('network failure retries, then stops with a clear message and recovers later',async()=>{
  let failures=10;
  const h=harness({respond:(id,r)=>{if(failures-->0)throw Error('offline');return detail(r);}});
  await h.sync.start();
  assert.equal(h.sync.state.phase,'error');assert.equal(h.sync.state.error,'network');
  assert.match(autoSyncTileText(h.sync.state).when,/Netwerkfout/);
  assert.equal(h.timers.at(-1).ms,60000);
  failures=0;await h.fire();assert.equal(h.sync.state.phase,'done');assert.equal(h.sync.state.processed,2);
});

test('expired or revoked Strava access stops with an actionable message',async()=>{
  const revoked=harness({index:async()=>({status:'revoked'})});await revoked.sync.start();
  assert.equal(revoked.sync.state.phase,'error');assert.match(autoSyncTileText(revoked.sync.state).when,/koppel opnieuw/);
  assert.deepEqual(revoked.fetched,[]);assert.equal(revoked.timers.length,0);
  const denied=harness({respond:()=>({ok:false,status:401})});await denied.sync.start();
  assert.equal(denied.sync.state.error,'access');assert.equal(denied.fetched.length,1);
});

test('index rate limit pauses the whole cycle; disable preserves the owner cache',async()=>{
  const h=harness({index:async()=>({status:'waiting',retryAt:START+900000})});await h.sync.start();
  assert.equal(h.sync.state.phase,'waiting');assert.equal(h.sync.state.stage,'indexing');assert.deepEqual(h.fetched,[]);
  const ok=harness();await ok.sync.start();assert.equal((await ok.store.list('ownerA')).length,2);
  await ok.sync.disable();assert.equal((await ok.store.list('ownerA')).length,2);assert.equal(ok.sync.getResults('ownerA').length,2);assert.equal(ok.sync.state.phase,'disabled');
  assert.equal(ok.timers.length,0);
});

test('tile shows each phase, counts and never a fake total',()=>{
  assert.equal(autoSyncTileText({phase:'indexing',remaining:null}).badge,'Indexeren');
  assert.doesNotMatch(autoSyncTileText({phase:'indexing',remaining:null}).when,/resterend/);
  const d=autoSyncTileText({phase:'details',processed:3,remaining:7,total:10});assert.equal(d.badge,'Details ophalen');assert.match(d.when,/3 verwerkt · 7 resterend/);assert.equal(d.progress,30);
  assert.equal(autoSyncTileText({phase:'calculating',processed:3,remaining:7,total:10}).badge,'Berekenen');
  const done=autoSyncTileText({phase:'done',processed:2,added:1,updated:1,lastCompletedAt:START});assert.match(done.fresh,/\+1 nieuw · 1 bijgewerkt/);
  assert.equal(autoSyncTileText({phase:'details',processed:1,remaining:1,total:2},false).badge,'Fetching details');
  const tile=stravaTileModel({status:{connected:true,syncEnabled:true,stravaRideCount:5},auto:{owner:'a',phase:'details',processed:1,remaining:4,total:5}});
  assert.equal(tile.state,'running');assert.equal(tile.badge,'Details ophalen');assert.equal(tile.progress,20);assert.equal(tile.actionDisabled,true);
  const idle=stravaTileModel({status:{connected:true,syncEnabled:true},auto:null});assert.equal(idle.progress,null);
});

test('checkpoint columns keep places and weather but never coordinates',()=>{
  const cols=compactCheckpoints([{kind:'start',latitude:52.1,longitude:5.1}],[{kind:'start',place:{name:'Utrecht',source:'BAG'}}],
    [{kind:'start',observation:{temperatureC:7,windSpeedMps:5},station:{id:'260',name:'De Bilt',distanceKm:3}}]);
  assert.equal(cols[0].geoPlace,'Utrecht');assert.equal(cols[0].temperatureC,7);assert.equal(cols[0].weatherStationName,'De Bilt');
  assert.equal('latitude' in cols[0],false);assert.equal('longitude' in cols[0],false);
  assert.equal(compactCheckpoints([],null,null),null);
});

test('checkpoint columns read weather from the station lookup result object ({checkpoints:[...]})',()=>{
  const points=[{kind:'start',latitude:52.1,longitude:5.1},{kind:'end',latitude:52.2,longitude:5.2}];
  const weather={kind:'nearest-station-observations',notOnBikeSensors:true,checkpoints:[
    {kind:'start',status:'observed',observation:{temperatureC:7,windSpeedMps:5,observedAt:'2026-12-01T08:00:00Z'},station:{id:'260',name:'De Bilt',distanceKm:3}},
    {kind:'end',status:'observed',observation:{temperatureC:8,windSpeedMps:4},station:{id:'260',name:'De Bilt',distanceKm:4}}]};
  const cols=compactCheckpoints(points,[{kind:'start',place:{name:'Utrecht',source:'BAG'}}],weather);
  assert.equal(cols[0].temperatureC,7);assert.equal(cols[0].weatherStationName,'De Bilt');assert.equal(cols[0].geoPlace,'Utrecht');
  assert.equal(cols[1].temperatureC,8);
  assert.equal(compactCheckpoints(points,null,{kind:'nearest-station-observations',checkpoints:[]})[0].temperatureC,null);
  assert.equal(compactCheckpoints(points,null,null)[0].temperatureC,null);
});

test('manual "Sync nu" before start() or after a reset binds the owner and runs instead of doing nothing',async()=>{
  const h=harness();
  const first=await h.sync.cycle({reason:'manual'});
  assert.equal(h.indexCalls,1,'manual cycle runs even though start() never ran');
  assert.equal(first.status,'done');assert.equal(h.sync.state.owner,'ownerA');
  h.sync.reset();assert.equal(h.sync.state.owner,null);
  const again=await h.sync.cycle({reason:'manual'});
  assert.equal(h.indexCalls,2,'manual cycle runs again after an auth reset');
  assert.equal(again.status,'done');
  // Timer/startup cycles still require the owner to be bound by start().
  h.sync.reset();await h.sync.cycle({reason:'timer'});assert.equal(h.indexCalls,2);
  const signedOut=harness();signedOut.owner=null;
  assert.equal((await signedOut.sync.cycle({reason:'manual'})).status,'inactive');assert.equal(signedOut.indexCalls,0);
});

test('manual cycle reports busy instead of silently returning while a cycle runs',async()=>{
  let release;const gate=new Promise(r=>release=r);
  const h=harness({index:async()=>{await gate;return {status:'done',added:0};}});
  const run=h.sync.cycle({reason:'manual'});await new Promise(r=>setTimeout(r,5));
  assert.equal((await h.sync.cycle({reason:'manual'})).status,'busy');
  release();assert.equal((await run).status,'done');assert.equal(h.indexCalls,1);
});

test('full sync check scans all years (or one year) instead of the 14-day incremental window',async()=>{
  const calls=[];
  const h=harness({index:async(uid,opts)=>{calls.push({mode:opts.mode,year:opts.year});return {status:'done',added:0,updated:3};}});
  const full=await h.sync.cycle({reason:'full-check',index:{mode:'full'}});
  assert.deepEqual(calls.at(-1),{mode:'full',year:null});assert.equal(full.status,'done');assert.equal(full.updated,3);
  assert.equal(h.sync.state.scan,'full');
  await h.sync.cycle({reason:'full-check',index:{mode:'year',year:2024}});
  assert.deepEqual(calls.at(-1),{mode:'year',year:2024});
  await h.sync.cycle({reason:'manual'});
  assert.deepEqual(calls.at(-1),{mode:'incremental',year:null});
  const tile=autoSyncTileText({phase:'indexing',scan:'full'});assert.equal(tile.badge,'Volledige sync-check');assert.match(tile.when,/alle jaren/);
  const details=autoSyncTileText({phase:'details',processed:3,remaining:7,total:10,current:'Avondrit',added:2});
  assert.match(details.when,/Stap 2\/3 · rit “Avondrit” · 3 verwerkt · 7 resterend/);
});

test('ride.html gives immediate feedback for Sync nu, shows settings status and a full check button',()=>{
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.match(html,/void requestStravaAutoCycle\(\{reason:'manual'\}\)/);
  assert.match(html,/data-strava-dialog="full"/);
  assert.match(html,/id="stravaFullCheckSettings"/);
  for(const id of ['stravaSettingsState','stravaStateConnected','stravaStateAuto','stravaStateAutoDetail','stravaStateSyncLine','stravaSettingsNotice','stravaSyncDialogNotice'])assert.match(html,new RegExp('id="'+id+'"'));
  const render=html.match(/function renderStravaHome\(\)\{[\s\S]*?\n\}/)[0];
  assert.ok(render.indexOf('renderStravaSettingsStatus(model,auto)')<render.indexOf('if(!model.visible)'),'settings status renders before the hidden-tile return');
  const css=readFileSync(new URL('../assets/landing-primary.css',import.meta.url),'utf8');
  assert.match(css,/#landing \.launcher-entry--strava \.launcher-entry-error\{display:block/);
});

test('synchronous subscribe on boot renders the Strava home tile without a TDZ ReferenceError',()=>{
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const start=html.indexOf('let stravaHomeStatus=null,stravaHomeLive=null');
  const subscribe='stravaAutoSync.subscribe(()=>renderStravaHome());';
  const subscribeAt=html.indexOf(subscribe);
  const renderAt=html.indexOf('function renderStravaHome(){');
  const settingsAt=html.indexOf('function renderStravaSettingsStatus(model,auto){');
  assert.ok(start>0&&subscribeAt>start&&renderAt>0&&settingsAt>0,'Strava home boot code is present');
  const renderEnd=html.indexOf('\n}\n',renderAt)+2,settingsEnd=html.indexOf('\n}\n',settingsAt)+2;
  // Replay the real top-level order from ride.html: the Strava home state declarations and the
  // subscribe() call (which invokes its listener synchronously), then the real render functions.
  // Declarations are taken from the whole file, so a declaration placed after subscribe() is replayed after it.
  const lines=[...html.split('\n').filter(line=>/^let stravaHome(Status|Starting)=/.test(line)).map(line=>({line,at:html.indexOf(line)})),{line:subscribe,at:subscribeAt}].sort((a,b)=>a.at-b.at).map(entry=>entry.line);
  assert.equal(lines.filter(line=>line.startsWith('let ')).length,2,'both Strava home state declarations found');
  assert.ok(lines.includes(subscribe));
  const element=()=>({hidden:false,disabled:false,textContent:'',title:'',dataset:{},style:{setProperty(){}},open:false,close(){},querySelector:()=>element(),setAttribute(){}});
  const elements=new Map();
  let calls=0;
  const context={
    window:{vrideAccountUid:null,ICSA_I18N:{language:'nl'}},
    document:{querySelector:()=>element(),querySelectorAll:()=>[]},
    $:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);},
    syncPanel:{querySelector:()=>({textContent:''})},
    stravaTileModel:()=>({visible:false,state:'idle',badge:'',when:'',count:'',fresh:'',action:'',actionDisabled:false,progress:null,line:'',strava:null,total:null}),
    formatSyncDebug:()=>'',syncErrorSummary:()=>'',syncResultMessage:()=>'',syncText:(nl,en)=>nl,
    stravaSync:{isRunning:()=>false},
    stravaAutoSync:{isRunning:()=>false,snapshotFor:()=>({owner:null,phase:'idle'}),subscribe(fn){calls++;fn({phase:'idle'});return()=>{};}},
  };
  const source=lines.join('\n')+'\n'+html.slice(settingsAt,settingsEnd)+'\n'+html.slice(renderAt,renderEnd);
  assert.doesNotThrow(()=>runInNewContext(source,context),'subscribe() on boot must not read Strava home state before initialization');
  assert.equal(calls,1);
});

test('enrichment coverage counts real details, geo and weather from the loaded archive and detail cache',async()=>{
  const {enrichmentCoverage}=await import('../assets/strava-auto-sync.mjs');
  const rows=[row(1),row(2),row(3),row(4,{type:'indoor'}),row(5),row(5),{...row(6),distanceMeters:0}];
  const place=[{kind:'start',geoPlace:'Utrecht',geoCity:'Utrecht',temperatureC:7,weatherStationId:'260'}];
  const noWeather=[{kind:'start',geoPlace:'Arnhem',temperatureC:null,weatherStationId:null}];
  const entry=(r,extra={})=>({owner:'ownerA',id:r.id,fingerprint:rideFingerprint(r),fetchedAt:START,expiresAt:START+DETAIL_CACHE_TTL_MS,...extra});
  const entries=[
    entry(rows[0],{analysis:{id:rows[0].id},checkpoints:place}),
    entry(rows[1],{analysis:{id:rows[1].id},checkpoints:noWeather}),
    entry(rows[2],{unavailable:true,analysis:null,checkpoints:null}),
    entry(rows[3],{analysis:{id:rows[3].id},checkpoints:null}),
    entry(rows[4],{analysis:{id:rows[4].id},checkpoints:place,expiresAt:START-8*24*60*60*1000}), // old 7-day expiry passed: still counted
    {...entry(rows[0]),owner:'ownerB',id:rows[4].id}
  ];
  const c=enrichmentCoverage(rows,entries,{owner:'ownerA',now:START});
  assert.equal(c.total,5,'duplicate rows count once; ineligible rides are excluded');
  assert.equal(c.outdoor,4);assert.equal(c.indoor,1);
  assert.equal(c.checked,5);assert.equal(c.details,4);assert.equal(c.unavailable,1);assert.equal(c.pending,0);
  assert.equal(c.geo,3);assert.equal(c.weather,2);
  assert.equal(c.outdoorPending,0);assert.equal(c.geoMissing,1);assert.equal(c.weatherMissing,2);
  // Counting does not depend on the clock any more.
  assert.equal(enrichmentCoverage(rows,entries,{owner:'ownerA',now:START+900*24*60*60*1000}).checked,5);
  assert.equal(enrichmentCoverage(null,entries),null,'unknown archive -> no invented numbers');
  // Changed ride (fingerprint mismatch) is pending again.
  const changed=enrichmentCoverage([row(1,{distanceMeters:1500})],entries,{owner:'ownerA',now:START});
  assert.equal(changed.pending,1);assert.equal(changed.details,0);
});

test('tile line and popup breakdown show coverage, remaining rides and Strava-limit pause',async()=>{
  const {enrichmentTileLine,enrichmentBreakdown}=await import('../assets/strava-auto-sync.mjs');
  const c={known:true,total:1755,outdoor:1700,indoor:55,checked:1600,details:1580,unavailable:20,pending:155,geo:1500,weather:1400,geoMissing:45,weatherMissing:145,outdoorPending:150};
  assert.equal(enrichmentTileLine(c,'done'),'Details & streams: 1.580/1.755 · Geo: 1.500 · Weer: 1.400');
  assert.equal(enrichmentTileLine(c,'details'),'Details & streams: 1.580 klaar (155 te gaan) · Geo: 1.500 · Weer: 1.400');
  assert.match(enrichmentTileLine(c,'waiting',false),/1,580 done \(155 to go\) · Geo: 1,500 · Weather: 1,400/);
  assert.equal(enrichmentTileLine(null,'done'),'');
  const paused=enrichmentBreakdown(c,{phase:'waiting',retryAt:START},true,()=>'15:00');
  assert.equal(paused.rows.length,3);
  assert.equal(paused.rows[0].value,'1.580 / 1.755 ritten');assert.match(paused.rows[0].note,/155 nog te gaan · 20 zonder bruikbare meetreeks/);
  assert.equal(paused.rows[1].label,'Kaart & geo');assert.equal(paused.rows[1].value,'1.500 / 1.700 ritten');
  assert.match(paused.rows[2].note,/150 buitenritten nog te controleren · 145 gecontroleerd zonder weer · 55 binnenritten zonder GPS/);
  assert.match(paused.status,/gepauzeerd door de Strava-limiet tot 15:00 · 155 ritten te gaan/);assert.equal(paused.kind,'warn');
  const finished=enrichmentBreakdown({...c,checked:1755,details:1735,pending:0,outdoorPending:0},{phase:'done'});
  assert.match(finished.status,/Alle 1\.755 Strava-ritten zijn gecontroleerd/);assert.equal(finished.kind,'ok');
  assert.equal(enrichmentBreakdown(null,{phase:'idle'}).known,false);
  const tile=stravaTileModel({status:{connected:true,syncEnabled:true},auto:{owner:'a',phase:'done',coverage:c}});
  assert.match(tile.enrichment,/Details & streams: 1\.580\/1\.755/);assert.equal(tile.enrichmentPending,155);
  assert.equal(stravaTileModel({status:{connected:true,syncEnabled:false},auto:{owner:'a',phase:'disabled',coverage:c}}).enrichment,'');
});

test('processor publishes real coverage at startup, during details and when done',async()=>{
  const rows=[row(1),row(2),row(3)];
  const locations=[{kind:'start',latitude:52.1,longitude:5.1}];
  const store=createMemoryAutoStore();
  const sync=createStravaAutoSync({getOwner:()=> 'ownerA',getStatus:()=>({syncEnabled:true}),runIndex:async()=>({status:'done'}),
    listRides:async()=>rows,fetchDetails:async(id)=>detail(rows.find(x=>x.id==='strava-export-'+id),{locations}),
    lookupPlaces:async()=>[{kind:'start',place:{name:'Utrecht'}}],lookupWeather:async()=>[{kind:'start',observation:{temperatureC:8},station:{id:'260'}}],
    store,checkpoints:memoryStorage(),now:()=>START,sleep:async()=>{},pace:0,setTimer:()=>1,clearTimer:()=>{}});
  const seen=[];sync.subscribe(s=>seen.push(s.coverage));
  await sync.start();
  const c=sync.snapshotFor('ownerA').coverage;
  assert.equal(c.total,3);assert.equal(c.details,3);assert.equal(c.pending,0);assert.equal(c.geo,3);assert.equal(c.weather,3);
  assert.ok(seen.some(x=>x&&x.pending===3),'coverage before processing shows all rides pending');
  assert.equal(sync.snapshotFor('ownerB').coverage,undefined,'other owner sees no coverage');
  sync.reset();assert.equal(sync.state.coverage,null);
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  for(const id of ['stravaHomeEnrich','stravaSyncEnrich','stravaSyncEnrichStatus','stravaEnrichDetails','stravaEnrichGeo','stravaEnrichWeather'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/tile\.dataset\.busy=/);
});

test('real Firestore rideArchive rows (rideType, no type) from the home page are enrichment candidates',async()=>{
  const {planApiRide}=await import('../netlify/functions/strava/sync.mjs');
  const {createArchiveHistory}=await import('../assets/durable-history-controller.mjs');
  const {stravaAnalysisCandidate}=await import('../assets/strava-stream-analysis.mjs');
  const {enrichmentCoverage}=await import('../assets/strava-auto-sync.mjs');
  // Exactly what netlify/functions/strava/sync.mjs writes into users/{uid}/rideArchive/{id}.summaryJson.
  const api=(id,sport,extra={})=>JSON.parse(planApiRide({id,athlete:{id:42},name:'Rit '+id,sport_type:sport,type:sport,
    start_date:'2025-06-0'+String(id).slice(-1)+'T07:00:00Z',distance:32000,moving_time:4000,elapsed_time:4200,total_elevation_gain:120,...extra},'42').header.summaryJson);
  const stored={'2025':[api(101,'Ride'),api(102,'VirtualRide'),api(103,'GravelRide')],
    '2019':[api(104,'Ride',{start_date:'2019-04-02T07:00:00Z'})],
    // Older own Strava export stored in the same archive: also rideType, source strava-export.
    '2018':[{id:'strava-export-105',source:'strava-export',stravaActivityId:'105',rideType:'outdoor',startedAt:'2018-05-01T07:00:00.000Z',
      routeName:'Export',distanceMeters:25000,durationSeconds:3600,movingSeconds:3600,elapsedSeconds:3700,samples:[]}]};
  for(const list of Object.values(stored))for(const r of list){assert.equal(r.type,undefined,'archive rows have no analysis `type`');assert.ok(['indoor','outdoor'].includes(r.rideType));}
  // Same path as stravaAutoHooks.listRides in ride.html: discoverYears -> loadYears -> merged(local rows), without opening Analysis.
  const archiveHistory=createArchiveHistory({getOwner:()=>'ownerA',now:()=>new Date(2026,11,25),
    getArchive:async()=>({earliestYear:async()=>2018,listDeletedIds:async()=>[],
      listYear:async year=>({rides:(stored[year]||[]).map(r=>({...r,samples:[],archiveDetailCount:0})),cursor:null})})});
  const years=await archiveHistory.discoverYears();
  await archiveHistory.loadYears(years);
  const rows=archiveHistory.merged([]);
  assert.equal(rows.length,5);
  assert.equal(rows.filter(stravaAnalysisCandidate).length,5,'every real Strava archive ride is eligible');

  const c=enrichmentCoverage(rows,[],{owner:'ownerA',now:START});
  assert.equal(c.total,5,'coverage total must not be 0/0 for archive rows');assert.equal(c.outdoor,4);assert.equal(c.indoor,1);assert.equal(c.pending,5);

  // The processor itself must pick them up and treat outdoor rides as outdoor (GPS places + weather).
  const locations=[{kind:'start',latitude:52.1,longitude:5.1}];
  const fetched=[],placeCalls=[];
  const sync=createStravaAutoSync({getOwner:()=>'ownerA',getStatus:()=>({syncEnabled:true}),runIndex:async()=>({status:'done'}),
    listRides:async()=>rows,fetchDetails:async id=>{fetched.push(id);const r=rows.find(x=>x.id==='strava-export-'+id);return detail({...r,type:r.rideType},{locations});},
    lookupPlaces:async(uid,pts)=>{placeCalls.push(pts);return [{kind:'start',place:{name:'Utrecht'}}];},
    lookupWeather:async()=>[{kind:'start',observation:{temperatureC:8},station:{id:'260'}}],
    store:createMemoryAutoStore(),checkpoints:memoryStorage(),now:()=>START,sleep:async()=>{},pace:0,setTimer:()=>1,clearTimer:()=>{}});
  await sync.start();
  assert.deepEqual(fetched.sort(),['101','102','103','104','105']);
  const done=sync.snapshotFor('ownerA');
  assert.equal(done.phase,'done');
  assert.equal(done.coverage.total,5);assert.equal(done.coverage.checked,5);assert.equal(done.coverage.pending,0);
  assert.equal(placeCalls.length,4,'outdoor archive rides get places; the indoor VirtualRide does not');
  assert.equal(done.coverage.geo,4);assert.equal(done.coverage.weather,4);
  const results=sync.getResults('ownerA');
  assert.equal(results.length,5);assert.ok(results.every(x=>['indoor','outdoor'].includes(x.type)),'analysis results carry the ride type');
});

// ---- Durable Firestore persistence of the derived enrichment ----
import {createDurableAutoStore,createCloudEnrichmentClient,toCloudEnrichment} from '../assets/strava-auto-sync.mjs';

/** In-memory stand-in for Firestore behind /api/strava/enrichment, keyed per owner. */
function fakeCloud({fail=false,pageSize=250}={}){
  const data=new Map();const calls={list:0,save:0};
  const owner=o=>{if(!data.has(o))data.set(o,new Map());return data.get(o);};
  return {data,calls,fail,
    async list(o,cursor){calls.list++;if(this.fail)throw Error('offline');
      const ids=[...owner(o).keys()].sort();const start=cursor?ids.findIndex(id=>id>cursor):-0;
      const slice=start<0?[]:ids.slice(start,start+pageSize);
      return {entries:slice.map(id=>structuredClone(owner(o).get(id))),nextCursor:start>=0&&start+pageSize<ids.length?slice.at(-1):null};},
    async save(o,{entries=[],deleted=[]}){calls.save++;if(this.fail)throw Error('offline');
      for(const e of entries){const old=owner(o).get(e.id);if(old&&old.checkedAt>e.checkedAt)continue;owner(o).set(e.id,structuredClone(e));}
      for(const id of deleted)owner(o).delete(id);return {saved:entries.length};}};
}
const settle=()=>new Promise(r=>setTimeout(r,5));

test('newly enriched rides are written to IndexedDB and to Firestore (durable, no expiry)',async()=>{
  const cloud=fakeCloud(),local=createMemoryAutoStore();
  const store=createDurableAutoStore({local,cloud});
  const h=harness({store});await h.sync.start();await store.flush('ownerA');
  assert.deepEqual(h.fetched.sort(),['1','2']);
  const remote=[...cloud.data.get('ownerA').values()];
  assert.equal(remote.length,2);
  for(const e of remote){assert.equal('expiresAt' in e,false);assert.ok(e.fingerprint);assert.ok(e.result);assert.equal('owner' in e,false);}
  assert.equal((await local.list('ownerA')).length,2,'local cache kept as well');
});

test('another device (empty local cache) hydrates from Firestore and does not refetch from Strava',async()=>{
  const cloud=fakeCloud();
  const first=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  const a=harness({store:first});await a.sync.start();await first.flush('ownerA');
  assert.equal(a.fetched.length,2);
  // Device B / cleared browser cache: fresh local store, same account in Firestore.
  const second=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  const b=harness({store:second,clock:{t:START+60*24*60*60*1000}});await b.sync.start();
  assert.deepEqual(b.fetched,[],'rides enriched on device A are reused on device B, even months later');
  assert.equal(b.sync.getResults('ownerA').length,2);
  assert.equal(b.sync.snapshotFor('ownerA').coverage.checked,2);
});

test('closing mid-sync resumes from what is already saved in Firestore',async()=>{
  const cloud=fakeCloud();
  let release;const gate=new Promise(r=>release=r);
  const storeA=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  const a=harness({rows:[row(1),row(2),row(3)],store:storeA,respond:async(id,r)=>{if(id==='2')await gate;return detail(r);}});
  const run=a.sync.start();
  // Wait until the newest ride (3) is saved durably, while ride 2 is still in flight.
  for(let i=0;i<50&&(cloud.data.get('ownerA')?.size||0)<1;i++)await settle();
  assert.equal(cloud.data.get('ownerA').size,1);
  a.owner=null;a.sync.reset();release();await run; // browser closed
  const storeB=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  const b=harness({rows:[row(1),row(2),row(3)],store:storeB});await b.sync.start();
  assert.equal(b.fetched.includes('3'),false,'already saved ride is not fetched again');
  assert.deepEqual(b.fetched.sort(),['1','2']);
  await storeB.flush('ownerA');
  assert.equal(cloud.data.get('ownerA').size,3);
});

test('fingerprint change re-enriches and replaces the Firestore entry; deleted rides are removed durably',async()=>{
  const cloud=fakeCloud();
  const store=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  const h=harness({store});await h.sync.start();await store.flush('ownerA');
  h.rows=[row(1,{distanceMeters:1234}),row(2)];
  await h.sync.cycle();await store.flush('ownerA');
  assert.deepEqual(h.fetched.slice(2),['1']);
  assert.equal(cloud.data.get('ownerA').get('strava-export-1').fingerprint,rideFingerprint(h.rows[0]));
  h.rows=[row(1,{distanceMeters:1234})];
  await h.sync.cycle();await store.flush('ownerA');
  assert.deepEqual([...cloud.data.get('ownerA').keys()],['strava-export-1'],'deleted ride purged from Firestore');
});

test('local entries from before Firestore persistence are uploaded on startup; cloud failures keep the local cache working',async()=>{
  const cloud=fakeCloud();
  const local=createMemoryAutoStore();
  const legacy=harness({store:local});await legacy.sync.start(); // old version: local only
  assert.equal(cloud.data.size,0);
  const store=createDurableAutoStore({local,cloud});
  const h=harness({store});await h.sync.start();await store.flush('ownerA');
  assert.deepEqual(h.fetched,[],'legacy local results reused');
  assert.equal(cloud.data.get('ownerA').size,2,'legacy local results uploaded to Firestore');

  const broken=fakeCloud({fail:true});
  let clock=START;const offlineStore=createDurableAutoStore({local:createMemoryAutoStore(),cloud:broken,now:()=>clock});
  const o=harness({store:offlineStore});await o.sync.start();await offlineStore.flush('ownerA');
  assert.equal(o.sync.state.phase,'done');assert.equal(o.fetched.length,2);
  assert.equal((await offlineStore.local.list('ownerA')).length,2);
  assert.equal(offlineStore.pending('ownerA'),2,'unsaved cloud writes stay queued for retry');
  const failedCalls=broken.calls.list+broken.calls.save;broken.fail=false;await offlineStore.list('ownerA');await offlineStore.flush('ownerA');
  assert.equal(broken.calls.list+broken.calls.save,failedCalls,'retry cooldown blocks repeated requests');clock+=60001;await offlineStore.list('ownerA');await offlineStore.flush('ownerA');
  assert.equal(broken.data.get('ownerA').size,2,'retried after the connection returns');
});

test('durable store keeps owners separate and the cloud client uses the authenticated endpoints',async()=>{
  const cloud=fakeCloud();
  const store=createDurableAutoStore({local:createMemoryAutoStore(),cloud});
  await store.list('ownerA');
  await store.put('ownerA',{owner:'ownerA',id:'strava-export-1',fingerprint:'f',fetchedAt:START,analysis:{id:'strava-export-1'},checkpoints:[{kind:'start',latitude:52,longitude:5,geoPlace:'Utrecht'}]});
  await store.flush('ownerA');
  await assert.rejects(store.put('ownerB',{owner:'ownerA',id:'strava-export-1',fingerprint:'f',fetchedAt:START}));
  assert.deepEqual(await store.list('ownerB'),[]);
  assert.equal(cloud.data.get('ownerB')?.size??0,0);
  const saved=cloud.data.get('ownerA').get('strava-export-1');
  assert.equal(JSON.stringify(saved).includes('latitude'),false,'coordinates are never uploaded');
  assert.equal(saved.checkpoints[0].geoPlace,'Utrecht');
  assert.equal(toCloudEnrichment({id:'bad',fingerprint:'f',fetchedAt:START}),null);

  const seen=[];
  const client=createCloudEnrichmentClient({authorizedFetch:async(path,options)=>{seen.push([path,options.method]);return {ok:true,json:async()=>({entries:[],nextCursor:null})};}});
  await client.list('ownerA',null);await client.save('ownerA',{entries:[]});
  assert.deepEqual(seen,[['/api/strava/enrichment','GET'],['/api/strava/enrichment','POST']]);
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.match(html,/createDurableAutoStore\(\{local:createIdbAutoStore\(\)/);
  assert.doesNotMatch(html,/7 dagen geldig|valid for 7 days/);
});


import {createStravaSync} from '../assets/strava-sync.mjs';
import {firestoreQuotaRetryAt} from '../assets/strava-auto-sync.mjs';
test('index quota 500 does not retry and index failure never starts details',async()=>{
 let requests=0;const pause=firestoreQuotaRetryAt(START);
 const client=createStravaSync({getOwner:()=> 'ownerA',clock:()=>START,request:async()=>{requests++;return Response.json({debug:{error:{message:'8 RESOURCE_EXHAUSTED: Quota exceeded.'}}},{status:500});},sleep:async()=>{}});
 const result=await client.run();assert.equal(requests,1);assert.equal(result.pauseReason,'database-quota');assert.equal(result.retryAt,pause);
 const h=harness({index:async()=>result});await h.sync.start();assert.equal(h.sync.state.pauseReason,'database-quota');assert.equal(h.fetched.length,0);
 const b=harness({checkpoints:h.checkpoints,clock:h.clock});await b.sync.start();assert.equal(b.indexCalls,0);assert.equal(b.fetched.length,0);
 const bad=harness({index:async()=>({status:'error'})});await bad.sync.start();assert.equal(bad.fetched.length,0);
});
test('Strava HTTP429 is a separate wait even with generic quota text',async()=>{
 const s=createStravaSync({getOwner:()=> 'ownerB',clock:()=>START,request:async()=>Response.json({error:'Quota exceeded',retryAt:START+900000},{status:429})});
 const result=await s.run();assert.equal(result.status,'waiting');assert.equal(result.pauseReason,undefined);assert.equal(result.retryAt,START+900000);
});
test('same intact local cache and persisted marker skips remote reload, empty cache hydrates',async()=>{
 const cloud=fakeCloud(),local=createMemoryAutoStore(),storage=memoryStorage();
 const a=createDurableAutoStore({local,cloud,storage,now:()=>START});const h=harness({store:a});await h.sync.start();await a.flush('ownerA');
 const before=cloud.calls.list;
 const b=createDurableAutoStore({local,cloud,storage,now:()=>START+1000});assert.equal((await b.list('ownerA')).length,2);assert.equal(cloud.calls.list,before);
 const c=createDurableAutoStore({local:createMemoryAutoStore(),cloud,storage,now:()=>START+1000});assert.equal((await c.list('ownerA')).length,2);assert.ok(cloud.calls.list>before);
});

test('thrown Firebase quota errors from index or detail stop immediately without network retry',async()=>{
 const err=()=>Object.assign(new Error('database unavailable'),{code:8});
 const index=harness({index:async()=>{throw err();}});await index.sync.start();
 assert.equal(index.sync.state.pauseReason,'database-quota');assert.equal(index.indexCalls,1);assert.equal(index.fetched.length,0);assert.equal(index.timers.length,1);
 const details=harness({respond:()=>{throw err();}});await details.sync.start();
 assert.equal(details.sync.state.pauseReason,'database-quota');assert.equal(details.fetched.length,1);assert.equal(details.timers.length,1);
 await details.sync.cycle({reason:'manual'});assert.equal(details.fetched.length,1);assert.equal(details.indexCalls,1);
});


test('temporary pause keeps cached results, performs index only, and never loads archive/cloud or details',async()=>{
 const local=createMemoryAutoStore();const prior=harness({store:local});await prior.sync.start();
 const count={list:0,hydrate:0,index:0,detail:0,geo:0,weather:0,map:0,timer:0};
 const store={local,list:async()=>{count.hydrate++;throw Error('must not hydrate');}};
 const sync=createStravaAutoSync({getOwner:()=> 'ownerA',getStatus:()=>({syncEnabled:true}),store,enrichmentEnabled:false,
   runIndex:async()=>{count.index++;return {status:'done',added:1};},listRides:async()=>{count.list++;return [];},
   fetchDetails:async()=>{count.detail++;},lookupPlaces:async()=>{count.geo++;},lookupWeather:async()=>{count.weather++;},onIndexed:()=>count.map++,
   checkpoints:memoryStorage(),now:()=>START,setTimer:()=>{count.timer++;return 1;},clearTimer:()=>{}});
 await sync.start();assert.equal(sync.state.detailsPaused,true);assert.equal(sync.getResults('ownerA').length,2);
 await sync.refreshCoverage();sync.resume();await settle();assert.deepEqual(count,{list:0,hydrate:0,index:1,detail:0,geo:0,weather:0,map:0,timer:0});
 await sync.cycle({reason:'manual'});assert.equal(count.index,2);assert.equal(count.hydrate,0);assert.equal(count.detail,0);
});
