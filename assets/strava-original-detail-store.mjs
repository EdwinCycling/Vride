import {readActivityStorage,ACTIVITY_STORAGE_KEY,isStravaImport} from './strava-history-store.mjs?v=1';
const SOURCE='user-supplied-strava-original-file',safePick=(row,keys)=>Object.fromEntries(keys.filter(k=>row?.[k]!==undefined).map(k=>[k,row[k]]));
const channels={distanceMeters:[0,1e7],power:[0,5000],speed:[0,216],cadence:[0,300],heartRate:[1,300],elevation:[-1000,10000]};
export const canAttachStravaOriginal=activity=>isStravaImport(activity)&&['strava-export','strava-api'].includes(activity?.source)&&/^[1-9]\d{0,29}$/.test(String(activity.stravaActivityId||''))&&activity.id===`strava-export-${activity.stravaActivityId}`&&Array.isArray(activity.samples)&&activity.samples.length===0&&!activity.stravaOriginalDetails;
export function addOriginalDetailToRide(activity,plan){
 if(!canAttachStravaOriginal(activity)||plan?.targetId!==activity.id||plan.status!=='ready'||plan.sourceKind!==SOURCE||plan.summaryPreserved!==true||plan.sourceDetails?.geometryRetained!==false||plan.sourceDetails?.summaryPreserved!==true||!['gpx','tcx','fit'].includes(plan.sourceDetails?.format)||!Array.isArray(plan.samples)||plan.samples.length<2||plan.samples.length>80000||plan.sourceDetails.sampleCount!==plan.samples.length)throw Error('Original file is not a confirmed match to this summary, or details already exist. Nothing saved.');
 const first=Date.parse(plan.samples[0]?.recordedAt),samples=[];let prior=-Infinity,previousSegment=-1;
 for(const row of plan.samples){const time=Date.parse(row?.recordedAt),elapsed=row?.elapsed,segment=row?.segment;if(!Number.isFinite(first)||!Number.isFinite(time)||!Number.isFinite(elapsed)||elapsed<0||Math.abs(elapsed-(time-first)/1000)>.001||time<=prior||!Number.isSafeInteger(segment)||segment<0||segment<previousSegment)throw Error('Invalid original recorded timestamp. Nothing saved.');prior=time;previousSegment=segment;
  const sample={recordedAt:new Date(time).toISOString(),elapsed,segment};for(const [key,[min,max]] of Object.entries(channels)){const value=row[key];if(value!=null&&(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max))throw Error('Invalid original recorded metric. Nothing saved.');sample[key]=value??null;}samples.push(sample);
 }
 const d=plan.sourceDetails,details=safePick(d,['format','sourceKind','recordedStart','recordedEnd','fileStart','sampleClock','sampleCount','recordedDurationSeconds','fileDistanceMeters','distanceBasis','gpxDistanceDerived','geometryRetained','summaryPreserved']);details.coverage=Object.fromEntries(Object.keys(channels).map(k=>[k,samples.filter(s=>s[k]!=null).length]));details.validation=safePick(plan.validation,['startDifferenceSeconds','durationDifferenceSeconds','distanceDifferenceMeters']);
 // The CSV summary is retained verbatim; only validated real measurements and
 // location-free provenance are attached. No filename, XML, lat/lon, grade or
 // new summary metrics are persisted. Missing sensor values remain null.
 return {...activity,samples,...(activity.source==='strava-api'?{stravaApi:{...activity.stravaApi,summaryOnly:false}}:{stravaExport:{...activity.stravaExport,detailsAvailable:true,summaryOnly:false}}),stravaOriginalDetails:details};
}
export function estimateOriginalDetailStorage(rides,activity,plan){const updated=addOriginalDetailToRide(activity,plan),json=JSON.stringify(rides.map(r=>r?.id===activity.id?updated:r)),estimatedBytes=json.length*2;return {estimatedBytes,fits:estimatedBytes<=5*1024*1024&&new TextEncoder().encode(json).byteLength<=8*1024*1024};}
export function commitStravaOriginalDetails({storage,owner,getOwner,targetId,planFor,key=ACTIVITY_STORAGE_KEY}){
 if(!owner||owner!==getOwner())throw Error('Your account changed. No details saved.');const {raw,rides}=readActivityStorage(storage,key),matches=rides.filter(r=>r?.id===targetId);if(matches.length!==1||!canAttachStravaOriginal(matches[0]))throw Error('Selected activity is missing or already has original details. Nothing saved.');
 const activity=matches[0],updated=addOriginalDetailToRide(activity,planFor(activity)),serialized=JSON.stringify(rides.map(r=>r===activity?updated:r));
 if(owner!==getOwner()||storage.getItem(key)!==raw)throw Error('Your account or saved rides changed. Preview again. Nothing saved.');if(serialized.length*2>5*1024*1024||new TextEncoder().encode(serialized).byteLength>8*1024*1024)throw Error('Original detail exceeds conservative history storage capacity. Nothing saved.');
 storage.setItem(key,serialized);return {activity:updated,samples:updated.samples.length};
}
