import {filterSummaries,summaryTotals,calendarSeries,nextDay,localDateKey} from './analytics-summary.mjs';
import {shortestTimeSpan} from './analytics-timespan.mjs';
import {analyzeRecordedEfforts} from './analytics-efforts.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const FIELDS=['distanceMeters','movingSeconds','ascentMeters','activeDays','sessions','averageSpeedKmh','averagePower','averageHeartRate'];
export const ADVANCED_METRICS=Object.freeze(['distanceMeters','movingSeconds','ascentMeters','activeDays']);
export function timeSpanQuery(index,shared,metric,value,units='metric'){
 if(!ADVANCED_METRICS.includes(metric)||!finite(value)||value<=0)throw RangeError('Choose a positive historical threshold.');const scales={distanceMeters:units==='us'?1609.344:1000,movingSeconds:60,ascentMeters:units==='us'?.3048:1,activeDays:1};if(metric==='activeDays'&&!Number.isSafeInteger(value))throw RangeError('Active days must be a whole number.');return shortestTimeSpan(filterSummaries(index,shared),metric,value*scales[metric]);
}
function inclusiveFilter(period){if(!period?.start||!period?.end)throw RangeError('Choose both period dates.');nextDay(period.start,0);const end=nextDay(period.end);if(period.start>=end)throw RangeError('Start date must not follow end date.');return {start:period.start,end,types:period.types??null,sources:period.sources??null};}
/** Inclusive same-calendar-date year-to-date periods, in the selected archive timezone. */
export function matchedYearToDatePeriods(now=new Date(),timezone='Europe/Amsterdam',{type='',source=''}={}){
 const today=localDateKey(new Date(now).toISOString(),timezone),year=Number(today.slice(0,4)),month=Number(today.slice(5,7)),day=Number(today.slice(8,10));
 const prev=year-1,lastDay=new Date(Date.UTC(prev,month,0)).getUTCDate(),priorEnd=`${prev}-${String(month).padStart(2,'0')}-${String(Math.min(day,lastDay)).padStart(2,'0')}`;
 return {a:{start:`${prev}-01-01`,end:priorEnd,type,source},b:{start:`${year}-01-01`,end:today,type,source},clampedLeapDay:day>lastDay};
}
export function comparisonYears(a,b){const values=new Set();for(const p of [a,b]){const f=inclusiveFilter(p);for(let y=+f.start.slice(0,4);y<=+p.end.slice(0,4);y++)values.add(y);}if(values.size>30)throw RangeError('Comparison can cover at most 30 years.');return [...values].sort((a,b)=>a-b);}
function comparisonValue(t,key){if(key==='sessions'||key==='activeDays')return [t[key],t.sessions];if(key==='averageSpeedKmh')return [t.distanceTimeSpeedKmh,t.speedCoverage];if(key==='averagePower'||key==='averageHeartRate')return [t.sensorMean[key],t.sensorCoverage[key]];return [t.metrics[key],t.coverage[key]];}
export function highestComparisonSide(a,b){
 if(!finite(a)||!finite(b)||a===b)return null;
 return a>b?'a':'b';
}
export function compareHistoricalPeriods(index,periodA,periodB){comparisonYears(periodA,periodB);const a=summaryTotals(filterSummaries(index,inclusiveFilter(periodA))),b=summaryTotals(filterSummaries(index,inclusiveFilter(periodB)));const values={};for(const k of FIELDS){const [av,ac]=comparisonValue(a,k),[bv,bc]=comparisonValue(b,k),delta=av===null||bv===null?null:bv-av;values[k]={a:av,b:bv,delta,percent:delta===null||av===0?null:delta/Math.abs(av)*100,coverageA:ac,coverageB:bc};}return {a,b,values,periodA,periodB};}
export function recordedEffortSource(ride){if(!ride||!Array.isArray(ride.samples)||ride.samples.length<2)throw Error('No recorded ride samples available.');if(['strava-export','strava-api'].includes(ride.source)){if(ride.stravaLiveDetails?.sourceKind==='strava-owner-streams'&&ride.stravaLiveDetails.sampleCount===ride.samples.length)return {kind:'strava-streams',distanceBasis:'strava-stream',virtualDistance:ride.rideType==='indoor'};const d=ride.stravaOriginalDetails;if(d?.sourceKind!=='user-supplied-strava-original-file'||d.sampleCount!==ride.samples.length||d.geometryRetained!==false||d.summaryPreserved!==true||!['gpx','tcx','fit'].includes(d.format)||!ride.samples.every(s=>typeof s.recordedAt==='string'&&Number.isFinite(Date.parse(s.recordedAt))))throw Error('Only verified original ride details are eligible.');return {kind:'original',distanceBasis:d.distanceBasis??'recorded-file',virtualDistance:ride.rideType==='indoor'};}
 const native=['vride','native'].includes(ride.source)||(!ride.source&&/^ride-\d{13}$/.test(ride.id)&&Math.abs(Number(ride.id.slice(5))-Date.parse(ride.startedAt))<=1000);if(!native)throw Error('Unsupported or API-derived ride source.');return {kind:'native',distanceBasis:'recorded-virtual-progress',virtualDistance:true};}
export function recordedRideEfforts(ride){const source=recordedEffortSource(ride);return {...analyzeRecordedEfforts(ride.samples),source};}
function monday(key){const d=new Date(key+'T00:00:00Z');return nextDay(key,-((d.getUTCDay()+6)%7));}
export function trendPeriods(index,shared,kind='month',metric='distanceMeters'){
 if(!ADVANCED_METRICS.includes(metric)||!['month','week','rolling'].includes(kind))throw RangeError('Unknown trend option.');const rows=filterSummaries(index,shared);if(!shared?.start||!shared?.end)throw RangeError('A bounded selected period is required.');const end=shared.end;let start=shared.start,period=kind==='month'?'month':'week';if(kind==='rolling'){const first=nextDay(monday(nextDay(end,-1)),-51*7);if(first>start)start=first;}
 let points=calendarSeries(rows,{start,end,period}).map(r=>({key:r.key,noActivities:r.noActivities,sessions:r.sessions,measured:metric==='activeDays'?r.sessions:r.coverage[metric],value:r.noActivities?null:metric==='activeDays'?r.activeDays:r.metrics[metric]}));if(kind==='rolling')points=points.slice(-52).map((p,i,all)=>{const window=all.slice(Math.max(0,i-3),i+1),known=window.filter(x=>x.value!==null);return {...p,rolling4:known.length?known.reduce((s,x)=>s+x.value,0):null,rolling4Measured:window.reduce((s,x)=>s+x.measured,0),rolling4Sessions:window.reduce((s,x)=>s+x.sessions,0),rollingWeeks:window.length};});return {kind,metric,start,end,points};}
