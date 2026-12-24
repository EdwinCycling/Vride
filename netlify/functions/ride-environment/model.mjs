import {createHash} from 'node:crypto';

export const ENV_VERSION='original-gps-geonames-era5-v1';
export const RIDE_ID=/^strava-export-[1-9]\d{0,29}$/;
export const HASH=/^[a-f0-9]{64}$/;
export const UID=/^[A-Za-z0-9_-]{1,128}$/;
const HOUR=3600000,DAY=24*HOUR,MAX_BYTES=8388608;
const digest=s=>createHash('sha256').update(s).digest('hex');
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const fail=()=>{throw Object.assign(Error('Original GPS integrity or coverage invalid'),{invalidSource:true});};

/** Verify the complete, activated owner-supplied original before using any point.
 * Select real recorded samples nearest the elapsed-time midpoint. */
export function originalEnvironmentPoints(header,manifest,chunks){
 if(!header||header.rideType!=='outdoor'||!['strava-api','user-supplied-strava-bulk-export'].includes(header.source)||
  !HASH.test(header.payloadHash??'')||!HASH.test(header.gpsHash??'')||!manifest||manifest.state!=='ready'||
  manifest.source!=='user-supplied-original-gps'||!['gpx','tcx','fit'].includes(manifest.format)||
  manifest.basePayloadHash!==header.payloadHash||manifest.baseGpsGeneration!==(header.gpsEraseGeneration??0)||
  manifest.gpsHash!==header.gpsHash||manifest.pointCount!==header.gpsPointCount||
  !Number.isInteger(manifest.pointCount)||manifest.pointCount<3||manifest.pointCount>80000||
  !Number.isInteger(manifest.chunkCount)||manifest.chunkCount<1||manifest.chunkCount>44||
  !Number.isInteger(manifest.segmentCount)||manifest.segmentCount<1||manifest.segmentCount>40000||
  !Array.isArray(chunks)||chunks.length!==manifest.chunkCount||
  !Number.isSafeInteger(manifest.firstRecordedMs)||!Number.isSafeInteger(manifest.lastRecordedMs)||
  manifest.firstRecordedMs<0||manifest.lastRecordedMs<=manifest.firstRecordedMs||
  manifest.lastRecordedMs-manifest.firstRecordedMs>14*DAY)fail();
 const midpoint=manifest.firstRecordedMs+(manifest.lastRecordedMs-manifest.firstRecordedMs)/2;
 let first=null,last=null,middle=null,prior=-Infinity,previousSegment=-1,count=0,bytes=0;const segmentCounts=[];
 const hashes=[];
 for(let i=0;i<chunks.length;i++){
  const c=chunks[i];if(c?.index!==i||typeof c.value!=='string'||Buffer.byteLength(c.value)>196608||
   !HASH.test(c.sha256??'')||digest(c.value)!==c.sha256)fail();
  bytes+=Buffer.byteLength(c.value);if(bytes>MAX_BYTES)fail();hashes.push(c.sha256);
  let rows;try{rows=JSON.parse(c.value);}catch{fail();}
  if(!Array.isArray(rows)||rows.length!==c.pointCount)fail();
  for(const row of rows){
   if(!Array.isArray(row)||row.length!==4)fail();const [segment,latitude,longitude,at]=row;
   if(!Number.isInteger(segment)||segment<0||segment<previousSegment||segment>previousSegment+1||
    !finite(latitude,-85.05112878,85.05112878)||!finite(longitude,-180,180)||!Number.isSafeInteger(at)||at<=prior||++count>80000)fail();
   const p={latitude,longitude,at};first??=p;last=p;prior=at;previousSegment=segment;segmentCounts[segment]=(segmentCounts[segment]||0)+1;
   if(at>manifest.firstRecordedMs&&at<manifest.lastRecordedMs&&(!middle||Math.abs(at-midpoint)<Math.abs(middle.at-midpoint)))middle=p;
  }
 }
 if(count!==manifest.pointCount||bytes!==manifest.byteLength||segmentCounts.length!==manifest.segmentCount||segmentCounts.some(n=>n<2)||
  first?.at!==manifest.firstRecordedMs||last?.at!==manifest.lastRecordedMs||!middle||
  Math.abs(middle.at-midpoint)>Math.max(60000,Math.min(15*60000,(last.at-first.at)*.1))||
  digest(header.payloadHash+'\n'+manifest.format+'\n'+hashes.join('\n'))!==header.gpsHash)fail();
 return [{kind:'start',...first},{kind:'midpoint',...middle},{kind:'end',...last}];
}

export {WEATHER_FIELDS,WEATHER_SOURCE,weatherRegion,planWeatherRequest,buildEnvironmentColumns,fetchWeatherPlan} from '../../../assets/ride-environment-weather.mjs';
