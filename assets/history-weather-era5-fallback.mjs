import {HOUR_MS,DAY_MS,parseUtcInstant,ownLocation,finiteCoordinate,meteorologicalWindVector,vectorDirection,normalizeFromDegrees} from './history-enrichment-policy.mjs';

// Optional MODEL fallback only. It never replaces a station observation in the
// selector. All functions are pure: no provider calls, logs or persistent GPS.
export const ERA5_ATTRIBUTION=Object.freeze({provider:'Open-Meteo',dataset:'ERA5 reanalysis',source:'https://open-meteo.com/en/docs/historical-weather-api',license:'CC-BY-4.0',licenseUrl:'https://open-meteo.com/en/license',estimated:true,spatialResolutionDegrees:.25,temporalResolutionMinutes:60,notOnBikeSensors:true});
const fields=['temperature_2m','wind_speed_10m','wind_direction_10m','rain'];
const units=['°C','m/s','°','mm'];
const q=v=>Math.round(v*1000000)/1000000;
function roundedRepresentativeLocation(loc){
 // The provider receives only a regional grid representative, not original
 // coordinates. Increase longitude cell width at high latitude. At a pole the
 // longitude has no geographic meaning; collapse it entirely.
 const lat=q(Math.round(loc.latitude/.25)*.25),cos=Math.cos(Math.abs(lat)*Math.PI/180);
 const lonStep=cos<.002?360:Math.min(360,Math.ceil(1/cos)*.25);
 const lon=lonStep===360?0:q(((Math.round(loc.longitude/lonStep)*lonStep+180)%360+360)%360-180);
 return {latitude:lat,longitude:lon};
}
function utcDay(ms){return new Date(ms).toISOString().slice(0,10);}
export function planOptionalEra5Fallback({rideKind,checkpoint,missingStationResult,approval,asOf}){
 if(approval?.optionalModelFallback!==true||approval.externalCoarseWeatherCoordinates!==true||approval.nonCommercialWeatherApiUse!==true)throw new Error('Separate explicit model/location/noncommercial consent required');
 if(rideKind!=='outdoor')throw new Error('Actual outdoor ride locations required');
 if(missingStationResult!==true)throw new Error('Model fallback requires explicitly missing station result');
 if(!['start','midpoint','end'].includes(checkpoint?.kind))throw new Error('Explicit ride checkpoint required');
 const requestedAt=parseUtcInstant(checkpoint.at),now=parseUtcInstant(asOf),loc=ownLocation(checkpoint,approval);
 if(requestedAt<Date.UTC(1940,0,1)||Math.ceil(requestedAt/HOUR_MS)*HOUR_MS>now-5*DAY_MS)return {status:'unavailable',reason:'era5-archive-date-or-published-delay',source:ERA5_ATTRIBUTION};
 const region=roundedRepresentativeLocation(loc),first=Math.floor(requestedAt/HOUR_MS)*HOUR_MS,last=Math.ceil(requestedAt/HOUR_MS)*HOUR_MS;
 const query=new URLSearchParams({latitude:String(region.latitude),longitude:String(region.longitude),start_date:utcDay(first),end_date:utcDay(last),timezone:'GMT',models:'era5',hourly:fields.join(','),temperature_unit:'celsius',wind_speed_unit:'ms',precipitation_unit:'mm'});
 // The URL is strictly a transient request plan. Caller must not retain it in
 // activity history or logs. Provider terms disclose a 90-day webserver log
 // window which may contain the coarse coordinates; UI approval must say so.
 return {status:'planned',requestUrl:'https://archive-api.open-meteo.com/v1/archive?'+query,kind:checkpoint.kind,requestedAt:new Date(requestedAt).toISOString(),locationSource:loc.sourceKind,source:ERA5_ATTRIBUTION,oneRequestEstimate:true};
}
const valid=(v,lo,hi)=>finiteCoordinate(v,lo,hi)?v:null;
function archiveHour(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:00(?:Z)?$/.test(s))throw new Error('Expected UTC hourly archive timestamps');return parseUtcInstant(s.endsWith('Z')?s:s+'Z');
}
export function normalizeEra5ArchiveHourly(response){
 if(response?.error||response?.utc_offset_seconds!==0||!['GMT','UTC','Etc/GMT','Etc/UTC'].includes(response.timezone)||!response.hourly||!Array.isArray(response.hourly.time))throw new Error('Expected one UTC archive response');
 const h=response.hourly,times=h.time; if(times.length>400)throw new Error('Bounded archive window exceeded');
 for(let i=0;i<fields.length;i++)if(!Array.isArray(h[fields[i]])||h[fields[i]].length!==times.length||response.hourly_units?.[fields[i]]!==units[i])throw new Error('Unexpected archive field/unit: '+fields[i]);
 let prev=-Infinity;const samples=[];
 for(let i=0;i<times.length;i++){
  const atMs=archiveHour(times[i]);if(atMs<=prev||atMs%HOUR_MS!==0)throw new Error('Archive timestamps must be unique and increasing');prev=atMs;
  const speed=valid(h.wind_speed_10m[i],0,100),direction=valid(h.wind_direction_10m[i],0,360);
  samples.push({atMs,temperatureC:valid(h.temperature_2m[i],-90,65),windSpeedMps:speed,windVector:meteorologicalWindVector(speed,direction,direction===null?'missing':'known'),rainPreviousHourMm:valid(h.rain[i],0,1000)});
 }
 // Omit source coordinates, raw data, and request URL by design.
 return {source:ERA5_ATTRIBUTION,samples};
}
const lerp=(a,b,t)=>a===null||b===null?null:a+(b-a)*t;
const mixVector=(a,b,t)=>a&&b?{eastwardMps:lerp(a.eastwardMps,b.eastwardMps,t),northwardMps:lerp(a.northwardMps,b.northwardMps,t)}:null;
function interpolateInstant(samples,atMs){
 const i=samples.findIndex(s=>s.atMs>=atMs);if(i<0)return null;
 const b=samples[i];if(b.atMs===atMs)return {temperatureC:b.temperatureC,windSpeedMps:b.windSpeedMps,windVector:b.windVector};
 const a=samples[i-1];if(!a||b.atMs-a.atMs!==HOUR_MS)return null;
 const t=(atMs-a.atMs)/HOUR_MS;return {temperatureC:lerp(a.temperatureC,b.temperatureC,t),windSpeedMps:lerp(a.windSpeedMps,b.windSpeedMps,t),windVector:mixVector(a.windVector,b.windVector,t)};
}
export function estimateOptionalEra5At(normalized,requestedAt){
 const atMs=parseUtcInstant(requestedAt),samples=normalized?.samples;if(normalized?.source!==ERA5_ATTRIBUTION||!Array.isArray(samples))throw new Error('Use normalized model archive response');
 const instant=interpolateInstant(samples,atMs),hour=samples.find(s=>s.atMs===Math.ceil(atMs/HOUR_MS)*HOUR_MS);
 const rain=hour?.rainPreviousHourMm??null;
 return {kind:'optional-model-estimate-not-station-observation',requestedAt:new Date(atMs).toISOString(),source:ERA5_ATTRIBUTION,temperatureC:instant?.temperatureC??null,windSpeedMps:instant?.windSpeedMps??null,windVector:instant?.windVector??null,windFromDeg:vectorDirection(instant?.windVector),rainArchiveHour:rain===null?null:{amountMm:rain,intervalStart:new Date(hour.atMs-HOUR_MS).toISOString(),intervalEnd:new Date(hour.atMs).toISOString()},status:[instant?.temperatureC??null,instant?.windSpeedMps??null,rain].every(v=>v===null)?'missing':instant?.temperatureC!=null&&instant?.windSpeedMps!=null&&instant?.windVector&&rain!==null?'estimated':'partial'};
}

