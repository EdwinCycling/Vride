import {HOUR_MS,DAY_MS,parseUtcInstant,validateUtcDay,coordinatePair,finiteCoordinate,normalizeThreeCheckpoints,distanceKm,unitSphere,chordSquared,meteorologicalWindVector,normalizeFromDegrees,vectorDirection} from './history-enrichment-policy.mjs';
import {stravaOwnerLocation} from './history-strava-geo-policy.mjs';

// No fetch or storage here. Caller loads official, versioned station files after
// consent, and passes forward only station IDs and calendar dates, never ride GPS.
export const STATION_PROVIDERS=Object.freeze({
 KNMI:Object.freeze({label:'KNMI hourly ground-station observations',url:'https://www.knmi.nl/nederland-nu/klimatologie/uurgegevens',license:'CC-BY-4.0',licenseUrl:'https://dataplatform.knmi.nl/dataset/hourly-in-situ-meteorological-observations-validated-1-0'}),
 DWD:Object.freeze({label:'DWD CDC historical archive (adapted; QN 3 or 10)',url:'https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/',license:'CC-BY-4.0',licenseUrl:'https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf'}),
 NOAA_GHCNH:Object.freeze({label:'NOAA NCEI Global Historical Climatology Network-hourly v1',url:'https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly',license:'CC0-1.0',citation:'Menne et al. (2023), GHCNh, subset used, NOAA NCEI, https://doi.org/10.25921/jp3d-3v19'})
});
const DEFAULT_RULES=Object.freeze({maxDistanceKm:60,maxElevationDeltaM:500,maxTimeOffsetMinutes:60,maxStationsPerCheckpoint:3,allowProvisional:false,preferNearestStation:false});
const STATUS=Object.freeze(['known','calm','variable','missing']);
const validProvider=p=>Object.hasOwn(STATION_PROVIDERS,p);
function stationId(provider,id){
 // The identifier is a public station ID, not arbitrary text or a URL.
 if(!validProvider(provider)||typeof id!=='string'||(provider==='KNMI'?!/^\d{3}$/.test(id):provider==='DWD'?!/^\d{5}$/.test(id):!/^[A-Z0-9]{2}[A-Z0-9-]{9}$/.test(id)))throw new Error('Invalid public station ID');return id;
}
const text=(v,max=120)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
const nullableNum=(v,lo,hi)=>finiteCoordinate(v,lo,hi)?v:null;
function rulesWith(overrides={}){
 const o={...DEFAULT_RULES,...overrides};
 for(const [k,min,max] of [['maxDistanceKm',1,100],['maxElevationDeltaM',10,1000],['maxTimeOffsetMinutes',5,120],['maxStationsPerCheckpoint',1,6]])if(!finiteCoordinate(o[k],min,max))throw new Error('Invalid station selection bound: '+k);
 if(!Number.isInteger(o.maxStationsPerCheckpoint)||typeof o.allowProvisional!=='boolean'||typeof o.preferNearestStation!=='boolean')throw new Error('Invalid station selection policy');return o;
}
function normalizeStationCatalog(stations){
 if(!Array.isArray(stations))throw new Error('Station catalogue must be an array');
 const out=[],epochs=new Map();
 for(const row of stations){
  const provider=row?.provider,id=stationId(provider,row?.stationId),name=text(row?.stationName);if(!name)throw new Error('Station name required');
  const coverageStartMs=parseUtcInstant(row.coverageStart),coverageEndMs=parseUtcInstant(row.coverageEndExclusive);
  if(!(coverageEndMs>coverageStartMs))throw new Error('Station coverage must have a verified bounded date range');
  const coordinates=coordinatePair(row);
  // Repeated station IDs may represent separate historical station epochs;
  // never use a current station location for a ride outside its valid period.
  const candidate={provider,stationId:id,stationName:name,...coordinates,elevationM:nullableNum(row.elevationM,-450,9000),coverageStartMs,coverageEndMs};
  const key=`${provider}:${id}`;if(!epochs.has(key))epochs.set(key,[]);epochs.get(key).push(candidate);out.push(candidate);
 }
 for(const locations of epochs.values()){locations.sort((a,b)=>a.coverageStartMs-b.coverageStartMs);for(let i=1;i<locations.length;i++)if(locations[i].coverageStartMs<locations[i-1].coverageEndMs)throw new Error('Overlapping station location epochs');}
 return out;
}
const CATALOG_TAG=Symbol('station-catalogue');
const OBSERVATION_TAG=Symbol('station-observation-index');
function stationKdBuild(points,depth=0){
 if(!points.length)return null;const axis=depth%3;points.sort((a,b)=>a.xyz[axis]-b.xyz[axis]||a.stationId.localeCompare(b.stationId)||a.coverageStartMs-b.coverageStartMs);const i=points.length>>1;
 return {p:points[i],axis,left:stationKdBuild(points.slice(0,i),depth+1),right:stationKdBuild(points.slice(i+1),depth+1)};
}
// Compile once per downloaded station catalogue, not once per activity. The
// index contains PUBLIC station positions/epochs only, no queried ride GPS.
export function createHistoricalStationCatalog(stations){
 const normalized=normalizeStationCatalog(stations),tree=stationKdBuild(normalized.map(s=>Object.freeze({...s,xyz:Object.freeze(unitSphere(s.latitude,s.longitude))})));
 function range(point,maxKm){
  const xyz=unitSphere(point.latitude,point.longitude),radius=(2*Math.sin(maxKm/(2*6371.0088)))**2,found=[];
  function walk(node){if(!node)return;const delta=xyz[node.axis]-node.p.xyz[node.axis];if(chordSquared(node.p.xyz,xyz)<=radius)found.push(node.p);const first=delta<0?node.left:node.right,second=delta<0?node.right:node.left;walk(first);if(delta*delta<=radius)walk(second);}walk(tree);return found;
 }
 return Object.freeze({[CATALOG_TAG]:true,count:normalized.length,range});
}
function asCatalog(stations,stationCatalog){if(stationCatalog?.[CATALOG_TAG]===true)return stationCatalog;if(stationCatalog!==undefined)throw new Error('Unverified station catalogue index');return createHistoricalStationCatalog(stations);}
function parseDecimalCell(raw,lo,hi,scale=1){
 const v=String(raw??'').trim();if(!/^-?\d+(?:\.\d+)?$/.test(v))return null;
 const n=Number(v)*scale;return finiteCoordinate(n,lo,hi)?n:null;
}
function knmiTime(day,hour){
 const m=String(day).match(/^(\d{4})(\d{2})(\d{2})$/);if(!m||!/^(?:0?[1-9]|1\d|2[0-4])$/.test(String(hour)))throw new Error('Invalid KNMI UTC hour');
 return new Date(validateUtcDay(`${m[1]}-${m[2]}-${m[3]}`)+Number(hour)*HOUR_MS).toISOString();
}
function windFields(speed,from,flag){
 if(speed===null)return {windSpeedMps:null,windFromDeg:null,windDirectionStatus:'missing',windVector:null};
 if(speed===0)return {windSpeedMps:0,windFromDeg:null,windDirectionStatus:'calm',windVector:meteorologicalWindVector(0,null,'calm')};
 const direction=flag==='known'&&finiteCoordinate(from,0,360)?normalizeFromDegrees(from):null;
 const status=direction!==null?'known':flag==='variable'?'variable':'missing';
 return {windSpeedMps:speed,windFromDeg:direction,windDirectionStatus:status,windVector:meteorologicalWindVector(speed,direction,status)};
}
function precipitationFields(amount,periodMinutes,trace=false,{rainObserved=null,snowObserved=null}={}){
 const period=Number.isInteger(periodMinutes)&&periodMinutes>0&&periodMinutes<=1440?periodMinutes:null;
 if(period===null||(!trace&&amount===null))return null;
 // 'Precipitation' is a station gauge total, not necessarily liquid rain. A trace
 // is below instrument resolution and deliberately has no fabricated zero total.
 return {amountMm:trace?null:amount,periodMinutes:period,trace:!!trace,traceUpperBoundMm:trace ? .05 : null,kind:'total-precipitation',rainObserved:typeof rainObserved==='boolean'?rainObserved:null,snowObserved:typeof snowObserved==='boolean'?snowObserved:null};
}
const KNMI_FLAG=v=>{const x=String(v??'').trim();return x==='1'?true:x==='0'?false:null;};
const KNMI_SOURCE='KNMI hourly station archive (ASCII)';
export function parseKnmiHourlyAscii(txt,{datasetQuality}={}){
 if(typeof txt!=='string'||!['validated','provisional'].includes(datasetQuality))throw new Error('KNMI data quality provenance required');
 let header=null,rejectedRows=0;const observations=[];
 for(const original of txt.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const line=original.trim();if(!line)continue;
  if(line.startsWith('#')){
   const names=line.slice(1).split(',').map(s=>s.trim());
   if(names[0]==='STN'&&names.includes('YYYYMMDD')&&names.includes('HH'))header=names;
   continue;
  }
  if(!header){
   const names=line.split(',').map(s=>s.trim());
   if(names[0]==='STN'&&names.includes('YYYYMMDD')&&names.includes('HH')){header=names;continue;}
   throw new Error('Missing KNMI column header');
  }
  const cells=line.split(',').map(s=>s.trim());if(cells.length!==header.length){rejectedRows++;continue;}
  const row=Object.fromEntries(header.map((k,i)=>[k,cells[i]]));
  try{
   const id=stationId('KNMI',row.STN),observedAt=knmiTime(row.YYYYMMDD,row.HH),temp=parseDecimalCell(row.T,-90,65,.1),speed=parseDecimalCell(row.FF,0,100,.1);
   const direction=parseDecimalCell(row.DD,0,990);const flag=direction===990?'variable':direction!==null&&direction>=1&&direction<=360?'known':'missing';
   const rainCell=String(row.RH??'').trim(),trace=rainCell==='-1',total=trace?null:parseDecimalCell(row.RH,0,1000,.1);
   observations.push({provider:'KNMI',recordSchema:'knmi-hourly-ascii-v1',stationId:id,observedAt,datasetQuality,source:KNMI_SOURCE,temperatureC:temp,measurementContext:{temperatureHeightM:1.5,windAveragingMinutes:10,phenomenaPeriodMinutes:60},phenomena:{rainObserved:KNMI_FLAG(row.R),snowObserved:KNMI_FLAG(row.S)},...windFields(speed,direction,flag),precipitation:precipitationFields(total,60,trace,{rainObserved:KNMI_FLAG(row.R),snowObserved:KNMI_FLAG(row.S)})});
  }catch{rejectedRows++;}
 }
 if(!header)throw new Error('Missing KNMI column header');
 return {observations,rejectedRows,attribution:STATION_PROVIDERS.KNMI};
}

