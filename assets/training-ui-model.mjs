import {compileWorkout,estimatedWorkoutLoad,weeklyPlanActual,dailyMeasuredLoads,fitnessSeries} from './training-planning-core.mjs';
import {compileFtpTimeline,ftpAt,analyseMeasuredPower,bestMeasuredEfforts} from './training-power-core.mjs';
export const effortDurations=[5,60,300,1200,3600];
export const calendarDay=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const shiftDay=(day,delta)=>new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
export function normalizePlan(value=[]){
 if(!Array.isArray(value)||value.length>5000)throw new Error('Ongeldige planning');const seen=new Set();
 return value.map(x=>{if(typeof x.day!=='string'||shiftDay(x.day,0)!==x.day||seen.has(x.id))throw new Error('Ongeldige afspraak');seen.add(x.id);const c=compileWorkout(x);return {id:c.id,name:c.name,day:x.day,steps:JSON.parse(JSON.stringify(x.steps))};});
}
export function buildTrainingView({plan=[],weekContaining,asOfDay,ftpTimeline=[],measuredActivities=[],dayStatus=[],baseline=null,coverageLabel=null}={}){
 const timeline=compileFtpTimeline(ftpTimeline),ftp=ftpAt(timeline,asOfDay+'T23:59:59Z');
 const workouts=normalizePlan(plan).map(x=>{const compiled=compileWorkout(x);return {...x,compiled,estimate:estimatedWorkoutLoad(compiled,ftp?.watts??null)};});
 const records=new Map(effortDurations.map(d=>[d,{durationSeconds:d,watts:null}]));const valid=[];let invalid=0;
 for(const row of measuredActivities){try{if(!row.id||shiftDay(row.day,0)!==row.day||row.day>asOfDay)throw new Error('invalid day');if(valid.some(x=>x.id===row.id))throw new Error('duplicate');const source={...row.activity,ftpTimeline:timeline};const analysis=analyseMeasuredPower(source);const efforts=bestMeasuredEfforts(source,effortDurations);for(const e of efforts){const prev=records.get(e.durationSeconds);if(e.watts!==null&&(prev.watts===null||e.watts>prev.watts))records.set(e.durationSeconds,{...e,day:row.day});}valid.push({id:row.id,day:row.day,durationSeconds:analysis.activeDurationSeconds,load:analysis.trainingLoad,analysis});}catch{invalid++;}}
 const weekly=weeklyPlanActual({weekContaining,asOfDay,planned:workouts.map(w=>({id:w.id,day:w.day,durationSeconds:w.compiled.durationSeconds,estimatedLoad:w.estimate.estimatedLoad})),actual:valid,dayStatus});
 let trend=null,trendError=false;
 if(baseline){try{const startDay=shiftDay(baseline.day,1);if(startDay<=asOfDay){const daily=dailyMeasuredLoads({startDay,endDay:asOfDay,activities:valid,dayStatus});trend=fitnessSeries({startDay,endDay:asOfDay,baseline,days:daily}).at(-1);}}catch{trendError=true;}}
 return {weekly,ftp,workouts,records:[...records.values()],trend,trendError,measuredCount:valid.filter(x=>x.analysis.measuredSeconds>0).length,invalid,coverageLabel};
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
