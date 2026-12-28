import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {originalEnvironmentPoints,weatherRegion,planWeatherRequest,buildEnvironmentColumns,fetchWeatherPlan,ENV_VERSION} from '../netlify/functions/ride-environment/model.mjs';
import {processEnvironmentLease} from '../netlify/functions/ride-environment/worker.mjs';
import {createEnvironmentHandler} from '../netlify/functions/ride-environment/api.mjs';
import {parseOrangeStatsCSV,validateOrangeStatsAnnotation} from '../assets/orangestats-environment-import.mjs';

const HOUR=3600000,DAY=24*HOUR,at=Date.UTC(2025,5,1,10),now=at+10*DAY;
const hash=s=>createHash('sha256').update(s).digest('hex');
function original(){
 const rows=[[0,51.123456,4.123456,at],[0,51.2,4.2,at+70*60000],[0,51.3,4.3,at+2*HOUR]];
 const value=JSON.stringify(rows),chunk={index:0,value,pointCount:3,sha256:hash(value)};
 const header={source:'user-supplied-strava-bulk-export',rideType:'outdoor',payloadHash:'a'.repeat(64),gpsPointCount:3};
 header.gpsHash=hash(header.payloadHash+'\ngpx\n'+chunk.sha256);
 const manifest={state:'ready',source:'user-supplied-original-gps',format:'gpx',basePayloadHash:header.payloadHash,
  baseGpsGeneration:0,gpsHash:header.gpsHash,pointCount:3,segmentCount:1,chunkCount:1,byteLength:Buffer.byteLength(value),
  firstRecordedMs:at,lastRecordedMs:at+2*HOUR};
 return {header,manifest,chunk,points:originalEnvironmentPoints(header,manifest,[chunk])};
}
function weather(){
 const time=[0,1,2].map(i=>new Date(at+i*HOUR).toISOString().slice(0,16));
 return {timezone:'GMT',utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',apparent_temperature:'°C',
  relative_humidity_2m:'%',wind_speed_10m:'m/s',wind_direction_10m:'°',wind_gusts_10m:'m/s',precipitation:'mm',weather_code:'wmo code'},
  hourly:{time,temperature_2m:[10,14,18],apparent_temperature:[9,13,17],relative_humidity_2m:[80,70,60],
   wind_speed_10m:[4,4,4],wind_direction_10m:[350,10,20],wind_gusts_10m:[6,6,6],precipitation:[0,1,2],weather_code:[0,1,2]}};
}
const places=[0,1,2].map(()=>({countryCode:'NL',place:{name:'Delft',region:'Zuid-Holland',municipality:'Delft',source:'BAG'}}));

