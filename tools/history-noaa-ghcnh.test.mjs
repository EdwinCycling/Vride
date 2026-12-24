import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeGhcnRow,createGhcnPsvDecoder,loadGlobalStationWeather} from '../assets/history-noaa-ghcnh.mjs';
import {enrichHistoricalRide} from '../assets/history-enrichment-ui.mjs';

const station={id:'USW00094728',name:'Central Park',latitude:40.7789,longitude:-73.9692,elevationM:40};
const kinds=['start','midpoint','end'];
const ride={rideKind:'outdoor',midpointDefinition:'elapsed-time-route-sample',
 checkpoints:kinds.map((kind,i)=>({kind,at:'2024-01-01T0'+(i+1)+':50:00Z',latitude:40.7789,longitude:-73.9692,sourceKind:'user-original-file'}))};
const approval={localLocationUse:true,stationArchiveLookup:true,globalStationRequests:true};
const headers=['STATION','DATE','LATITUDE','LONGITUDE','ELEVATION',
 ...['temperature','wind_speed','wind_direction','precipitation'].flatMap(k=>[k,k+'_Quality_Code',k+'_Source_Code',k+'_Measurement_Code']),
 'precipitation_Report_Type'];
function line(hour,overrides={}){
 const row={STATION:station.id,DATE:'2024-01-01T0'+hour+':51:00',LATITUDE:'40.7789',LONGITUDE:'-73.9692',ELEVATION:'40',
  temperature:'5.6',temperature_Quality_Code:'5',temperature_Source_Code:'343',
  wind_speed:'3.2',wind_speed_Quality_Code:'5',wind_speed_Source_Code:'343',
  wind_direction:'270',wind_direction_Quality_Code:'5',wind_direction_Source_Code:'343',
  precipitation:'0.4',precipitation_Quality_Code:'5',precipitation_Source_Code:'343',precipitation_Report_Type:'FM15',...overrides};
 return headers.map(k=>row[k]||'').join('|');
}
const psv=[headers.join('|'),line(1),line(2),line(3)].join('\n')+'\n';

test('only documented quality-passed values and routine hourly precipitation are accepted',()=>{
 const good=decodeGhcnRow({temperature:'4',temperature_Source_Code:'343',temperature_Quality_Code:'5',
  wind_speed:'3',wind_speed_Source_Code:'343',wind_speed_Quality_Code:'6',
  wind_direction_Source_Code:'343',wind_direction_Quality_Code:'5',wind_direction_Measurement_Code:'V',
  precipitation:'0',precipitation_Source_Code:'343',precipitation_Quality_Code:'5',precipitation_Measurement_Code:'2',precipitation_Report_Type:'FM15'});
 assert.equal(good.temperature.quality,'accepted');
 assert.equal(good.windSpeed.quality,'unknown');
 assert.equal(good.windDirection.status,'variable');
 assert.equal(good.precipitation.trace,true);
 assert.equal(good.precipitation.value,null);
 assert.equal(decodeGhcnRow({precipitation:'1',precipitation_Source_Code:'343',precipitation_Quality_Code:'5',precipitation_Report_Type:'FM16'}).precipitation.quality,'unknown');
 assert.equal(decodeGhcnRow({temperature:'4',temperature_Source_Code:'220',temperature_Quality_Code:'5'}).temperature.quality,'unknown');
});

test('PSV decoder confirms station position and refuses conflicting locations',()=>{
 const points=ride.checkpoints.map(p=>({atMs:Date.parse(p.at)}));
 const decoder=createGhcnPsvDecoder(station,2024,points);
 for(const row of psv.split('\n'))decoder.line(row);
 assert.equal(decoder.finish().observations.length,3);
 const conflict=createGhcnPsvDecoder(station,2024,points);
 for(const row of [headers.join('|'),line(1),line(2,{LATITUDE:'40.78'})])conflict.line(row);
 assert.equal(conflict.finish(),null);
});

test('global lookup requires consent, sends only public station and year, and reuses a file',async()=>{
 const calls=[];
 const read=async(url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes('noaa-ghcnh-stations-v1'))return Response.json({schema:'noaa-ghcnh-station-index-v1',stations:[[station.id,station.latitude,station.longitude,40,station.name]]});
  return new Response(psv);
 };
 await assert.rejects(loadGlobalStationWeather(ride,kinds,{}, {read}));
 assert.equal(calls.length,0);
 const result=await loadGlobalStationWeather(ride,kinds,approval,{read});
 assert.equal(result.stations.length,1);assert.equal(result.observations.length,3);
 assert.equal(calls.length,2);
 assert.match(calls[1].url,/\/2024\/psv\/GHCNh_USW00094728_2024\.psv$/);
 assert.equal(calls[1].options.referrerPolicy,'no-referrer');
 assert.equal(calls[1].options.credentials,'omit');
 const enriched=enrichHistoricalRide({ride,publicData:{synthetic:false,stations:[],observations:[],globalWeather:result},approval});
 assert.equal(enriched.checkpoints[0].station.provider,'NOAA_GHCNH');
 assert.equal(enriched.checkpoints[0].observation.temperatureC,5.6);
 assert.equal(enriched.summary.temperatureSampleCount,3);
});

test('a changed account cannot start a global lookup',async()=>{
 let calls=0;
 await assert.rejects(loadGlobalStationWeather(ride,kinds,approval,{read:()=>{calls++;},isActive:()=>false}));
 assert.equal(calls,0);
});
