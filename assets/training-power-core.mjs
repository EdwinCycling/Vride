/** Pure, independent vRide training calculations. No IO, invented power, device control or storage. */
export const POWER_SOURCES = Object.freeze(['power-meter','smart-trainer-measured','original-file-measured']);
const sources=new Set(POWER_SOURCES);
const MAX_SECONDS=7*86400;
const positive=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=max;
const measured=(v)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=5000;
const seconds=(v)=>Number.isInteger(v)&&v>=0&&v<=MAX_SECONDS;
function utcInstant(value){
 const m=typeof value==='string'&&value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/);
 if(!m||Number(m[4])>23||Number(m[5])>59||Number(m[6])>59) throw new RangeError('explicit zoned timestamp required');
 const day=new Date(m.slice(1,4).join('-')+'T00:00:00Z');
 if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==m.slice(1,4).join('-')) throw new RangeError('invalid date');
 const stamp=Date.parse(value);if(!Number.isFinite(stamp))throw new RangeError('invalid timestamp');
 return stamp;
}
export function compileFtpTimeline(entries){
 if(!Array.isArray(entries)||entries.length>10000) throw new TypeError('FTP timeline array required');
 const timeline=entries.map(e=>{
   if(!positive(e?.watts,2000))throw new RangeError('owner FTP watts required (0 < watts <= 2000)');
   return Object.freeze({effectiveMs:utcInstant(e.effectiveAt),effectiveAt:new Date(utcInstant(e.effectiveAt)).toISOString(),watts:e.watts});
 }).sort((a,b)=>a.effectiveMs-b.effectiveMs);
 if(timeline.some((e,i)=>i>0&&e.effectiveMs===timeline[i-1].effectiveMs))throw new RangeError('duplicate FTP effective instant');
 return Object.freeze(timeline);
}
export function ftpAt(timeline,startedAt){
 const ms=utcInstant(startedAt);
 if(!Array.isArray(timeline))throw new TypeError('compiled FTP timeline required');
 let hit=null,last=-Infinity;
 for(const v of timeline) {
   if(!Number.isFinite(v?.effectiveMs)||v.effectiveMs<=last||!positive(v.watts,2000))throw new TypeError('invalid compiled FTP timeline');
   last=v.effectiveMs;if(v.effectiveMs<=ms)hit=v;
 }
 return hit;
}
function validateActivity(activity){
 utcInstant(activity?.startedAt);
 const active=activity?.activeDurationSeconds;
 if(!seconds(active)||active===0)throw new RangeError('explicit positive active duration required');
 if(!Array.isArray(activity?.segments)||activity.segments.length>MAX_SECONDS)throw new TypeError('segments required');
 const list=activity.segments.slice().sort((a,b)=>a.startSecond-b.startSecond);
 let previousEnd=0,declared=0;
 for(const s of list){
   if(!seconds(s?.startSecond)||!seconds(s?.durationSeconds)||s.durationSeconds===0||s.startSecond+s.durationSeconds>MAX_SECONDS||!Array.isArray(s.watts)||s.watts.length!==s.durationSeconds)throw new RangeError('explicit 1-second segment length and bins required');
   if(s.startSecond<previousEnd)throw new RangeError('overlapping segments');
   previousEnd=s.startSecond+s.durationSeconds;declared+=s.durationSeconds;
 }
 if(declared>active)throw new RangeError('declared samples exceed active duration');
 return {list,active,declared};
}
/** A watt bin is the actual measured mean for [startSecond+i,startSecond+i+1). Unknown is null. A pause is a segment boundary. */
function visit(activity,onBin,onReset){
 const {list,active,declared}=validateActivity(activity);
 let measuredSeconds=0,energy=0;
 for(const s of list){
   // Even adjacent segment boundaries explicitly reset unless importer establishes continuity.
   onReset();
   for(let i=0;i<s.durationSeconds;i++){
     const w=sources.has(s.source)&&measured(s.watts[i])?s.watts[i]:null;
     if(w===null){onReset();continue;}
     measuredSeconds++;energy+=w;onBin(w,s.startSecond+i);
   }
 }
 return {active,declared,measuredSeconds,energy};
}
export function analyseMeasuredPower(activity){
 const ring=new Float64Array(30);let index=0,count=0,sum=0,windowCount=0,fourthSum=0;
 const {active,declared,measuredSeconds,energy}=visit(activity,w=>{
   if(count===30)sum-=ring[index];else count++;
   ring[index]=w;index=(index+1)%30;sum+=w;
   if(count===30){windowCount++;fourthSum+=(sum/30)**4;}
 },()=>{count=0;index=0;sum=0;});
 const ftp=ftpAt(activity.ftpTimeline??[],activity.startedAt);
 const complete=active===measuredSeconds;
 const windowCoverage=windowCount/active;
 const np=complete&&active>=600&&windowCoverage>=0.9&&windowCount>0?Math.pow(fourthSum/windowCount,0.25):null;
 const intensityFactor=np!==null&&ftp?np/ftp.watts:null;
 return {method:'vride-measured-rolling30-fourth-power-v1',status:complete?'complete':measuredSeconds?'partial':'missing',
   activeDurationSeconds:active,declaredSeconds:declared,measuredSeconds,coverage:measuredSeconds/active,
   windowCount,windowCoverage,averagePowerWatts:complete?energy/active:null,observedAveragePowerWatts:measuredSeconds?energy/measuredSeconds:null,
   workKj:complete?energy/1000:null,observedWorkKj:measuredSeconds?energy/1000:null,
   ftpWatts:ftp?.watts??null,ftpEffectiveAt:ftp?.effectiveAt??null,
   normalizedPowerWatts:np,intensityFactor,trainingLoad:intensityFactor===null?null:active/3600*intensityFactor**2*100,
   normalizedPowerReason:np!==null?null:!complete?'incomplete-measurement':active<600?'shorter-than-10-minutes':'insufficient-contiguous-windows',
   loadReason:intensityFactor!==null?null:np===null?'normalized-power-unavailable':'ftp-not-set-at-ride-start'};
}
/** Return measured best duration windows only, never bridge missing data/pause. Partial coverage is not an all-time record proof. */
export function bestMeasuredEfforts(activity,durations=[5,15,30,60,120,300,600,1200,1800,3600]){
 if(!Array.isArray(durations)||durations.length===0||durations.length>64||durations.some(d=>!Number.isInteger(d)||d<1||d>86400)||new Set(durations).size!==durations.length)throw new RangeError('unique positive effort durations (<=86400s) required');
 const windows=durations.map(durationSeconds=>({durationSeconds,ring:new Float64Array(durationSeconds),index:0,count:0,sum:0,best:null,startSecond:null}));
 const {active,measuredSeconds}=visit(activity,(w,t)=>{
   for(const a of windows){
     if(a.count===a.durationSeconds)a.sum-=a.ring[a.index];else a.count++;
     a.ring[a.index]=w;a.index=(a.index+1)%a.durationSeconds;a.sum+=w;
     if(a.count===a.durationSeconds&&(a.best===null||a.sum/a.durationSeconds>a.best)){a.best=a.sum/a.durationSeconds;a.startSecond=t-a.durationSeconds+1;}
   }
 },()=>{for(const a of windows){a.index=0;a.count=0;a.sum=0;}});
 return windows.map(a=>({durationSeconds:a.durationSeconds,watts:a.best,startSecond:a.startSecond,status:a.best===null?'missing':active===measuredSeconds?'observed-complete':'observed-partial',coverage:measuredSeconds/active}));
}

