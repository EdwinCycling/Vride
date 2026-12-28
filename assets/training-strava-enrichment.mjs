/** Training views read the durable Strava enrichment (Firestore-backed, via
 * stravaAutoSync.getResults) instead of waiting for live per-ride stream fetches.
 * Only derived values are used: best power efforts, climbs, place/weather checkpoints
 * and the archive summary (moving time, average / weighted power). No streams. */

import {readTrainingSensors} from './strava-training-sensors.mjs';

const finite=x=>typeof x==='number'&&Number.isFinite(x);
const nonneg=x=>finite(x)&&x>=0?x:null;
export const STRAVA_TRAINING_KIND='strava-enrichment';
const stravaRow=r=>!!r&&['strava-api','strava-export'].includes(r.source)&&/^strava-export-[1-9]\d{0,29}$/.test(String(r.id??''));
const rideType=r=>['indoor','outdoor'].includes(r?.type)?r.type:r?.rideType;

function effortsOf(result){
 return (Array.isArray(result?.power)?result.power:[])
  .filter(e=>Number.isInteger(e?.durationSeconds)&&e.durationSeconds>0)
  .map(e=>({durationSeconds:e.durationSeconds,watts:nonneg(e.watts),status:'strava-derived',coverage:null}));
}

/** Map of ride id -> stored enrichment result for the owner. */
export function stravaResultMap(results){
 const map=new Map();
 for(const r of Array.isArray(results)?results:[])if(r&&typeof r.id==='string'&&!r.unavailable)map.set(r.id,r);
 return map;
}

/** Insight activities ({id,day,activity}) for the Training/Analyse insights model.
 * powerEfforts feed the power profile; normalizedPowerWatts stays null because the
 * stored enrichment has no NP, so load keeps using the archive summary power. */
export function stravaInsightActivities(rows,results){
 const byId=stravaResultMap(results),out=[];
 for(const row of Array.isArray(rows)?rows:[]){
  if(!stravaRow(row)||typeof row.day!=='string')continue;
  const result=byId.get(row.id);if(!result)continue;
  const powerEfforts=effortsOf(result).map(({durationSeconds,watts})=>({durationSeconds,watts}));
  const sensors=readTrainingSensors(result.trainingSensors,row.movingSeconds);
  if(!sensors&&!powerEfforts.some(e=>e.watts!==null))continue;
  out.push({id:row.id,day:row.day,activity:{startedAt:row.startedAt,activeDurationSeconds:nonneg(row.movingSeconds),
   zoneBasis:'stream-interval-estimate',kind:STRAVA_TRAINING_KIND,heartRateSamples:sensors?.heartRate??[],powerSamples:sensors?.power??[],powerEfforts,normalizedPowerWatts:null}});
 }
 return out;
}

/** Combine stored efforts with newly loaded sensor intervals without discarding either. */
export function mergeStravaInsightActivities(stored,live){
 const merged=new Map(stored.map(a=>[a.id,a]));
 for(const a of live){const prior=merged.get(a.id);if(!prior){merged.set(a.id,a);continue;}
  const efforts=new Map((prior.activity.powerEfforts??[]).map(e=>[e.durationSeconds,e]));
  for(const e of a.activity.powerEfforts??[])if(e.watts!==null&&e.watts!==undefined)efforts.set(e.durationSeconds,e);
  merged.set(a.id,{...a,activity:{...prior.activity,...a.activity,powerEfforts:[...efforts.values()].sort((x,y)=>x.durationSeconds-y.durationSeconds)}});
 }
 return [...merged.values()];
}

/** Training studio activities for every archive Strava ride (summary), enriched with
 * stored best efforts when available. Marked with kind so the studio model treats
 * them as Strava summary estimates rather than native measured segments. */
