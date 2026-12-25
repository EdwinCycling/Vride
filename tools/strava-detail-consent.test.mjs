import test from 'node:test';
import assert from 'node:assert/strict';
import {createStravaDetailConsent,STRAVA_DETAIL_CONSENT} from '../assets/strava-detail-consent.mjs';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT} from '../netlify/functions/strava/sync.mjs';

test('selected detail permission is explicit, revocable and checked before Strava access',async()=>{
 let connection={athlete:{id:'42'},scope:'activity:read_all',syncConsentVersion:SYNC_CONSENT,syncConsentAt:1,accessToken:'fixture',expiresAt:2000000000};
 let calls=0,owner='owner',answers=[];
 const handler=createStravaHandler({verifyIdToken:async()=>({uid:'owner'}),
  config:{clientId:'test',clientSecret:'test',callbackUrl:'https://example.test/callback',appOrigin:'https://example.test'},
  now:()=>Date.UTC(2026,0,1),store:{getConnection:async()=>connection,
   setDetailConsent:async(_uid,enabled,version,at)=>{connection={...connection,detailConsentVersion:enabled?version:null,detailConsentAt:enabled?at:null};return true;}},
  fetchImpl:async()=>{calls++;return Response.json({});}});
 const request=async(path,options={})=>handler(new Request('https://example.test'+path,{...options,
  headers:{...options.headers,authorization:'Bearer fixture',origin:'https://example.test'}}));
 const client=createStravaDetailConsent({getOwner:()=>owner,request,ask:async enabled=>{answers.push(enabled);return !enabled;}});
 assert.equal((await request('/api/strava/activities/123?places=1&enrichment=1')).status,403);
 assert.equal(calls,0);
 assert.equal(await client.ensure('owner'),true);assert.deepEqual(answers,[false]);
 assert.equal(await client.ensure('owner'),true);assert.deepEqual(answers,[false]);
 assert.equal((await request('/api/strava/detail-consent',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({consentVersion:'wrong',enabled:true})})).status,400);
 assert.equal(await client.manage('owner'),false);assert.deepEqual(answers,[false,true]);
 assert.equal((await request('/api/strava/activities/123?places=1')).status,403);assert.equal(calls,0);
 owner='other';await assert.rejects(client.ensure('owner'),/account/);
 assert.equal(STRAVA_DETAIL_CONSENT,'strava-own-selected-details-v1');client.reset();
});

test('declining or cancelling never enables access',async()=>{
 let posted=0;
 const client=createStravaDetailConsent({getOwner:()=> 'owner',ask:async()=>null,request:async(_path,options)=>{
  if(options?.method==='POST')posted++;return Response.json({enabled:false,canEnable:true});}});
 await assert.rejects(client.ensure('owner'),/declined/);assert.equal(posted,0);
 const abort=new AbortController();abort.abort();await assert.rejects(client.ensure('owner',abort.signal),/account/);
});

test('local static server reports the missing Netlify functions accurately',async()=>{
 const client=createStravaDetailConsent({getOwner:()=> 'owner',request:async()=>Response.json(
  {code:'LOCAL_NETLIFY_REQUIRED'},{status:503})});
 await assert.rejects(client.ensure('owner'),/Netlify functions required/);
});

test('background permission checks are read-only and scoped to the current owner',async()=>{
 let owner='one',enabled=false,requests=0;
 const client=createStravaDetailConsent({getOwner:()=>owner,ask:async()=>{throw Error('Unexpected consent dialog');},request:async(_path,options)=>{
  assert.notEqual(options?.method,'POST');requests++;return Response.json({enabled,canEnable:true});}});
 assert.equal(await client.isEnabled('one'),false);enabled=true;assert.equal(await client.isEnabled('one'),true);
 assert.equal(await client.isEnabled('other'),false);const abort=new AbortController();abort.abort();
 assert.equal(await client.isEnabled('one',abort.signal),false);assert.equal(requests,2);
 owner='two';assert.equal(await client.isEnabled('one'),false);client.reset();
});
