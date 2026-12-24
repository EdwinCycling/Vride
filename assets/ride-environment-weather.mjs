import {meteorologicalWindVector,vectorDirection} from './history-enrichment-policy.mjs';
const HOUR=3600000,DAY=24*HOUR;
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const fail=()=>{throw Error('Invalid original GPS checkpoint');};
export const WEATHER_FIELDS=['temperature_2m','apparent_temperature','relative_humidity_2m','wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation','weather_code'];
const CODE='https://open-meteo.com/en/docs/historical-weather-api';
export const WEATHER_SOURCE={name:'Open-Meteo · ERA5',url:CODE,license:'CC BY 4.0',estimated:true,intervalMinutes:60};

// Representative regions, never exact original coordinates, are sent to the
// model provider. Coarser longitude cells preserve a similar physical width.
export function weatherRegion(p){
 if(!finite(p?.latitude,-85.05112878,85.05112878)||!finite(p?.longitude,-180,180))fail();
 const latitude=Math.round(p.latitude*4)/4,step=Math.min(360,Math.ceil(1/Math.cos(latitude*Math.PI/180))*.25);
 const longitude=((Math.round(p.longitude/step)*step+180)%360+360)%360-180;
 return {latitude,longitude:Math.round(longitude*100000)/100000};
}
const day=ms=>new Date(ms).toISOString().slice(0,10);
export function planWeatherRequest(points,now=Date.now()){
 if(!Array.isArray(points)||points.length!==3||!['start','midpoint','end'].every((k,i)=>points[i]?.kind===k&&Number.isSafeInteger(points[i].at)))fail();
 const first=Math.floor(points[0].at/HOUR)*HOUR,last=Math.ceil(points[2].at/HOUR)*HOUR;
 if(first<Date.UTC(1940,0,1)||last-first>14*DAY)return {status:'unsupported'};
 if(last>now-5*DAY)return {status:'pending',retryAt:last+5*DAY};
 const regions=[],indices=[];for(const p of points){const r=weatherRegion(p);let i=regions.findIndex(x=>x.latitude===r.latitude&&x.longitude===r.longitude);if(i<0){i=regions.length;regions.push(r);}indices.push(i);}
 const params=new URLSearchParams({latitude:regions.map(r=>r.latitude).join(','),longitude:regions.map(r=>r.longitude).join(','),
  start_date:day(first),end_date:day(last),timezone:'GMT',models:'era5',hourly:WEATHER_FIELDS.join(','),wind_speed_unit:'ms'});
 return {status:'planned',url:'https://archive-api.open-meteo.com/v1/archive?'+params,indices,units:regions.length*(Math.round((Date.parse(day(last))-Date.parse(day(first)))/DAY)+1)};
}
function parseHour(s){if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:00$/.test(s))throw Error('Invalid weather time');const t=Date.parse(s+'Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,16)!==s)throw Error('Invalid weather time');return t;}
const ranges={temperature_2m:[-90,65],apparent_temperature:[-100,75],relative_humidity_2m:[0,100],wind_speed_10m:[0,120],wind_direction_10m:[0,360],wind_gusts_10m:[0,150],precipitation:[0,1000],weather_code:[0,99]};
const lerp=(a,b,t)=>a===null||b===null?null:a+(b-a)*t;
function sample(response,at){
 if(response?.error||response?.utc_offset_seconds!==0||!['GMT','UTC','Etc/GMT','Etc/UTC'].includes(response.timezone)||!Array.isArray(response.hourly?.time))throw Error('Invalid weather response');
 const h=response.hourly,times=h.time;if(times.length>400)throw Error('Weather window too large');
 const expected=['°C','°C','%','m/s','°','m/s','mm','wmo code'];
 for(let i=0;i<WEATHER_FIELDS.length;i++){const f=WEATHER_FIELDS[i];if(!Array.isArray(h[f])||h[f].length!==times.length||response.hourly_units?.[f]!==expected[i])throw Error('Invalid weather units');}
 const stamps=times.map(parseHour);if(stamps.some((v,i)=>i&&v-stamps[i-1]!==HOUR))throw Error('Incomplete weather timeline');
 const ceil=Math.ceil(at/HOUR)*HOUR,b=stamps.indexOf(ceil),a=at===ceil?b:b-1;if(b<0||a<0||stamps[a]!==Math.floor(at/HOUR)*HOUR)return null;
 const read=(f,i)=>finite(h[f][i],...ranges[f])?h[f][i]:null,ratio=(at-stamps[a])/HOUR;
 const instant=f=>lerp(read(f,a),read(f,b),ratio);
 const vector=i=>meteorologicalWindVector(read('wind_speed_10m',i),read('wind_direction_10m',i));
 const x=vector(a),y=vector(b),v=x&&y?{eastwardMps:lerp(x.eastwardMps,y.eastwardMps,ratio),northwardMps:lerp(x.northwardMps,y.northwardMps,ratio)}:null;
 return {temperatureC:instant('temperature_2m'),feelsLikeC:instant('apparent_temperature'),humidityPct:instant('relative_humidity_2m'),
  windSpeedMps:instant('wind_speed_10m'),windFromDeg:vectorDirection(v),gustMps:instant('wind_gusts_10m'),
  precipitationMm:read('precipitation',b),precipitationHourEnd:new Date(ceil).toISOString(),weatherCode:read('weather_code',Math.abs(at-stamps[a])<=Math.abs(stamps[b]-at)?a:b)};
}

export function buildEnvironmentColumns(points,places,plan,weatherResponses){
 if(!Array.isArray(places)||places.length!==3)throw Error('Invalid place results');
 if(plan.status==='planned'&&(!Array.isArray(weatherResponses)||weatherResponses.length!==Math.max(...plan.indices)+1))throw Error('Invalid weather locations');
 const raw={};for(let i=0;i<3;i++){
  const p=points[i],prefix=p.kind,geo=places[i]?.place;
  raw[prefix+'At']=new Date(p.at).toISOString();raw[prefix+'Place']=geo?.name??null;
  raw[prefix+'Region']=geo?.region??null;raw[prefix+'Municipality']=geo?.municipality??null;
  raw[prefix+'CountryCode']=places[i]?.countryCode??null;raw[prefix+'PlaceSource']=geo?.source??null;
  raw[prefix+'PlaceDistanceKm']=geo?.distanceKm??null;
  const w=plan.status==='planned'?sample(weatherResponses[plan.indices[i]],p.at):null;
  for(const key of ['temperatureC','feelsLikeC','humidityPct','windSpeedMps','windFromDeg','gustMps','precipitationMm','precipitationHourEnd','weatherCode']){
   raw[prefix+key[0].toUpperCase()+key.slice(1)]=w?.[key]??null;
  }
 }
 const kinds=['start','midpoint','end'];
 const measured=kinds.filter(k=>raw[k+'TemperatureC']!==null).length;
 const complete=kinds.every(k=>['TemperatureC','FeelsLikeC','HumidityPct','WindSpeedMps','GustMps','PrecipitationMm','WeatherCode'].every(f=>raw[k+f]!==null)&&
  (raw[k+'WindSpeedMps']===0||raw[k+'WindFromDeg']!==null));
 return {raw,weatherStatus:plan.status==='planned'?(complete?'ready':measured?'partial':'unavailable'):plan.status,
  retryAt:plan.retryAt??null,weatherSource:WEATHER_SOURCE,geoSource:'BAG / GeoNames / Natural Earth'};
}

export async function fetchWeatherPlan(plan,{fetcher=fetch,signal}={}){
 if(plan.status!=='planned')return null;
 let response;try{response=await fetcher(plan.url,{signal:signal??AbortSignal.timeout(10000),credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{Accept:'application/json'}});}catch{throw Object.assign(Error('Weather provider unavailable'),{retryable:true});}
 if(!response.ok){const retryAfter=Number(response.headers.get('retry-after'));throw Object.assign(Error('Weather provider rejected request'),{retryable:response.status===429||response.status>=500,retryAfterMs:Number.isFinite(retryAfter)&&retryAfter>0?Math.min(retryAfter*1000,DAY):null,providerStatus:response.status});}
 const body=await response.json();return Array.isArray(body)?body:[body];
}
