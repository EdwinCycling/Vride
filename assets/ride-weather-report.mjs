import {beaufortFromKmh,windChillC} from './strava-enrichment-columns.mjs';

export const WEATHER_KINDS=Object.freeze(['start','midpoint','end']);
const number=(v,min=-Infinity,max=Infinity)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
const text=v=>typeof v==='string'&&v.trim()?v.trim():null;
const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?v:null;
const kmh=v=>v===null?null:v*3.6;
export const weatherRideId=v=>typeof v==='string'&&/^strava-export-[1-9]\d{0,29}$/.test(v);

/** Saved model columns represent hourly estimates at original GPS checkpoints. */
export function modelWeatherReport(record){
 const raw=record?.raw;if(!raw||!timestamp(raw.startAt))return null;
 return {source:'model',modelName:text(record.weatherSource?.name)||'Open-Meteo ERA5',checkpoints:WEATHER_KINDS.map(kind=>{
  const get=(name,min,max)=>number(raw[kind+name],min,max);
  const speed=get('WindSpeedMps',0,120),temperatureC=get('TemperatureC',-90,65);
  return {kind,at:timestamp(raw[kind+'At']),place:text(raw[kind+'Place']),municipality:text(raw[kind+'Municipality']),
   region:text(raw[kind+'Region']),country:text(raw[kind+'CountryCode']),placeSource:text(raw[kind+'PlaceSource']),
   placeDistanceKm:get('PlaceDistanceKm',0,100),temperatureC,feelsLikeC:get('FeelsLikeC',-100,75),
   humidityPct:get('HumidityPct',0,100),windKmh:kmh(speed),windFromDeg:get('WindFromDeg',0,360),
   gustKmh:kmh(get('GustMps',0,150)),precipitationMm:get('PrecipitationMm',0,1000),
   precipitationHourEnd:timestamp(raw[kind+'PrecipitationHourEnd']),weatherCode:get('WeatherCode',0,99),
   windBft:beaufortFromKmh(kmh(speed)),windChillC:windChillC(temperatureC,kmh(speed))};
 })};
}

/** A nearby station observation is dated by its own observation time. */
export function stationWeatherReport(checkpoints,points=[]){
 if(!Array.isArray(checkpoints)||!checkpoints.some(c=>c&&(text(c.geoPlace)||text(c.geoCity)||c.precipitationTrace===true||[c.temperatureC,c.windSpeedKmh,c.precipitationMm].some(v=>number(v)!==null))))return null;
 return {source:'station',checkpoints:WEATHER_KINDS.map(kind=>{
  const c=checkpoints.find(p=>p?.kind===kind)||{},temperatureC=number(c.temperatureC,-90,65),windKmh=number(c.windSpeedKmh,0,432);
  const point=points.find(p=>p?.kind===kind&&Number.isSafeInteger(p.at));
  return {kind,at:point?new Date(point.at).toISOString():timestamp(c.ridePointAt),observedAt:timestamp(c.weatherObservedAt),place:text(c.geoPlace),municipality:text(c.geoCity),
   region:text(c.geoState),country:text(c.geoCountry),placeSource:text(c.geoSource),station:text(c.weatherStationName),
   stationDistanceKm:number(c.weatherStationDistanceKm,0,1000),temperatureC,windKmh,windFromDeg:number(c.windFromDeg,0,360),
   precipitationMm:number(c.precipitationMm,0,1000),precipitationPeriodMinutes:number(c.precipitationPeriodMinutes,0,1440),
   precipitationTrace:c.precipitationTrace===true,windBft:beaufortFromKmh(windKmh),windChillC:windChillC(temperatureC,windKmh)};
 })};
}

const codes=new Map([[0,'clear'],[1,'mostly-clear'],[2,'partly-cloudy'],[3,'overcast'],[45,'fog'],[48,'fog'],
 [51,'drizzle'],[53,'drizzle'],[55,'drizzle'],[56,'freezing-drizzle'],[57,'freezing-drizzle'],
 [61,'rain'],[63,'rain'],[65,'rain'],[66,'freezing-rain'],[67,'freezing-rain'],[71,'snow'],[73,'snow'],[75,'snow'],[77,'snow'],
 [80,'rain-showers'],[81,'rain-showers'],[82,'rain-showers'],[85,'snow-showers'],[86,'snow-showers'],[95,'thunderstorm'],[96,'thunderstorm-hail'],[99,'thunderstorm-hail']]);
