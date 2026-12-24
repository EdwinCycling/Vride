import {readFitUnsignedField} from './vendor/fit-file-parser-raw-7.1.0.mjs';
/** Original source altitude only. Null is not sea level. No model, ellipsoid conversion, interpolation or smoothing. */
export const ELEVATION_SOURCE=Object.freeze({gpx:'gpx-ele',tcx:'tcx-altitude-meters',fit:'fit-record-altitude',fitEnhanced:'fit-record-enhanced-altitude'});
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=-12000&&v<=10000;
const missing=()=>({elevationMeters:null,elevationSource:null});
function measured(m,source){return valid(m)?{elevationMeters:m,elevationSource:source}:missing();}
/** GPX XML decimal, TCX AltitudeMeters XML double; native schema namespace only. Duplicate, nested or invalid optional values become null. */
export function parseOriginalXmlElevation(node,format,namespace){
 const name=format==='gpx'?'ele':format==='tcx'?'AltitudeMeters':null;
 const allowed=format==='gpx'?['http://www.topografix.com/GPX/1/0','http://www.topografix.com/GPX/1/1']:format==='tcx'?['http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2']:[];
 if(!name||!allowed.includes(namespace)||node?.namespaceURI!==namespace)return missing();
 const entries=Array.from(node.children??[]).filter(n=>n.localName===name&&n.namespaceURI===namespace);
 if(entries.length!==1||entries[0].children.length)return missing();
 const text=entries[0].textContent.trim();
 const regex=format==='gpx'?/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)$/:/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?$/;
 return regex.test(text)?measured(Number(text),ELEVATION_SOURCE[format]):missing();
}
function fitAltitudeField(record,number,type,size){
 if(!Array.isArray(record?.fields))return {status:'missing',meters:null};
 const fields=record.fields.filter(f=>f.fieldNumber===number);
 if(!fields.length)return {status:'missing',meters:null};
 if(fields.length!==1)return {status:'ambiguous',meters:null};
 try{
   const raw=readFitUnsignedField(fields[0],type,size,record.littleEndian);
   if(raw===undefined)return {status:'invalid',meters:null};
   const m=raw/5-500;
   return valid(m)?{status:'valid',meters:m}:{status:'invalid',meters:null};
 }catch{return {status:'invalid',meters:null};}
}
/** Garmin FIT record #20 altitude field 2 uint16 and enhanced_altitude field 78 uint32, scale 5 offset 500. */
export function parseOriginalFitElevation(record){
 if(record?.globalMessageNumber!==20)return missing();
 const legacy=fitAltitudeField(record,2,4,2),enhanced=fitAltitudeField(record,78,6,4);
 // Ambiguous duplicates are not accepted as a measured value.
 if(legacy.status==='ambiguous'||enhanced.status==='ambiguous')return missing();
 // Normally legacy maps to enhanced. Contradictory still-plausible values >1 encoded tick remain unknown.
 if(legacy.status==='valid'&&enhanced.status==='valid'&&Math.abs(legacy.meters-enhanced.meters)>.20000001)return missing();
 if(enhanced.status==='valid')return measured(enhanced.meters,ELEVATION_SOURCE.fitEnhanced);
 if(legacy.status==='valid')return measured(legacy.meters,ELEVATION_SOURCE.fit);
 return missing();
}
/** Verify parser provenance before forwarding optional elevation into an authorized owner route graph. */
export function validatedOriginalElevation(point,rideSource){
 const allowed=rideSource==='user-original-gpx'?[ELEVATION_SOURCE.gpx]:rideSource==='user-original-tcx'?[ELEVATION_SOURCE.tcx]:rideSource==='user-original-fit'?[ELEVATION_SOURCE.fit,ELEVATION_SOURCE.fitEnhanced]:[];
 return allowed.includes(point?.elevationSource)&&valid(point?.elevationMeters)?point.elevationMeters:null;
}