// DWD historical-only fixed normalized source rows. QN 3 (automatic checks and
// corrections), QN 10 (complete quality checks/corrections) accepted; other
// quality levels, missing cells and -999 are unknown. Row time is UTC (not CET).
export function parseDwdFixedHourly(text){
 const l=text.split('\n');if(l.shift()!=='STATION,UTC,QN_T,T,QN_W,F,D,QN_R,R1')throw Error('Invalid DWD public archive header');const observations=[];let rejectedRows=0;
 const accepted=(q,v,lo,hi)=>['3','10'].includes(q)?parseDecimalCell(v,lo,hi):null;
 for(const row of l){if(!row)continue;try{const cells=row.split(',');if(cells.length!==9)throw Error('Invalid DWD row');const [id,ts,qt,t,qw,w,d,qr,r]=cells;stationId('DWD',id);const m=ts.match(/^(\d{4})(\d{2})(\d{2})([01]\d|2[0-3])$/);if(!m)throw Error('Invalid DWD UTC timestamp');const observedAt=new Date(validateUtcDay(`${m[1]}-${m[2]}-${m[3]}`)+Number(m[4])*HOUR_MS).toISOString();const speed=accepted(qw,w,0,100),direction=accepted(qw,d,0,360),amount=accepted(qr,r,0,1000);
 observations.push({provider:'DWD',recordSchema:'dwd-hourly-fixed-v1',stationId:id,observedAt,datasetQuality:'validated',source:'DWD CDC hourly historical station observations (adapted)',temperatureC:accepted(qt,t,-90,65),measurementContext:{temperatureHeightM:null,windAveragingMinutes:60,phenomenaPeriodMinutes:null},phenomena:{rainObserved:null,snowObserved:null},...windFields(speed,direction,direction!==null&&direction>0?'known':'missing'),precipitation:precipitationFields(amount,60)});
 }catch{rejectedRows++;}}
 return {observations,rejectedRows,attribution:STATION_PROVIDERS.DWD};
}

