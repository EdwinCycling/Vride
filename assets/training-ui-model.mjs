import {compileWorkout,estimatedWorkoutLoad,weeklyPlanActual,dailyMeasuredLoads,fitnessSeries} from './training-planning-core.mjs';
import {compileFtpTimeline,ftpAt,analyseMeasuredPower,bestMeasuredEfforts,measuredPowerZones,detectedThresholdEfforts} from './training-power-core.mjs';
import {deriveRideTrainingMetrics} from './training-ride-metrics.mjs';
import {buildTrainingStudioSeries} from './training-studio-analytics.mjs?v=2';
// Explicit, fixed display bands in % of the owner-entered FTP at ride start.
// This is an analytical grouping, not a physiological threshold estimate.
export const DISPLAY_POWER_BANDS=Object.freeze([
 {id:'z1',label:'Z1',upperPercentFtp:55},{id:'z2',label:'Z2',upperPercentFtp:75},{id:'z3',label:'Z3',upperPercentFtp:90},{id:'z4',label:'Z4',upperPercentFtp:105},{id:'z5',label:'Z5',upperPercentFtp:120},{id:'z6',label:'Z6',upperPercentFtp:150},{id:'z7',label:'Z7',upperPercentFtp:null}
].map(Object.freeze));
function observedZoneDistribution(rows){
 if(!rows.length)return null;
 const bands=DISPLAY_POWER_BANDS.map((z,i)=>({...z,lowerPercentFtp:i?DISPLAY_POWER_BANDS[i-1].upperPercentFtp:0,seconds:0}));
 let activeSeconds=0,measuredSeconds=0,estimatedSeconds=0,estimatedClassifiedSeconds=0,withoutFtpSeconds=0,classifiedRideCount=0;
 for(const row of rows){
  const a=row.analysis;activeSeconds+=a.activeDurationSeconds;measuredSeconds+=a.measuredSeconds;
  if(row.source?.kind===STRAVA_TRAINING_KIND){
   let counted=0;
   for(const s of row.source.powerSamples??[]){
    if(!Number.isFinite(s.value)||!Number.isFinite(s.seconds)||s.seconds<=0||counted+s.seconds>a.activeDurationSeconds+1e-6)continue;
    counted+=s.seconds;
    if(a.ftpWatts===null){withoutFtpSeconds+=s.seconds;continue;}
    const band=bands.find(z=>z.upperPercentFtp===null||s.value/a.ftpWatts*100<z.upperPercentFtp);
    if(band){band.seconds+=s.seconds;estimatedClassifiedSeconds+=s.seconds;}
   }
   estimatedSeconds+=counted;if(counted&&a.ftpWatts!==null)classifiedRideCount++;
   continue;
  }
  if(a.ftpWatts===null){withoutFtpSeconds+=a.measuredSeconds;continue;}
  if(!a.measuredSeconds)continue;
  const zones=measuredPowerZones(row.source,DISPLAY_POWER_BANDS);classifiedRideCount++;
  zones.zones.forEach((zone,i)=>{bands[i].seconds+=zone.measuredSeconds;});
 }
 const classifiedSeconds=bands.reduce((n,z)=>n+z.seconds,0),unmeasuredSeconds=Math.max(0,activeSeconds-measuredSeconds-estimatedSeconds);
 const percent=seconds=>100*seconds/activeSeconds;
 return {rideCount:rows.length,classifiedRideCount,activeSeconds,measuredSeconds,estimatedSeconds,estimatedClassifiedSeconds,classifiedSeconds,withoutFtpSeconds,unmeasuredSeconds,withoutFtpPercent:percent(withoutFtpSeconds),unmeasuredPercent:percent(unmeasuredSeconds),bands:bands.map(z=>({...z,seconds:classifiedSeconds?z.seconds:null,percentOfLoadedActive:classifiedSeconds?percent(z.seconds):null}))};
}
function observedWeekComparison(rows,weekly,asOfDay,evidenceDays){
 // Compare equal calendar weekdays; the current local day may still be in progress.
 const end=asOfDay<weekly.endDay?asOfDay:weekly.endDay;if(end<weekly.startDay)return null;
 const previousStart=shiftDay(weekly.startDay,-7),previousEnd=shiftDay(end,-7);
 const summary=(from,to)=>{const measured=rows.filter(r=>r.day>=from&&r.day<=to&&r.analysis.measuredSeconds>0),selected=Array.isArray(evidenceDays)?evidenceDays.filter(d=>d.day>=from&&d.day<=to):null;
  const candidateCount=selected?selected.reduce((sum,d)=>sum+d.candidates,0):null;
  const loadRows=measured.filter(r=>r.load!==null);const active=measured.reduce((sum,r)=>sum+r.analysis.activeDurationSeconds,0),powerSeconds=measured.reduce((sum,r)=>sum+r.analysis.measuredSeconds,0);
  return {from,to,candidateCount,rides:measured.length||null,knownActiveSeconds:measured.length?active:null,measuredSeconds:measured.length?powerSeconds:null,unmeasuredSeconds:measured.length?active-powerSeconds:null,workKj:measured.length?measured.reduce((sum,r)=>sum+r.analysis.observedWorkKj,0):null,measuredCoverage:measured.length?100*powerSeconds/active:null,fullPowerRideCount:measured.length?measured.filter(r=>r.analysis.status==='complete').length:null,loadRides:loadRows.length||null,knownLoad:loadRows.length?loadRows.reduce((sum,r)=>sum+r.load,0):null};
 };
 return {matchedCurrentDay:end===asOfDay,selected:summary(weekly.startDay,end),previous:summary(previousStart,previousEnd)};
}
export const rideCurveDurations=Object.freeze([5,15,30,60,120,300,600,1200,1800,3600]);
function observedRideDrilldown(valid,wantedId){
 const available=valid.filter(r=>r.analysis.measuredSeconds>0||r.source?.kind===STRAVA_TRAINING_KIND&&
  (r.analysis.averagePowerWatts!==null||r.analysis.stravaWeightedPowerWatts!==null||r.efforts.some(e=>e.watts!==null))).sort((a,b)=>Date.parse(b.source.startedAt)-Date.parse(a.source.startedAt));
 const options=available.map(r=>({id:r.id,day:r.day,startedAt:r.source.startedAt,measuredSeconds:r.analysis.measuredSeconds,status:r.analysis.status}));
 const selected=available.find(r=>r.id===wantedId)??null;if(!selected)return {options,selected:null};
 const a=selected.analysis;
 return {options,selected:{id:selected.id,day:selected.day,startedAt:selected.source.startedAt,activeSeconds:a.activeDurationSeconds,measuredSeconds:a.measuredSeconds,coverage:a.coverage,ftpWatts:a.ftpWatts,status:a.status,metrics:selected.source?.kind===STRAVA_TRAINING_KIND?{averagePowerWatts:a.averagePowerWatts,normalizedPowerWatts:null,heartRateBpm:null,workKj:a.summaryWorkKj,intensityFactor:null,trainingLoad:a.trainingLoad,variabilityIndex:null,efficiencyFactor:null}:deriveRideTrainingMetrics(a,selected.source),curve:selected.source?.kind===STRAVA_TRAINING_KIND?rideCurveDurations.map(durationSeconds=>({durationSeconds,watts:(Array.isArray(selected.source.powerEfforts)?selected.source.powerEfforts:[]).find(e=>e?.durationSeconds===durationSeconds)?.watts??null,startSecond:null,status:'strava-derived',coverage:null})):bestMeasuredEfforts(selected.source,rideCurveDurations),threshold:selected.source?.kind===STRAVA_TRAINING_KIND?null:detectedThresholdEfforts(selected.source)}};
}
function observedSensors(rows){
 const activeSeconds=rows.reduce((sum,r)=>sum+r.analysis.activeDurationSeconds,0);if(!activeSeconds)return null;
 const summarize=kind=>{let count=0,total=0,min=Infinity,max=-Infinity,rides=0;for(const r of rows){const s=r.source.provenance?.method==='vride-measured-observed-second-v2'&&r.source.provenance?.finalized===true?r.source.sensorSummary?.[kind]:null;if(!s?.measuredSeconds||!Number.isInteger(s.measuredSeconds)||s.measuredSeconds>r.analysis.activeDurationSeconds||![s.observedMean,s.observedMin,s.observedMax].every(Number.isFinite))continue;count+=s.measuredSeconds;total+=s.observedMean*s.measuredSeconds;min=Math.min(min,s.observedMin);max=Math.max(max,s.observedMax);rides++;}return {measuredSeconds:count,rides,mean:count?total/count:null,min:count?min:null,max:count?max:null,coverage:100*count/activeSeconds};};
 return {activeSeconds,heartRate:summarize('heartRate'),cadence:summarize('cadence')};
}
export const effortDurations=[5,60,300,1200,3600];
// Aggregate existing observed per-ride effort results only, no extra scans or IO.
function observedPowerProgression(valid,weekly,asOfDay,evidenceDays,requestedDuration){
 const duration=effortDurations.includes(requestedDuration)?requestedDuration:300;
 const end=asOfDay<weekly.endDay?asOfDay:weekly.endDay;if(end<weekly.startDay)return {duration,windows:[],sameWeekdays:false};
 const windows=[];for(let i=7;i>=0;i--){const from=shiftDay(weekly.startDay,-7*i),to=shiftDay(end,-7*i);
  const rows=valid.filter(r=>r.day>=from&&r.day<=to&&(r.analysis.measuredSeconds>0||r.source?.kind===STRAVA_TRAINING_KIND&&r.efforts.some(e=>e.watts!==null))),eligible=rows.map(r=>({row:r,effort:r.efforts.find(x=>x.durationSeconds===duration)})).filter(x=>x.effort?.watts!==null&&x.effort?.watts!==undefined);
  // Deterministic tie break prioritizes fully covered source rides, then newest timestamp.
  eligible.sort((a,b)=>b.effort.watts-a.effort.watts||Number(a.effort.status==='observed-partial')-Number(b.effort.status==='observed-partial')||Date.parse(b.row.source.startedAt)-Date.parse(a.row.source.startedAt)||a.row.id.localeCompare(b.row.id));
  const winner=eligible[0];const candidateCount=Array.isArray(evidenceDays)?evidenceDays.filter(d=>d.day>=from&&d.day<=to).reduce((sum,d)=>sum+d.candidates,0):null;
  windows.push({from,to,candidateCount,measuredRideCount:rows.length,eligibleRideCount:eligible.length,best:winner?{rideId:winner.row.id,day:winner.row.day,watts:winner.effort.watts,status:winner.effort.status,coverage:winner.effort.coverage}:null});
 }
 return {duration,windows,sameWeekdays:end<weekly.endDay,todayIncluded:end===asOfDay};
}
export const calendarDay=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const shiftDay=(day,delta)=>new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
export function normalizePlan(value=[]){
 if(!Array.isArray(value)||value.length>5000)throw new Error('Ongeldige planning');const seen=new Set();
 return value.map(x=>{if(typeof x.day!=='string'||shiftDay(x.day,0)!==x.day||seen.has(x.id))throw new Error('Ongeldige afspraak');seen.add(x.id);const c=compileWorkout(x);return {id:c.id,name:c.name,day:x.day,steps:JSON.parse(JSON.stringify(x.steps))};});
}
// Strava archive rides (summary + durably stored best efforts) shown in the Training studio.
// These are Strava summary estimates, not native observed-second measurements: zones and
// sensor charts stay native-only, and the fitness trend never treats them as complete measurements.
export const STRAVA_TRAINING_KIND='strava-enrichment';
const stravaNum=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
function stravaSummaryTraining(row,source,timeline){
 const active=source.activeDurationSeconds;
 if(!Number.isInteger(active)||active<=0)throw new Error('invalid Strava duration');
 const ftp=ftpAt(timeline,source.startedAt);
 const weighted=stravaNum(source.weightedAveragePowerWatts),avg=stravaNum(source.averagePowerWatts),power=weighted??avg;
 const load=ftp&&power!==null?100*active/3600*(power/ftp.watts)**2:null;
 const work=avg!==null?avg*active/1000:null;
 const analysis={method:'strava-summary-estimate-v1',status:'strava-summary',activeDurationSeconds:active,declaredSeconds:active,measuredSeconds:0,coverage:null,
  averagePowerWatts:avg,observedAveragePowerWatts:null,workKj:null,observedWorkKj:null,summaryWorkKj:work,ftpWatts:ftp?.watts??null,ftpEffectiveAt:ftp?.effectiveAt??null,
  normalizedPowerWatts:null,stravaWeightedPowerWatts:weighted,intensityFactor:null,trainingLoad:load,
  normalizedPowerReason:'strava-summary',loadReason:load!==null?null:power===null?'power-unavailable':'ftp-not-set-at-ride-start'};
 const stored=new Map((Array.isArray(source.powerEfforts)?source.powerEfforts:[]).map(e=>[e?.durationSeconds,stravaNum(e?.watts)]));
 const efforts=effortDurations.map(durationSeconds=>({durationSeconds,watts:stored.get(durationSeconds)??null,startSecond:null,status:'strava-derived',coverage:null}));
 return {analysis,efforts};
}
export function buildTrainingView({plan=[],weekContaining,asOfDay,ftpTimeline=[],measuredActivities=[],dayStatus=[],baseline=null,coverageLabel=null,evidenceDays=null,selectedEffortRideId=null,progressionDuration=300}={}){
 const timeline=compileFtpTimeline(ftpTimeline),ftp=ftpAt(timeline,asOfDay+'T23:59:59Z');
 const workouts=normalizePlan(plan).map(x=>{const compiled=compileWorkout(x);return {...x,compiled,estimate:estimatedWorkoutLoad(compiled,ftp?.watts??null)};});
 const records=new Map(effortDurations.map(d=>[d,{durationSeconds:d,watts:null}]));const valid=[];let invalid=0;
 for(const row of measuredActivities){try{if(!row.id||shiftDay(row.day,0)!==row.day||row.day>asOfDay)throw new Error('invalid day');if(valid.some(x=>x.id===row.id))throw new Error('duplicate');const source={...row.activity,ftpTimeline:timeline};let analysis,efforts;if(source.kind===STRAVA_TRAINING_KIND){({analysis,efforts}=stravaSummaryTraining(row,source,timeline));}else{analysis=analyseMeasuredPower(source);efforts=bestMeasuredEfforts(source,effortDurations);}for(const e of efforts){const prev=records.get(e.durationSeconds);if(e.watts!==null&&e.watts!==undefined&&(prev.watts===null||e.watts>prev.watts))records.set(e.durationSeconds,{...e,day:row.day,rideId:row.id});}valid.push({id:row.id,day:row.day,durationSeconds:analysis.activeDurationSeconds,load:analysis.trainingLoad,analysis,source,efforts});}catch{invalid++;}}
 const weekly=weeklyPlanActual({weekContaining,asOfDay,planned:workouts.map(w=>({id:w.id,day:w.day,durationSeconds:w.compiled.durationSeconds,estimatedLoad:w.estimate.normalizedTargetWatts===null?null:w.estimate.estimatedLoad})),actual:valid,dayStatus});
 const weekRows=valid.filter(r=>r.day>=weekly.startDay&&r.day<=weekly.endDay);
 const observedRows=weekRows.filter(r=>r.analysis.measuredSeconds>0),powerZones=observedZoneDistribution(weekRows),sensorWeek=observedSensors(weekRows);
 const observedWeek=observedRows.length?{rideCount:observedRows.length,seconds:observedRows.reduce((n,r)=>n+r.analysis.measuredSeconds,0),workKj:observedRows.reduce((n,r)=>n+r.analysis.observedWorkKj,0),loadCount:observedRows.filter(r=>r.load!==null).length,knownLoad:observedRows.reduce((n,r)=>n+(r.load??0),0)}:null;
 let trend=null,trendError=false;
 if(baseline){try{const startDay=shiftDay(baseline.day,1);if(startDay<=asOfDay){const daily=dailyMeasuredLoads({startDay,endDay:asOfDay,activities:valid,dayStatus});trend=fitnessSeries({startDay,endDay:asOfDay,baseline,days:daily}).at(-1);}}catch{trendError=true;}}
 const weekComparison=observedWeekComparison(valid,weekly,asOfDay,evidenceDays);
 const rideDrilldown=observedRideDrilldown(valid,selectedEffortRideId);
 const powerProgression=observedPowerProgression(valid,weekly,asOfDay,evidenceDays,progressionDuration);
 const studioSeries=buildTrainingStudioSeries({workouts,valid,weekly,asOfDay,evidenceDays});
 return {weekly,observedWeek,powerZones,sensorWeek,weekComparison,rideDrilldown,powerProgression,studioSeries,ftp,workouts,records:[...records.values()],trend,trendError,measuredCount:valid.filter(x=>x.analysis.measuredSeconds>0).length,invalid,coverageLabel};
}
export function makeWorkoutSteps(rows){
 return rows.map(r=>{const min=Number(r.minutes),seconds=Math.round(min*60);if(!Number.isFinite(min)||min<=0||Math.abs(seconds-min*60)>1e-6)throw new Error('Duur moet positief zijn en hele seconden bevatten.');
 const target=(x)=>{if(x===''||x===null||!Number.isFinite(Number(x)))throw new Error('Vul een geldig FTP-percentage in.');return Number(x);};
 if(r.kind==='steady')return {kind:'steady',durationSeconds:seconds,percentFtp:target(r.from)};
 if(r.kind==='ramp')return {kind:'ramp',durationSeconds:seconds,fromPercentFtp:target(r.from),toPercentFtp:target(r.to)};
 if(r.kind==='repeat'){const rest=Number(r.restMinutes)*60;if(r.restMinutes===''||!Number.isInteger(rest)||rest<0)throw new Error('Hersteltijd moet in hele seconden.');return {kind:'repeat',count:Number(r.repeats),steps:[{kind:'steady',durationSeconds:seconds,percentFtp:target(r.from)},...(rest?[{kind:'steady',durationSeconds:rest,percentFtp:target(r.to)}]:[])]};}
 throw new Error('Onbekend type interval.');});
}
export function stepsToRows(steps){return steps.map(s=>s.kind==='repeat'?{kind:'repeat',minutes:s.steps[0].durationSeconds/60,from:s.steps[0].percentFtp,to:s.steps[1]?.percentFtp??50,restMinutes:(s.steps[1]?.durationSeconds??0)/60,repeats:s.count}:s.kind==='steady'?{kind:'steady',minutes:s.durationSeconds/60,from:s.percentFtp,to:75,restMinutes:3,repeats:4}:{kind:'ramp',minutes:s.durationSeconds/60,from:s.fromPercentFtp,to:s.toPercentFtp,restMinutes:3,repeats:4});}
