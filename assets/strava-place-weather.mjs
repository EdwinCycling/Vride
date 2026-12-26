import {planWeatherRequest,fetchWeatherPlan,buildEnvironmentColumns,weatherRegion,WEATHER_FIELDS} from './ride-environment-weather.mjs';
import {weatherRideId} from './ride-weather-report.mjs';

const KINDS=['start','midpoint','end'],DAY=86400000;
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const validName=s=>typeof s==='string'&&s.length>1&&s.length<=100&&!/[\x00-\x1f]/.test(s);
const country=s=>typeof s==='string'&&/^[A-Z]{2}$/.test(s)?s:null;
const session=new Map(),places=new Map();
if(typeof globalThis.addEventListener==='function')globalThis.addEventListener('vride-auth-state-changing',()=>{session.clear();places.clear();});
export function sessionPlaceWeather(owner,id){return owner&&weatherRideId(id)?session.get(owner)?.get(id)||null:null;}
export function sessionPlaceWeatherRecords(owner){return owner?[...(session.get(owner)?.values()||[])]:[];}
export function saveSessionPlaceWeather(owner,record){
 if(!owner||!weatherRideId(record?.id))return;
 if(!session.has(owner))session.set(owner,new Map());const rows=session.get(owner);
 if(!rows.has(record.id)&&rows.size>=500)rows.delete(rows.keys().next().value);
 rows.set(record.id,record);
}

/** Match a public GeoNames city center. No Strava GPS coordinates are sent. */
export function matchPublicCity(results,name,code,region){
 if(!Array.isArray(results)||!validName(name)||!country(code))return null;
 let matches=results.filter(r=>country(r.country_code)===code&&normalize(r.name)===normalize(name)&&
  String(r.feature_code||'').startsWith('PPL')&&Number.isFinite(r.latitude)&&Math.abs(r.latitude)<=85&&
  Number.isFinite(r.longitude)&&Math.abs(r.longitude)<=180);
 if(matches.length>1&&validName(region)){
  const filtered=matches.filter(r=>normalize(r.admin1)===normalize(region));if(filtered.length)matches=filtered;
 }
 return matches.length===1?{name:matches[0].name,latitude:matches[0].latitude,longitude:matches[0].longitude,
  region:matches[0].admin1||null,country:code}:null;
}

async function publicCity(point,{fetcher,signal}){
 const name=point.municipality||point.place,code=country(point.country);
 if(!validName(name)||!code)return null;
 const key=normalize(name)+'|'+code+'|'+normalize(point.region);
 if(places.has(key))return places.get(key);
 const url='https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name,countryCode:code,count:'50',language:'en'});
 const response=await fetcher(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(!response.ok)throw Error('Geocoding unavailable');
 const city=matchPublicCity((await response.json()).results,name,code,point.region);
 if(city){if(places.size>=500)places.delete(places.keys().next().value);places.set(key,city);}
 return city;
}

function recentPlan(points,now){
 const day=Math.floor(now/DAY)*DAY,first=points[0].at,last=points[2].at;
 if(first<day-7*DAY||last>now)return null;
 const region=weatherRegion(points[0]);
 return {status:'planned',indices:[0,0,0],url:'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({
  latitude:String(region.latitude),longitude:String(region.longitude),timezone:'GMT',hourly:WEATHER_FIELDS.join(','),
  wind_speed_unit:'ms',past_days:'7',forecast_days:'2'})};
}

/** Opt-in, selected ride only. Weather is requested at public city centers and
 * the result remains in this session. Missing or ambiguous cities stay missing. */
export async function fetchPublicPlaceWeather(id,checkpoints,{fetcher=fetch,signal,now=Date.now()}={}){
 if(!weatherRideId(id)||!Array.isArray(checkpoints))throw Error('Invalid ride');
 const raw={};let count=0,forecast=false;
 for(const kind of KINDS){
  if(signal?.aborted)throw Error('Cancelled');
  const p=checkpoints.find(c=>c.kind===kind),at=Date.parse(p?.at||'');
  if(!p||!Number.isFinite(at))continue;
  raw[kind+'At']=new Date(at).toISOString();
  const city=await publicCity(p,{fetcher,signal});if(!city)continue;
  const points=KINDS.map(k=>({kind:k,at,latitude:city.latitude,longitude:city.longitude}));
  let plan=planWeatherRequest(points,now);
  if(plan.status==='pending'){plan=recentPlan(points,now);if(!plan)continue;forecast=true;}
  if(plan.status!=='planned')continue;
  const responses=await fetchWeatherPlan(plan,{fetcher,signal});
  const place={countryCode:city.country,place:{name:city.name,municipality:city.name,region:city.region,source:'Open-Meteo / GeoNames'}};
  const value=buildEnvironmentColumns(points,[place,place,place],plan,responses);
  if(!['TemperatureC','WindSpeedMps','PrecipitationMm'].some(k=>Number.isFinite(value.raw['start'+k])))continue;
  for(const [key,v] of Object.entries(value.raw))if(key.startsWith('start'))raw[kind+key.slice(5)]=v;
  count++;
 }
 if(!count)return null;
 return {id,raw,weatherSource:{name:forecast?'Open-Meteo Forecast · plaatscentrum':'Open-Meteo ERA5 · plaatscentrum',
  url:'https://open-meteo.com/',estimated:true},locationBasis:'public-city-center'};
}