// GHCNh has heterogeneous sources/quality codes. This contract accepts only an
// already decoded row with explicit SI units and explicit per-element QC policy.
// A raw PSV/parquet decoder must be validated against the official versioned
// parameter/flag documentation first; unknown flags are NOT guessed or trusted.
export function normalizeVerifiedGhcnHourly(row){
 const id=stationId('NOAA_GHCNH',row?.stationId);parseUtcInstant(row?.observedAt);
 if(row.decodedSchema!=='GHCNh-v1-verified-SI'||!['validated','provisional'].includes(row.datasetQuality))throw new Error('GHCNh verified decoder provenance required');
 const accepted=(field,unit,lo,hi)=>field?.quality==='accepted'&&field.unit===unit?nullableNum(field.value,lo,hi):null;
 const temp=accepted(row.temperature,'C',-90,65),speed=accepted(row.windSpeed,'m/s',0,100),direction=accepted(row.windDirection,'deg',0,360);
 const dirStatus=row.windDirection?.quality==='accepted'&&row.windDirection.status==='variable'?'variable':direction!==null?'known':'missing';
 const precip=accepted(row.precipitation,'mm',0,1000),trace=row.precipitation?.quality==='accepted'&&row.precipitation.unit==='mm'&&row.precipitation.trace===true;
 // GHCNh totals can have different periods and underlying measurement/source
 // codes; only an explicitly decoded period is accepted. No assumed one-hour total.
 const precipField=precipitationFields(precip,row.precipitation?.periodMinutes,trace,{rainObserved:row.rainObserved?.quality==='accepted'?row.rainObserved.value:null,snowObserved:row.snowObserved?.quality==='accepted'?row.snowObserved.value:null});
 if(trace&&precipField){precipField.amountMm=null;precipField.trace=true;precipField.traceUpperBoundMm=nullableNum(row.precipitation.traceUpperBoundMm,0,1);}
 return {provider:'NOAA_GHCNH',recordSchema:'ghcnh-v1-verified-SI',stationId:id,observedAt:new Date(parseUtcInstant(row.observedAt)).toISOString(),datasetQuality:row.datasetQuality,source:'NOAA GHCNh v1 verified SI decoded row',temperatureC:temp,measurementContext:{temperatureHeightM:nullableNum(row.measurementContext?.temperatureHeightM,0,20),windAveragingMinutes:nullableNum(row.measurementContext?.windAveragingMinutes,0,120),phenomenaPeriodMinutes:nullableNum(row.measurementContext?.phenomenaPeriodMinutes,0,1440)},phenomena:{rainObserved:row.rainObserved?.quality==='accepted'&&typeof row.rainObserved.value==='boolean'?row.rainObserved.value:null,snowObserved:row.snowObserved?.quality==='accepted'&&typeof row.snowObserved.value==='boolean'?row.snowObserved.value:null},...windFields(speed,direction,dirStatus),precipitation:precipField};
}

