/** Independent planning and mathematical trend estimates; no execution/device control, data access or coaching advice. */
const DAY_MS=86400000;
function dayNumber(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new RangeError('calendar day yyyy-mm-dd required');
 const ms=Date.parse(day+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==day)throw new RangeError('invalid calendar day');
 return ms/DAY_MS;
}
const dayText=n=>new Date(n*DAY_MS).toISOString().slice(0,10);
const nonnegative=(v,max=1000000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const duration=v=>Number.isInteger(v)&&v>=0&&v<=7*86400;
function indexDays(days){
 if(!Array.isArray(days))throw new TypeError('day-status array required');
 const entries=new Map();
 for(const x of days){
   const n=dayNumber(x?.day);
   if(entries.has(n)||!['complete','rest','unknown'].includes(x.status))throw new RangeError('unique day completeness status required');
   entries.set(n,x);
 }
 return entries;
}
export function fitnessSeries({startDay,endDay,baseline=null,days=[],fitnessDays=42,fatigueDays=7}={}){
 const first=dayNumber(startDay),last=dayNumber(endDay);
 if(last<first||last-first>366*30)throw new RangeError('trend range invalid');
 if(!nonnegative(fitnessDays,365)||!nonnegative(fatigueDays,365)||fitnessDays<1||fatigueDays<1||fitnessDays<=fatigueDays)throw new RangeError('time constants invalid');
 let fitness=null,fatigue=null;
 if(baseline!==null){
   if(dayNumber(baseline.day)!==first-1||!nonnegative(baseline.fitness)||!nonnegative(baseline.fatigue))throw new RangeError('explicit end-of-previous-day baseline required');
   fitness=baseline.fitness;fatigue=baseline.fatigue;
 }
 const alphaF=-Math.expm1(-1/fitnessDays),alphaA=-Math.expm1(-1/fatigueDays);
 const index=indexDays(days),result=[];
 for(let n=first;n<=last;n++){
   const entry=index.get(n);
   if(entry?.status==='rest'&&entry.load!=null&&entry.load!==0)throw new RangeError('rest day cannot carry nonzero load');
   if(entry?.status==='complete'&&!nonnegative(entry.load))throw new RangeError('complete day requires valid measured load');
   const load=entry?.status==='rest'?0:entry?.status==='complete'?entry.load:null;
   const form=fitness!==null&&fatigue!==null?fitness-fatigue:null; // before today's activity
   if(load===null||fitness===null||fatigue===null){fitness=null;fatigue=null;}
   else {fitness+=(load-fitness)*alphaF;fatigue+=(load-fatigue)*alphaA;}
   result.push({day:dayText(n),load,status:entry?.status??'unknown',fitness,fatigue,form,model:fitness===null?'unavailable':'estimate',fitnessDays,fatigueDays});
 }
 return result;
}
function indexActivities(records,planned){
 if(!Array.isArray(records)||records.length>100000)throw new TypeError('activity list required');
 const days=new Map(),ids=new Set();
 for(const x of records){
   const n=dayNumber(x?.day);
   if(typeof x.id!=='string'||!x.id.trim()||ids.has(x.id))throw new RangeError('unique activity ID required');
   ids.add(x.id);
   if(x.durationSeconds!==null&&!duration(x.durationSeconds))throw new RangeError('duration must be explicit or null');
   const load=planned?x.estimatedLoad:x.load;
   if(load!==null&&!nonnegative(load))throw new RangeError('load must be explicit or null');
   if(!days.has(n))days.set(n,[]);
   days.get(n).push({durationSeconds:x.durationSeconds,load});
 }
 return days;
}
const totals=(items)=>({count:items.length,knownDurationSeconds:items.reduce((s,x)=>s+(x.durationSeconds??0),0),knownLoad:items.reduce((s,x)=>s+(x.load??0),0),durationComplete:items.every(x=>x.durationSeconds!==null),loadComplete:items.every(x=>x.load!==null)});
export function weeklyPlanActual({weekContaining,asOfDay,planned=[],actual=[],dayStatus=[],planningComplete=true}={}){
 const selected=dayNumber(weekContaining),asOf=dayNumber(asOfDay);
 const weekday=new Date(selected*DAY_MS).getUTCDay(),first=selected-(weekday+6)%7,last=first+6;
 const plan=indexActivities(planned,true),real=indexActivities(actual,false),statuses=indexDays(dayStatus);
 if(typeof planningComplete!=='boolean')throw new TypeError('planningComplete boolean required');
 const days=[],allPlan=[],allActual=[],planToDate=[];let allElapsedKnown=true,elapsedCount=0;
 for(let n=first;n<=last;n++){
   const p=plan.get(n)??[],a=real.get(n)??[],st=statuses.get(n)?.status??'unknown';
   if(st==='rest'&&a.length)throw new RangeError('rest day cannot carry activities');
   if(n>asOf&&a.length)throw new RangeError('actual activity after as-of day');
   const elapsed=n<=asOf,known=elapsed&&(st==='rest'||(st==='complete'&&a.length>0));
   if(elapsed){elapsedCount++;allElapsedKnown&&=known;planToDate.push(...p);}
   allPlan.push(...p);allActual.push(...a);
   const pTotals=totals(p),aTotals=totals(a);
   days.push({day:dayText(n),state:elapsed?(known?st:'unknown'):'future',planned:{...pTotals,load:planningComplete&&pTotals.loadComplete?pTotals.knownLoad:null,durationSeconds:planningComplete&&pTotals.durationComplete?pTotals.knownDurationSeconds:null},actual:{...aTotals,load:known&&aTotals.loadComplete?aTotals.knownLoad:null,durationSeconds:known&&aTotals.durationComplete?aTotals.knownDurationSeconds:null}});
 }
 const p=totals(allPlan),pt=totals(planToDate),a=totals(allActual);
 const actualComplete=elapsedCount>0&&allElapsedKnown;
 const fullPlan={...p,load:planningComplete&&p.loadComplete?p.knownLoad:null,durationSeconds:planningComplete&&p.durationComplete?p.knownDurationSeconds:null};
 const elapsedPlan={...pt,load:planningComplete&&pt.loadComplete?pt.knownLoad:null,durationSeconds:planningComplete&&pt.durationComplete?pt.knownDurationSeconds:null};
 const elapsedActual={...a,load:actualComplete&&a.loadComplete?a.knownLoad:null,durationSeconds:actualComplete&&a.durationComplete?a.knownDurationSeconds:null};
 return {startDay:dayText(first),endDay:dayText(last),asOfDay,elapsedDays:elapsedCount,days,planned:fullPlan,plannedToDate:elapsedPlan,actual:elapsedActual,difference:{load:elapsedActual.load!==null&&elapsedPlan.load!==null?elapsedActual.load-elapsedPlan.load:null,durationSeconds:elapsedActual.durationSeconds!==null&&elapsedPlan.durationSeconds!==null?elapsedActual.durationSeconds-elapsedPlan.durationSeconds:null}};
}
const MAX_WORKOUT_SECONDS=24*3600,MAX_STEPS=1000;
const percent=v=>nonnegative(v,300);
export function compileWorkout({id,name,steps}={}){
 if(typeof id!=='string'||!id.trim()||id.length>128||typeof name!=='string'||!name.trim()||name.length>200||!Array.isArray(steps)||!steps.length)throw new RangeError('workout id, name and steps required');
 let elapsed=0;const intervals=[];
 function walk(list,depth){
   if(depth>4||!Array.isArray(list)||!list.length||list.length>MAX_STEPS)throw new RangeError('workout nesting/steps limit');
   for(const step of list){
     if(step?.kind==='repeat'){
       if(!Number.isInteger(step.count)||step.count<1||step.count>99)throw new RangeError('repeat count limit');
       for(let n=0;n<step.count;n++)walk(step.steps,depth+1);
     } else {
       if(!['steady','ramp'].includes(step?.kind)||!duration(step.durationSeconds)||!step.durationSeconds)throw new RangeError('invalid workout interval');
       const from=step.kind==='steady'?step.percentFtp:step.fromPercentFtp,to=step.kind==='steady'?step.percentFtp:step.toPercentFtp;
       if(!percent(from)||!percent(to)||elapsed+step.durationSeconds>MAX_WORKOUT_SECONDS||intervals.length>=MAX_STEPS)throw new RangeError('invalid targets or workout limits');
       intervals.push(Object.freeze({kind:step.kind,startSecond:elapsed,endSecond:elapsed+step.durationSeconds,durationSeconds:step.durationSeconds,fromPercentFtp:from,toPercentFtp:to}));elapsed+=step.durationSeconds;
     }
   }
 }
 walk(steps,0);
 return Object.freeze({id,name,durationSeconds:elapsed,intervals:Object.freeze(intervals)});
}
function validateCompiledWorkout(workout){
 if(!Array.isArray(workout?.intervals)||!duration(workout.durationSeconds)||workout.durationSeconds===0||workout.durationSeconds>MAX_WORKOUT_SECONDS||!workout.intervals.length||workout.intervals.length>MAX_STEPS)throw new TypeError('compiled workout required');
 let elapsed=0;
 for(const a of workout.intervals){
   if(!['steady','ramp'].includes(a?.kind)||!duration(a.durationSeconds)||a.durationSeconds===0||a.startSecond!==elapsed||a.endSecond!==elapsed+a.durationSeconds||!percent(a.fromPercentFtp)||!percent(a.toPercentFtp)||(a.kind==='steady'&&a.fromPercentFtp!==a.toPercentFtp))throw new RangeError('malformed compiled workout');
   elapsed=a.endSecond;if(elapsed>MAX_WORKOUT_SECONDS)throw new RangeError('workout total too long');
 }
 if(elapsed!==workout.durationSeconds)throw new RangeError('workout duration mismatch');
}
export function workoutTargetAt(workout,elapsedSecond,ftpWatts=null){
 if(typeof elapsedSecond!=='number'||!Number.isFinite(elapsedSecond)||elapsedSecond<0)throw new RangeError('nonnegative elapsed time required');
 if(ftpWatts!==null&&(!nonnegative(ftpWatts,2000)||ftpWatts===0))throw new RangeError('positive owner FTP or null required');
 validateCompiledWorkout(workout);
 const a=workout.intervals.find(i=>elapsedSecond>=i.startSecond&&elapsedSecond<i.endSecond);
 if(!a)return null;
 const percentage=a.fromPercentFtp+(a.toPercentFtp-a.fromPercentFtp)*(elapsedSecond-a.startSecond)/a.durationSeconds;
 return {interval:a,percentFtp:percentage,watts:ftpWatts===null?null:ftpWatts*percentage/100};
}
/** Target-based estimate only: rolling30 fourth-power over target ratio, never passed to measured analysis. */
export function estimatedWorkoutLoad(workout,ftpWatts=null){
 validateCompiledWorkout(workout);
 if(ftpWatts!==null&&(!nonnegative(ftpWatts,2000)||ftpWatts===0))throw new RangeError('positive owner FTP or null required');
 const ring=new Float64Array(30);let j=0,count=0,sum=0,fourth=0;
 for(const a of workout.intervals){
   for(let i=0;i<a.durationSeconds;i++){
     const ratio=(a.fromPercentFtp+(a.toPercentFtp-a.fromPercentFtp)*(i+0.5)/a.durationSeconds)/100;
     if(count>=30)sum-=ring[j];ring[j]=ratio;j=(j+1)%30;sum+=ratio;count++;
     if(count>=30)fourth+=(sum/30)**4;
   }
 }
 const relative=count>=600?(fourth/(count-29))**0.25:null;
 return {kind:'planned-estimate',durationSeconds:count,normalizedTargetWatts:relative===null||ftpWatts===null?null:relative*ftpWatts,relativeTargetIntensity:relative,estimatedLoad:relative===null?null:count/3600*relative**2*100};
}

/** Create day load records from deduplicated measured-analysis summaries.
 * Completeness comes only from explicit owner/import manifest, not absence of activities.
 */
export function dailyMeasuredLoads({startDay,endDay,activities=[],dayStatus=[]}={}){
 const first=dayNumber(startDay),last=dayNumber(endDay);
 if(last<first||last-first>366*30)throw new RangeError('daily range invalid');
 if(!Array.isArray(activities)||activities.length>100000)throw new TypeError('activity list required');
 const days=new Map(),ids=new Set();
 for(const a of activities){
   const day=dayNumber(a?.day);
   if(typeof a.id!=='string'||!a.id.trim()||ids.has(a.id))throw new RangeError('unique activity ID required');
   ids.add(a.id);
   const v=a.analysis;
   const valid=v?.method==='vride-measured-rolling30-fourth-power-v1'&&v.status==='complete'&&v.coverage===1&&nonnegative(v.trainingLoad);
   if(!days.has(day))days.set(day,[]);
   days.get(day).push(valid?v.trainingLoad:null);
 }
 const statuses=indexDays(dayStatus),result=[];
 for(let n=first;n<=last;n++){
   const status=statuses.get(n)?.status??'unknown',vals=days.get(n)??[];
   if(status==='rest'&&vals.length)throw new RangeError('rest day cannot carry activities');
   const knownLoad=vals.reduce((s,v)=>s+(v??0),0);
   const isComplete=status==='rest'||(status==='complete'&&vals.length>0&&vals.every(v=>v!==null));
   result.push({day:dayText(n),status:isComplete?status:'unknown',load:isComplete?knownLoad:null,knownLoad,activityCount:vals.length,missingLoadCount:vals.filter(v=>v===null).length});
 }
 return result;
}
