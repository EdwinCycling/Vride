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

test('missing sensors stay null, 404 rides are not retried before the cache window, long and duplicate IDs are exact',async()=>{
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
  h.clock.t+=DETAIL_CACHE_TTL_MS+1;await h.sync.cycle();assert.equal(h.fetched.length,6,'expired cache (7 days) is refreshed');
});

test('periodic 15-minute sync runs without any map consent or map state',async()=>{
  const h=harness();await h.sync.start();
  assert.equal(h.timers.length,1);assert.equal(h.timers[0].ms,AUTO_SYNC_INTERVAL_MS);
  await h.fire();assert.equal(h.indexCalls,2);assert.equal(h.sync.state.phase,'done');
  assert.equal(h.timers.length,1,'next interval re-armed');
  // ride.html wires the processor directly; the map-bound updater is no longer used for sync.
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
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

test('index rate limit pauses the whole cycle; disable clears the owner cache',async()=>{
  const h=harness({index:async()=>({status:'waiting',retryAt:START+900000})});await h.sync.start();
  assert.equal(h.sync.state.phase,'waiting');assert.equal(h.sync.state.stage,'indexing');assert.deepEqual(h.fetched,[]);
  const ok=harness();await ok.sync.start();assert.equal((await ok.store.list('ownerA')).length,2);
  await ok.sync.disable();assert.equal((await ok.store.list('ownerA')).length,0);assert.equal(ok.sync.state.phase,'disabled');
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
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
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
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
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
