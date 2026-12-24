import {parseKnmiHourlyAscii,createHistoricalObservationStore} from './history-station-weather.mjs';
import {validateUtcDay} from './history-enrichment-policy.mjs';
const BASE='https://cdn.knmi.nl/knmi/map/page/klimatologie/gegevens/uurgegevens/';
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b)))].map(n=>n.toString(16).padStart(2,'0')).join('');
/** Load a fixed predownloaded public pack, not a rider's requested station/date.
 * `readPublicAsset` must read local/same-origin public build artifacts only; no
 * account identifiers, ride data, coordinates, or provider links accepted. */
export async function loadKnmiPublicPack(manifest,readPublicAsset){
 if(manifest?.provider!=='KNMI'||manifest.license!=='CC-BY-4.0'||!/^\d{3}$/.test(manifest.stationId)||!/^[a-f0-9]{64}$/.test(manifest.sourceSha256)||!['validated','provisional'].includes(manifest.datasetQuality)||!Array.isArray(manifest.days)||manifest.days.length<1||manifest.days.length>31)throw Error('Invalid public KNMI pack');
 const re=new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}uurgeg_${manifest.stationId}_(\\d{4})-(\\d{4})\\.zip$`),source=manifest.sourceUrl?.match(re);if(!source||Number(source[2])-Number(source[1])!==9)throw Error('Unverified public archive path');
 const seen=new Set(),observations=[],cachedKeys=[];
 for(const row of manifest.days){validateUtcDay(row.day);const year=+row.day.slice(0,4);if(year<+source[1]||year>+source[2]||row.path!==`knmi-${manifest.stationId}-${row.day.replaceAll('-','')}.csv`||!/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isInteger(row.rowCount)||row.rowCount<0||row.rowCount>24||seen.has(row.day))throw Error('Invalid public day entry');seen.add(row.day);
  const raw=await readPublicAsset(row.path);const data=typeof raw===`string`?raw.replace(/\r\n/g,`\n`):raw;if(typeof data!=='string'||data.length>12000||await hash(data)!==row.sha256)throw Error('Public station pack checksum mismatch');const parsed=parseKnmiHourlyAscii(data,{datasetQuality:manifest.datasetQuality});if(parsed.rejectedRows||parsed.observations.length!==row.rowCount)throw Error('Unexpected public station row count');const dayMs=validateUtcDay(row.day),times=new Set();for(const o of parsed.observations){const ms=Date.parse(o.observedAt);if(o.stationId!==manifest.stationId||!(ms>dayMs&&ms<=dayMs+86400000)||times.has(ms))throw Error('Unexpected public station timestamp');times.add(ms);observations.push(o);}cachedKeys.push(`KNMI:${manifest.stationId}:${row.day}`);
 }
 return {synthetic:false,observationStore:createHistoricalObservationStore(observations),observations,cachedKeys,source:{provider:'KNMI',license:manifest.license,sourceUrl:manifest.sourceUrl,sourceSha256:manifest.sourceSha256,datasetQuality:manifest.datasetQuality}};
}
