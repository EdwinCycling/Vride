// Native sensor v2: direct HRS and FTMS instantaneous cadence, never held/UI/estimated samples.
export const NATIVE_SENSOR_EVIDENCE_METHOD='vride-measured-observed-second-v2';
export const SENSOR_EVIDENCE_RELEASE_ENABLED=false; // Activate only with separately deployed v2 Firebase rules and approved release.
const kinds=['heartRate','cadence'],MAX_SECONDS=86400;
const valid=(kind,v)=>Number.isFinite(v)&&(kind==='heartRate'?Number.isInteger(v)&&v>=25&&v<=250:v>=0&&v<=240&&Number.isInteger(v*2));
export function decodeNativeGattSensor(kind,value){try{if(!(value instanceof DataView))return null;if(kind==='heartRate'){if(value.byteLength<2)return null;const flags=value.getUint8(0),wide=flags&1;if((flags&4)&&!(flags&2))return null;const bytes=wide?2:1,after=1+bytes+((flags&8)?2:0);if(value.byteLength<after||((flags&16)&&((value.byteLength-after)<2||(value.byteLength-after)%2)))return null;const v=wide?value.getUint16(1,true):value.getUint8(1);return valid(kind,v)?v:null;}
 if(kind!=='cadence'||value.byteLength<2)return null;const flags=value.getUint16(0,true);if(!(flags&4))return null;let offset=2;if(!(flags&1))offset+=2;if(flags&2)offset+=2;let expected=offset+2;for(const [bit,size] of [[8,2],[16,3],[32,2],[64,2],[128,2],[256,5],[512,1],[1024,1],[2048,2],[4096,2]])if(flags&bit)expected+=size;if(value.byteLength<expected)return null;const v=value.getUint16(offset,true)/2;return valid(kind,v)?v:null;}catch{return null;}}
export function validateNativeSensorRows(evidence){
 if(evidence?.schemaVersion!==2||evidence.method!==NATIVE_SENSOR_EVIDENCE_METHOD||!evidence.sensors||Object.keys(evidence.sensors).sort().join(',')!=='cadence,heartRate')throw Error('Invalid v2 sensor schema.');
 const info={};for(const kind of kinds){const rows=evidence.sensors[kind];if(!Array.isArray(rows)||rows.length>MAX_SECONDS)throw Error('Sensor count limit.');let prev=-1,epoch=0,total=0,min=Infinity,max=-Infinity,span=0;
  for(const r of rows){if(!Array.isArray(r)||r.length!==4||!Number.isInteger(r[0])||r[0]<=prev||r[0]>=MAX_SECONDS||!Number.isInteger(r[1])||r[1]<0||r[1]>999||!valid(kind,r[2])||!Number.isInteger(r[3])||r[3]<1||r[3]<epoch||r[3]>MAX_SECONDS)throw Error('Invalid sensor row.');while(span<evidence.activeSpansMs.length&&(r[0]+1)*1000>evidence.activeSpansMs[span][1])span++;if(span>=evidence.activeSpansMs.length||r[0]*1000<evidence.activeSpansMs[span][0])throw Error('Sensor outside whole active seconds.');prev=r[0];epoch=r[3];total+=r[2];min=Math.min(min,r[2]);max=Math.max(max,r[2]);}
  info[kind]={measuredSeconds:rows.length,observedMean:rows.length?total/rows.length:null,observedMin:rows.length?min:null,observedMax:rows.length?max:null};
 }
 if(!info.heartRate.measuredSeconds&&!info.cadence.measuredSeconds)throw Error('v2 requires at least one actual sensor observation.');
 return info;
}
export function createNativeSensorCapture({now,getOwner,getSensorDevice,disabled=()=>false,enabled=()=>false}){
 const connections=new Map();let running=null;
 const live=(kind,c)=>c&&c===connections.get(kind)&&getSensorDevice(kind)===c.device&&c.device.gatt?.connected===true;
 function block(kind,mono){if(!running)return;const t=Math.floor(mono-running.start);if(t>=0&&t<MAX_SECONDS*1000&&t%1000){const s=Math.floor(t/1000);running.blocked[kind].add(s);running.rows[kind].delete(s);}}
 function bind({kind,device,characteristic}){if(!kinds.includes(kind)||disabled()||!enabled()||!device?.gatt?.connected||!characteristic)return null;const c={kind,device,characteristic};connections.set(kind,c);if(running){block(kind,now());running.epoch[kind]++;}return c;}
 function disconnect(device){for(const [kind,c] of connections)if(c.device===device){block(kind,now());connections.delete(kind);}}
 function begin(mono){running=null;if(disabled()||!enabled()||!getOwner())return;running={start:mono,owner:getOwner(),active:true,rows:{heartRate:new Map(),cadence:new Map()},blocked:{heartRate:new Set(),cadence:new Set()},epoch:{heartRate:1,cadence:1}};}
 function packet(kind,c,event){if(disabled()||!enabled()||!running?.active||running.owner!==getOwner()||!live(kind,c)||event?.isTrusted!==true||event.target!==c.characteristic)return false;const v=decodeNativeGattSensor(kind,event.target.value),t=Math.floor(now()-running.start);if(v===null||t<0||t>=MAX_SECONDS*1000||running.epoch[kind]>MAX_SECONDS)return false;const s=Math.floor(t/1000),ms=t%1000;if(running.blocked[kind].has(s))return false;const row=[s,ms,v,running.epoch[kind]],old=running.rows[kind].get(s);if(old&&old[3]!==row[3]){running.blocked[kind].add(s);running.rows[kind].delete(s);return false;}if(!old||Math.abs(ms-500)<Math.abs(old[1]-500)||(Math.abs(ms-500)===Math.abs(old[1]-500)&&ms<old[1]))running.rows[kind].set(s,row);return true;}
 function pause(){if(running)running.active=false;}function resume(){if(running)running.active=true;}
 function take(spans){const a=running;running=null;if(!a||disabled()||!enabled()||a.owner!==getOwner())return null;const result={heartRate:[],cadence:[]};for(const kind of kinds){let span=0;for(const r of a.rows[kind].values()){while(span<spans.length&&(r[0]+1)*1000>spans[span][1])span++;if(span<spans.length&&r[0]*1000>=spans[span][0])result[kind].push(r);}}return result.heartRate.length||result.cadence.length?result:null;}
 return {bind,disconnect,begin,packet,pause,resume,take,clear(){running=null;}};
}
