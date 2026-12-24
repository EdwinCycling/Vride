import {localDateKey,nextDay,filterSummaries,summaryTotals,aggregateSummaries,thresholdSummaries} from './analytics-summary.mjs';
import {sortRecordRows} from './analysis-table-sort.mjs';

// Each pair contains the first-click order and its reverse.
export const RIDE_TABLE_SORTS=Object.freeze({
 startedAt:['recent','oldest'],routeName:['route','routeDesc'],type:['type','typeDesc'],
 distanceMeters:['distance','distanceAsc'],movingSeconds:['time','timeAsc'],
 ascentMeters:['elevation','elevationAsc'],averageSpeedKmh:['speed','speedAsc'],
 averagePower:['power','powerAsc'],averageHeartRate:['heart','heartAsc'],gearId:['gear','gearDesc']
});

export const FIND_METRICS=Object.freeze([
 {key:'distanceMeters',label:'Distance',unit:'km',us:'mi',scale:1000,usScale:1609.344,step:.1},
 {key:'movingSeconds',label:'Moving time',unit:'min',scale:60,step:1},
 {key:'ascentMeters',label:'Elevation gain',unit:'m',us:'ft',scale:1,usScale:.3048,step:1},
 {key:'averageSpeedKmh',label:'Average speed',unit:'km/h',us:'mph',scale:1,usScale:1.609344,step:.1},
 {key:'averagePower',label:'Average power',unit:'W',scale:1,step:1},
 {key:'averageHeartRate',label:'Average heart rate',unit:'bpm',scale:1,step:1}
]);
export const TYPES=['vride','indoor','outdoor'];
export function activityGranularity({start,end}){
 const days=(Date.parse(end)-Date.parse(start))/86400000;
 if(!Number.isFinite(days)||days<=0)throw RangeError('Choose a valid period.');
 return days<=31?'day':days<=180?'week':'month';
}
export function adjacentMonth(month,step,months){
 const i=months.indexOf(month);
 return i<0?null:months[i+step]??null;
}
const rangeOf=(start,end)=>{let years=[];for(let y=+start.slice(0,4);y<=+nextDay(end,-1).slice(0,4);y++)years.push(y);if(start>=end||years.length>30)throw RangeError('Choose a valid period of at most 30 years.');return {start,end,years};};
// Archive years use the source timezone, which can differ from the display zone.
export function archiveYearsForPeriod({years,start,end}){if(!years.length)return [];const result=[...years],first=years[0],last=years.at(-1),lastDay=nextDay(end,-1);
 if(start.slice(5)<='01-02')result.unshift(first-1);if(lastDay.slice(5)>='12-30')result.push(last+1);return result.filter(y=>y>=1900&&y<=9999);}
