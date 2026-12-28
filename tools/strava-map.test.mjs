import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT} from '../netlify/functions/strava/sync.mjs';
import {MAP_CONSENT,MAP_PAGE_SIZE,validMapConsent,parseMapWindow,mapActivity,fetchMapPage} from '../netlify/functions/strava/map.mjs';
import {decodeStravaPolyline,buildStravaMapLayers,aggregateStravaHeat} from '../assets/strava-map-geometry.mjs';
import {createStravaMapFeed,createStravaMapUpdater} from '../assets/strava-map-feed.mjs';

const NOW=Date.UTC(2026,11,24,12), LINE='_p~iF~ps|U_ulLnnqC';
const connection=()=>({athlete:{id:'42'},scope:'activity:read_all',syncConsentVersion:SYNC_CONSENT,
  syncConsentAt:10,mapConsentVersion:MAP_CONSENT,mapConsentAt:11,accessToken:'test-only',expiresAt:NOW/1000+3600});
const row=(id='1',overrides={})=>({id,athlete:{id:'42'},sport_type:'Ride',trainer:false,
  start_date:'2025-01-02T10:00:00Z',name:'Test',map:{summary_polyline:LINE},...overrides});
const response=(body,status=200,headers={})=>Response.json(body,{status,headers});
const archive=(id='1',extra={})=>({id:'strava-export-'+id,rideType:'outdoor',source:'strava-api',...extra});
const mapRow=(id='1',polyline=LINE)=>({id:'strava-export-'+id,startedAt:'2025-01-02T10:00:00.000Z',name:'Test '+id,polyline});

test('Strava route map accepts only own outdoor cycling summaries',()=>{
  assert.equal(mapActivity(row(),'42').polyline,LINE);
  for(const r of [row('2',{athlete:{id:'43'}}),row('2',{trainer:true}),row('2',{sport_type:'VirtualRide'}),
    row('2',{sport_type:'Run'}),row('2',{start_date:'invalid'}),row('0')])assert.equal(mapActivity(r,'42'),null);
  assert.equal(mapActivity(row('2',{map:{summary_polyline:null}}),'42').polyline,null);
  assert.equal(mapActivity(row('2',{map:{summary_polyline:'x'.repeat(24001)}}),'42').polyline,null);
  assert.equal(validMapConsent(connection(),SYNC_CONSENT),true);
  // The single Strava sync toggle covers the own-route map; no separate map opt-in.
  assert.equal(validMapConsent({...connection(),mapConsentAt:0,mapConsentVersion:null},SYNC_CONSENT),true);
  assert.equal(validMapConsent({...connection(),syncConsentVersion:null},SYNC_CONSENT),false);
  assert.equal(validMapConsent({...connection(),scope:'activity:read'},SYNC_CONSENT),false);
});

test('map pages validate windows and honor Strava rate limits',async()=>{
  const q=new URLSearchParams({page:'1',before:String(NOW/1000)});
  assert.deepEqual(parseMapWindow(q,NOW),{page:1,before:NOW/1000,after:null});
  for(const bad of [{page:'0',before:String(NOW/1000)},{before:String(NOW/1000+1)},
    {before:'123',after:'123'},{before:'123',after:'-1'}])assert.equal(parseMapWindow(new URLSearchParams(bad),NOW),null);
  let url;
  const result=await fetchMapPage({params:q,now:NOW,connection:connection(),token:'test-only',
    fetchImpl:async u=>{url=u;return response([row(),row('2',{athlete:{id:'43'}}),row('3',{trainer:true})],200,
      {'x-readratelimit-limit':'100,1000','x-readratelimit-usage':'98,100'});}});
  const data=await result.json();assert.equal(url.searchParams.get('per_page'),String(MAP_PAGE_SIZE));
  assert.equal(data.rides.length,1);assert.equal(data.hasMore,false);assert.ok(data.retryAt>NOW);
  const limited=await fetchMapPage({params:q,now:NOW,connection:connection(),token:'test-only',
    fetchImpl:async()=>response({},429,{'x-readratelimit-limit':'100,1000','x-readratelimit-usage':'98,1000'})});
  assert.equal(limited.status,429);assert.equal((await limited.json()).retryAt,Date.UTC(2026,11,25));
});