export const weatherCondition=code=>codes.get(code)??null;
export function windCompass(degrees){const d=number(degrees,0,360);return d===null?null:['N','NNO','NO','ONO','O','OZO','ZO','ZZO','Z','ZZW','ZW','WZW','W','WNW','NW','NNW'][Math.round(d/22.5)%16];}

/** Strava's average temperature describes a whole ride, not a checkpoint. */
export function summarizeStravaTemperatures(records,rows){
 const days=new Map((rows||[]).filter(r=>weatherRideId(r?.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.day||'')).map(r=>[r.id,r.day]));
 const seen=new Set(),months=new Map();let total=0;
 for(const r of records||[]){const day=days.get(r?.id),temperature=number(r?.metadata?.averageTemperatureC,-100,75);
  if(!day||temperature===null||seen.has(r.id))continue;seen.add(r.id);total++;
  const month=day.slice(0,7);if(!months.has(month))months.set(month,{month,rides:0,sum:0});
  const b=months.get(month);b.rides++;b.sum+=temperature;
 }
 return {rides:total,months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(b=>({...b,temperatureC:b.sum/b.rides}))};
}

/** Independent model samples are grouped by their UTC start month. Rain is
 * reported as wet checkpoints, never added across overlapping model hours. */
export function summarizeModelWeather(records){
 const seen=new Set(),months=new Map(),temperatureBands=[0,0,0,0,0],windBands=[0,0,0];let total=0;
 for(const r of records||[]){if(!weatherRideId(r?.id)||seen.has(r.id))continue;const report=modelWeatherReport(r);if(!report)continue;
  if(!report.checkpoints.some(p=>p.temperatureC!==null||p.windKmh!==null||p.precipitationMm!==null))continue;
  seen.add(r.id);const start=report.checkpoints[0].at,month=new Date(start).toISOString().slice(0,7);
  if(!months.has(month))months.set(month,{month,rides:0,temperatureSum:0,temperatureCount:0,windSum:0,windCount:0,wet:0,rainCount:0});
  const b=months.get(month);b.rides++;total++;
  for(const p of report.checkpoints){if(p.temperatureC!==null){b.temperatureSum+=p.temperatureC;b.temperatureCount++;
    temperatureBands[p.temperatureC<0?0:p.temperatureC<10?1:p.temperatureC<20?2:p.temperatureC<30?3:4]++;}
   if(p.windKmh!==null){b.windSum+=p.windKmh;b.windCount++;windBands[p.windBft<=2?0:p.windBft<=4?1:2]++;}
   if(p.precipitationMm!==null){b.rainCount++;if(p.precipitationMm>0)b.wet++;}}
 }
 const finish=b=>({...b,temperatureC:b.temperatureCount?b.temperatureSum/b.temperatureCount:null,windKmh:b.windCount?b.windSum/b.windCount:null});
 return {rides:total,temperatureBands,windBands,months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(finish)};
}

/** Station measurements are grouped by ride month. Do not combine them with
 * model estimates or add precipitation periods that may overlap. */
export function summarizeStationWeather(records,rows){
 const days=new Map((rows||[]).filter(r=>weatherRideId(r?.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.day||'')).map(r=>[r.id,r.day]));
 const seen=new Set(),months=new Map();let total=0;
 for(const r of records||[]){const day=days.get(r?.id),report=stationWeatherReport(r?.checkpoints);
  if(!day||!report||seen.has(r.id)||!report.checkpoints.some(p=>p.temperatureC!==null||p.windKmh!==null||p.precipitationMm!==null||p.precipitationTrace))continue;seen.add(r.id);total++;
  const month=day.slice(0,7);if(!months.has(month))months.set(month,{month,rides:0,temperatureSum:0,temperatureCount:0,windSum:0,windCount:0,wet:0,rainCount:0});
  const b=months.get(month);b.rides++;
  for(const p of report.checkpoints){if(p.temperatureC!==null){b.temperatureSum+=p.temperatureC;b.temperatureCount++;}
   if(p.windKmh!==null){b.windSum+=p.windKmh;b.windCount++;}
   if(p.precipitationMm!==null||p.precipitationTrace){b.rainCount++;if(p.precipitationTrace||p.precipitationMm>0)b.wet++;}}
 }
 return {rides:total,months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(b=>({...b,
  temperatureC:b.temperatureCount?b.temperatureSum/b.temperatureCount:null,windKmh:b.windCount?b.windSum/b.windCount:null}))};
}