/** Strict detected ≥100% FTP blocks, at least 30 actual consecutive measured bins.
 * These are observed power-threshold spans, not inferred workout/lap boundaries.
 * Stop at any below-threshold bin, explicit segment boundary or missing/untrusted bin.
 */
export function detectedThresholdEfforts(activity,{minSeconds=30,percentFtp=100,maxShown=40}={}){
 if(!Number.isInteger(minSeconds)||minSeconds<1||minSeconds>3600||!positive(percentFtp,500)||!Number.isInteger(maxShown)||maxShown<1||maxShown>200)throw RangeError('Invalid effort detection policy');
 const ftp=ftpAt(activity.ftpTimeline??[],activity.startedAt),limit=ftp?ftp.watts*percentFtp/100:null;
 let start=null,last=null,count=0,sum=0,peak=0,total=0;const blocks=[];
 const finish=()=>{if(count>=minSeconds){total++;if(blocks.length<maxShown)blocks.push({startSecond:start,endSecondExclusive:last+1,durationSeconds:count,averageWatts:sum/count,peakWatts:peak,percentFtp:100*(sum/count)/ftp.watts});}start=last=null;count=0;sum=peak=0;};
 const {active,measuredSeconds}=visit(activity,(w,t)=>{if(limit===null||w<limit){finish();return;}if(last!==null&&t!==last+1)finish();if(start===null)start=t;last=t;count++;sum+=w;peak=Math.max(peak,w);},finish);finish();
 return {ftpWatts:ftp?.watts??null,thresholdWatts:limit,minSeconds,percentFtp,coverage:measuredSeconds/active,total:ftp&&measuredSeconds?total:null,blocks};
}

