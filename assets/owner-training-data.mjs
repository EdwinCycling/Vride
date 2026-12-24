import {NATIVE_SENSOR_EVIDENCE_METHOD} from './native-sensor-evidence.mjs';
import {measuredEvidenceToActivity} from './measured-power-evidence.mjs';
import {compileFtpTimeline} from './training-power-core.mjs';
import {calendarDay} from './training-ui-model.mjs';

const NATIVE_METHOD='vride-measured-observed-second-v1';
const nativeId=/^ride-\d{13}$/;
const validOwner=uid=>typeof uid==='string'&&uid.length>0&&uid.length<=128&&!uid.includes('/');
const validStartedAt=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(s);
const eligible=r=>r?.nativeMeasurementExpected===true&&typeof r.id==='string'&&nativeId.test(r.id)&&r.source===undefined&&!r.legacy&&!r.archiveStored&&!r.archiveDeletedPending&&validStartedAt(r.startedAt)&&Math.abs(Date.parse(r.startedAt)-Number(r.id.slice(5)))<=1000;

/**
 * Read only the current owner's account-scoped native ride index and finalized evidence.
 * Storage adapter must enforce owner access and validate ready chunks (existing readEvidence).
 * No provider API, ride summary power, legacy interpolation or estimated FTP.
 * The index does not establish coverage of every exercise or rest day.
 */
export function createOwnerTrainingDataLoader({owner,getOwner,listNativeRides,getEvidenceStore,loadOwnerFtpTimeline,now=()=>new Date(),maxRides=200}={}){
 if(!validOwner(owner)||typeof getOwner!=='function'||typeof listNativeRides!=='function'||typeof getEvidenceStore!=='function'||!Number.isInteger(maxRides)||maxRides<1||maxRides>1000)throw new TypeError('Owner-scoped training data provider required.');
 const auth=()=>{if(getOwner()!==owner)throw Error('Account changed while loading training data.');};
 return async function loadTrainingData(){
  auth();const asOfDay=calendarDay(now());const index=await listNativeRides(owner);auth();
  if(!Array.isArray(index))throw Error('Native ride history unavailable.');
  const grouped=new Map();
  for(const r of index){if(typeof r?.id!=='string')continue;const list=grouped.get(r.id)??[];list.push(r);grouped.set(r.id,list);}
  // Conflicting duplicate metadata is not evidence that a specific ride is owned or complete.
  const candidates=[...grouped.values()].filter(rs=>rs.length===1&&eligible(rs[0])).map(rs=>rs[0]).sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt));
  const stats={nativeCandidates:candidates.length,selected:Math.min(candidates.length,maxRides),accepted:0,unavailable:0,rejected:0,limited:Math.max(0,candidates.length-maxRides)};
  // Candidate counts only (not training totals), derived from the same existing owner index.
  const evidenceDayMap=new Map();const evidenceDay=row=>{const day=calendarDay(new Date(row.startedAt));let x=evidenceDayMap.get(day);if(!x){x={day,candidates:0,accepted:0,unavailable:0,rejected:0,limited:0};evidenceDayMap.set(day,x);}return x;};
  candidates.forEach((row,i)=>{const x=evidenceDay(row);x.candidates++;if(i>=maxRides)x.limited++;});
  const store=getEvidenceStore(owner);auth();if(typeof store?.readEvidence!=='function')throw Error('Owner measured evidence unavailable.');
  let ftpTimeline=[];
  // Only accept explicitly effective-dated owner entries from a separate trusted provider.
  // Never extrapolate today's configured FTP into past rides.
  if(typeof loadOwnerFtpTimeline==='function'){
   const entries=await loadOwnerFtpTimeline(owner);auth();
   ftpTimeline=compileFtpTimeline(entries).map(({effectiveAt,watts})=>({effectiveAt,watts}));
  }
  const measuredActivities=[];
  for(const row of candidates.slice(0,maxRides)){
   auth();let evidence;const dayCoverage=evidenceDay(row);
   try{evidence=await store.readEvidence(row.id);}catch{auth();stats.unavailable++;dayCoverage.unavailable++;continue;}
   auth();if(!evidence){stats.unavailable++;dayCoverage.unavailable++;continue;}
   try{
    if(![NATIVE_METHOD,NATIVE_SENSOR_EVIDENCE_METHOD].includes(evidence.method))throw Error('Native evidence only.');
    const activity=measuredEvidenceToActivity(evidence,{expectedStartedAt:row.startedAt});
    const day=calendarDay(new Date(activity.startedAt));
    if(day>asOfDay||activity.provenance.measuredSeconds===0&&!activity.sensorSummary?.heartRate.measuredSeconds&&!activity.sensorSummary?.cadence.measuredSeconds)throw Error('No eligible observed seconds.');
    measuredActivities.push({id:row.id,day,activity});stats.accepted++;dayCoverage.accepted++;
   }catch{stats.rejected++;dayCoverage.rejected++;}
  }
  auth();
  const coverageLabel=`${stats.accepted} rit(ten) met definitief gemeten vRide-sensorgegevens; ${stats.unavailable+stats.rejected} meetreeks(en) niet beschikbaar of ongeldig.${stats.limited?' '+stats.limited+' oudere meetkandidaten nog niet geladen.':''} Alleen bekende meetgegevens; ontbrekende dagen zijn onbekend, geen rustdagen.${ftpTimeline.length?'':' Historisch FTP ontbreekt; belasting en fitheid niet ingevuld.'}`;
  return {asOfDay,ftpTimeline,measuredActivities,dayStatus:[],baseline:null,coverageLabel,evidenceStats:stats,evidenceDays:[...evidenceDayMap.values()]};
 };
}
