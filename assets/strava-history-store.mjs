export const ACTIVITY_STORAGE_KEY='icsa-activities-v1';
export const isStravaImport=a=>a?.source==='strava-export'||String(a?.id||'').startsWith('strava-export-');
export const rideHistoryKind=a=>isStravaImport(a)?(a.rideType==='indoor'?'indoor':'outdoor'):'vride';
export const canUploadRide=a=>!!a&&!isStravaImport(a);
const fields=['id','source','stravaActivityId','rideType','startedAt','endedAt','routeName','distanceMeters','durationSeconds','elapsedSeconds','movingSeconds','pausedSeconds','ascentMeters','descentMeters','maxElevationMeters','workKj','calories'];
const metrics=['averagePower','maximumPower','averageSpeedKmh','maximumSpeedKmh','averageCadence','maximumCadence','averageHeartRate','maximumHeartRate','weightedAveragePower'];
const provenance=['sourceRow','activityType','sportType','durationBasis','timezone','calendarTimezone','units','effectiveUnits','sourceDateText','sourceKind','detailsAvailable','endedAtDerived','summaryOnly'];
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
function persistedRide(row){
 if(row?.source!=='strava-export'||!/^\d+$/.test(String(row.stravaActivityId))||row.id!==`strava-export-${row.stravaActivityId}`||!['indoor','outdoor'].includes(row.rideType))throw new Error('Invalid imported activity. No rides added.');
 // The raw export remains in the user's own file. This normal-history record
 // stores only normalized cycling aggregate values and provenance (no raw CSV,
 // filename, description, coordinates, photos, health sample or fabricated GPS).
 return {...pick(row,fields),samples:[],summaryMetrics:pick(row.summaryMetrics,metrics),stravaExport:{...pick(row.stravaExport,provenance),detailsAvailable:false}};
}
export function readActivityStorage(storage,key=ACTIVITY_STORAGE_KEY){const raw=storage.getItem(key);if(raw===null)return {raw,rides:[]};let rides;try{rides=JSON.parse(raw)}catch{throw new Error('Existing ride history is unreadable. No rides added.');}if(!Array.isArray(rides))throw new Error('Existing ride history is unreadable. No rides added.');return {raw,rides};}
export function commitStravaImport({storage,owner,getOwner,plan,otherActivities=[],key=ACTIVITY_STORAGE_KEY}){
 if(!owner||owner!==getOwner())throw new Error('Your account changed. No rides added.');
 const {raw,rides}=readActivityStorage(storage,key),result=plan([...rides,...otherActivities]);
 const ids=new Set(rides.map(r=>r?.id)),external=new Set(rides.map(r=>String(r?.stravaActivityId||'')).filter(Boolean)),added=[];
 for(const row of result.imports||[]){const candidate=persistedRide(row);if(ids.has(candidate.id)||external.has(String(candidate.stravaActivityId)))continue;ids.add(candidate.id);external.add(String(candidate.stravaActivityId));added.push(candidate);}
 if(owner!==getOwner()||storage.getItem(key)!==raw)throw new Error('Your account or saved rides changed. Please preview again; no rides added.');
 if(added.length){const value=JSON.stringify([...rides,...added]);if(value.length*2>5*1024*1024||new TextEncoder().encode(value).byteLength>8*1024*1024)throw new Error('Ride history exceeds account storage limit. No rides added.');storage.setItem(key,value);}
 return {added:added.length,records:added,result};
}
