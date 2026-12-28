/** The projected coordinates are virtual engine coordinates, not physical GPS.
 * Libya4, provenance documented with OSM bbox query and NASA CERES.
 */
export const SAHARA_VIRTUAL_ROUTE='sahara-native-v2';
export const LEGACY_SAHARA_VIRTUAL_ROUTE='sahara-dunes-v1';
export const SAHARA_BOUNDS=Object.freeze({south:28.05,west:22.30,north:28.68,east:22.98});
const anchor={lat:28.365,lon:22.64};
const metrePerLatitude=Math.PI*6371008.8/180;
const metrePerLongitude=metrePerLatitude*Math.cos(anchor.lat*Math.PI/180);
const OWNER=/^[A-Za-z0-9_-]{1,128}$/;
const ID=/^ride-\d{13}$/;
const MAX=2500, MAX_XML=900000;
export const virtualMapAllowed=(prefs,owner)=>typeof owner==='string'&&OWNER.test(owner)&&prefs?.stravaVirtualMap===true&&prefs.stravaVirtualMapOwner===owner;
export const nativeVirtualRide=a=>!!a&&ID.test(String(a.id||''))&&(!a.source||a.source==='vride')&&!a.stravaActivityId&&a.rideType!=='outdoor'&&!a.gpxRoutePoints?.length&&Math.abs(Date.parse(a.startedAt)-Number(a.id.slice(5)))<=1000;
const finiteOrNull=v=>Number.isFinite(v)?v:null;
export function saharaVirtualOffset(world,origin={x:0,z:0}){
 if(![world?.x,world?.z,origin?.x,origin?.z].every(Number.isFinite))return null;
 const x=world.x-origin.x,z=world.z-origin.z;
 return Math.hypot(x,z)<=200000?[Math.round(x),Math.round(z)]:null;
}
export function saharaVirtualPosition(p){
 if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))return null;
 const lat=anchor.lat-p[1]/metrePerLatitude,lon=anchor.lon+p[0]/metrePerLongitude;
 return lat>=SAHARA_BOUNDS.south+.002&&lat<=SAHARA_BOUNDS.north-.002&&lon>=SAHARA_BOUNDS.west+.002&&lon<=SAHARA_BOUNDS.east-.002?{lat,lon}:null;
}
/** Capture a separate minimal compact trace. No regular telemetry mutation, no guessed endpoints. */
export function createVirtualTraceRecorder({owner,rideId,startedAt,maxSamples=MAX,intervalSeconds=5}={}){
 let records=[],interval=intervalSeconds,last=null,invalid=!OWNER.test(owner||'')||!ID.test(rideId||'')||!Number.isFinite(Date.parse(startedAt));
 return { add(sample,position){
   if(invalid)return;
   const offset=saharaVirtualOffset(position);
   if(!offset||!Number.isFinite(sample?.elapsed)||!Number.isFinite(sample?.distanceMeters)){invalid=true;return;}
   const row=[sample.elapsed,sample.distanceMeters,...offset,finiteOrNull(sample.elevation),finiteOrNull(sample.power),finiteOrNull(sample.heartRate),finiteOrNull(sample.cadence)];
   if(last&&(row[0]<last[0]||row[1]<last[1])){invalid=true;return;}
   if(last&&row[0]===last[0]){if(row[1]!==last[1]||row[2]!==last[2]||row[3]!==last[3])invalid=true;return;}
   last=row;
   if(records.length&&row[0]-records.at(-1)[0]<interval)return;
   records.push(row);
   // Reserve one slot for the genuine most recent recorded sample.
   if(records.length>=maxSamples){records=records.filter((_,i)=>i%2===0);interval*=2;}
 }, finish(currentOwner){
   if(invalid||currentOwner!==owner||!last||!records.length)return null;
   const rows=records.at(-1)===last?records.slice():[...records,last];
   return rows.length>=2&&rows.length<=maxSamples?{method:SAHARA_VIRTUAL_ROUTE,owner,rideId,startedAt,rows}:null;
 } };
}
const rowValid=r=>Array.isArray(r)&&r.length===8&&r.slice(0,4).every(Number.isFinite)&&r[0]>=0&&r[0]<=86400&&r[1]>=0&&r[1]<=2000000&&Math.hypot(r[2],r[3])<=200000&&r.slice(4).every(v=>v===null||Number.isFinite(v))&&
 (r[4]===null||Math.abs(r[4])<=10000)&&(r[5]===null||r[5]>=0&&r[5]<=5000)&&(r[6]===null||r[6]>=0&&r[6]<=250)&&(r[7]===null||r[7]>=0&&r[7]<=300);