function stationCandidates(point,catalog,policy){
 return catalog.range(point,policy.maxDistanceKm).flatMap(s=>{
  if(point.atMs<s.coverageStartMs||point.atMs>=s.coverageEndMs)return [];
  const distance=distanceKm(point,s),elevationDelta=point.elevationM!==null&&s.elevationM!==null?Math.abs(point.elevationM-s.elevationM):null;
  if(distance>policy.maxDistanceKm||(elevationDelta!==null&&elevationDelta>policy.maxElevationDeltaM))return [];
  const baseScore=distance+(elevationDelta===null?4:elevationDelta/100);
  return [{station:s,distance,elevationDelta,baseScore}];
 }).sort((a,b)=>a.baseScore-b.baseScore||a.distance-b.distance||a.station.provider.localeCompare(b.station.provider)||a.station.stationId.localeCompare(b.station.stationId));
}
const day=t=>new Date(t).toISOString().slice(0,10);
function calendarDays(from,to){const start=Math.floor(from/DAY_MS)*DAY_MS,stop=Math.floor(to/DAY_MS)*DAY_MS,out=[];for(let t=start;t<=stop;t+=DAY_MS)out.push(day(t));return out;}
export function planStationArchiveRequests({ride,stations,stationCatalog,approval,rules,checkpointKinds=['start','midpoint','end'],alreadyCachedKeys=[]}){
 if(approval?.stationArchiveLookup!==true)throw new Error('Station archive lookup consent required');
 const {points}=normalizeThreeCheckpoints(ride,approval),catalog=asCatalog(stations,stationCatalog),policy=rulesWith(rules);const requests=new Map();
 if(!Array.isArray(checkpointKinds)||checkpointKinds.some(k=>!['start','midpoint','end'].includes(k))||!Array.isArray(alreadyCachedKeys))throw new Error('Invalid unresolved checkpoint/cache input');
 const cached=new Set(alreadyCachedKeys);
 for(const point of points.filter(p=>checkpointKinds.includes(p.kind))){
  let requestedStations=0;
  for(const {station:s} of stationCandidates(point,catalog,policy)){
   // DWD evidence is loaded only as a fixed complete local pack, never queried by ride date.
   if(s.provider==='DWD')continue;
   let needsRequest=false;
   const offset=policy.maxTimeOffsetMinutes*60000;
   // KNMI HH=24 belongs to the previous reported calendar day. Include a one
   // hour guard BEFORE the earliest candidate time. NOAA files are station-year.
   const days=calendarDays(point.atMs-offset-(s.provider==='KNMI'?HOUR_MS:0),point.atMs+offset);
   for(const date of days){
    const period=s.provider==='KNMI'?date:date.slice(0,4),cacheKey=`${s.provider}:${s.stationId}:${period}`;
    if(cached.has(cacheKey))continue;needsRequest=true;
    if(!requests.has(cacheKey))requests.set(cacheKey,{provider:s.provider,stationId:s.stationId,period,cacheKey,periodType:s.provider==='KNMI'?'station-utc-reported-day':'station-year',...(s.provider==='KNMI'?{variables:['T','DD','FF','RH','R','S']}:{}),source:STATION_PROVIDERS[s.provider].url});
   }
   if(needsRequest&&++requestedStations>=policy.maxStationsPerCheckpoint)break;
  }
 }
 // Public station file coordinates and personal activity identifiers are absent.
 return [...requests.values()];
}
function sanitizedObservation(row){
 if(!validProvider(row?.provider)||!['validated','provisional'].includes(row.datasetQuality)||row.recordSchema!==(row.provider==='KNMI'?'knmi-hourly-ascii-v1':row.provider==='DWD'?'dwd-hourly-fixed-v1':'ghcnh-v1-verified-SI'))throw new Error('Unverified station observation');
 const provider=row.provider,id=stationId(provider,row.stationId),observedAt=new Date(parseUtcInstant(row.observedAt)).toISOString();
 const temp=nullableNum(row.temperatureC,-90,65),windSpeed=nullableNum(row.windSpeedMps,0,100),dir=nullableNum(row.windFromDeg,0,360),status=STATUS.includes(row.windDirectionStatus)?row.windDirectionStatus:'missing';
 const p=row.precipitation;let precipitation=null;
 if(p&&Number.isInteger(p.periodMinutes)&&p.periodMinutes>0&&p.periodMinutes<=1440){
  const amount=nullableNum(p.amountMm,0,1000),trace=p.trace===true;
  if(trace||amount!==null){precipitation={amountMm:trace?null:amount,periodMinutes:p.periodMinutes,trace,traceUpperBoundMm:trace?nullableNum(p.traceUpperBoundMm,0,1):null,kind:'total-precipitation',rainObserved:typeof p.rainObserved==='boolean'?p.rainObserved:null,snowObserved:typeof p.snowObserved==='boolean'?p.snowObserved:null};}
 }
 return {provider,stationId:id,observedAt,datasetQuality:row.datasetQuality,temperatureC:temp,measurementContext:{temperatureHeightM:nullableNum(row.measurementContext?.temperatureHeightM,0,20),windAveragingMinutes:nullableNum(row.measurementContext?.windAveragingMinutes,0,120),phenomenaPeriodMinutes:nullableNum(row.measurementContext?.phenomenaPeriodMinutes,0,1440)},phenomena:{rainObserved:typeof row.phenomena?.rainObserved==='boolean'?row.phenomena.rainObserved:null,snowObserved:typeof row.phenomena?.snowObserved==='boolean'?row.phenomena.snowObserved:null},...windFields(windSpeed,dir,status),precipitation};
}
function observationIndex(rows){
 if(!Array.isArray(rows))throw new Error('Observations must be decoded archival rows');
 const byTime=new Map(),conflicts=new Set();let rejected=0;
 for(const row of rows){try{const obs=sanitizedObservation(row),k=`${obs.provider}:${obs.stationId}:${obs.observedAt}`;
   if(conflicts.has(k))continue;
   if(byTime.has(k)&&JSON.stringify(byTime.get(k))!==JSON.stringify(obs)){byTime.delete(k);conflicts.add(k);continue;}
   byTime.set(k,obs);
 }catch{rejected++;}}
 const byStation=new Map();for(const obs of byTime.values()){
  const key=`${obs.provider}:${obs.stationId}`;if(!byStation.has(key))byStation.set(key,[]);byStation.get(key).push(Object.freeze({...obs,windVector:obs.windVector?Object.freeze(obs.windVector):null,precipitation:obs.precipitation?Object.freeze(obs.precipitation):null,phenomena:Object.freeze(obs.phenomena),measurementContext:Object.freeze(obs.measurementContext),atMs:parseUtcInstant(obs.observedAt)}));
 }
 for(const records of byStation.values())records.sort((a,b)=>a.atMs-b.atMs);
 return {byStation,rejected,conflicts:conflicts.size};
}
// Reuse a public station/hour cache across an import batch. No user identity,
// coordinates or activity IDs are kept in this index.
export function createHistoricalObservationStore(rows){
 const compiled=observationIndex(rows);
 return Object.freeze({[OBSERVATION_TAG]:true,rejected:compiled.rejected,conflicts:compiled.conflicts,window(provider,id,from,to){return observationsInWindow(compiled.byStation.get(`${provider}:${id}`)||[],from,to);}});
}
function asObservationStore(observations,observationStore){if(observationStore?.[OBSERVATION_TAG]===true)return observationStore;if(observationStore!==undefined)throw new Error('Unverified observation index');return createHistoricalObservationStore(observations);}
function observationsInWindow(records,from,to){
 let a=0,b=records.length;while(a<b){const m=(a+b)>>1;if(records[m].atMs<from)a=m+1;else b=m;}
 let end=a;while(end<records.length&&records[end].atMs<=to)end++;return records.slice(a,end);
}
function metricsMissing(obs){return [obs.temperatureC===null?'temperature':null,obs.windSpeedMps===null?'wind-speed':null,obs.windSpeedMps>0&&obs.windDirectionStatus==='missing'?'wind-direction':null,obs.precipitation===null?'precipitation':null].filter(Boolean);}
export function selectStationWeatherForRide({ride,stations,stationCatalog,observations,observationStore,approval,rules}){
 const {points,midpointDefinition}=normalizeThreeCheckpoints(ride,approval);
 return selectStationWeatherForPoints({points,midpointDefinition,stations,stationCatalog,observations,observationStore,rules});
}
/** Use only the selected owner's time-aligned Strava checkpoints. No location
 * is sent to a station provider and no missing midpoint is inferred. */
