import {distanceKm,normalizeThreeCheckpoints,parseUtcInstant} from './history-enrichment-policy.mjs';
import {normalizeVerifiedGhcnHourly} from './history-station-weather.mjs?v=2';

export const NOAA_CATALOG_URL=new URL('./weather-public/noaa-ghcnh-stations-v1.json',import.meta.url);
export const NOAA_STATION_SOURCE='https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly';
const BASE='https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year';
const ID=/^[A-Z0-9]{2}[A-Z0-9-]{9}$/;
const MAX_FILE_BYTES=32*1024*1024;
const QC_ALL=new Set(['313','314','315','322','335','343','344','346']);
const QC_GOOD=new Set(['220','221','222','223','347','348']);
const numeric=s=>typeof s==='string'&&/^-?\d+(?:\.\d+)?$/.test(s)?Number(s):null;
const inRange=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const allQuality=(source,quality)=>(QC_ALL.has(source)&&['1','5'].includes(quality))||(QC_GOOD.has(source)&&quality==='1');
const samePosition=(a,b)=>Math.abs(a.latitude-b.latitude)<0.0001&&Math.abs(a.longitude-b.longitude)<0.0001;
const stationYearUrl=(id,year)=>{
 if(!ID.test(id)||!Number.isInteger(year)||year<1763||year>9998)throw Error('Invalid NOAA station year');
 return `${BASE}/${year}/psv/GHCNh_${id}_${year}.psv`;
};

/** Decode only documented, quality-passed values. Unknown source flags stay missing. */
export function decodeGhcnRow(row){
 const read=field=>{
  const source=row[field+'_Source_Code']||'',quality=row[field+'_Quality_Code']||'',code=row[field+'_Measurement_Code']||'';
  return {value:numeric(row[field]),source,code,accepted:allQuality(source,quality)};
 };
 const t=read('temperature'),w=read('wind_speed'),d=read('wind_direction'),p=read('precipitation');
 const field=(value,unit,accepted)=>({value,unit,quality:accepted?'accepted':'unknown'});
 const temp=field(t.value,'C',t.accepted&&!t.code&&inRange(t.value,-90,65));
 const speed=field(w.value,'m/s',w.accepted&&['','N','C','H','R','T','V'].includes(w.code)&&inRange(w.value,0,100));
 const direction=field(d.value,'deg',d.accepted&&['','N','C','H','R','T','V'].includes(d.code)&&inRange(d.value,1,360));
 if(d.accepted&&d.code==='V'){direction.quality='accepted';direction.status='variable';}
 // Routine FM15 reports carry the completed hourly total. Special reports can
 // contain a running total, so their precipitation is deliberately omitted.
 const trace=['T','2'].includes(p.code),precipOk=p.accepted&&row.precipitation_Report_Type==='FM15'&&
  (trace||(!p.code&&inRange(p.value,0,1000)));
 const precipitation={...field(trace?null:p.value,'mm',precipOk),periodMinutes:60,trace:precipOk&&trace};
 return {temperature:temp,windSpeed:speed,windDirection:direction,precipitation};
}

/** Stream a station/year file and keep only observations near requested times. */
export function createGhcnPsvDecoder(station,year,points,{maxOffsetMinutes=60}={}){
 if(!ID.test(station.id)||!Number.isInteger(year))throw Error('Invalid NOAA station');
 let columns=null,position=null,conflict=false;const observations=[];
 const required=['STATION','DATE','LATITUDE','LONGITUDE','ELEVATION','temperature','temperature_Quality_Code','temperature_Source_Code','temperature_Measurement_Code',
  'wind_speed','wind_speed_Quality_Code','wind_speed_Source_Code','wind_speed_Measurement_Code',
  'wind_direction','wind_direction_Quality_Code','wind_direction_Source_Code','wind_direction_Measurement_Code',
  'precipitation','precipitation_Quality_Code','precipitation_Source_Code','precipitation_Measurement_Code','precipitation_Report_Type'];
 function line(value){
  if(!value)return;
  const cells=value.replace(/\r$/,'').split('|');
  if(!columns){columns=Object.fromEntries(cells.map((c,i)=>[c,i]));if(required.some(k=>columns[k]===undefined))throw Error('Unexpected GHCNh schema');return;}
  const date=cells[columns.DATE];
  if(cells[columns.STATION]!==station.id||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(date||'')||Number(date.slice(0,4))!==year)return;
  let at;try{at=parseUtcInstant(date+'Z');}catch{return;}
  if(!points.some(p=>Math.abs(p.atMs-at)<=maxOffsetMinutes*60000))return;
  const row=Object.fromEntries(required.map(k=>[k,cells[columns[k]]||'']));
  const latitude=numeric(row.LATITUDE),longitude=numeric(row.LONGITUDE),elevation=numeric(row.ELEVATION);
  if(!inRange(latitude,-90,90)||!inRange(longitude,-180,180))return;
  const actual={latitude,longitude};
  // The catalogue is only a search hint. Confirm the location in the
  // observation file and reject moved or ambiguous station locations.
  if(distanceKm(actual,station)>2)return;
  if(position&&!samePosition(position,actual)){conflict=true;return;}
  position??={...actual,elevationM:inRange(elevation,-450,9000)?elevation:null};
  const decoded=decodeGhcnRow(row);
  if(decoded.temperature.quality!=='accepted'&&decoded.windSpeed.quality!=='accepted'&&decoded.precipitation.quality!=='accepted')return;
  observations.push(normalizeVerifiedGhcnHourly({stationId:station.id,observedAt:date+'Z',decodedSchema:'GHCNh-v1-verified-SI',datasetQuality:'validated',...decoded}));
 }
 function finish(){
  if(!columns||!position||conflict||!observations.length)return null;
  return {station:{provider:'NOAA_GHCNH',stationId:station.id,stationName:station.name,
   ...position,coverageStart:`${year}-01-01T00:00:00Z`,coverageEndExclusive:`${year+1}-01-01T00:00:00Z`},observations};
 }
 return {line,finish};
}