test('protected map endpoints require Strava sync and recheck access after fetching',async()=>{
  let conn=connection(),calls=0,changeDuringFetch=false;
  const store={getConnection:async()=>conn&&structuredClone(conn),
    setMapConsent:async(_uid,on,version,at)=>{if(!conn)return false;
      conn=on?{...conn,mapConsentVersion:version,mapConsentAt:at}:{...conn,mapConsentAt:0};return true;}};
  const handler=createStravaHandler({verifyIdToken:async token=>{if(token!=='owner')throw Error();return {uid:'ownerA'};},
    store,now:()=>NOW,config:{clientId:'test',clientSecret:'test',callbackUrl:'https://ride.example/api/strava/callback',appOrigin:'https://ride.example'},
    fetchImpl:async()=>{calls++;if(changeDuringFetch)conn.scope='read';return response([row()]);}});
  const req=(path,method='GET',origin='https://ride.example',body)=>new Request('https://ride.example/api/strava/'+path,
    {method,headers:{Authorization:'Bearer owner',Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const page='map-page?before='+NOW/1000;
  assert.equal((await handler(req(page))).status,200);assert.equal(calls,1);
  changeDuringFetch=true;assert.equal((await handler(req(page))).status,403);
  assert.equal((await handler(req(page))).status,403);assert.equal(calls,2);
  changeDuringFetch=false;conn.scope='activity:read_all';
  assert.equal((await handler(req('enable-map','POST','https://other.example',{consentVersion:MAP_CONSENT}))).status,403);
  assert.equal((await handler(req('enable-map','POST','https://ride.example',{consentVersion:'wrong'}))).status,400);
  assert.equal((await handler(req('enable-map','POST','https://ride.example',{consentVersion:MAP_CONSENT}))).status,200);
  assert.equal(validMapConsent(conn,SYNC_CONSENT),true);
  assert.equal((await handler(req('disable-map','POST','https://ride.example',{consentVersion:MAP_CONSENT}))).status,200);
  // Map access follows Strava sync itself; only disabling sync or revoking scope stops it.
  assert.equal(validMapConsent(conn,SYNC_CONSENT),true);
  assert.equal(validMapConsent({...conn,syncConsentVersion:null},SYNC_CONSENT),false);
});

test('new Strava authorization carries explicit map consent through OAuth',async()=>{
  let state,stored;
  const store={getConnection:async()=>null,createState:async(_id,v)=>{state=v;},
    consumeState:async()=>({code:'test',syncOptIn:true,mapOptIn:true}),saveConnection:async(_uid,v)=>{stored=v;}};
  const handler=createStravaHandler({verifyIdToken:async()=>({uid:'ownerA'}),store,now:()=>NOW,
    config:{clientId:'test',clientSecret:'test',callbackUrl:'https://ride.example/api/strava/callback',appOrigin:'https://ride.example'},
    fetchImpl:async()=>response({access_token:'test-only',refresh_token:'test-only',expires_at:NOW/1000+3600,
      athlete:{id:'42'},scope:'read,activity:write,activity:read_all'})});
  const post=(path,body)=>new Request('https://ride.example/api/strava/'+path,{method:'POST',
    headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await handler(post('start-sync',{consentVersion:SYNC_CONSENT,mapConsentVersion:'wrong'}))).status,400);
  const start=await handler(post('start-sync',{consentVersion:SYNC_CONSENT,mapConsentVersion:MAP_CONSENT}));
  assert.equal(start.status,200);
  const scope=new URL((await start.json()).url).searchParams.get('scope').split(',');
  assert.ok(scope.includes('activity:read_all'));assert.ok(!scope.includes('activity:write'));
  assert.equal(state.mapOptIn,true);
  assert.equal((await handler(post('complete',{state:'a'.repeat(64)}))).status,200);
  assert.equal(stored.mapConsentVersion,MAP_CONSENT);assert.equal(stored.mapConsentAt,NOW);
});

test('polyline decoding and layers use supplied vertices and count each ride once',()=>{
  assert.deepEqual(decodeStravaPolyline(LINE),[[38.5,-120.2],[40.7,-120.95]]);
  for(const line of [null,'','_','~~~~~~~','??_'])assert.deepEqual(decodeStravaPolyline(line),[]);
  const layers=buildStravaMapLayers([mapRow('1'),mapRow('2')],{selectedId:'strava-export-2'});
  assert.equal(layers.usable,2);assert.equal(layers.routes.length,2);
  assert.equal(layers.routes[1].active,true);assert.ok(layers.cells.every(c=>c.count===2));
  assert.equal(layers.newCells.length,0);assert.ok(layers.heatCells.every(c=>c.count===2));
  const first=buildStravaMapLayers([mapRow('1')],{selectedId:'strava-export-1'});
  assert.equal(first.newCells.length,2);
});

test('large heat selections use coarser cells without counting a ride twice',()=>{
  const width=131072,cell=(x,y)=>y*width+x;
  const heat=aggregateStravaHeat([new Set([cell(10,10),cell(11,10),cell(12,10)]),
    new Set([cell(10,10),cell(12,10)])],2);
  assert.equal(heat.width,width/2);
  assert.deepEqual([...heat.counts.values()].sort(),[2,2]);
});

function waitFor(feed,phase){
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Timed out waiting for '+phase)),2000);let off=()=>{};
    off=feed.subscribe(s=>{if(s.phase===phase){clearTimeout(timeout);queueMicrotask(()=>off());resolve(s);}});
  });
}
test('background feed starts only with consent and filters to archived outdoor Strava rides',async()=>{
  let owner='A',calls=0;
  const feed=createStravaMapFeed({getOwner:()=>owner,now:()=>NOW,sleep:async()=>{},
    getArchiveRows:async()=>[archive('1'),archive('2',{rideType:'indoor'}),archive('3',{source:'vride'}),archive('4',{source:'strava-export'})],
    request:async()=>{calls++;return response({rides:[mapRow('1'),mapRow('2'),mapRow('3'),mapRow('4'),mapRow('5'),mapRow('6','bad')],hasMore:false});}});
  feed.configure({configured:true,syncEnabled:true,mapEnabled:false});assert.equal(calls,0);
  const ready=waitFor(feed,'ready');feed.configure({configured:true,syncEnabled:true,mapEnabled:true});
  const result=await ready;assert.equal(calls,1);assert.deepEqual(result.rides.map(r=>r.id).sort(),['strava-export-1','strava-export-4']);
  owner='B';feed.reset();assert.equal(feed.snapshot().loaded,0);
});

test('rate-limited feed resumes its checkpoint and clears data after access is withdrawn',async()=>{
  let now=NOW,timer=null,calls=0;
  const feed=createStravaMapFeed({getOwner:()=> 'A',now:()=>now,sleep:async()=>{},setTimer:fn=>{timer=fn;return 1;},clearTimer:()=>{},
    getArchiveRows:async()=>[archive('1'),archive('2')],
    request:async path=>{calls++;const page=new URL(path,'https://ride.example').searchParams.get('page');
      if(calls===1)return response({rides:[mapRow('1')],hasMore:true});
      if(calls===2){assert.equal(page,'2');return response({retryAt:now+900000},429);}
      if(calls===3){assert.equal(page,'2');return response({rides:[mapRow('2')],hasMore:false});}
      return response({error:'revoked'},403);
    }});
  const waiting=waitFor(feed,'waiting');feed.configure({configured:true,syncEnabled:true,mapEnabled:true});await waiting;
  now+=900000;const ready=waitFor(feed,'ready');timer();await ready;assert.equal(feed.snapshot().loaded,2);
  const access=waitFor(feed,'access');void feed.refresh();await access;assert.equal(feed.snapshot().loaded,0);
});

test('account changes discard late responses',async()=>{
  let owner='A',release;
  const feed=createStravaMapFeed({getOwner:()=>owner,now:()=>NOW,getArchiveRows:async()=>[archive('1')],
    request:()=>new Promise(r=>{release=r;})});
  feed.configure({configured:true,syncEnabled:true,mapEnabled:true});
  while(!release)await new Promise(r=>setTimeout(r,0));
  owner='B';feed.reset();release(response({rides:[mapRow('1')],hasMore:false}));
  await new Promise(r=>setTimeout(r,0));assert.equal(feed.snapshot().loaded,0);
});

test('non-JSON gateway rate limits pause and keep the page checkpoint',async()=>{
  let now=NOW,timer,calls=0;
  const feed=createStravaMapFeed({getOwner:()=> 'A',now:()=>now,sleep:async()=>{},
    setTimer:fn=>{timer=fn;return 1;},clearTimer:()=>{},getArchiveRows:async()=>[archive('1')],
    request:async()=>++calls===1?new Response('Too many requests',{status:429,headers:{'Retry-After':'60'}}):
      response({rides:[mapRow('1')],hasMore:false})});
  const waiting=waitFor(feed,'waiting');feed.configure({configured:true,syncEnabled:true,mapEnabled:true});
  assert.equal((await waiting).retryAt,now+60000);
  now+=60000;const ready=waitFor(feed,'ready');timer();await ready;assert.equal(calls,2);
});

test('periodic updates require consent, respect offline and waiting states, and stop on revocation',async()=>{
  let now=NOW,owner='A',online=true,listener=()=>{},timer=null,syncs=0,refreshes=0;
  const state={enabled:false,phase:'ready'};
  const feed={snapshot:()=>state,subscribe:fn=>{listener=fn;fn();return()=>{listener=()=>{};};},
    refresh:async()=>{refreshes++;}};
  const updater=createStravaMapUpdater({feed,getOwner:()=>owner,isOnline:()=>online,now:()=>now,interval:1000,
    setTimer:fn=>{timer=fn;return fn;},clearTimer:()=>{timer=null;},syncArchive:async()=>{syncs++;}});
  assert.equal(timer,null);state.enabled=true;listener();assert.ok(timer);
  await updater.resume();assert.equal(syncs,0);
  now+=1000;await updater.resume();assert.equal(syncs,1);assert.equal(refreshes,1);
  online=false;now+=1000;await updater.resume();assert.equal(syncs,1);
  online=true;state.phase='waiting';now+=1000;await updater.resume();assert.equal(syncs,1);
  state.enabled=false;listener();assert.equal(timer,null);now+=1000;await updater.resume();assert.equal(syncs,1);
  updater.destroy();
});


test('quota protection map consent does not auto hydrate or poll; explicit refresh still works',async()=>{
 let reads=0,requests=0;const feed=createStravaMapFeed({getOwner:()=> 'A',now:()=>NOW,autoRefresh:false,getArchiveRows:async()=>{reads++;return [];},request:async()=>{requests++;return Response.json({rides:[],hasMore:false});}});
 feed.configure({configured:true,mapEnabled:true,syncEnabled:true});await new Promise(r=>setTimeout(r,5));feed.resume();assert.equal(reads,0);assert.equal(requests,0);
 await feed.refresh();assert.equal(reads,1);assert.equal(requests,1);assert.equal(feed.snapshot().phase,'ready');
});