// Only expose known Firestore error codes; exception messages can contain URLs.
export function archiveErrorCode(error){const code=String(error?.code||'').replace(/^firestore\//,'');return ['permission-denied','failed-precondition','unavailable','unauthenticated','deadline-exceeded','resource-exhausted'].includes(code)?code:'archive-read-error';}
export function resolveAnalysisPeriod(preset,{now=new Date(),timezone='Europe/Amsterdam',supportedYears=[],start=null,end=null}={}){
 const today=localDateKey(now.toISOString(),timezone),year=+today.slice(0,4),tomorrow=nextDay(today);
 if(preset==='year')return rangeOf(`${year}-01-01`,tomorrow);
 if(preset==='previous')return rangeOf(`${year-1}-01-01`,`${year}-01-01`);
 if(preset==='month')return rangeOf(`${today.slice(0,7)}-01`,tomorrow);
 if(preset==='90days')return rangeOf(nextDay(today,-89),tomorrow);
 if(preset==='all'){const first=Math.min(year,...supportedYears.filter(y=>Number.isInteger(y)&&y>=1900&&y<=year));return rangeOf(`${first}-01-01`,tomorrow);}
 if(preset==='custom'){if(!start||!end)throw RangeError('Choose both dates.');nextDay(start,0);nextDay(end,0);if(start>end||end>today)throw RangeError('Choose a valid period ending no later than today.');return rangeOf(start,nextDay(end));}
 throw RangeError('Unknown analysis period.');
}
export function findRangeFromInput(key,minText,maxText,units='metric'){
 const spec=FIND_METRICS.find(s=>s.key===key);if(!spec)throw RangeError('Unknown ride metric.');
 const parse=v=>{if(v===null||String(v??'').trim()==='')return null;const n=Number(String(v).trim());if(!Number.isFinite(n)||n<0)throw RangeError('Use non-negative numbers for ride filters.');return n*(units==='us'&&spec.usScale?spec.usScale:spec.scale);};
 const min=parse(minText),max=parse(maxText);if(min!==null&&max!==null&&min>max)throw RangeError('Minimum must not exceed maximum.');return {min,max};
}
export function findRideRows(rows,{query='',routeName='',gearId='',ranges={},sort='recent'}={}){
 const lowered=String(query||'').normalize('NFC').trim().toLocaleLowerCase();let filtered=rows.filter(r=>(!lowered||r.routeName.normalize('NFC').toLocaleLowerCase().includes(lowered))&&(!routeName||r.routeName===routeName)&&(!gearId||r.gearId===gearId));
 for(const [key,range] of Object.entries(ranges)){if(!FIND_METRICS.some(x=>x.key===key))throw RangeError('Unknown ride filter.');const {min=null,max=null}=range||{};if(min!==null&&(!Number.isFinite(min)||min<0)||max!==null&&(!Number.isFinite(max)||max<0)||min!==null&&max!==null&&min>max)throw RangeError('Invalid ride range.');if(min!==null||max!==null)filtered=thresholdSummaries(filtered,key,{min,max});}
 const byRecent=(a,b)=>b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id);
 const byField=(key,ascending=false)=>(a,b)=>{const aKnown=Number.isFinite(a[key]),bKnown=Number.isFinite(b[key]);if(aKnown!==bKnown)return aKnown?-1:1;if(!aKnown)return byRecent(a,b);return (ascending?a[key]-b[key]:b[key]-a[key])||byRecent(a,b);};
 const order={recent:byRecent,oldest:(a,b)=>a.startedAt.localeCompare(b.startedAt)||a.id.localeCompare(b.id),distance:byField('distanceMeters'),time:byField('movingSeconds'),elevation:byField('ascentMeters'),speed:byField('averageSpeedKmh'),power:byField('averagePower'),heart:byField('averageHeartRate'),distanceAsc:byField('distanceMeters',true),timeAsc:byField('movingSeconds',true),elevationAsc:byField('ascentMeters',true),speedAsc:byField('averageSpeedKmh',true),powerAsc:byField('averagePower',true),heartAsc:byField('averageHeartRate',true)};
 for(const [key,pair] of Object.entries(RIDE_TABLE_SORTS))if(['routeName','type','gearId'].includes(key)&&(sort===pair[0]||sort===pair[1])){
  filtered.sort(byRecent);
  return sortRecordRows(filtered,key,sort===pair[0]?'ascending':'descending');
 }
 if(!order[sort])throw RangeError('Unknown ride sort.');return filtered.slice().sort(order[sort]);
}
export function paginateAnalysisRows(rows,page=1,pageSize=30){if(!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw RangeError('Invalid page size.');const pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(1,Math.min(pages,Number.isInteger(page)?page:1));return {rows:rows.slice((page-1)*pageSize,page*pageSize),page,pages,total:rows.length};}
export function buildAnalysisView(index,shared,find={}){const rows=filterSummaries(index,shared),recent=findRideRows(rows);return {rows,totals:summaryTotals(rows),monthly:aggregateSummaries(rows,{period:'month',splitType:true}),yearly:aggregateSummaries(rows,{period:'year',splitType:true}),typeTotals:aggregateSummaries(rows,{period:'type'}),find:Object.keys(find).length?findRideRows(rows,find):recent,latest:recent.slice(0,6)};}

// User-saved filter settings contain no activity records; metric bounds canonical.
export function canonicalFindPreset(find,units='metric'){
 const clean={query:String(find.query||'').slice(0,200),routeName:String(find.routeName||'').slice(0,500),gearId:String(find.gearId||'').slice(0,500),sort:String(find.sort||'recent'),ranges:{}};
 for(const [key,raw] of Object.entries(find.ranges||{}))clean.ranges[key]=findRangeFromInput(key,raw.min,raw.max,units);
 findRideRows([],clean);return clean;
}
export function rawFindRanges(ranges,units='metric'){
 const out={};for(const [key,raw] of Object.entries(ranges||{})){const spec=FIND_METRICS.find(s=>s.key===key);if(!spec)continue;const scale=units==='us'&&spec.usScale?spec.usScale:spec.scale;const val=v=>v==null?'':String(Math.round(v/scale*1e9)/1e9);out[key]={min:val(raw.min),max:val(raw.max)};}return out;
}
export function calendarBuckets(measured,{start,end},period='month'){
 if(!['month','year'].includes(period))throw RangeError('Invalid chart period.');const map=new Map(measured.map(r=>[r.key,r])),result=[];let d=new Date(start+'T00:00:00Z');if(period==='month')d.setUTCDate(1);else d=new Date(Date.UTC(d.getUTCFullYear(),0,1));const stop=new Date(end+'T00:00:00Z');
 while(d<stop){const key=d.toISOString().slice(0,period==='month'?7:4);const row=map.get(key);result.push(row?{...row,noActivities:false}:{key,noActivities:true,...summaryTotals([]),byType:Object.fromEntries(TYPES.map(t=>[t,summaryTotals([])]))});if(period==='month')d.setUTCMonth(d.getUTCMonth()+1);else d.setUTCFullYear(d.getUTCFullYear()+1);if(result.length>366)throw RangeError('Chart range exceeds supported period.');}return result;
}
