import { readFitMessages, readFitUnsignedField, fitTimestampToUnixMilliseconds } from './vendor/fit-file-parser-raw-7.1.0.mjs';

// vRide narrow semantic mapping of native fields from tagged FIT parser MIT profile 7.1.0.
// Never retain GPS coordinates, developer data, raw payloads or device identifiers.
export const MAX_FIT_BYTES = 25 * 1024 * 1024;
export const MAX_FIT_SAMPLES = 80000;
const FILE_ID=0, SESSION=18, RECORD=20, ACTIVITY=34;
const MAX_WIRE_MESSAGES=200000, MAX_RETAINED_FIELDS=1000000;
const CRC_TABLE=Uint16Array.from({length:256},(_,b)=>{let v=b;for(let i=0;i<8;i++)v=(v&1)?((v>>>1)^0xA001):(v>>>1);return v;});
function crc16(bytes,end){let crc=0;for(let i=0;i<end;i++)crc=(crc>>>8)^CRC_TABLE[(crc^bytes[i])&255];return crc;}
// Limit allocation BEFORE the verified library creates one object per selected
// raw field. This only scans message lengths and counts: semantic decoding,
// CRC/structure verification and timestamps remain the pinned vendor reader's job.
function preflight(bytesLike){
 const bytes=bytesLike instanceof Uint8Array?bytesLike:new Uint8Array(bytesLike),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),header=bytes[0];
 if(bytes.length<14||![12,14].includes(header)||header+2>bytes.length||bytes[8]!==46||bytes[9]!==70||bytes[10]!==73||bytes[11]!==84)fail('invalid_header');
 const end=header+v.getUint32(4,true);if(end+2!==bytes.length)fail('invalid_header');
 if(header===14&&v.getUint16(12,true)!==0&&crc16(bytes,12)!==v.getUint16(12,true))fail('invalid_crc');if(crc16(bytes,end)!==v.getUint16(end,true))fail('invalid_crc');
 let cursor=header,wireMessages=0,records=0,retainFields=0;const definitions=new Array(16);
 const take=n=>{const i=cursor;cursor+=n;if(cursor>end)fail('invalid_structure');return i;};
 while(cursor<end){if(++wireMessages>MAX_WIRE_MESSAGES)fail('fit-record-budget');const head=bytes[take(1)],compressed=(head&128)!==0,local=compressed?(head>>>5)&3:head&15;
  if(!compressed&&(head&64)!==0){const d=take(5),little=bytes[d+1]===0,id=v.getUint16(d+2,little),count=bytes[d+4];let size=0,firstTimestamp=false;
   for(let i=0;i<count;i++){const f=take(3);if(i===0)firstTimestamp=bytes[f]===253&&bytes[f+1]===4&&bytes[f+2]===0x86;size+=bytes[f+1];}
   let devCount=0;if(head&32){devCount=bytes[take(1)];for(let i=0;i<devCount;i++){const f=take(3);size+=bytes[f+1];}}
   definitions[local]={id,size,fieldCount:count+devCount,firstTimestamp};continue;
  }
  const def=definitions[local];if(!def||compressed&&!def.firstTimestamp)fail('invalid_structure');take(def.size-(compressed?4:0));
  if(def.id===RECORD&&++records>MAX_FIT_SAMPLES)fail('fit-record-budget');
  if([FILE_ID,SESSION,RECORD,ACTIVITY].includes(def.id)){retainFields+=def.fieldCount;if(retainFields>MAX_RETAINED_FIELDS)fail('fit-record-budget');}
 }
}

