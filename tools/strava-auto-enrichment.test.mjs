import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {beaufortFromKmh,windChillC,orangeStatsWeatherFormulas,stravaCheckpointColumns} from '../assets/strava-enrichment-columns.mjs';
import {createSelectedStravaDetails} from '../assets/strava-selected-details.mjs';
import {loadFixedPublicWeatherForTimes} from '../assets/history-weather-public-archive.mjs';
import {selectStravaStationWeather} from '../assets/history-station-weather.mjs';
import {selectedStravaMetadata} from '../netlify/functions/strava/selected-metadata.mjs';
import {createStravaHandler} from '../netlify/functions/strava/core.mjs';
import {SYNC_CONSENT} from '../netlify/functions/strava/sync.mjs';

test('raw columns preserve units, missing data and valid formula ranges',()=>{
 assert.equal(beaufortFromKmh(0),0);assert.equal(beaufortFromKmh(5.9),1);
 assert.equal(beaufortFromKmh(6),2);assert.equal(beaufortFromKmh(118),12);
 assert.equal(beaufortFromKmh(null),null);assert.equal(beaufortFromKmh(-1),null);
 assert.equal(windChillC(0,20),-5.2);
 assert.equal(windChillC(11,20),null);assert.equal(windChillC(0,4.8),null);
 assert.deepEqual(orangeStatsWeatherFormulas(11,80),{orangeWindBft:9,orangeWindChillC:11});
 assert.equal(orangeStatsWeatherFormulas(0,1).orangeWindBft,0);
 assert.equal(orangeStatsWeatherFormulas(null,20).orangeWindBft,4);
 assert.equal(orangeStatsWeatherFormulas(0,null).orangeWindChillC,null);
 const c=stravaCheckpointColumns({countryCode:'NL',place:{name:'Dorp',municipality:'Gemeente',region:'Zuid-Holland',source:'BAG'}},
  {station:{id:'344',name:'Rotterdam',distanceKm:4},observation:{observedAt:'2019-01-01T08:00:00Z',
   temperatureC:0,windSpeedMps:5,windFromDeg:270,precipitation:{trace:true,periodMinutes:60}}},{latitude:52.1,longitude:4.2});
 assert.equal(c.geoCity,'Gemeente');assert.equal(c.geoCountry,'NL');assert.equal(c.windSpeedKmh,18);
 assert.equal(c.windBft,3);assert.equal(c.precipitationMm,null);assert.equal(c.precipitationTrace,true);
 assert.equal(c.pressureHpa,null);assert.equal(c.geoCounty,null);
 assert.equal(c.latitude,52.1);assert.equal(c.longitude,4.2);assert.equal(c.weatherHourUtc,8);
 assert.equal(stravaCheckpointColumns(null,null).temperatureC,null);
});

test('additional selected fields are bounded, nullable and never include coordinates',()=>{
 const data=selectedStravaMetadata({gear_id:'b123',gear:{name:' Fiets '},device_name:'Sensor',
  average_temp:-4,elev_low:-10,start_latlng:[52,4]});
 assert.deepEqual(data,{gearId:'b123',gearName:'Fiets',deviceName:'Sensor',averageTemperatureC:-4,minimumElevationM:-10,
  maximumElevationM:null,calories:null,personalRecordCount:null,achievementCount:null,kudosCount:null,sufferScore:null,athleteCount:null});
 const invalid=selectedStravaMetadata({gear_id:'../secret',gear:{name:'x\ny'},average_temp:100,elev_low:Infinity,pr_count:-1});
 assert.ok(Object.values(invalid).every(v=>v===null));
 assert.equal(selectedStravaMetadata({pr_count:3,suffer_score:81,athlete_count:2}).sufferScore,81);
});

