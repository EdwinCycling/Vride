import {nextDay} from './analytics-summary.mjs';

const TYPES=['vride','indoor','outdoor'];
const FIELDS={time:'movingSeconds',distance:'distanceMeters',elevation:'ascentMeters'};
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const value=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const monthOf=d=>d.slice(0,7);
export function shiftMonth(month,amount){
 if(!validDay(month+'-01')||!Number.isInteger(amount))throw RangeError('Ongeldige maand.');
 const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+amount);return d.toISOString().slice(0,7);
}
const monthEnd=m=>nextDay(shiftMonth(m,1)+'-01',-1);
const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;

/** Daily cumulative totals for a selected calendar month and the complete
 * preceding month. The selected period bounds the current series. */
export function monthlyActivityComparison({rows=[],scope,asOfDay,month='',metric='time',types=TYPES,archiveComplete=false}={}){
 if(!Array.isArray(rows)||!Array.isArray(types)||!validDay(asOfDay)||!scope||!validDay(scope.start)||!validDay(scope.end)||scope.start>=scope.end||!['time','distance','elevation','rides'].includes(metric))throw RangeError('Ongeldige maandselectie.');
 const end=[asOfDay,nextDay(scope.end,-1)].sort()[0],start=scope.start;
 if(start>end)throw RangeError('Geen maanden in de selectie.');
 const firstMonth=monthOf(start),lastMonth=monthOf(end),selected=/^\d{4}-\d{2}$/.test(month)&&validDay(month+'-01')?clamp(month,firstMonth,lastMonth):lastMonth;
 const previous=shiftMonth(selected,-1),currentStart=[start,selected+'-01'].sort().at(-1),currentEnd=[end,monthEnd(selected)].sort()[0];
 const previousStart=previous+'-01',previousEnd=monthEnd(previous),allowed=new Set(types.filter(t=>TYPES.includes(t)));
 const selectedRows=rows.filter(r=>r&&allowed.has(r.type)&&validDay(r.day));
 const months=[];for(let m=lastMonth;m>=firstMonth;m=shiftMonth(m,-1)){months.push(m);if(months.length>361)throw RangeError('Maandbereik te groot.');}
 const daysIn=m=>Number(monthEnd(m).slice(-2));
 const groups=['all',...TYPES.filter(t=>allowed.has(t))].map(type=>{
  const group=selectedRows.filter(r=>type==='all'||r.type===type);
  const aggregate=(from,to,k)=>{
   const rides=group.filter(r=>r.day>=from&&r.day<=to),values=k==='rides'?rides.map(()=>1):rides.map(r=>value(r[FIELDS[k]])).filter(v=>v!==null);
   return {value:values.length?values.reduce((a,b)=>a+b,0):rides.length===0&&archiveComplete?0:null,rideCount:rides.length,measuredCount:values.length,complete:archiveComplete&&values.length===rides.length};
  };
  const totals=Object.fromEntries(['time','distance','elevation','rides'].map(k=>[k,aggregate(currentStart,currentEnd,k)]));
  const priorTotals=Object.fromEntries(['time','distance','elevation','rides'].map(k=>[k,aggregate(previousStart,previousEnd,k)]));
  const points=[];
  for(let n=1;n<=Math.max(daysIn(selected),daysIn(previous));n++){
   const pad=String(n).padStart(2,'0'),currentDay=n<=daysIn(selected)?selected+'-'+pad:null,previousDay=n<=daysIn(previous)?previous+'-'+pad:null;
   const a=currentDay&&currentDay>=currentStart&&currentDay<=currentEnd?aggregate(currentStart,currentDay,metric):null;
   const b=previousDay?aggregate(previousStart,previousDay,metric):null;
   points.push({dayNumber:n,currentDay:a?currentDay:null,previousDay,current:a?.value??null,previous:b?.value??null,currentComplete:a?.complete??false,previousComplete:b?.complete??false});
  }
  return {type,totals,priorTotals,points};
 });
 return {selected,previous,firstMonth,lastMonth,months,currentStart,currentEnd,previousStart,previousEnd,metric,groups};
}