const fail = reason => { throw new Error(reason); };
const scalar = (m,n,t,w,scale=1,offset=0) => {
  const value = readFitUnsignedField(m.fields.find(f=>f.fieldNumber===n),t,w,m.littleEndian);
  return value == null ? null : value/scale+offset;
};
function bounded(value,min,max) {
  if(value===null) return null;
  if(!Number.isFinite(value)||value<min||value>max) return fail('fit-invalid-native-value');
  return value;
}
const timeMs = v => Number.isSafeInteger(v)&&v>=0x10000000 ? fitTimestampToUnixMilliseconds(v) : fail('fit-invalid-timestamp');
export function parseStravaFitOriginal({sourceKind,ownDataConfirmed,bytes}) {
  if(sourceKind!=='user-supplied-strava-original-file'||ownDataConfirmed!==true) return fail('fit-own-file-confirmation-required');
  if(!(bytes instanceof ArrayBuffer)&&!(bytes instanceof Uint8Array)) return fail('fit-binary-required');
  if(bytes.byteLength>MAX_FIT_BYTES) return fail('fit-size-limit');
  preflight(bytes);
  const parsed=readFitMessages(bytes,{maxInputBytes:MAX_FIT_BYTES,messageNumbers:[FILE_ID,SESSION,RECORD,ACTIVITY]});
  if(parsed.issues.length) return fail('fit-invalid-timestamp');
  const by=n=>parsed.messages.filter(m=>m.globalMessageNumber===n);
  const ids=by(FILE_ID), sessions=by(SESSION), records=by(RECORD), activities=by(ACTIVITY);
  if(ids.length!==1||scalar(ids[0],0,0,1)!==4) return fail('fit-not-activity-file');
  if(sessions.length!==1||scalar(sessions[0],5,0,1)!==2) return fail('fit-single-cycling-session-required');
  if(activities.length>1||activities.some(m=>[null,1].includes(scalar(m,1,4,2))===false)) return fail('fit-multiple-sessions');
  if(records.length<2||records.length>MAX_FIT_SAMPLES) return fail('fit-sample-limit');
  const s=sessions[0];
  const startedMs=timeMs(scalar(s,2,6,4));
  const elapsedSeconds=bounded(scalar(s,7,6,4,1000),1,7*86400);
  const timerSeconds=bounded(scalar(s,8,6,4,1000),0,7*86400);
  const totalDistanceMeters=bounded(scalar(s,9,6,4,100),0,2000000);
  if(elapsedSeconds===null||timerSeconds===null||timerSeconds>elapsedSeconds+1) return fail('fit-missing-session-time');
  let segment=0, prevMs=null, prevDistance=null;
  const samples=[];
  for(const record of records) {
    const ms=timeMs(record.timestamp);
    if(ms<startedMs||ms>startedMs+(elapsedSeconds+2)*1000||prevMs!==null&&ms<=prevMs) return fail('fit-inconsistent-record-time');
    if(prevMs!==null&&ms-prevMs>30000) segment++;
    const distanceMeters=bounded(scalar(record,5,6,4,100),0,2000000);
    if(distanceMeters!==null&&prevDistance!==null&&distanceMeters+0.01<prevDistance) return fail('fit-nonmonotonic-distance');
    if(distanceMeters!==null) prevDistance=distanceMeters;
    const speedMps=bounded(scalar(record,73,6,4,1000)??scalar(record,6,4,2,1000),0,55);
    const elevation=bounded(scalar(record,78,6,4,5,-500)??scalar(record,2,4,2,5,-500),-500,10000);
    const power=bounded(scalar(record,7,4,2),0,5000), cadence=bounded(scalar(record,4,2,1),0,254), heartRate=bounded(scalar(record,3,2,1),0,254)||null;
    samples.push({recordedAt:new Date(ms).toISOString(),elapsed:(ms-startedMs)/1000,distanceMeters,power,speed:speedMps===null?null:speedMps*3.6,cadence,heartRate,elevation,segment});
    prevMs=ms;
  }
  if(!samples.some(r=>[r.distanceMeters,r.speed,r.elevation,r.power,r.cadence,r.heartRate].some(v=>v!==null))) return fail('fit-no-measured-telemetry');
  if(totalDistanceMeters!==null&&prevDistance!==null&&Math.abs(totalDistanceMeters-prevDistance)>Math.max(200,totalDistanceMeters*.03)) return fail('fit-inconsistent-distance');
  return {samples,session:{startedAt:new Date(startedMs).toISOString(),elapsedSeconds,timerSeconds,distanceMeters:totalDistanceMeters??prevDistance},sourceDetails:{sourceKind,format:'fit',parser:'fit-file-parser/7.1.0/raw',sampleCount:samples.length,segmentCount:segment+1,locationRetained:false,measurementOnly:true},validation:{crc:true,session:true,samples:true}};
}