test('only verified, activated original GPS supplies the real nearest time midpoint',()=>{
 const {header,manifest,chunk,points}=original();
 assert.equal(points[1].at,at+70*60000);
 assert.throws(()=>originalEnvironmentPoints(header,manifest,[{...chunk,value:chunk.value+' '}]));
 assert.throws(()=>originalEnvironmentPoints({...header,source:'strava-api'}, {...manifest,state:'staging'},[chunk]));
 assert.throws(()=>originalEnvironmentPoints({...header,gpsHash:'b'.repeat(64)},manifest,[chunk]));
});
test('weather requests contain only coarse regions and dates, and defer recent rides',()=>{
 const {points}=original(),plan=planWeatherRequest(points,now),url=new URL(plan.url);
 assert.equal(plan.status,'planned');assert.equal(url.hostname,'archive-api.open-meteo.com');
 assert.ok(!plan.url.includes('51.123456')&&!plan.url.includes('4.123456'));
 assert.deepEqual(weatherRegion(points[0]),{latitude:51,longitude:4});
 assert.equal(planWeatherRequest(points,at+DAY).status,'pending');
 assert.equal(url.searchParams.get('models'),'era5');
});
test('flat columns retain sources, interpolate values and circular wind, and mark missing data',()=>{
 const {points}=original();points[1].at=at+30*60000;
 const plan=planWeatherRequest(points,now),responses=plan.indices.filter((v,i,a)=>a.indexOf(v)===i).map(()=>weather());
 const result=buildEnvironmentColumns(points,places,plan,responses);
 assert.equal(result.weatherStatus,'ready');assert.equal(result.raw.midpointTemperatureC,12);
 assert.ok(result.raw.midpointWindFromDeg<1||result.raw.midpointWindFromDeg>359);
 assert.equal(result.raw.midpointPrecipitationMm,1);assert.equal(result.raw.midpointPlace,'Delft');
 assert.equal(result.raw.midpointPrecipitationHourEnd,new Date(at+HOUR).toISOString());
 responses[0].hourly.apparent_temperature[0]=null;
 assert.equal(buildEnvironmentColumns(points,places,plan,responses).weatherStatus,'partial');
 assert.throws(()=>buildEnvironmentColumns(points,places,plan,[{...weather(),timezone:'Europe/Amsterdam'}]));
});
test('provider failures distinguish rate limits from permanent errors',async()=>{
 const plan=planWeatherRequest(original().points,now);
 await assert.rejects(fetchWeatherPlan(plan,{fetcher:async()=>new Response('',{status:429,headers:{'retry-after':'90'}})}),e=>e.retryable&&e.retryAfterMs===90000);
 await assert.rejects(fetchWeatherPlan(plan,{fetcher:async()=>new Response('',{status:400})}),e=>e.retryable===false);
});
function fakeStore(){
 const {header,points}=original(),ids=['native-1','strava-export-1','strava-export-2','strava-export-3'];
 const headers=[{source:'vride',rideType:'outdoor'},{...header,gpsHash:null,gpsPointCount:0},header,header];
 const results=new Map(),finishes=[],saved=[];let budget=true;
 return {ids,results,finishes,saved,setBudget:v=>{budget=v;},
  scan:async(_uid,cursor)=>ids.map((id,i)=>({id,header:headers[i]})).slice(cursor?ids.indexOf(cursor)+1:0),
  getResult:async(_uid,id)=>results.get(id),source:async()=>points,reserve:async()=>budget,
  save:async(_lease,id,h,value)=>{saved.push(id);results.set(id,{...value,version:ENV_VERSION,sourceGpsHash:h.gpsHash,sourceGpsGeneration:0});return true;},
  finish:async(_lease,patch)=>{finishes.push(patch);}};
}
const geo=async()=>({lookup:()=>places[0]});
const fetchWeather=async plan=>Array.from({length:Math.max(...plan.indices)+1},weather);
test('background processing resumes, skips non-Strava and missing GPS, and reuses results',async()=>{
 const store=fakeStore(),lease={uid:'owner',phase:'running',counts:{}};
 await processEnvironmentLease({store,lease,loadGeo:geo,fetchWeather,clock:()=>now,deadline:now+10000,maxRides:1});
 const first=store.finishes[0];assert.equal(first.cursor,'strava-export-2');assert.equal(first.counts.checked,2);
 await processEnvironmentLease({store,lease:{...lease,...first},loadGeo:geo,fetchWeather,clock:()=>now,deadline:now+10000,maxRides:1});
 assert.deepEqual(store.saved,['strava-export-2','strava-export-3']);assert.equal(store.finishes[1].phase,'complete');
 const again={...lease,counts:{},cursor:null};
 await processEnvironmentLease({store,lease:again,loadGeo:geo,fetchWeather:()=>{throw Error('Unexpected request');},clock:()=>now,deadline:now+10000});
 assert.equal(store.saved.length,2);assert.equal(store.finishes[2].counts.ready,2);
});
test('rate limits leave the failing ride at the cursor and retry without writing it',async()=>{
 const store=fakeStore(),lease={uid:'owner',phase:'running',counts:{}};
 await processEnvironmentLease({store,lease,loadGeo:geo,fetchWeather:async()=>{throw Object.assign(Error(),{retryable:true,retryAfterMs:90000});},clock:()=>now,deadline:now+10000});
 assert.equal(store.finishes[0].phase,'waiting');assert.equal(store.finishes[0].cursor,'strava-export-1');
 assert.equal(store.finishes[0].nextRunAt,now+90000);assert.deepEqual(store.saved,[]);
});