async function readStation(response,decoder){
 if(!response.ok||!response.body)return null;
 const size=Number(response.headers.get('content-length'));if(size>MAX_FILE_BYTES)throw Error('NOAA station file exceeds limit');
 const reader=response.body.getReader(),text=new TextDecoder('utf-8',{fatal:true});let bytes=0,pending='';
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   bytes+=value.byteLength;if(bytes>MAX_FILE_BYTES){await reader.cancel();throw Error('NOAA station file exceeds limit');}
   pending+=text.decode(value,{stream:true});let end;
   while((end=pending.indexOf('\n'))>=0){decoder.line(pending.slice(0,end));pending=pending.slice(end+1);}
   if(pending.length>100000)throw Error('NOAA row exceeds limit');
  }
  pending+=text.decode();if(pending)decoder.line(pending);
 }finally{reader.releaseLock();}
 return decoder.finish();
}

let cataloguePromise=null;
async function catalogue(read){
 if(!cataloguePromise){
  const p=(async()=>{
   const response=await read(NOAA_CATALOG_URL,{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('NOAA station catalogue unavailable');
   const data=await response.json();
   if(data.schema!=='noaa-ghcnh-station-index-v1'||!Array.isArray(data.stations)||data.stations.length>50000)throw Error('Unexpected NOAA station catalogue');
   return data.stations.map(([id,latitude,longitude,elevationM,name])=>({id,latitude,longitude,elevationM,name}))
    .filter(s=>ID.test(s.id)&&inRange(s.latitude,-90,90)&&inRange(s.longitude,-180,180)&&typeof s.name==='string'&&s.name.length>0&&s.name.length<=120);
  })();
  cataloguePromise=p;try{return await p;}catch(e){if(cataloguePromise===p)cataloguePromise=null;throw e;}
 }
 return cataloguePromise;
}

/** Only station ID and year leave the device, after separate explicit consent. */
export async function loadGlobalStationWeather(ride,kinds,approval,{read=fetch,maxDistanceKm=60,maxOffsetMinutes=60,isActive=()=>true}={}){
 if(approval?.globalStationRequests!==true||approval?.localLocationUse!==true)throw Error('Explicit NOAA station consent required');
 if(!isActive())throw Error('Account or view changed');
 const {points}=normalizeThreeCheckpoints(ride,approval);
 if(!Array.isArray(kinds)||kinds.some(k=>!['start','midpoint','end'].includes(k)))throw Error('Invalid checkpoint selection');
 if(!inRange(maxDistanceKm,1,100)||!inRange(maxOffsetMinutes,5,120))throw Error('Invalid NOAA lookup bounds');
 const stations=await catalogue(read),selected=points.filter(p=>kinds.includes(p.kind)),requests=new Map(),found=[];
 function request(station,year){
  if(!isActive())return Promise.resolve(null);
  const key=station.id+':'+year;
  if(!requests.has(key)){
   const task=(async()=>{
    try{
     const response=await read(stationYearUrl(station.id,year),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
     const result=await readStation(response,createGhcnPsvDecoder(station,year,selected,{maxOffsetMinutes}));
     return isActive()?result:null;
    }catch{return null;}
   })();requests.set(key,task);
  }
  return requests.get(key);
 }
 await Promise.all(selected.map(async point=>{
  const nearby=stations.map(s=>({s,d:distanceKm(point,s)})).filter(({s,d})=>d<=maxDistanceKm&&
   (point.elevationM===null||s.elevationM===null||Math.abs(point.elevationM-s.elevationM)<=500))
   .sort((a,b)=>a.d-b.d||a.s.id.localeCompare(b.s.id)).slice(0,3);
  const year=new Date(point.atMs).getUTCFullYear();
  for(const {s} of nearby){
   const result=await request(s,year);if(!result)continue;
   const d=distanceKm(point,result.station),height=result.station.elevationM;
   if(d>maxDistanceKm||(point.elevationM!==null&&height!==null&&Math.abs(point.elevationM-height)>500))continue;
   if(result.observations.some(o=>Math.abs(Date.parse(o.observedAt)-point.atMs)<=maxOffsetMinutes*60000)){found.push(result);break;}
  }
 }));
 const unique=[...new Set(found)];
 return {stations:unique.map(x=>x.station),observations:unique.flatMap(x=>x.observations),requested:requests.size};
}
