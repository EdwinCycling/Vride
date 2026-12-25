import test from 'node:test';
import assert from 'node:assert/strict';
import {stravaActivityCheckpoints,matchedStravaCheckpoints,stravaOwnerLocation} from '../assets/history-strava-geo-policy.mjs';
import {loadFixedReverseGeo} from '../assets/history-reverse-geo.mjs';
import {readFile} from 'node:fs/promises';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT} from '../netlify/functions/strava/sync.mjs';

const ride={id:'strava-export-1234',source:'strava-export',stravaActivityId:'1234',rideType:'outdoor',
 startedAt:'2025-01-01T10:00:00Z',distanceMeters:10000};
const remote={...ride,source:'strava-api'};
const raw={start_latlng:[48.8566,2.3522],end_latlng:[52.37,4.89]};
test('only actual valid start and finish points are returned and matched to the selected ride',()=>{
 const locations=stravaActivityCheckpoints(raw);
 assert.deepEqual(locations.map(p=>p.kind),['start','end']);
 assert.deepEqual(matchedStravaCheckpoints(ride,{activity:remote,locations}),locations);
 assert.deepEqual(stravaActivityCheckpoints({start_latlng:[0,0],end_latlng:[91,2]}),[]);
 assert.throws(()=>matchedStravaCheckpoints(ride,{activity:{...remote,id:'strava-export-9'},locations}),/match/);
 assert.throws(()=>matchedStravaCheckpoints(ride,{activity:{...remote,distanceMeters:20000},locations}),/differs/);
 assert.throws(()=>stravaOwnerLocation(locations[0],{localLocationUse:true}),/consent/);
 assert.throws(()=>stravaOwnerLocation({...locations[0],sourceKind:'user-original-file'},{stravaOwnerPlaceUse:true}),/consent/);
});

test('midpoint uses a nearby time-aligned location and rejects gaps or malformed streams',()=>{
 const activity={...raw,start_date:ride.startedAt,elapsed_time:600};
 const streams={time:{data:[0,280,300,320,600]},latlng:{data:[[48,2],[50,3],[51,4],[52,5],[52,4]]}};
 const points=stravaActivityCheckpoints(activity,streams);
 assert.deepEqual(points.map(p=>p.kind),['start','midpoint','end']);
 assert.equal(points[1].latitude,51);assert.equal(points[1].at,Date.parse(ride.startedAt)+300000);
 assert.equal(points[2].at,Date.parse(ride.startedAt)+600000);
 assert.equal(matchedStravaCheckpoints(ride,{activity:remote,locations:points}).length,3);
 assert.equal(stravaActivityCheckpoints(activity,{time:{data:[0,1,600]},latlng:{data:[[48,2],[50,3],[52,4]]}}).length,2);
 assert.equal(stravaActivityCheckpoints(activity,{...streams,time:{data:[0,300,280,320,600]}}).length,2);
 assert.equal(stravaActivityCheckpoints(activity,{...streams,latlng:{data:[]}}).length,2);
});

test('temporary Strava places use the public index without weakening original GPS or weather policy',async()=>{
 const index=await loadFixedReverseGeo({readPublicAsset:async url=>new Response(await readFile(url))});
 const points=stravaActivityCheckpoints(raw),approval={stravaOwnerPlaceUse:true};
 assert.equal(index.lookupStravaOwner(points[0],approval).countryCode,'FR');
 assert.equal(index.lookupStravaOwner(points[1],approval).place.source,'BAG');
 assert.throws(()=>index.lookup(points[0],{localLocationUse:true}),/provenance/);
 assert.throws(()=>index.lookupStravaOwner(points[0],{localLocationUse:true}),/consent/);
});

test('places endpoint checks authenticated owner and consent and never returns raw polyline',async()=>{
 let athlete='42',consent=true,calls=0;
 const handler=createStravaHandler({verifyIdToken:async token=>{if(token!=='owner')throw Error();return {uid:'owner'};},
  config:{clientId:'test',clientSecret:'test',callbackUrl:'https://example.test/callback',appOrigin:'https://example.test'},
  now:()=>Date.UTC(2026,0,1),store:{getConnection:async()=>({athlete:{id:'42'},scope:'activity:read_all',
   syncConsentVersion:consent?SYNC_CONSENT:null,detailConsentVersion:'strava-own-selected-details-v1',detailConsentAt:1,accessToken:'test',expiresAt:2000000000})},
  fetchImpl:async()=>{calls++;return Response.json({id:'1234',athlete:{id:athlete},sport_type:'Ride',
   start_date:ride.startedAt,distance:10000,moving_time:600,elapsed_time:600,...raw,map:{summary_polyline:'private'}});}});
 const request=token=>new Request('https://example.test/api/strava/activities/1234?places=1',{headers:{authorization:'Bearer '+token}});
 assert.equal((await handler(request('other'))).status,401);
 consent=false;assert.equal((await handler(request('owner'))).status,403);assert.equal(calls,0);
 consent=true;athlete='43';assert.equal((await handler(request('owner'))).status,404);
 athlete='42';const response=await handler(request('owner')),body=await response.json();
 assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(body.locations.length,2);
 assert.doesNotMatch(JSON.stringify(body),/polyline|start_latlng|end_latlng/);
});
