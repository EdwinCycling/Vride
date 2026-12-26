import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPublicCity,fetchPublicPlaceWeather,saveSessionPlaceWeather,sessionPlaceWeather,sessionPlaceWeatherRecords} from '../assets/strava-place-weather.mjs';
import {modelWeatherReport} from '../assets/ride-weather-report.mjs';

const city={name:'Delft',country_code:'NL',feature_code:'PPL',admin1:'South Holland',latitude:52.01,longitude:4.36};
const id='strava-export-123',at=Date.parse('2026-03-29T00:30:00Z'),now=Date.parse('2026-04-15T00:00:00Z');
const points=['start','midpoint','end'].map((kind,i)=>({kind,at:new Date(at+i*3600000).toISOString(),
 municipality:'Delft',country:'NL',region:'South Holland',latitude:51.98765,longitude:4.12345}));
function weather(){
 const hourly={time:[]},hourly_units={temperature_2m:'°C',apparent_temperature:'°C',relative_humidity_2m:'%',
  wind_speed_10m:'m/s',wind_direction_10m:'°',wind_gusts_10m:'m/s',precipitation:'mm',weather_code:'wmo code'};
 for(const key of Object.keys(hourly_units))hourly[key]=[];
 for(let i=0;i<24;i++){hourly.time.push('2026-03-29T'+String(i).padStart(2,'0')+':00');
  for(const [key,value] of Object.entries({temperature_2m:8,apparent_temperature:5,relative_humidity_2m:70,
   wind_speed_10m:2,wind_direction_10m:270,wind_gusts_10m:3,precipitation:0,weather_code:2}))hourly[key].push(value);}
 return {timezone:'GMT',utc_offset_seconds:0,hourly,hourly_units};
}

test('only an unambiguous public city in the correct country is accepted',()=>{
 assert.equal(matchPublicCity([city],'Delft','NL').name,'Delft');
 assert.equal(matchPublicCity([city,{...city,latitude:53}],'Delft','NL'),null);
 assert.equal(matchPublicCity([city],'Delft','BE'),null);
});
test('worldwide model uses public city centers, never Strava coordinates, and stays session scoped',async()=>{
 const calls=[];
 const result=await fetchPublicPlaceWeather(id,points,{now,fetcher:async url=>{
  calls.push(new URL(url));return {ok:true,json:async()=>url.includes('geocoding-api')?{results:[city]}:weather()};
 }});
 assert.equal(calls.filter(u=>u.hostname==='geocoding-api.open-meteo.com').length,1);
 for(const url of calls){assert.ok(!url.href.includes('51.98765'));assert.ok(!url.href.includes('4.12345'));}
 assert.equal(result.locationBasis,'public-city-center');assert.equal(modelWeatherReport(result).checkpoints[1].temperatureC,8);
 saveSessionPlaceWeather('ownerA',result);assert.equal(sessionPlaceWeather('ownerA',id),result);
 assert.equal(sessionPlaceWeather('ownerB',id),null);assert.equal(sessionPlaceWeatherRecords('ownerB').length,0);
});
test('invalid rides cannot trigger provider requests',async()=>{
 let calls=0;await assert.rejects(fetchPublicPlaceWeather('other',points,{now,fetcher:async()=>{calls++;}}));
 assert.equal(calls,0);
});
