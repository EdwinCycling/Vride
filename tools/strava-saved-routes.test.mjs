import test from 'node:test';
import assert from 'node:assert/strict';
import {canReadSavedRoutes,fetchSavedRoutes,sanitizeSavedRoute,SAVED_ROUTES_CONSENT} from '../netlify/functions/strava/saved-routes.mjs';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT} from '../netlify/functions/strava/sync.mjs';
import {createSavedRoutesClient,stravaRouteId} from '../assets/strava-saved-routes-client.mjs';
import {routeHeatCells} from '../assets/strava-map-geometry.mjs';
import {heatColor} from '../assets/strava-heat-canvas.mjs';

const line='_p~iF~ps|U_ulLnnqC';
const connection=()=>({athlete:{id:'42'},scope:'read,read_all,activity:read_all,activity:write',
  syncConsentVersion:SYNC_CONSENT,syncConsentAt:10,detailConsentAt:12,accessToken:'test-only',expiresAt:2000000000});
const route=(id='7',extra={})=>({id,athlete:{id:'42'},type:1,name:'Test',distance:42000,elevation_gain:210,
  map:{summary_polyline:line},...extra});
const response=(body,status=200)=>Response.json(body,{status});

test('only authorized cycling routes are returned, with IDs preserved',async()=>{
  assert.equal(canReadSavedRoutes({...connection(),scope:'read,activity:read_all'}),false);
  assert.equal(sanitizeSavedRoute(route('8',{athlete:{id:'99'}}),'42'),null);
  assert.equal(sanitizeSavedRoute(route('8',{athlete:{id:'99'},starred:true}),'42',{allowStarred:true}).id,'8');
  assert.equal(sanitizeSavedRoute(route('8',{type:2}),'42'),null);
  let url,headers;
  const res=await fetchSavedRoutes({connection:connection(),token:'test-only',page:2,fetchImpl:async(u,o)=>{
    url=u;headers=o.headers;return response([route(),route('8',{athlete:{id:'99'}})]);}});
  assert.equal(url.pathname,'/api/v3/athletes/42/routes');assert.equal(url.searchParams.get('page'),'2');
  assert.equal(headers.Authorization,'Bearer test-only');assert.deepEqual((await res.json()).routes.map(r=>r.id),['7']);
  const big=await fetchSavedRoutes({connection:connection(),token:'test-only',fetchImpl:async()=>new Response(
    '{"id":9007199254740993,"athlete":{"id":42},"type":1,"name":"Big"}') ,id:'9007199254740993'});
  assert.equal((await big.json()).route.id,'9007199254740993');
});

test('private-route authorization is explicit and preserves the existing connection',async()=>{
  let conn={...connection(),scope:'read,activity:read_all,activity:write'},state;
  const store={getConnection:async()=>conn,createState:async(_id,v)=>{state=v;},
    consumeState:async()=>({code:'test',scope:'read,read_all,activity:read_all,activity:write',...state}),
    saveConnection:async(_uid,v)=>{conn=v;}};
  const handler=createStravaHandler({verifyIdToken:async()=>({uid:'owner'}),store,now:()=>1700000000000,
    config:{clientId:'test',clientSecret:'test',callbackUrl:'https://example.test/callback',appOrigin:'https://example.test'},
    fetchImpl:async()=>response({access_token:'test-new',refresh_token:'test-refresh',expires_at:2000000000,
      athlete:{id:'42'},scope:'read,read_all,activity:read_all,activity:write'})});
  const req=(path,body,origin='https://example.test')=>new Request('https://example.test/api/strava/'+path,{method:'POST',
    headers:{Authorization:'Bearer test',Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await handler(req('start-routes',{consentVersion:SAVED_ROUTES_CONSENT},'https://other.test'))).status,403);
  const start=await handler(req('start-routes',{consentVersion:SAVED_ROUTES_CONSENT}));
  const scopes=new URL((await start.json()).url).searchParams.get('scope').split(',');
  assert.ok(scopes.includes('read_all')&&scopes.includes('activity:read_all')&&scopes.includes('activity:write'));
  assert.equal(state.routesOptIn,true);
  const complete=await handler(req('complete',{state:'a'.repeat(64)}));assert.equal(complete.status,200);
  assert.equal(conn.syncConsentVersion,SYNC_CONSENT);assert.equal(conn.detailConsentAt,12);
  assert.equal(conn.accessToken,'test-new');
});

test('client loads only on demand and discards results after an account change',async()=>{
  let owner='A',calls=0,release;
  const client=createSavedRoutesClient({ownerId:'A',getOwner:()=>owner,request:async()=>{calls++;return new Promise(r=>{release=r;});}});
  assert.equal(calls,0);const task=client.ensure();assert.equal(calls,1);owner='B';
  release(response({routes:[{id:'7',name:'Test'}],hasMore:false}));await task;
  assert.deepEqual(client.snapshot().routes,[]);client.destroy();
  assert.equal(stravaRouteId('https://www.strava.com/routes/123?x=1'),'123');
  assert.equal(stravaRouteId('https://www.strava.com.evil/routes/123'),null);
});

test('heat fills the supplied segments and leaves long privacy gaps disconnected',()=>{
  const close=routeHeatCells([[52,5],[52.01,5]]),gap=routeHeatCells([[52,5],[53,5]]);
  assert.ok(close.h.size>2);assert.equal(gap.h.size,2);
  assert.notDeepEqual(heatColor(1,10),heatColor(10,10));assert.notDeepEqual(heatColor(1,1),heatColor(1,10));
});
