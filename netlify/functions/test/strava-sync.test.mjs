import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaHandler} from '../strava/core.mjs';
import {createSyncPageHandler,parseStravaJson,planApiRide,SYNC_CONSENT} from '../strava/sync.mjs';
import {createStravaSync} from '../../../assets/strava-sync.mjs';
import {buildSummaryIndex} from '../../../assets/analytics-summary.mjs';

const now=()=>Date.UTC(2026,11,24,12);
const ride=(id='123',type='Ride')=>({id,athlete:{id:'42'},sport_type:type,start_date:'2020-05-01T10:00:00Z',
  distance:25000,moving_time:3600,elapsed_time:3700,total_elevation_gain:120,name:'Test ride',has_heartrate:false,
  start_latlng:[1,2],map:{summary_polyline:'private'}});
function store(){
  const headers=new Map(),progress={page:1,before:Math.floor(now()/1000),retryAt:0,consentAt:10};
  return {headers,progress,
    async getConnection(){return {athlete:{id:'42'},syncConsentVersion:SYNC_CONSENT,syncConsentAt:10,scope:'activity:read_all',expiresAt:9999999999,accessToken:'test'};},
    async getSyncProgress(){return {...progress};},async getAllUploadedActivityIds(){return [];},
    async saveSyncHeaders(uid,entries){let added=0;const years=[];for(const [id,h] of entries){if(headers.has(uid+id))continue;headers.set(uid+id,h);added++;years.push(h.calendarYear);}return {added,years,review:0};},
    async advanceSync(uid,p,done,firstYear){progress.page=done?1:p.page+1;progress.firstYear=firstYear;},
    async deferSync(uid,p,retryAt){progress.retryAt=retryAt;}
  };
}
const call=(path,method='GET',origin,token)=>new Request('https://ride.example'+path,{method,headers:{...(origin?{Origin:origin}:{}),...(token?{Authorization:'Bearer '+token}:{})}});
const config={clientId:'test',clientSecret:'test',callbackUrl:'https://ride.example/api/strava/callback',appOrigin:'https://ride.example'};
test('protected activity endpoint and origin checks',async()=>{
  const handler=createStravaHandler({verifyIdToken:async()=>{throw Error();},store:store(),config,now});
  assert.equal((await handler(call('/api/strava/activities'))).status,401);
  for(const path of ['/api/auth/logout','/api/strava/deauthorize']){
    assert.equal((await handler(call(path,'POST'))).status,403);
    assert.equal((await handler(call(path,'POST','https://other.example'))).status,403);
  }
});
test('only owner cycling summaries are saved, IDs stay exact and GPS is stripped',()=>{
  const parsed=parseStravaJson('{"id":1234567890123456789,"athlete":{"id":42}}');
  assert.equal(parsed.id,'1234567890123456789');
  assert.equal(planApiRide(ride('123','Run'),'42'),null);
  assert.equal(planApiRide(ride(),'43'),null);
  const p=planApiRide({...ride(),id:parsed.id},'42'),summary=JSON.parse(p.header.summaryJson);
  assert.equal(summary.stravaActivityId,parsed.id);assert.equal(summary.summaryMetrics.averageHeartRate,null);
  assert.equal(summary.source,'strava-api');assert(!p.header.summaryJson.includes('private'));assert(!p.header.summaryJson.includes('latlng'));
  assert.equal(buildSummaryIndex([summary]).rows[0].source,'strava-api');
  assert.equal(planApiRide({...ride(),id:9007199254740992},'42'),null);
  assert.equal(planApiRide(ride('124','VirtualRide'),'42').header.rideType,'indoor');
});
test('repeating a page adds no duplicate records',async()=>{
  const s=store(),handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async()=>Response.json([ride(),ride('124','Run')])});
  assert.equal((await (await handler('owner',{})).json()).added,1);
  assert.equal((await (await handler('owner',{})).json()).added,0);
  assert.equal(s.headers.size,1);
});
test('429 preserves checkpoint and defers without polling',async()=>{
  const s=store();s.progress.page=7;let calls=0;
  const handler=createSyncPageHandler({store:s,now,tokenFor:async()=> 'test',fetchImpl:async()=>{calls++;return new Response('',{status:429,headers:{'X-ReadRateLimit-Limit':'100,1000','X-ReadRateLimit-Usage':'2,1000'}});}});
  const response=await handler('owner',{});assert.equal(response.status,429);assert.equal(s.progress.page,7);
  assert(s.progress.retryAt>now());assert.equal((await handler('owner',{})).status,429);assert.equal(calls,1);
});
test('client stops on rate limit and reports partial progress',async()=>{
  let calls=0;const notices=[];
  const sync=createStravaSync({getOwner:()=> 'owner',request:async()=>++calls===1?Response.json({added:2,review:0,years:[2020],done:false}):Response.json({retryAt:123},{status:429}),notify:n=>notices.push(n)});
  await sync.run();assert.equal(calls,2);assert.equal(notices[0].status,'waiting');assert.equal(notices[0].added,2);
  await sync.run();assert.equal(calls,2);
});