test('a bounded scan continues across archive pages without GPS',async()=>{
 const ids=Array.from({length:205},(_,i)=>'strava-export-'+(i+1)),finishes=[],cursors=[];
 const store={scan:async(_uid,cursor,limit)=>{cursors.push(cursor);const start=cursor?ids.indexOf(cursor)+1:0;
  return ids.slice(start,start+limit).map(id=>({id,header:{source:'strava-api',rideType:'outdoor'}}));},
  finish:async(_lease,patch)=>finishes.push(patch)};
 await processEnvironmentLease({store,lease:{uid:'owner',phase:'running',counts:{}},loadGeo:geo,clock:()=>now,deadline:now+10000});
 assert.deepEqual(cursors,[null,ids[99],ids[199]]);
 assert.equal(finishes[0].phase,'complete');assert.equal(finishes[0].counts.checked,205);
});
test('authenticated API scopes every read and command to the verified owner',async()=>{
 const calls=[],store={status:async uid=>{calls.push(['status',uid]);return {};},command:async(uid,action)=>{calls.push([action,uid]);return {};},
  lookup:async(uid,ids)=>{calls.push(['lookup',uid,ids]);return [];},read:async(uid,id)=>{calls.push(['read',uid,id]);return null;}};
 const handler=createEnvironmentHandler({store,now:()=>now,verifyIdToken:async token=>{
  if(token==='bad')throw Error();return {uid:'owner',auth_time:Math.floor(now/1000)-60,firebase:{sign_in_provider:token==='anon'?'anonymous':'google.com'}};}});
 const req=(body,token='ok',path='')=>new Request('https://example.test/api/ride-environment'+path,{method:body?'POST':'GET',
  headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 for(const token of ['', 'bad','anon'])assert.equal((await handler(req(null,token))).status,401);
 assert.equal((await handler(req({action:'enable',usage:'non-commercial',uid:'victim'}))).status,400);
 assert.equal((await handler(req({action:'enable'}))).status,400);
 assert.equal((await handler(req({action:'enable',usage:'non-commercial'}))).status,200);
 assert.equal((await handler(req({action:'lookup',ids:['strava-export-1']}))).status,200);
 assert.equal((await handler(req(null,'ok','?id=strava-export-2'))).status,200);
 assert.equal((await handler(req({action:'lookup',ids:['strava-export-1','strava-export-1']}))).status,400);
 assert.deepEqual(calls,[['enable','owner'],['lookup','owner',['strava-export-1']],['read','owner','strava-export-2']]);
});
test('OrangeStats imports only known annotations, handles quoted CSV and discards duplicate IDs',()=>{
 const csv='\uFEFFStrava ID;Latitude;Longitude;temp;wspd;GeoPlace;geoCity;Station name\r\n'+
  '123;51.123456;4.123456;12,5;18;"Delft; centrum";Delft;"Station ""A"""\r\n'+
  '124;52;5;#N/A;;Den Haag;Den Haag;\r\n125;0;0;3;;;;\r\n125;0;0;4;;;;\r\n';
 const {records,skipped}=parseOrangeStatsCSV(csv);
 assert.equal(records.length,2);assert.equal(skipped,1);
 assert.deepEqual(records[0],{id:'strava-export-123',raw:{legacyStationName:'Station "A"',legacyTemperatureC:12.5,
  legacyWindSpeedKmh:18,legacyPlace:'Delft; centrum',legacyCity:'Delft'}});
 assert.ok(!JSON.stringify(records).includes('51.123456'));
 assert.equal(validateOrangeStatsAnnotation({id:'strava-export-1',raw:{latitude:52}}),null);
 assert.equal(validateOrangeStatsAnnotation({id:'strava-export-1',raw:{legacyTemperatureC:999}}),null);
 assert.throws(()=>parseOrangeStatsCSV('Strava ID,temp\n1,"unclosed'));
});
test('legacy import rejects extra fields and never accepts a client-supplied owner',async()=>{
 const calls=[],handler=createEnvironmentHandler({now:()=>now,verifyIdToken:async()=>({uid:'owner',
  auth_time:Math.floor(now/1000)-1,firebase:{sign_in_provider:'google.com'}}),store:{importLegacy:async(uid,rows)=>{calls.push({uid,rows});return {imported:rows.length,skipped:0};}}});
 const req=body=>new Request('https://example.test/api/ride-environment',{method:'POST',headers:{authorization:'Bearer ok'},body:JSON.stringify(body)});
 const rows=[{id:'strava-export-1',raw:{legacyCity:'Delft',legacyTemperatureC:12}}];
 assert.equal((await handler(req({action:'import-legacy',rows,uid:'other'}))).status,400);
 assert.equal((await handler(req({action:'import-legacy',rows:[{...rows[0],raw:{latitude:52}}]}))).status,400);
 assert.equal((await handler(req({action:'import-legacy',rows}))).status,200);
 assert.deepEqual(calls,[{uid:'owner',rows}]);
});

import {runEnvironmentPurgeSchedule} from '../netlify/functions/ride-environment/worker.mjs';
import {readFileSync} from 'node:fs';
test('paused production scheduler queries only previously confirmed purges; no enrichment/provider work',async()=>{
 const calls=[];const store={duePurges:async n=>{calls.push(['purges',n]);return ['owner-a','owner-b'];},claim:async(uid,options)=>{calls.push(['claim',uid,options]);return {uid,phase:uid==='owner-a'?'purging':'running'};},purge:async lease=>calls.push(['purge',lease.uid]),due:()=>{throw Error('Full due scan forbidden');},scan:()=>{throw Error('Archive scan forbidden');},source:()=>{throw Error('GPS read forbidden');},reserve:()=>{throw Error('Provider forbidden');}};
 assert.deepEqual(await runEnvironmentPurgeSchedule({store,clock:()=>now}),{claimed:1});
 assert.deepEqual(calls,[['purges',4],['claim','owner-a',{purgeOnly:true}],['purge','owner-a'],['claim','owner-b',{purgeOnly:true}]]);
 const source=readFileSync(new URL('../netlify/functions/ride-environment-scheduled.mjs',import.meta.url),'utf8');assert.match(source,/runEnvironmentPurgeSchedule\(\{store\}\)/);assert.doesNotMatch(source,/runEnvironmentSchedule\(|loadGeo|fetchWeather/);
});
test('background pause blocks legacy enable/full refresh before database commands, preserves owner status, explicit read and erase',async()=>{
 const calls=[],store={status:async uid=>{calls.push(['status',uid]);return {enabled:true,phase:'queued'};},read:async(uid,id)=>{calls.push(['read',uid,id]);return {id};},command:async(uid,action)=>{calls.push(['command',uid,action]);return {enabled:false,phase:'purging'};}};
 const handler=createEnvironmentHandler({store,backgroundPaused:true,now:()=>now,verifyIdToken:async()=>({uid:'owner-a',auth_time:Math.floor(now/1000)-1,firebase:{sign_in_provider:'google.com'}})});
 const request=(body,path='')=>new Request('https://example.test/api/ride-environment'+path,{method:body?'POST':'GET',headers:{authorization:'Bearer token'},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await handler(request({action:'enable',usage:'non-commercial'}))).status,409);
 assert.equal((await handler(request({action:'refresh'}))).status,409);assert.deepEqual(calls,[]);
 assert.equal((await (await handler(request(null))).json()).backgroundPaused,true);
 assert.equal((await (await handler(request(null,'?id=strava-export-1'))).json()).ride.id,'strava-export-1');
 assert.equal((await (await handler(request({action:'erase'}))).json()).phase,'purging');
 assert.deepEqual(calls,[['status','owner-a'],['read','owner-a','strava-export-1'],['command','owner-a','erase']]);
});