export function stravaTrainingActivities(rides,results,{dayOf}={}){
 const byId=stravaResultMap(results),out=[],seen=new Set();
 for(const ride of Array.isArray(rides)?rides:[]){
  if(!stravaRow(ride)||ride.archiveDeletedPending||ride.archiveDeleteRetryOnly||seen.has(ride.id))continue;
  const type=rideType(ride);if(!['indoor','outdoor'].includes(type))continue;
  const seconds=nonneg(ride.movingSeconds)??(ride.stravaExport?.durationBasis==='moving'?nonneg(ride.durationSeconds):null);
  if(!seconds||!Number.isInteger(Math.round(seconds))||typeof ride.startedAt!=='string'||!Number.isFinite(Date.parse(ride.startedAt)))continue;
  const sm=ride.summaryMetrics&&typeof ride.summaryMetrics==='object'?ride.summaryMetrics:{};
  const avg=nonneg(sm.averagePower??ride.averagePower),weighted=nonneg(sm.weightedAveragePower??ride.weightedAveragePower);
  const result=byId.get(ride.id),powerEfforts=effortsOf(result);
  const day=typeof dayOf==='function'?dayOf(ride):null;if(typeof day!=='string')continue;
  seen.add(ride.id);
  out.push({id:ride.id,day,activity:{kind:STRAVA_TRAINING_KIND,startedAt:new Date(ride.startedAt).toISOString(),
   activeDurationSeconds:Math.round(seconds),averagePowerWatts:avg,weightedAveragePowerWatts:weighted,powerEfforts,
   ...(()=>{const s=readTrainingSensors(result?.trainingSensors,seconds);return {powerSamples:s?.power??[],heartRateSamples:s?.heartRate??[]};})(),
   enriched:!!result,type}});
 }
 return out;
}

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(v,d=0)=>finite(v)?v.toLocaleString('nl-NL',{maximumFractionDigits:d,minimumFractionDigits:0}):'—';
const dur=s=>{if(!finite(s))return '—';s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(x).padStart(2,'0');};
const effortLabel=s=>s<60?s+' s':s%60?Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' min':s/60+' min';

/** HTML for the stored Strava enrichment of one ride (ride details), or '' when none. */
export function storedStravaEnrichmentHtml(ride,results,{nl=true}={}){
 if(!stravaRow(ride))return '';
 const result=stravaResultMap(results).get(ride.id);if(!result)return '';
 const t=(a,b)=>nl?a:b;
 const efforts=effortsOf(result).filter(e=>e.watts!==null);
 const climbs=(Array.isArray(result.climbs)?result.climbs:[]).filter(c=>c&&finite(c.gain)).sort((a,b)=>b.gain-a.gain).slice(0,5);
 const cps=(Array.isArray(result.checkpoints)?result.checkpoints:[]).filter(c=>c&&typeof c==='object');
 const kindLabel=k=>({start:t('Start','Start'),middle:t('Midden','Middle'),mid:t('Midden','Middle'),midpoint:t('Midden','Middle'),end:t('Finish','Finish')}[k]||esc(k||''));
 let html='<section class="strava-stored-enrichment" data-strava-stored-enrichment style="margin-top:12px;padding:12px;border:1px solid rgba(255,255,255,.12);border-radius:10px">'+
  '<h3 style="margin:0 0 6px">'+t('Strava-verrijking (opgeslagen in je account)','Strava enrichment (saved in your account)')+'</h3>';
 if(efforts.length)html+='<p style="margin:4px 0"><b>'+t('Beste vermogens','Best power')+'</b>: '+efforts.map(e=>esc(effortLabel(e.durationSeconds))+' · '+n(e.watts)+' W').join(' &nbsp;|&nbsp; ')+'</p>';
 if(climbs.length)html+='<p style="margin:4px 0"><b>'+t('Beklimmingen','Climbs')+'</b>: '+climbs.map(c=>n(c.distance/1000,1)+' km · '+n(c.gain)+' m · '+n(c.grade,1)+'%'+(finite(c.averagePower)?' · '+n(c.averagePower)+' W':'')).join(' &nbsp;|&nbsp; ')+'</p>';
 if(cps.length)html+='<p style="margin:4px 0"><b>'+t('Kaart, geo en weer','Map, geo and weather')+'</b>: '+cps.map(c=>{
   const place=[c.geoPlace||c.geoCity,c.geoCountry].filter(Boolean).join(', ');
   const weather=[finite(c.temperatureC)?n(c.temperatureC,1)+' °C':null,finite(c.windSpeedKmh)?n(c.windSpeedKmh)+' km/h':null,c.weatherStationName?esc(c.weatherStationName):null].filter(Boolean).join(' · ');
   return kindLabel(c.kind)+': '+esc(place||'—')+(weather?' ('+weather+')':'');
  }).join(' &nbsp;|&nbsp; ')+'</p>';
 if(!efforts.length&&!climbs.length&&!cps.length)return '';
 return html+'</section>';
}