// Optional model-only interval aggregation; never mix these estimates with
// authentic station checkpoints. Partial hours allocate rain uniformly, a
// modeling assumption. Missing coverage remains unknown rather than dry/calm.
export function aggregateOptionalEra5Interval(normalized,startedAt,endedAt){
 if(normalized?.source!==ERA5_ATTRIBUTION||!Array.isArray(normalized.samples))throw new Error('Use normalized model archive response');
 const start=parseUtcInstant(startedAt),end=parseUtcInstant(endedAt),duration=end-start;if(duration<=0||duration>14*DAY_MS)throw new Error('Invalid bounded interval');
 const samples=normalized.samples,breaks=[start,...samples.filter(s=>s.atMs>start&&s.atMs<end).map(s=>s.atMs),end];
 let tempIntegral=0,tempCovered=0,speedIntegral=0,speedCovered=0,eastIntegral=0,northIntegral=0,vectorCovered=0,rain=0,rainCovered=0;
 for(let i=1;i<breaks.length;i++){
  const a=breaks[i-1],b=breaks[i],dt=b-a;if(dt>HOUR_MS)continue;
  const x=interpolateInstant(samples,a),y=interpolateInstant(samples,b);if(!x||!y)continue;
  if(x.temperatureC!==null&&y.temperatureC!==null){tempIntegral+=(x.temperatureC+y.temperatureC)*dt/2;tempCovered+=dt;}
  if(x.windSpeedMps!==null&&y.windSpeedMps!==null){speedIntegral+=(x.windSpeedMps+y.windSpeedMps)*dt/2;speedCovered+=dt;}
  if(x.windVector&&y.windVector){eastIntegral+=(x.windVector.eastwardMps+y.windVector.eastwardMps)*dt/2;northIntegral+=(x.windVector.northwardMps+y.windVector.northwardMps)*dt/2;vectorCovered+=dt;}
 }
 for(const row of samples){if(row.rainPreviousHourMm===null)continue;const overlap=Math.max(0,Math.min(end,row.atMs)-Math.max(start,row.atMs-HOUR_MS));if(overlap>0){rain+=row.rainPreviousHourMm*overlap/HOUR_MS;rainCovered+=overlap;}}
 const complete=covered=>Math.abs(covered-duration)<.001;
 const vec=complete(vectorCovered)?{eastwardMps:eastIntegral/duration,northwardMps:northIntegral/duration}:null;
 return {kind:'optional-model-interval-estimate-not-station-observation',source:ERA5_ATTRIBUTION,meanTemperatureC:complete(tempCovered)?tempIntegral/duration:null,meanWindSpeedMps:complete(speedCovered)?speedIntegral/duration:null,meanWindVector:vec,dominantWindFromDeg:vectorDirection(vec),rainMm:complete(rainCovered)?rain:null,rainPartialHourAssumption:'uniform-within-model-hour',coverage:{temperature:tempCovered/duration,windSpeed:speedCovered/duration,windVector:vectorCovered/duration,rain:rainCovered/duration},observedPortion:{temperatureMeanC:tempCovered?tempIntegral/tempCovered:null,windMeanMps:speedCovered?speedIntegral/speedCovered:null,estimatedRainMm:rainCovered?rain:null}};
}