/** Individual source observations; one actual observation per elapsed whole-second bin.
 * Caller supplies pause/active spans and offsets from same monotonic clock. No resampling,
 * last-known hold or repeated value expansion. Multiple observations in one bin are ambiguous,
 * unless producer supplies a validated bin mean directly through analyseMeasuredPower().
 */
export function assembleMeasuredActivity({startedAt,activeSpans,observations,ftpTimeline=[]}={}){
 utcInstant(startedAt);
 if(!Array.isArray(activeSpans)||!activeSpans.length||!Array.isArray(observations)||observations.length>MAX_SECONDS*4)throw new TypeError('active spans and observations required');
 const spans=activeSpans.map(s=>{
   if(!seconds(s?.startSecond)||!seconds(s?.durationSeconds)||!s.durationSeconds||s.startSecond+s.durationSeconds>MAX_SECONDS)throw new RangeError('whole second active span required');
   return {startSecond:s.startSecond,durationSeconds:s.durationSeconds};
 }).sort((a,b)=>a.startSecond-b.startSecond);
 let previousEnd=0;
 for(const s of spans){if(s.startSecond<previousEnd)throw new RangeError('overlapping active spans');previousEnd=s.startSecond+s.durationSeconds;}
 const bins=new Map();
 for(const x of observations){
   if(typeof x?.offsetSeconds!=='number'||!Number.isFinite(x.offsetSeconds)||x.offsetSeconds<0||x.offsetSeconds>=MAX_SECONDS)throw new RangeError('valid monotonic observation offsets required');
   const sec=Math.floor(x.offsetSeconds);
   if(bins.has(sec))bins.set(sec,null); // no duplicate weighting/guessing
   else bins.set(sec,sources.has(x.source)&&measured(x.watts)?x:null);
 }
 const segments=[];let activeDurationSeconds=0,ambiguousOrMissingSeconds=0;
 for(const span of spans){
   activeDurationSeconds+=span.durationSeconds;
   // Preserve pause boundaries and split source changes. Missing bins remain explicit null.
   let run=null;
   for(let i=0;i<span.durationSeconds;i++){
     const second=span.startSecond+i,event=bins.get(second);
     const source=event?.source??'unknown';
     if(!event)ambiguousOrMissingSeconds++;
     if(!run||run.source!==source){
       run={startSecond:second,durationSeconds:0,source,watts:[]};segments.push(run);
     }
     run.durationSeconds++;run.watts.push(event?.watts??null);
   }
 }
 return {startedAt,activeDurationSeconds,segments,ftpTimeline,assembly:{method:'one-observation-per-active-second-v1',ambiguousOrMissingSeconds}};
}

/** Owner-defined zone upper limits as percentages of historical FTP. The final zone is open-ended.
 * Only actual measured bins count. Return missing coverage, no percentages allocated to unseen data.
 */
export function measuredPowerZones(activity,definitions){
 if(!Array.isArray(definitions)||definitions.length<2||definitions.length>20)throw new RangeError('2..20 power zones required');
 let prev=0;const ids=new Set();
 const zones=definitions.map((x,i)=>{
   if(typeof x?.id!=='string'||!x.id.trim()||ids.has(x.id)||typeof x.label!=='string'||!x.label.trim())throw new RangeError('unique zone ID and label required');
   ids.add(x.id);
   const max=x.upperPercentFtp;
   if(i===definitions.length-1){if(max!==null)throw new RangeError('final zone upper limit must be null');}
   else if(!positive(max,500)||max<=prev)throw new RangeError('zone limits must ascend');
   const zone={id:x.id,label:x.label,lowerPercentFtp:prev,upperPercentFtp:max,measuredSeconds:0};
   prev=max??prev;return zone;
 });
 const ftp=ftpAt(activity.ftpTimeline??[],activity.startedAt);
 const {active,measuredSeconds}=visit(activity,w=>{
   if(!ftp)return;
   const percentage=w/ftp.watts*100;
   const zone=zones.find(z=>z.upperPercentFtp===null||percentage<z.upperPercentFtp);
   zone.measuredSeconds++;
 },()=>{});
 return {ftpWatts:ftp?.watts??null,coverage:measuredSeconds/active,unknownSeconds:ftp?active-measuredSeconds:active,
   zones:zones.map(z=>({...z,measuredSeconds:ftp?z.measuredSeconds:null,percentOfActiveDuration:ftp?100*z.measuredSeconds/active:null}))};
}
