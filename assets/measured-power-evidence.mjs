import {NATIVE_SENSOR_EVIDENCE_METHOD,validateNativeSensorRows} from './native-sensor-evidence.mjs';
import {analyseMeasuredPower,bestMeasuredEfforts} from './training-power-core.mjs';
const MAX_MS=86400000,MAX_ROWS=86400,MAX_SPANS=10000;
export const EVIDENCE_VERSION=1;
const METHOD='vride-measured-observed-second-v1',ORIGINAL_METHOD='vride-owner-original-observed-second-v1';
const SOURCE_ORIGINAL='user-supplied-strava-original-file';
const protocolSources={cps:['power-meter','smart-trainer-measured'],ftms:['smart-trainer-measured']};
const validWatts=w=>typeof w==='number'&&Number.isFinite(w)&&w>=0&&w<=5000;
const dateValue=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(s)||Number(s.slice(11,13))>23||Number(s.slice(14,16))>59||Number(s.slice(17,19))>59||!Number.isFinite(Date.parse(s))||!Number.isFinite(Date.parse(s.slice(0,10)+'T00:00:00Z'))||new Date(Date.parse(s.slice(0,10)+'T00:00:00Z')).toISOString().slice(0,10)!==s.slice(0,10))throw RangeError('Zoned real timestamp required.');return Date.parse(s);};
function spanInfo(spans){if(!Array.isArray(spans)||spans.length>MAX_SPANS)throw RangeError('Active span limit.');let totalMs=0,wholeSeconds=0,previousEnd=0;const whole=[];for(const x of spans){if(!Array.isArray(x)||x.length!==2||!x.every(Number.isSafeInteger)||x[0]<previousEnd||x[1]<=x[0]||x[1]>MAX_MS)throw RangeError('Invalid active spans.');const startSecond=Math.ceil(x[0]/1000),endSecond=Math.floor(x[1]/1000);previousEnd=x[1];totalMs+=x[1]-x[0];if(endSecond>startSecond){wholeSeconds+=endSecond-startSecond;whole.push({startSecond,durationSeconds:endSecond-startSecond});}}return {whole,totalMs,wholeSeconds,boundaryExcludedMs:totalMs-wholeSeconds*1000};}
const closest=(a,b)=>Math.abs(a[1]-500)<Math.abs(b[1]-500)||(Math.abs(a[1]-500)===Math.abs(b[1]-500)&&a[1]<b[1]);
/** Capture measured event values only. Caller binds a verified live GATT subscription, not a simulator or UI sample.
 * One actual sample nearest each bin midpoint; never synthesize, hold, interpolate or average mixed sensors.
 */
