import test from 'node:test';
import assert from 'node:assert/strict';
import {modelWeatherReport,stationWeatherReport,weatherCondition,windCompass,summarizeModelWeather,summarizeStationWeather,summarizeStravaTemperatures} from '../assets/ride-weather-report.mjs';
import {buildEnvironmentColumns,planWeatherRequest,fetchWeatherPlan} from '../assets/ride-environment-weather.mjs';

const owner='test-owner',id='strava-export-123',base=Date.parse('2026-03-29T00:30:00Z');
const points=['start','midpoint','end'].map((kind,i)=>({kind,at:base+i*3600000,latitude:52+i*.1,longitude:4+i*.1,sourceKind:'user-original-file'}));
const raw=(start='2026-03-29T00:30:00Z')=>Object.fromEntries(['start','midpoint','end'].flatMap((k,i)=>[
 [k+'At',new Date(Date.parse(start)+i*3600000).toISOString()],[k+'TemperatureC',[0,10,20][i]],
 [k+'WindSpeedMps',[0,2,5][i]],[k+'WindFromDeg',[null,350,10][i]],[k+'PrecipitationMm',[0,null,1][i]],
 [k+'WeatherCode',[0,2,61][i]],[k+'Place','Plaats '+i]]));

test('model data preserve zero, missing, source and preceding-hour rain',async()=>{
 const plan=planWeatherRequest(points,base+10*86400000);
 const hourly={time:[]},units={temperature_2m:'°C',apparent_temperature:'°C',relative_humidity_2m:'%',
  wind_speed_10m:'m/s',wind_direction_10m:'°',wind_gusts_10m:'m/s',precipitation:'mm',weather_code:'wmo code'};
 for(const f of Object.keys(units))hourly[f]=[];
 for(let i=0;i<24;i++){hourly.time.push('2026-03-29T'+String(i).padStart(2,'0')+':00');
  for(const [f,v] of Object.entries({temperature_2m:10,apparent_temperature:8,relative_humidity_2m:60,wind_speed_10m:2,
   wind_direction_10m:i%2?10:350,wind_gusts_10m:3,precipitation:i===2?1:0,weather_code:2}))hourly[f].push(v);}
 const response={timezone:'GMT',utc_offset_seconds:0,hourly,hourly_units:units};
 const fetched=await fetchWeatherPlan(plan,{fetcher:async()=>({ok:true,json:async()=>Array(Math.max(...plan.indices)+1).fill(response)})});
 const record=buildEnvironmentColumns(points,[{},{},{}],plan,fetched),report=modelWeatherReport(record);
 assert.equal(record.raw.startTemperatureC,10);assert.ok(record.raw.startWindFromDeg<1||record.raw.startWindFromDeg>359);
 assert.equal(report.checkpoints[1].precipitationMm,1);
 assert.equal(report.checkpoints[1].precipitationHourEnd,'2026-03-29T02:00:00.000Z');
 assert.equal(report.checkpoints[0].windKmh,7.2);
 const invalid={...response,hourly_units:{...units,temperature_2m:'°F'}};
 assert.throws(()=>buildEnvironmentColumns(points,[{},{},{}],plan,Array(Math.max(...plan.indices)+1).fill(invalid)));
});

test('station observations stay separate from route times and missing stays unknown',()=>{
 const s=stationWeatherReport([{kind:'start',temperatureC:0,windSpeedKmh:0,precipitationMm:0,
  weatherObservedAt:'2026-03-29T00:00:00Z',weatherStationName:'Station'}]);
 assert.equal(s.source,'station');assert.equal(s.checkpoints[0].at,null);assert.equal(s.checkpoints[0].temperatureC,0);
 assert.equal(s.checkpoints[1].temperatureC,null);assert.equal(s.checkpoints[0].windBft,0);
 assert.equal(stationWeatherReport([{kind:'start',temperatureC:null}]),null);
 assert.equal(weatherCondition(61),'rain');assert.equal(weatherCondition(30),null);
 assert.equal(windCompass(360),'N');assert.equal(windCompass(270),'W');
});