function projectTrace(rows){
 const offsets=rows.map(r=>r.slice(2,4));let positions=offsets.map(saharaVirtualPosition);
 if(positions.some(p=>!p)){
  const xs=offsets.map(p=>p[0]),zs=offsets.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  positions=offsets.map(([x,z])=>saharaVirtualPosition([x-cx,z-cz]));
 }
 return positions.some(p=>!p)||new Set(positions.map(p=>p.lat.toFixed(7)+','+p.lon.toFixed(7))).size<2?null:positions;
}
const XML='<?xml version="1.0" encoding="UTF-8"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking">';
const END='</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
/** A canonical, one-activity, one-lap TCX reconstructed from the owner's actual captured trace. */
export function mappedTcxFromRide(a,owner){
 if(!nativeVirtualRide(a)||typeof owner!=='string'||!OWNER.test(owner))return null;
 const t=a.virtualSaharaTrace,rows=t?.rows;
 if(t?.method!==SAHARA_VIRTUAL_ROUTE||t.owner!==owner||t.rideId!==a.id||t.startedAt!==a.startedAt||!a.endedAt||
  !Array.isArray(rows)||rows.length<2||rows.length>MAX||rows.some(r=>!rowValid(r)))return null;
 const duration=a.durationSeconds,distance=a.distanceMeters,start=Date.parse(a.startedAt);
 if(!Number.isFinite(duration)||duration<=0||duration>86400||!Number.isFinite(distance)||distance<=0||distance>2000000)return null;
 if(rows[0][0]>10||rows[0][1]>150||Math.abs(rows.at(-1)[0]-duration)>10||Math.abs(rows.at(-1)[1]-distance)>150)return null;
 if(rows.some((r,i)=>i>0&&(r[0]<=rows[i-1][0]||r[1]<rows[i-1][1]||r[0]-rows[i-1][0]>65)))return null;
 const positions=projectTrace(rows);if(!positions)return null;
 const iso=new Date(start).toISOString();
 const points=rows.map((r,i)=>{
  const p=positions[i],time=new Date(start+r[0]*1000).toISOString(),alt=r[4]===null?'':'<AltitudeMeters>'+r[4].toFixed(1)+'</AltitudeMeters>';
  const hr=r[6]>0?'<HeartRateBpm><Value>'+Math.round(r[6])+'</Value></HeartRateBpm>':'';
  const cadence=r[7]===null?'':'<Cadence>'+Math.round(r[7])+'</Cadence>';
  const power=r[5]===null?'':'<Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Watts>'+Math.round(r[5])+'</Watts></TPX></Extensions>';
  return '<Trackpoint><Time>'+time+'</Time><Position><LatitudeDegrees>'+p.lat.toFixed(7)+'</LatitudeDegrees><LongitudeDegrees>'+p.lon.toFixed(7)+'</LongitudeDegrees></Position>'+alt+'<DistanceMeters>'+Math.round(r[1])+'</DistanceMeters>'+hr+cadence+power+'</Trackpoint>';
 }).join('');
 const tcx=XML+'<Id>'+iso+'</Id><Lap StartTime="'+iso+'"><TotalTimeSeconds>'+duration.toFixed(1)+'</TotalTimeSeconds><DistanceMeters>'+Math.round(distance)+'</DistanceMeters><Track>'+points+END;
 return tcx.length<=MAX_XML&&validSaharaTcx(tcx,SAHARA_VIRTUAL_ROUTE)?tcx:null;
}
// Restricted grammar for precisely the generated TCX, not a generic XML parser. Every Trackpoint
// is independently validated and all characters must be consumed. No alternate namespace,
// extra coordinate, entity, annotation, or unknown element/attribute can survive.
const TIMESTAMP='\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z';
const number='-?\\d+\\.\\d+';
const pointPattern=new RegExp('^<Trackpoint><Time>('+TIMESTAMP+')</Time><Position><LatitudeDegrees>('+number+')</LatitudeDegrees><LongitudeDegrees>('+number+')</LongitudeDegrees></Position>(?:<AltitudeMeters>'+number+'</AltitudeMeters>)?<DistanceMeters>(\\d+)</DistanceMeters>(?:<HeartRateBpm><Value>\\d+</Value></HeartRateBpm>)?(?:<Cadence>\\d+</Cadence>)?(?:<Extensions><TPX xmlns="http://www\\.garmin\\.com/xmlschemas/ActivityExtension/v2"><Watts>\\d+</Watts></TPX></Extensions>)?</Trackpoint>$');
const headerPattern=new RegExp('^<Id>('+TIMESTAMP+')</Id><Lap StartTime="('+TIMESTAMP+')"><TotalTimeSeconds>\\d+\\.\\d+</TotalTimeSeconds><DistanceMeters>\\d+</DistanceMeters><Track>');
export function validSaharaTcx(tcx,marker){
 if(marker!==SAHARA_VIRTUAL_ROUTE||typeof tcx!=='string'||tcx.length>MAX_XML||!tcx.startsWith(XML)||!tcx.endsWith(END))return false;
 const body=tcx.slice(XML.length,-END.length),header=body.match(headerPattern);
 if(!header||header[1]!==header[2]||!Number.isFinite(Date.parse(header[1])))return false;
 const track=body.slice(header[0].length),parts=track.match(/<Trackpoint>[^]*?<\/Trackpoint>/g)||[];
 if(parts.length<2||parts.length>MAX||parts.join('')!==track)return false;
 let prevTime=-Infinity,prevDistance=-1;const positions=new Set();
 for(const part of parts){
  const m=pointPattern.exec(part);if(!m)return false;
  const time=Date.parse(m[1]),lat=+m[2],lon=+m[3],distance=+m[4];
  if(!Number.isFinite(time)||time<=prevTime||distance<prevDistance||lat<=SAHARA_BOUNDS.south||lat>=SAHARA_BOUNDS.north||lon<=SAHARA_BOUNDS.west||lon>=SAHARA_BOUNDS.east)return false;
  prevTime=time;prevDistance=distance;positions.add(m[2]+','+m[3]);
 }
 return positions.size>=2;
}
// Ordinary upload cannot carry raw GPS or XML indirection. App-generated downloads contain no GPS.
export function ordinaryTcxHasCoordinates(tcx){return typeof tcx!=='string'||/<\s*!|<\s*\?(?!xml\b)|(?:<\/?\s*|\s)(?:[\w.-]+:)?(?:position|lat(?:itude(?:degrees)?)?|lon(?:gitude(?:degrees)?)?|lng|latlng|coordinates|gps)\b/i.test(tcx);}
export function stravaSaharaPayload(a,ordinary,{owner,prefs}={}){
 const base={id:a.id,name:a.routeName,tcx:ordinary};
 if(!virtualMapAllowed(prefs,owner))return base;
 const tcx=mappedTcxFromRide(a,owner);
 return tcx?{...base,tcx,virtualRoute:SAHARA_VIRTUAL_ROUTE}:base;
}

/** An optional map must never turn a valid ordinary ride save into a failed save.
 * Preserve the original storage contract and remove only the optional new trace before retry. */
export function persistNativeWithOptionalTrace({activity,activities,persist,maxBytes=8*1024*1024}={}){
 if(!activity?.virtualSaharaTrace)return persist();
 try{if(new TextEncoder().encode(JSON.stringify(activities)).length>maxBytes)delete activity.virtualSaharaTrace;}
 catch{delete activity.virtualSaharaTrace;}
 if(persist())return true;
 if(!activity.virtualSaharaTrace)return false;
 delete activity.virtualSaharaTrace;
 return persist();
}
