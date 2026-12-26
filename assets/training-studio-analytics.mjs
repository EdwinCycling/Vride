const DAY_MS=86400000;

function dayNumber(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new RangeError('Ongeldige kalenderdag');
 const ms=Date.parse(day+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==day)throw new RangeError('Ongeldige kalenderdag');
 return ms/DAY_MS;
}
const dayText=n=>new Date(n*DAY_MS).toISOString().slice(0,10);
const measuredNumber=n=>Number.isFinite(n)&&n>=0;

// Only consume the already analysed workout and ride summaries. An empty set of
// measured rides has no measured totals, and is never interpreted as a rest day.
export function buildTrainingStudioSeries({workouts=[],valid=[],weekly,asOfDay,evidenceDays=null}={}){
 const selectedStart=dayNumber(weekly?.startDay),selectedEnd=dayNumber(weekly?.endDay),today=dayNumber(asOfDay);
 if(selectedEnd!==selectedStart+6)throw new RangeError('Een week moet zeven dagen bevatten');
 const first=selectedStart-49;
 const buckets=Array.from({length:56},(_,i)=>({
  startDay:dayText(first+i),endDay:dayText(first+i),plannedCount:0,plannedSeconds:0,plannedLoad:0,
  observedRideCount:0,observedActiveSeconds:null,observedMeasuredSeconds:null,observedEstimatedSeconds:null,observedLoad:null,
  loadRideCount:0,candidateCount:Array.isArray(evidenceDays)&&first+i<=today?0:null
 }));
 const byDay=new Map(buckets.map(b=>[b.startDay,b]));
 for(const w of workouts){
  const b=byDay.get(w.day);if(!b)continue;
  b.plannedCount++;b.plannedSeconds+=w.compiled.durationSeconds;
  const e=w.estimate;
  // The relative estimate can exist without FTP. Require a target in watts as
  // evidence that FTP was available before displaying load in the studio.
  if(!measuredNumber(e?.estimatedLoad)||!measuredNumber(e?.normalizedTargetWatts))b.plannedLoad=null;
  else if(b.plannedLoad!==null)b.plannedLoad+=e.estimatedLoad;
 }
 for(const r of valid){
  const b=byDay.get(r.day),summary=r.source?.kind==='strava-enrichment';if(!b||r.day>asOfDay||(!(r.analysis?.measuredSeconds>0)&&!summary))continue;
  b.observedRideCount++;
  b.observedActiveSeconds=(b.observedActiveSeconds??0)+r.analysis.activeDurationSeconds;
  if(r.analysis.measuredSeconds>0)b.observedMeasuredSeconds=(b.observedMeasuredSeconds??0)+r.analysis.measuredSeconds;
  if(summary){const seconds=(r.source.powerSamples??[]).reduce((n,s)=>n+(measuredNumber(s.seconds)?s.seconds:0),0);if(seconds>0)b.observedEstimatedSeconds=(b.observedEstimatedSeconds??0)+seconds;}
  if(measuredNumber(r.load)){b.loadRideCount++;b.observedLoad=(b.observedLoad??0)+r.load;}
 }
 if(Array.isArray(evidenceDays))for(const d of evidenceDays){
  const b=byDay.get(d.day);if(b&&b.candidateCount!==null&&Number.isSafeInteger(d.candidates)&&d.candidates>=0)b.candidateCount+=d.candidates;
 }
 const weeks=[];
 for(let i=0;i<8;i++){
  const days=buckets.slice(i*7,i*7+7),sum=key=>days.reduce((n,d)=>n+(d[key]??0),0);
  const observedRideCount=sum('observedRideCount'),loadRideCount=sum('loadRideCount');
  const candidateDays=days.filter(d=>d.startDay<=asOfDay);
  weeks.push({startDay:days[0].startDay,endDay:days[6].endDay,
   plannedCount:sum('plannedCount'),plannedSeconds:sum('plannedSeconds'),plannedLoad:days.some(d=>d.plannedLoad===null)?null:sum('plannedLoad'),
   observedRideCount,observedActiveSeconds:observedRideCount?sum('observedActiveSeconds'):null,
   observedMeasuredSeconds:observedRideCount?sum('observedMeasuredSeconds'):null,observedEstimatedSeconds:days.some(d=>d.observedEstimatedSeconds!==null)?sum('observedEstimatedSeconds'):null,
   observedLoad:loadRideCount?sum('observedLoad'):null,loadRideCount,
   candidateCount:candidateDays.length&&Array.isArray(evidenceDays)?sum('candidateCount'):null});
 }
 return {days:buckets.slice(-7),weeks};
}
