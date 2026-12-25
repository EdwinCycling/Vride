import {nextDay} from './analytics-summary.mjs';
import {compileFtpTimeline,ftpAt,bestMeasuredEfforts,analyseMeasuredPower} from './training-power-core.mjs';

export const INSIGHT_DURATIONS=Object.freeze([15,30,60,120,180,300,600,900,1200,1800,2700,3600]);
const DAY=86400000, TYPES=['vride','indoor','outdoor'];
const metricFields={distance:'distanceMeters',elevation:'ascentMeters',time:'movingSeconds'};
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const dayNumber=d=>{if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))throw RangeError('Ongeldige kalenderdag.');const n=Date.parse(d+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==d)throw RangeError('Ongeldige kalenderdag.');return n/DAY;};
const dayText=n=>new Date(n*DAY).toISOString().slice(0,10);
const monday=d=>nextDay(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** Inclusive dates. The shared scope has an exclusive end. The preceding
 * comparison is the same number of calendar days, including partial weeks. */
export function insightRange({asOfDay,range='12w',scope=null,customStart,customEnd}={}){
 dayNumber(asOfDay);let end=asOfDay,start;
 if(scope){dayNumber(scope.start);dayNumber(scope.end);if(scope.start>=scope.end)throw RangeError('Ongeldige selectie.');end=[end,nextDay(scope.end,-1)].sort()[0];}
 if(range==='all'&&scope)start=scope.start;
 else if(range==='custom'){dayNumber(customStart);dayNumber(customEnd);start=customStart;end=[end,customEnd].sort()[0];}
 else if(range==='7d')start=nextDay(end,-6);
 else if(range==='30d')start=nextDay(end,-29);
 else if(['12w','24w','52w'].includes(range))start=nextDay(monday(end),-7*({ '12w':12,'24w':24,'52w':52}[range]-1));
 else if(range==='ytd')start=end.slice(0,4)+'-01-01';
 else throw RangeError('Onbekende periode.');
 if(scope&&start<scope.start)start=scope.start;
 if(start>end||dayNumber(end)-dayNumber(start)>366*30)throw RangeError('Ongeldige periode.');
 const length=dayNumber(end)-dayNumber(start)+1;
 return {start,end,previousStart:nextDay(start,-length),previousEnd:nextDay(start,-1)};
}
function progressValue(rows,metric,complete){
 const values=metric==='rides'?rows.map(()=>1):rows.map(r=>number(r[metricFields[metric]])).filter(v=>v!==null);
 return {value:values.length?values.reduce((a,b)=>a+b,0):rows.length===0&&complete?0:null,rideCount:rows.length,measuredCount:values.length};
}
function progressSeries(rows,range,metric,complete){
 const {start,end,previousStart,previousEnd}=range;
 const current=rows.filter(r=>r.day>=start&&r.day<=end),previous=rows.filter(r=>r.day>=previousStart&&r.day<=previousEnd);
 const a=progressValue(current,metric,complete),b=progressValue(previous,metric,complete);
 const length=dayNumber(end)-dayNumber(start)+1,points=[];let cursor=start;
 while(cursor<=end){
  let stop=length<=14?nextDay(cursor):length<=366*2?nextDay(monday(cursor),7):null;
  if(!stop){const d=new Date(cursor+'T00:00:00Z');if(length<=366*5)d.setUTCMonth(d.getUTCMonth()+1,1);else d.setUTCFullYear(d.getUTCFullYear()+1,0,1);stop=d.toISOString().slice(0,10);}
  if(stop>nextDay(end))stop=nextDay(end);
  const part=progressValue(current.filter(r=>r.day>=cursor&&r.day<stop),metric,complete);
  points.push({start:cursor,end:nextDay(stop,-1),...part});cursor=stop;
 }
 const comparable=complete&&a.measuredCount===a.rideCount&&b.measuredCount===b.rideCount&&a.value!==null&&b.value!==null;
 const offset=dayNumber(start)-dayNumber(previousStart);
 const previousPoints=points.map(p=>{const from=nextDay(p.start,-offset),to=nextDay(p.end,-offset),v=progressValue(rows.filter(r=>r.day>=from&&r.day<=to),metric,complete);return {start:p.start,end:p.end,previousStart:from,previousEnd:to,...v};});
 return {points,previousPoints,total:a.value,previousTotal:b.value,changePercent:comparable&&b.value!==0?100*(a.value-b.value)/b.value:null,rideCount:a.rideCount,measuredCount:a.measuredCount,previousRideCount:b.rideCount,complete:comparable};
}
const loadCache=new WeakMap();
function activityLoad(row,activity,timeline,basis){
 if(basis==='relative')return ['strava-api','strava-export'].includes(row.source)?number(row.sufferScore):null;
 const ftp=ftpAt(timeline,row.startedAt)?.watts;
 if(activity&&number(activity.normalizedPowerWatts)!==null&&ftp&&number(activity.activeDurationSeconds)>0)return 100*activity.activeDurationSeconds/3600*(activity.normalizedPowerWatts/ftp)**2;
 if(activity?.segments?.length){try{
  const key=timeline.map(x=>x.effectiveAt+':'+x.watts).join('|');let cached=loadCache.get(activity);
  if(!cached||cached.key!==key){cached={key,a:analyseMeasuredPower({...activity,ftpTimeline:timeline})};loadCache.set(activity,cached);}
  const a=cached.a;
  if(number(a.trainingLoad)!==null)return a.trainingLoad;
 }catch{/* Fall back to the explicitly estimated ride summary. */}}
 // Native summary power can include simulated trainer targets. Only the
 // verified native evidence above is suitable for a load estimate.
 const power=['strava-api','strava-export'].includes(row.source)?number(row.weightedAveragePower)??number(row.averagePower):null,seconds=number(row.movingSeconds);
 return ftp&&power!==null&&seconds!==null&&seconds>0?100*seconds/3600*(power/ftp)**2:null;
}
function quantile(values,p){const a=values.slice().sort((x,y)=>x-y),i=(a.length-1)*p,lo=Math.floor(i);return a[lo]+(a[Math.ceil(i)]-a[lo])*(i-lo);}
function loadSeries(rows,loads,range,complete){
 const end=range.end,first=monday(range.start),weeks=[],byWeek=new Map();
 let firstRecorded=null;
 for(const r of rows){const key=monday(r.day),group=byWeek.get(key)??[];group.push(r);byWeek.set(key,group);if(!firstRecorded||r.day<firstRecorded)firstRecorded=r.day;}
 function part(start,stop){const group=(byWeek.get(monday(start))??[]).filter(r=>r.day>=start&&r.day<=stop),known=group.map(r=>loads.get(r.id)).filter(x=>x!==null&&x!==undefined);
  const knownLoad=known.reduce((a,b)=>a+b,0),isComplete=complete&&known.length===group.length;
  return {start,end:stop,load:isComplete?knownLoad:null,knownLoad:known.length?knownLoad:isComplete?0:null,rideCount:group.length,measuredCount:known.length,complete:isComplete};}
 for(let d=first;d<=end;d=nextDay(d,7)){
  const start=[d,range.start].sort().at(-1),stop=[nextDay(d,6),end].sort()[0],w=part(start,stop),history=[];
  // Compare identical weekdays, including partial first and last weeks. Never
  // use the selected week itself or future weeks to establish its range.
  for(let i=1;i<=12;i++){
   const from=nextDay(start,-7*i),to=nextDay(stop,-7*i),previous=part(from,to);
   if(firstRecorded&&from>=firstRecorded&&previous.complete)history.push(previous.load);
  }
  const reference=history.length>=4?{low:quantile(history,.25),high:quantile(history,.75)}:null;
  const status=w.load===null||!reference?'unknown':w.load<reference.low?'below':w.load>reference.high?'above':'within';
  weeks.push({...w,weekStart:d,reference,referenceWeeks:history.length,status});
 }
 const latest=weeks.at(-1);
 return {weeks,current:latest?.load??null,range:latest?.reference??null,status:latest?.status??'unknown',referenceWeeks:latest?.referenceWeeks??0};
}
function balanceSeries(rows,loads,range,complete){
 if(!complete)return {points:[],latest:null,availableDays:0};
 const byDay=new Map();for(const r of rows){const a=byDay.get(r.day)??[];a.push(loads.get(r.id)??null);byDay.set(r.day,a);}
 const earliest=rows.reduce((s,r)=>r.day<s?r.day:s,range.start),start=[earliest,nextDay(range.start,-84)].sort()[1];
 let fitness=0,fatigue=0,streak=0,seenLoad=false;const points=[];const af=-Math.expm1(-1/42),aa=-Math.expm1(-1/7);
 for(let d=start;d<=range.end;d=nextDay(d)){
  const values=byDay.get(d)??[],known=values.every(v=>v!==null),load=known?values.reduce((a,b)=>a+b,0):null;
  const form=streak>=42&&seenLoad?fitness-fatigue:null;
  // Compare form to the athlete's own long-term load, so the indication
  // remains interpretable on either load scale. These bands are heuristics.
  const formRatio=form!==null&&fitness>0?form/fitness:null;
  const status=formRatio===null?'unknown':formRatio>.6?'detraining':formRatio>.2?'fresh':formRatio>=-.15?'balanced':formRatio>-.6?'building':'highAcute';
  if(!known){fitness=0;fatigue=0;streak=0;seenLoad=false;}else{fitness+=(load-fitness)*af;fatigue+=(load-fatigue)*aa;streak++;seenLoad||=values.length>0;}
  if(d>=range.start)points.push({day:d,load,fitness:streak>=42&&seenLoad?fitness:null,fatigue:streak>=42&&seenLoad?fatigue:null,form,formRatio,status});
 }
 return {points,latest:points.at(-1)??null,availableDays:points.filter(p=>p.fitness!==null).length};
}
function zoneSeries(activities,rows,timeline,maxHeartRate){
 const activityMap=new Map(activities.map(a=>[a.id,a.activity]));
 const hrBounds=number(maxHeartRate)!==null&&maxHeartRate>=80&&maxHeartRate<=240?[0,.6,.7,.8,.9,Infinity].map((x,i)=>i===0?0:i===5?Infinity:x*maxHeartRate):null;
 const powerBounds=[0,.55,.75,.9,1.05,1.2,1.5,Infinity];
 function make(bounds,prefix){return {bands:bounds.slice(0,-1).map((lo,i)=>({label:prefix+(i+1),lower:lo,upper:bounds[i+1],seconds:0,percent:0})),measuredSeconds:0,unknownSeconds:0,rideCount:0,unloadedRideCount:0,unknownDurationRideCount:0,estimated:false};}
 const hr=hrBounds?make(hrBounds,'Z','heartRate'):null,power=make(powerBounds,'Z','power');
 for(const row of rows){const a=activityMap.get(row.id);
  const duration=number(a?.activeDurationSeconds)??number(row.movingSeconds)??0;
  const accumulate=(out,bounds,samples,scale=1)=>{if(!out)return;let counted=0;for(const s of samples){const value=number(s.value),seconds=number(s.seconds??1);if(value===null||seconds===null||seconds<=0||counted+seconds>duration+1e-6)continue;const v=value/scale;const i=bounds.findIndex((b,j)=>j>0&&v<b)-1;if(i<0)continue;out.bands[i].seconds+=seconds;out.measuredSeconds+=seconds;counted+=seconds;}
   out.unknownSeconds+=Math.max(0,duration-counted);if(counted)out.rideCount++;if(!a)out.unloadedRideCount++;if(!duration&&number(row.movingSeconds)===null)out.unknownDurationRideCount++;if(a?.zoneBasis==='stream-interval-estimate'&&counted)out.estimated=true;};
  const hrSamples=Array.isArray(a?.heartRateSamples)?a.heartRateSamples:[];
  accumulate(hr,hrBounds,hrSamples);
  const ftp=ftpAt(timeline,row.startedAt)?.watts;
  const ps=Array.isArray(a?.powerSamples)?a.powerSamples:[];
  const native=[];if(!ps.length)for(const s of a?.segments??[]){if(!['power-meter','smart-trainer-measured','original-file-measured'].includes(s.source)||!Array.isArray(s.watts))continue;for(const w of s.watts)if(number(w)!==null)native.push({value:w});}
  accumulate(power,powerBounds,ftp?(ps.length?ps:native):[],ftp||1);
 }
 for(const z of [hr,power])if(z){for(const b of z.bands)b.percent=z.measuredSeconds?100*b.seconds/z.measuredSeconds:0;}
 return {heartRate:hr,power};
}
function zoneHistory(activities,rows,timeline,maxHeartRate,range,grouping){
 const length=dayNumber(range.end)-dayNumber(range.start)+1,monthly=grouping==='month'||(grouping!=='week'&&length>182);
 const groups=new Map(),evidence=new Map(activities.map(a=>[a.id,a]));
 function bucket(day){return monthly?day.slice(0,7)+'-01':monday(day);}
 for(const r of rows){const key=bucket(r.day),group=groups.get(key)??[];group.push(r);groups.set(key,group);}
 const periods=[];
 for(let d=range.start;d<=range.end;){
  const key=bucket(d),next=monthly?(()=>{const t=new Date(key+'T00:00:00Z');t.setUTCMonth(t.getUTCMonth()+1);return t.toISOString().slice(0,10);})():nextDay(key,7);
  const end=[nextDay(next,-1),range.end].sort()[0],group=groups.get(key)??[];
  const zone=zoneSeries(group.map(r=>evidence.get(r.id)).filter(Boolean),group,timeline,maxHeartRate);
  const combine=(z,split)=>{
   if(!z)return null;
   const bands=[0,0,0];for(let i=0;i<z.bands.length;i++)bands[i<split[0]?0:i<split[1]?1:2]+=z.bands[i].seconds;
   return {seconds:bands,measuredSeconds:z.measuredSeconds,unknownSeconds:z.unknownSeconds,estimated:z.estimated,
    rideCount:z.rideCount,unloadedRideCount:z.unloadedRideCount,unknownDurationRideCount:z.unknownDurationRideCount};
  };
  periods.push({start:d,end,rideCount:group.length,power:combine(zone.power,[2,4]),heart:combine(zone.heartRate,[2,3])});d=next;
 }
 return {periods,grouping:monthly?'month':'week'};
}
const effortCache=new WeakMap();
function efforts(a){if(!a||typeof a!=='object')return [];if(Array.isArray(a.powerEfforts))return a.powerEfforts;
 if(effortCache.has(a))return effortCache.get(a);let result=[];
 try{result=bestMeasuredEfforts({...a,ftpTimeline:[]},INSIGHT_DURATIONS);}catch{}effortCache.set(a,result);return result;}
function powerProfile(activities,range,selectedRideCount,window){
 const recentStart=window.start,recentEnd=window.end,points=INSIGHT_DURATIONS.map(seconds=>({seconds,recent:null,all:null,rideId:null,recentRideId:null}));let activityCount=0;
 for(const a of activities){if(a.day<range.start||a.day>range.end)continue;const es=efforts(a.activity);if(!es.some(e=>number(e.watts)!==null))continue;activityCount++;
  for(const p of points){const e=es.find(x=>x.durationSeconds===p.seconds),w=number(e?.watts);if(w===null)continue;if(p.all===null||w>p.all){p.all=w;p.rideId=a.id;}if(a.day>=recentStart&&a.day<=recentEnd&&(p.recent===null||w>p.recent)){p.recent=w;p.recentRideId=a.id;}}
 }
 const categories=[['sprint',15],['attack',60],['climb',1200],['endurance',3600]].map(([id,seconds])=>{
  const p=points.find(p=>p.seconds===seconds);return {id,seconds,recent:p.recent,all:p.all,ratio:p.all>0&&p.recent!==null?100*p.recent/p.all:null,recentRideId:p.recentRideId,rideId:p.rideId};
 });
 return {points,categories,recentStart,recentEnd,activityCount,selectedRideCount,loadedRideCount:activities.length,
  estimated:activities.some(a=>a.activity?.zoneBasis==='stream-interval-estimate')};
}

/** Local analysis of authorized summary rows and validated per-ride evidence.
 * Load and balance are estimates based on power and effective-dated FTP.
 * Missing data is never converted into a training session or a rest claim. */
export function buildTrainingInsights({rows=[],asOfDay,range='12w',metric='distance',types=TYPES,ftpTimeline=[],activities=[],maxHeartRate=null,loadMode='auto',archiveComplete=false,scope=null,customStart,customEnd,profileWeeks=8,profileStart,profileEnd,zoneGrouping='auto'}={}){
 if(!Array.isArray(rows)||!Array.isArray(activities)||!Array.isArray(types)||!['distance','elevation','time','rides'].includes(metric)||!['auto','relative','power'].includes(loadMode)||!['auto','week','month'].includes(zoneGrouping))throw TypeError('Ongeldige analyse-invoer.');
 const selected=insightRange({asOfDay,range,scope,customStart,customEnd}),allowed=new Set(types.filter(t=>TYPES.includes(t)));
 const scoped=rows.filter(r=>r&&allowed.has(r.type)&&typeof r.day==='string'&&r.day<=selected.end),ids=new Set(scoped.map(r=>r.id));
 const evidence=activities.filter(a=>a&&ids.has(a.id)),byId=new Map(evidence.map(a=>[a.id,a.activity]));
 const timeline=compileFtpTimeline(ftpTimeline),loads=new Map();
 const inRange=scoped.filter(r=>r.day>=selected.start),inRangeIds=new Set(inRange.map(r=>r.id));
 const relativeCount=inRange.filter(r=>['strava-api','strava-export'].includes(r.source)&&number(r.sufferScore)!==null).length;
 const powerCount=inRange.filter(r=>['strava-api','strava-export'].includes(r.source)&&number(r.weightedAveragePower??r.averagePower)!==null&&ftpAt(timeline,r.startedAt)).length;
 const basis=loadMode==='auto'?(relativeCount>0&&relativeCount>=powerCount?'relative':'power'):loadMode;
 for(const r of scoped)loads.set(r.id,activityLoad(r,byId.get(r.id),timeline,basis));
 const load=loadSeries(scoped,loads,selected,archiveComplete),balance=balanceSeries(scoped,loads,selected,archiveComplete);
 const windowEnd=profileEnd?(dayNumber(profileEnd),[selected.end,profileEnd].sort()[0]):selected.end;
 const requestedStart=profileStart?(dayNumber(profileStart),profileStart):nextDay(windowEnd,-7*([4,8,12,26,52].includes(profileWeeks)?profileWeeks:8)+1);
 const windowStart=[selected.start,requestedStart].sort().at(-1);
 if(windowStart>windowEnd)throw RangeError('Ongeldig vermogensvenster.');
 return {range:selected,progress:progressSeries(scoped,selected,metric,archiveComplete),
  load:{...load,basis},balance:{...balance,basis},
  zones:zoneSeries(evidence.filter(a=>inRangeIds.has(a.id)),inRange,timeline,maxHeartRate),
  zoneHistory:zoneHistory(evidence.filter(a=>inRangeIds.has(a.id)),inRange,timeline,maxHeartRate,selected,zoneGrouping),
  profile:powerProfile(evidence.filter(a=>inRangeIds.has(a.id)),selected,inRange.length,{start:windowStart,end:windowEnd})};
}