test('summaries deduplicate rides, count coverage and never sum overlapping rain hours',()=>{
 const first={id,raw:raw()},second={id:'strava-export-456',raw:raw('2026-04-01T00:00:00Z')};
 const empty={id:'strava-export-789',raw:{startAt:'2026-04-01T00:00:00Z',midpointAt:'2026-04-01T01:00:00Z',endAt:'2026-04-01T02:00:00Z'}};
 const result=summarizeModelWeather([first,first,second,empty,{id:'strava-export-999',legacy:{legacyTemperatureC:8}}]);
 assert.equal(result.rides,2);assert.equal(result.months.length,2);
 assert.equal(result.months[0].temperatureC,10);assert.equal(result.months[0].rainCount,2);assert.equal(result.months[0].wet,1);
 assert.deepEqual(result.temperatureBands,[0,2,2,2,0]);assert.deepEqual(result.windBands,[4,2,0]);
});

test('station summaries count observations independently of model and legacy data',()=>{
 const checkpoints=[{kind:'start',temperatureC:0,windSpeedKmh:0,precipitationMm:0},
  {kind:'midpoint',temperatureC:10,windSpeedKmh:12,precipitationTrace:true},
  {kind:'end',temperatureC:null,precipitationMm:1}];
 const first={id,checkpoints},rows=[{id,day:'2026-03-29'}];
 const result=summarizeStationWeather([first,first,{id:'strava-export-456',checkpoints}],rows);
 assert.equal(result.rides,1);assert.equal(result.months[0].temperatureC,5);
 assert.equal(result.months[0].windKmh,6);assert.equal(result.months[0].rainCount,3);
 assert.equal(result.months[0].wet,2);
});

import {compactCheckpoints} from '../assets/strava-auto-sync.mjs';
test('synchronized checkpoints retain ride times without coordinates',()=>{
 const result=compactCheckpoints([{kind:'start',at:base,latitude:52,longitude:4},{kind:'midpoint',at:base+3600000}],null,null);
 assert.equal(result[0].ridePointAt,new Date(base).toISOString());assert.equal(result[1].ridePointAt,new Date(base+3600000).toISOString());
 assert.ok(!JSON.stringify(result).includes('latitude'));assert.ok(!JSON.stringify(result).includes('longitude'));
 const report=stationWeatherReport([{...result[0],temperatureC:4}]);assert.equal(report.checkpoints[0].at,result[0].ridePointAt);
});
test('Strava whole-ride temperatures remain separate and missing values stay unknown',()=>{
 const rows=[{id,day:'2026-03-29'},{id:'strava-export-456',day:'2026-03-30'}];
 const records=[{id,metadata:{averageTemperatureC:0}},{id,metadata:{averageTemperatureC:8}},{id:'strava-export-456',metadata:{averageTemperatureC:10}},{id:'strava-export-789',metadata:{averageTemperatureC:30}}];
 const result=summarizeStravaTemperatures(records,rows);assert.equal(result.rides,2);assert.equal(result.months[0].temperatureC,5);
});

test('ride detail renders synchronized weather and timestamps without a file or network request',async()=>{
 const {mountRideWeatherReport}=await import('../assets/ride-weather-report-ui.mjs');
 class Element{
  constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.text='';this.isConnected=true;}
  get childNodes(){return this.children;}
  get textContent(){return this.text+this.children.map(c=>c.textContent??'').join(' ');}
  set textContent(v){this.text=String(v);this.children=[];}
  append(...nodes){for(const node of nodes){this.children.push(node);if(node&&typeof node==='object')node.parent=this;}}
  replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
  setAttribute(){}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.isConnected=false;}
 }
 const previous=globalThis.document,head=new Element(),host=new Element();
 globalThis.document={head,querySelector:()=>null,createElement:()=>new Element(),createTextNode:text=>({textContent:text})};
 try{
  const checkpoints=['start','midpoint','end'].map((kind,i)=>({kind,ridePointAt:new Date(base+i*3600000).toISOString(),
   geoPlace:'Plaats '+i,temperatureC:5+i,windSpeedKmh:12,weatherStationName:'Station',weatherObservedAt:new Date(base+i*3600000).toISOString()}));
  const detail={id,checkpoints,metadata:{averageTemperatureC:7}};
  let requests=0;
  const view=mountRideWeatherReport({host,id,ride:{id,type:'outdoor'},owner,getOwner:()=>owner,
   getStravaAutoResults:()=>[detail],requestStravaPlaces:async()=>{requests++;},locale:'nl'});
  await Promise.resolve();
  for(const label of ['Start','Midden','Einde','Plaats 0','Station','Strava-detail'])assert.ok(host.textContent.includes(label),label);
  assert.equal(requests,0);view.destroy();assert.equal(host.children.length,0);
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