export function createMeasuredPowerRecorder({startedAt,startMonoMs,simulated=false}={}){
 const wall=dateValue(startedAt);if(!Number.isFinite(startMonoMs))throw RangeError('Monotonic start required.');
 let activeStart=null,lastOffset=0,finished=false,overflow=false,sourceToken=null,epoch=0;
 const spans=[],rows=new Map(),blocked=new Set();
 const offset=mono=>{if(!Number.isFinite(mono)||mono<startMonoMs)throw RangeError('Monotonic event time required.');const t=Math.floor(mono-startMonoMs);if(t>MAX_MS){overflow=true;return MAX_MS;}if(t<lastOffset)throw RangeError('Monotonic event order required.');lastOffset=t;return t;};
 const requireOpen=()=>{if(finished)throw Error('Recorder finalized.');};
 const resume=mono=>{requireOpen();const t=offset(mono);if(activeStart!==null)throw Error('Already active.');activeStart=t;};
 const pause=mono=>{requireOpen();const t=offset(mono);if(activeStart===null)return;if(t>activeStart){if(spans.length>=MAX_SPANS){overflow=true;}else spans.push([activeStart,t]);}activeStart=null;};
 function selectSource({protocol,source,monoMs,verifiedSubscription=false}={}){
  requireOpen();const t=offset(monoMs);if(simulated||!verifiedSubscription||!protocolSources[protocol]?.includes(source)){sourceToken=null;if(activeStart!==null&&t%1000!==0){blocked.add(Math.floor(t/1000));rows.delete(Math.floor(t/1000));}return null;}
  if(epoch>=MAX_ROWS){overflow=true;return null;}sourceToken=Object.freeze({protocol,source,epoch:++epoch});if(activeStart!==null&&t%1000!==0){blocked.add(Math.floor(t/1000));rows.delete(Math.floor(t/1000));}return sourceToken;
 }
 function disconnect(monoMs){requireOpen();const t=offset(monoMs);sourceToken=null;if(activeStart!==null&&t%1000!==0){blocked.add(Math.floor(t/1000));rows.delete(Math.floor(t/1000));}}
 function observe({token,monoMs,watts,verifiedEvent=false}={}){
  requireOpen();const t=offset(monoMs);if(simulated||overflow||activeStart===null||token!==sourceToken||!sourceToken||!verifiedEvent||!validWatts(watts)||t>=MAX_MS)return false;
  const second=Math.floor(t/1000);if(blocked.has(second))return false;
  // Every stored value remains a real packet. Multiple direct callbacks never count as multiple seconds.
  const candidate=[second,t%1000,watts,token.protocol,token.source,token.epoch],prior=rows.get(second);if(prior&&prior[5]!==candidate[5]){blocked.add(second);rows.delete(second);return false;}if(!prior||closest(candidate,prior))rows.set(second,candidate);return true;
 }
 function snapshot(monoMs,{final=false}={}){
  requireOpen();const t=offset(monoMs);if(final){pause(monoMs);finished=true;}
  if(simulated||overflow)return {status:simulated?'simulation-excluded':'duration-limit-exceeded',evidence:null};
  const active=spans.slice();if(activeStart!==null&&t>activeStart)active.push([activeStart,t]);const info=spanInfo(active);if(!info.wholeSeconds)return {status:'no-whole-active-seconds',evidence:null};
  const selected=[];let i=0;for(const row of rows.values()){while(i<info.whole.length&&row[0]>=info.whole[i].startSecond+info.whole[i].durationSeconds)i++;const s=info.whole[i];if(s&&row[0]>=s.startSecond&&row[0]<s.startSecond+s.durationSeconds)selected.push(row.slice());}
  return {status:final?'final':'checkpoint',evidence:{schemaVersion:EVIDENCE_VERSION,method:METHOD,startedAt:new Date(wall).toISOString(),activeSpansMs:active,observations:selected,finalized:final,elapsedMs:t}};
 }
 return Object.freeze({resume,pause,selectSource,disconnect,observe,snapshot,finish:mono=>snapshot(mono,{final:true})});
}
/** Validate serialized evidence; report exact covered seconds and boundary exclusion, not fake complete duration. */
export function measuredEvidenceToActivity(evidence,{ftpTimeline=[],expectedStartedAt,allowCheckpoint=false}={}){
 const nativeV2=evidence?.schemaVersion===2&&evidence.method===NATIVE_SENSOR_EVIDENCE_METHOD;
 if((!nativeV2&&(evidence?.schemaVersion!==EVIDENCE_VERSION||![METHOD,ORIGINAL_METHOD].includes(evidence.method)))||typeof evidence.finalized!=='boolean'||(!evidence.finalized&&!allowCheckpoint)||!Number.isSafeInteger(evidence.elapsedMs)||evidence.elapsedMs<1||evidence.elapsedMs>MAX_MS||!Array.isArray(evidence.observations)||evidence.observations.length>MAX_ROWS)throw Error('Unsupported or incomplete measured evidence.');
 const start=dateValue(evidence.startedAt);if(expectedStartedAt!==undefined&&dateValue(expectedStartedAt)!==start)throw Error('Evidence belongs to another ride.');const info=spanInfo(evidence.activeSpansMs);if(!info.wholeSeconds||evidence.activeSpansMs.at(-1)[1]>evidence.elapsedMs)throw Error('Invalid active evidence span.');
 const obs=new Map();let previous=-1,previousEpoch=0,spanIndex=0,epochIdentity=new Map();for(const r of evidence.observations){if(!Array.isArray(r)||r.length!==6||!Number.isInteger(r[0])||r[0]<=previous||r[0]>=MAX_ROWS||!Number.isInteger(r[1])||r[1]<0||r[1]>999||!validWatts(r[2])||!Number.isInteger(r[5])||r[5]<1||r[5]<previousEpoch||r[5]>MAX_ROWS)throw Error('Invalid measured observation.');const [, , ,protocol,source,epoch]=r;if((evidence.method===METHOD||nativeV2)?!protocolSources[protocol]?.includes(source):protocol!=='original-file'||source!=='original-file-measured')throw Error('Unapproved observation source.');const identity=protocol+':'+source;if(epochIdentity.has(epoch)&&epochIdentity.get(epoch)!==identity)throw Error('Mixed evidence epoch.');epochIdentity.set(epoch,identity);while(spanIndex<info.whole.length&&r[0]>=info.whole[spanIndex].startSecond+info.whole[spanIndex].durationSeconds)spanIndex++;const span=info.whole[spanIndex];if(!span||r[0]<span.startSecond)throw Error('Observation is outside active time.');previous=r[0];previousEpoch=epoch;obs.set(r[0],r);}
 const segments=[];for(const s of info.whole){let run=null,epoch=null;for(let i=0;i<s.durationSeconds;i++){const second=s.startSecond+i,r=obs.get(second),source=r?.[4]??'unknown',key=r?.[5]??null;if(!run||epoch!==key||run.source!==source){run={startSecond:second,durationSeconds:0,source,watts:[]};segments.push(run);epoch=key;}run.watts.push(r?.[2]??null);run.durationSeconds++;}}
 const sensorSummary=nativeV2?validateNativeSensorRows(evidence):null;if(!nativeV2&&evidence.sensors!==undefined)throw Error('Unexpected sensors in v1 evidence.');
 return {startedAt:new Date(start).toISOString(),activeDurationSeconds:info.wholeSeconds,segments,ftpTimeline,...(sensorSummary?{sensorSummary}:{}),provenance:{method:evidence.method,finalized:evidence.finalized,activeWallMs:info.totalMs,boundaryExcludedMs:info.boundaryExcludedMs,measuredSeconds:obs.size,coverageWholeSeconds:obs.size/info.wholeSeconds,selection:'nearest-actual-observation-to-second-midpoint',notTimeWeightedMean:true,completeForDailyLoad:evidence.finalized&&info.boundaryExcludedMs<=1000&&obs.size===info.wholeSeconds}};
}
export function analyseMeasuredEvidence(evidence,options){const activity=measuredEvidenceToActivity(evidence,options);return {activity,analysis:analyseMeasuredPower(activity),efforts:bestMeasuredEfforts(activity)};}
/** Existing GPX/TCX/FIT details do NOT prove active intervals. Only a separate verified parser of explicit timer start/stop events can supply those. */
export function originalFileMeasuredEvidence({activity,ownDataConfirmed=false,activeSpansMs,activeSpanProvenance}={}){
 if(!ownDataConfirmed||activity?.source!=='strava-export'||activity?.id!==`strava-export-${activity?.stravaActivityId}`||!/^\d+$/.test(String(activity?.stravaActivityId??''))||activity.stravaOriginalDetails?.sourceKind!==SOURCE_ORIGINAL||activity.stravaOriginalDetails?.geometryRetained!==false||activity.stravaOriginalDetails?.summaryPreserved!==true||!Array.isArray(activity.samples)||activity.samples.length<2||activity.samples.length>80000||activity.stravaOriginalDetails.sampleCount!==activity.samples.length)return {status:'owner-original-not-verified',evidence:null};
 if(activeSpanProvenance!=='verified-original-fit-timer-events'||activity.stravaOriginalDetails.format!=='fit'||!Array.isArray(activeSpansMs))return {status:'active-timer-evidence-unavailable',evidence:null,observedPowerPoints:activity.samples.filter(s=>validWatts(s.power)).length};
 const start=dateValue(activity.stravaOriginalDetails.fileStart);if(Math.abs(start-dateValue(activity.startedAt))>120000)throw Error('Original start mismatch.');const info=spanInfo(activeSpansMs);if(!info.wholeSeconds)throw Error('Original active timer spans empty.');
 const rows=new Map();let last=-Infinity,lastSegment=-1,epoch=0,spanIndex=0;for(const p of activity.samples){const time=dateValue(p.recordedAt),t=time-start,second=Math.floor(t/1000);if(time<=last||!Number.isInteger(p.segment)||p.segment<lastSegment||p.segment<0||t<0||t>MAX_MS)throw Error('Original chronology invalid.');if(p.segment!==lastSegment){epoch++;lastSegment=p.segment;}last=time;while(spanIndex<info.whole.length&&second>=info.whole[spanIndex].startSecond+info.whole[spanIndex].durationSeconds)spanIndex++;const s=info.whole[spanIndex];if(!s||second<s.startSecond||!validWatts(p.power))continue;const candidate=[second,t%1000,p.power,'original-file','original-file-measured',epoch],prior=rows.get(second);if(prior&&prior[5]!==epoch){rows.set(second,null);continue;}if(rows.has(second)&&!prior)continue;if(!prior||closest(candidate,prior))rows.set(second,candidate);}
 const elapsedMs=Math.max(last-start,activeSpansMs.at(-1)[1]);if(elapsedMs>MAX_MS)throw Error('Original evidence duration exceeds limit.');const evidence={schemaVersion:EVIDENCE_VERSION,method:ORIGINAL_METHOD,startedAt:new Date(start).toISOString(),activeSpansMs:activeSpansMs.map(s=>s.slice()),observations:[...rows.values()].filter(Boolean),finalized:true,elapsedMs};measuredEvidenceToActivity(evidence);return {status:'verified-active-timer',evidence};
}