export function selectStravaStationWeather({locations,stations,stationCatalog,observations,observationStore,rules}){
 if(!Array.isArray(locations)||!locations.length||locations.length>3)throw Error('Invalid Strava weather checkpoints');
 const order=['start','midpoint','end'];let previous=-1,previousKind=-1;
 const points=locations.map(location=>{
  const p=stravaOwnerLocation(location,{stravaOwnerPlaceUse:true}),kind=order.indexOf(p.kind);
  if(kind<=previousKind||!Number.isSafeInteger(p.at)||p.at<=previous)throw Error('Invalid Strava weather timestamps');
  previous=p.at;previousKind=kind;return {...p,atMs:p.at,elevationM:null};
 });
 if(points.at(-1).atMs-points[0].atMs>14*DAY_MS)throw Error('Strava weather window too large');
 return selectStationWeatherForPoints({points,midpointDefinition:'elapsed-time-route-sample',stations,stationCatalog,observations,observationStore,rules});
}
function selectStationWeatherForPoints({points,midpointDefinition,stations,stationCatalog,observations,observationStore,rules}){
 const catalog=asCatalog(stations,stationCatalog),policy=rulesWith(rules),decoded=asObservationStore(observations,observationStore);
 const checkpoints=points.map(point=>{
  const candidates=stationCandidates(point,catalog,policy),qualifying=[];
  for(const c of candidates){const s=c.station;
   const window=policy.maxTimeOffsetMinutes*60000;
   for(const obs of decoded.window(s.provider,s.stationId,point.atMs-window,point.atMs+window)){
    const at=obs.atMs,timeDeltaMinutes=(at-point.atMs)/60000;
    if(Math.abs(timeDeltaMinutes)>policy.maxTimeOffsetMinutes||at<s.coverageStartMs||at>=s.coverageEndMs||(!policy.allowProvisional&&obs.datasetQuality!=='validated'))continue;
    const missing=metricsMissing(obs);if(obs.temperatureC===null&&obs.windSpeedMps===null&&obs.precipitation===null)continue;
    const score=c.baseScore+Math.abs(timeDeltaMinutes)*.65+missing.length*24+(obs.datasetQuality==='provisional'?12:0);
    qualifying.push({c,obs,missing,timeDeltaMinutes,score});
   }
  }
  const top=qualifying.sort((a,b)=>(policy.preferNearestStation?a.c.distance-b.c.distance||Math.abs(a.timeDeltaMinutes)-Math.abs(b.timeDeltaMinutes)||a.missing.length-b.missing.length:a.score-b.score)||Math.abs(a.timeDeltaMinutes)-Math.abs(b.timeDeltaMinutes)||(a.timeDeltaMinutes>0?1:0)-(b.timeDeltaMinutes>0?1:0)||a.c.distance-b.c.distance||a.obs.stationId.localeCompare(b.obs.stationId))[0];
  const base={kind:point.kind,requestedAt:new Date(point.atMs).toISOString(),locationSource:point.sourceKind};
  if(!top)return {...base,status:'missing',reason:candidates.length?'no-quality-observation-within-policy':'no-station-within-coverage-distance-elevation',station:null,observation:null};
  const {c,obs,missing,timeDeltaMinutes}=top,s=c.station;
  return {...base,status:missing.length?'partial':'observed',missing,
   station:{provider:s.provider,id:s.stationId,name:s.stationName,distanceKm:point.sourceKind==='user-original-file'?Math.round(c.distance*10)/10:Math.round(c.distance),distanceBasis:point.sourceKind==='user-original-file'?'original-file-location':point.sourceKind==='strava-owner-api'?'strava-shared-location':'confirmed-coarse-location',elevationM:s.elevationM,elevationDifferenceM:c.elevationDelta===null?null:Math.round(c.elevationDelta)},
   observation:{observedAt:obs.observedAt,timeOffsetMinutes:Math.round(timeDeltaMinutes*10)/10,datasetQuality:obs.datasetQuality,temperatureC:obs.temperatureC,windSpeedMps:obs.windSpeedMps,windFromDeg:obs.windFromDeg,windDirectionStatus:obs.windDirectionStatus,windVector:obs.windVector,precipitation:obs.precipitation,phenomena:obs.phenomena,measurementContext:obs.measurementContext},
   attribution:STATION_PROVIDERS[s.provider]};
 });
 return {kind:'nearest-station-observations',notOnBikeSensors:true,midpointDefinition,checkpoints,qualityAudit:{rejectedObservations:decoded.rejected,conflictingObservationKeys:decoded.conflicts},sampleSummary:summarizeThreeStationSamples(checkpoints)};
}
export function summarizeThreeStationSamples(checkpoints){
 // Equal weighting of the THREE observed checkpoints only; not a route-time
 // integral. The preceding-hour precipitation totals may overlap, so never sum
 // them into a fabricated total ride rainfall amount.
 const obs=checkpoints.map(c=>c.observation),temps=obs.map(o=>o?.temperatureC??null),speeds=obs.map(o=>o?.windSpeedMps??null),vectors=obs.map(o=>o?.windVector??null);
 const mean=values=>values.length===3&&values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0)/3:null;
 const vec=vectors.length===3&&vectors.every(Boolean)?{eastwardMps:vectors.reduce((a,b)=>a+b.eastwardMps,0)/3,northwardMps:vectors.reduce((a,b)=>a+b.northwardMps,0)/3}:null;
 return {kind:'equal-weight-checkpoint-samples-not-ride-average',meanTemperatureC:mean(temps),meanWindSpeedMps:mean(speeds),meanWindVector:vec,dominantWindFromDeg:vectorDirection(vec),temperatureSampleCount:temps.filter(Number.isFinite).length,windSampleCount:speeds.filter(Number.isFinite).length,precipitationSampleCount:obs.filter(o=>o?.precipitation!==null&&o?.precipitation!==undefined).length,rideRainTotalMm:null};
}
