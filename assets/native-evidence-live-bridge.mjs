import {createNativeSensorCapture,NATIVE_SENSOR_EVIDENCE_METHOD} from './native-sensor-evidence.mjs';
import {createMeasuredPowerRecorder} from './measured-power-evidence.mjs';
/** Read just the existing GATT measurement field; no use of carried telemetry. */
export function decodeNativeGattPower(protocol,value){try{if(!(value instanceof DataView))return null;if(protocol==='cps')return value.byteLength>=4?value.getInt16(2,true):null;if(protocol!=='ftms'||value.byteLength<2)return null;const flags=value.getUint16(0,true);if(!(flags&64))return null;let offset=2;if(!(flags&1))offset+=2;if(flags&2)offset+=2;if(flags&4)offset+=2;if(flags&8)offset+=2;if(flags&16)offset+=3;if(flags&32)offset+=2;return offset+2<=value.byteLength?value.getInt16(offset,true):null;}catch{return null;}}
/** A source connection token is closure-scoped to a single GATT subscription generation. */
export function createNativeEvidenceCapture({now,getOwner,getDevice,getSensorDevice=()=>null,sensorEnabled=()=>false,disabled=()=>false}={}){
 const sensors=createNativeSensorCapture({now,getOwner,getSensorDevice,disabled,enabled:sensorEnabled});
 let connection=null,active=null;const eligible=()=>!disabled()&&!!getOwner();const validConnection=c=>c&&c===connection&&getDevice()===c.device&&c.device.gatt?.connected===true;
 function select(mono){if(active?.recorder&&validConnection(connection)){active.token=active.recorder.selectSource({protocol:connection.protocol,source:connection.source,monoMs:mono,verifiedSubscription:true});}}
 function bindConnection({device,protocol,characteristic,source='smart-trainer-measured'}){if(disabled()||!device?.gatt?.connected||!characteristic||!['cps','ftms'].includes(protocol)||!['smart-trainer-measured','power-meter'].includes(source)||(source==='power-meter'&&protocol!=='cps'))return null;connection={device,protocol,characteristic,source};if(active?.recorder&&!active.final){try{select(now());}catch{active=null;}}return connection;}
 function disconnectPower(device){if(connection?.device!==device)return;connection=null;if(active?.recorder&&!active.final){try{active.recorder.disconnect(now());active.token=null;}catch{active=null;}}}
 function disconnect(device){sensors.disconnect(device);disconnectPower(device);}
 function begin(ride,mono=now()){sensors.clear();active=null;if(!eligible()||!ride?.id||!ride.startedAt)return;try{const recorder=createMeasuredPowerRecorder({startedAt:ride.startedAt,startMonoMs:mono});active={id:ride.id,owner:getOwner(),recorder,token:null,final:null};recorder.resume(mono);sensors.begin(mono);select(mono);}catch{active=null;}}
 function packet(token,event){if(!eligible()||!active?.recorder||active.final||active.owner!==getOwner()||!validConnection(token)||event?.isTrusted!==true||event.target!==token.characteristic)return false;const power=decodeNativeGattPower(token.protocol,event.target.value);if(power===null||power<0||power>5000)return false;try{return active.recorder.observe({token:active.token,monoMs:now(),watts:power,verifiedEvent:true});}catch{active=null;return false;}}
 function pause(mono=now()){sensors.pause();if(active?.recorder&&!active.final){try{active.recorder.pause(mono);}catch{active=null;}}}
 function resume(mono=now()){sensors.resume();if(active?.recorder&&!active.final){try{active.recorder.resume(mono);}catch{active=null;}}}
 function settle(mono=now()){sensors.pause();if(active?.recorder&&!active.final){try{active.final=active.recorder.finish(mono);}catch{active=null;}}}
 function take(rideId,save,mono=now()){if(!active||active.id!==rideId)return null;if(!save||!eligible()||active.owner!==getOwner()){active=null;sensors.clear();return null;}settle(mono);const done=active;active=null;const evidence=done?.final?.evidence;if(!evidence){sensors.clear();return null;}const auxiliary=sensors.take(evidence.activeSpansMs);if(auxiliary){evidence.schemaVersion=2;evidence.method=NATIVE_SENSOR_EVIDENCE_METHOD;evidence.sensors=auxiliary;}return evidence.observations.length||auxiliary?{id:rideId,owner:done.owner,evidence}:null;}
 function clear(){active=null;sensors.clear();}
 return Object.freeze({bindConnection,bindSensorConnection:sensors.bind,sensorPacket:sensors.packet,disconnect,disconnectPower,begin,packet,pause,resume,settle,take,clear});
}
/** Pending measured evidence lives only in this page, not legacy storage or checkpoints. */
export function createNativeEvidenceSaveQueue({getOwner,getStore,verifyMetadata,onStatus=()=>{}}={}){
 const pending=new Map(),busy=new Set();const owns=x=>x?.owner&&getOwner()===x.owner;
 function retain(item){if(!owns(item))return false;if(pending.size>=3&&!pending.has(item.id))return false;pending.set(item.id,item);onStatus(item.id,'pending');return true;}
 async function save(id){const item=pending.get(id);if(!owns(item)||busy.has(id))return false;busy.add(id);onStatus(id,'saving');try{if(!(await verifyMetadata(id,item.owner))||!owns(item)||pending.get(id)!==item)throw Error('Metadata unconfirmed.');const result=await getStore(item.owner).saveEvidence(id,item.evidence,{rideSaveConfirmed:true});if(!owns(item)||pending.get(id)!==item)return false;pending.delete(id);onStatus(id,'ready');return result;}catch{if(owns(item)&&pending.get(id)===item)onStatus(id,'retry');return false;}finally{busy.delete(id);}}
 async function erase(id,owner){if(!owner||getOwner()!==owner)throw Error('Account changed.');const result=await getStore(owner).deleteEvidence(id,{rideDeletionConfirmed:true});if(getOwner()!==owner||!result?.deleted)throw Error('Evidence deletion unconfirmed.');pending.delete(id);onStatus(id,'deleted');return result;}
 function clear(){pending.clear();busy.clear();}
 return Object.freeze({retain,save,erase,clear,has:id=>pending.has(id),isBusy:id=>busy.has(id)});
}