test('selected detail requests coalesce and cancel independently without retaining results',async()=>{
 let owner='a',calls=0,finish,networkSignal;
 const client=createSelectedStravaDetails({getOwner:()=>owner,fetchDetails:(_id,_owner,signal)=>{
  calls++;networkSignal=signal;return new Promise(resolve=>{finish=resolve;});
 }});
 const a=new AbortController(),b=new AbortController();
 const first=client.get('123','a',a.signal),second=client.get('123','a',b.signal);
 await Promise.resolve();assert.equal(calls,1);
 a.abort();await assert.rejects(first,/stopped/);assert.equal(networkSignal.aborted,false);
 finish({ok:true});assert.deepEqual(await second,{ok:true});
 const third=client.get('123','a');await Promise.resolve();assert.equal(calls,2);
 owner='b';finish({ok:true});await assert.rejects(third,/account changed/);
 await assert.rejects(client.get('123','a'),/account/);
 const last=client.get('456','b');await Promise.resolve();client.reset();
 await assert.rejects(last,/stopped/);assert.equal(networkSignal.aborted,true);
 finish({ok:true});
});

test('fixed public weather files select observations locally for Strava points',async()=>{
 const start=Date.parse('2019-01-01T08:00:00Z'),paths=[];
 const locations=['start','midpoint','end'].map((kind,i)=>({kind,sourceKind:'strava-owner-api',latitude:52.101,longitude:5.177,at:start+i*3600000}));
 const readPublicAsset=async(url,options)=>{
  paths.push(url.pathname);assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
  return new Response(await readFile(url));
 };
 const archive=await loadFixedPublicWeatherForTimes(locations.map(p=>p.at),{readPublicAsset});
 const result=selectStravaStationWeather({locations,...archive});
 assert.deepEqual(result.checkpoints.map(c=>c.station?.id),['260','260','260']);
 assert.ok(result.checkpoints.every(c=>c.station.distanceBasis==='strava-shared-location'&&c.observation));
 assert.ok(paths.length>=36&&!paths.some(p=>p.includes('2019-01-01')||p.includes('52.101')));
 assert.throws(()=>selectStravaStationWeather({locations:[{...locations[0],sourceKind:'user-original-file'}],...archive}));
 assert.throws(()=>selectStravaStationWeather({locations:[locations[1],locations[0]],...archive}));
});

test('combined selected detail uses one stream request and rechecks authorization',async()=>{
 let consent=true,revokeOnStream=false,requests=[];
 const activity={id:'123',athlete:{id:'42'},sport_type:'Ride',name:'Test',start_date:'2025-01-01T10:00:00Z',
  distance:10000,moving_time:600,elapsed_time:600,start_latlng:[52,4],end_latlng:[52.1,4.1],gear_id:'b123'};
 const handler=createStravaHandler({verifyIdToken:async()=>({uid:'owner'}),
  config:{clientId:'test',clientSecret:'test',callbackUrl:'https://example.test/callback',appOrigin:'https://example.test'},
  now:()=>Date.UTC(2026,0,1),store:{getConnection:async()=>({athlete:{id:'42'},scope:'activity:read_all',
   syncConsentVersion:consent?SYNC_CONSENT:null,syncConsentAt:1,detailConsentVersion:'strava-own-selected-details-v1',detailConsentAt:1,accessToken:'fixture',expiresAt:2000000000})},
  fetchImpl:async url=>{
   requests.push(String(url));
   if(String(url).includes('/streams')){
    if(!consent)throw Error('Unexpected');
    if(revokeOnStream)consent=false;
    return Response.json({time:{data:[0,300,600]},latlng:{data:[[52,4],[52.05,4.05],[52.1,4.1]]},
     distance:{data:[0,5000,10000]},watts:{data:[100,100,100]}});
   }
   return Response.json(activity);
  }});
 const req=()=>new Request('https://example.test/api/strava/activities/123?streams=1&places=1&enrichment=1',{headers:{authorization:'Bearer fixture'}});
 const response=await handler(req()),body=await response.json();
 assert.equal(response.status,200);assert.equal(requests.length,2);
 assert.match(requests[1],/latlng/);assert.equal(body.locations.length,3);
 assert.equal(body.streams.latlng,undefined);assert.equal(body.streams.watts,undefined);
 assert.equal(body.activity.stravaDetailMetadata.gearId,'b123');
 assert.equal(response.headers.get('cache-control'),'no-store');
 revokeOnStream=true;
 assert.equal((await handler(req())).status,403);
});
