/** OrangeStats TimeSpan (not Goals): find shortest inclusive local-calendar
 * interval whose observed, nonnegative summaries reach a chosen threshold.
 * Call with already authorized and filtered owner summary rows; no mutations,
 * storage, network, sensor inference, or invented missing values. */
const METRICS=Object.freeze(['distanceMeters','movingSeconds','ascentMeters','activeDays']);
const DAY_MS=86400000,MAX_QUERIES=100;
const measured=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function calendarNumber(key){if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key)||key.startsWith('0000')||key.startsWith('9999'))throw RangeError('Invalid calendar day');const ms=Date.parse(key+'T00:00:00Z');if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==key)throw RangeError('Invalid calendar day');return ms/DAY_MS;}
function validQuery(metric,threshold){if(!METRICS.includes(metric))throw RangeError('Unsupported TimeSpan metric');if(!measured(threshold)||threshold<=0||metric==='activeDays'&&!Number.isSafeInteger(threshold))throw RangeError('Invalid TimeSpan threshold');}
function prepareCalendar(rows){if(!Array.isArray(rows))throw TypeError('Expected owner-scoped summary array');const daysByKey=new Map(),ids=new Set(),totalMeasured=new Float64Array(4),allMissing=new Uint32Array(4),allMeasured=new Uint32Array(4);
 for(const row of rows){if(typeof row?.id!=='string'||!row.id)throw TypeError('TimeSpan row requires an ID');if(ids.has(row.id))throw Error('TimeSpan duplicate summary ID');ids.add(row.id);const ordinal=calendarNumber(row.day);let day=daysByKey.get(row.day);if(!day){day={key:row.day,ordinal,values:[0,0,0,1],sessions:0,measured:[0,0,0,0],missing:[0,0,0,0]};daysByKey.set(row.day,day);}day.sessions++;
   for(let i=0;i<4;i++){if(i===3||measured(row[METRICS[i]])){day.measured[i]++;allMeasured[i]++;if(i!==3){day.values[i]+=row[METRICS[i]];totalMeasured[i]+=row[METRICS[i]];}}else{day.missing[i]++;allMissing[i]++;}}}
 const days=[...daysByKey.values()].sort((a,b)=>a.ordinal-b.ordinal);totalMeasured[3]=days.length;return {days,totalMeasured,allMissing,allMeasured,eligibleSessions:rows.length};}
// Floating tolerance for decimal durations/distances at an exact threshold;
// it scales only with actual magnitudes, never turns zero into an achieved goal.
const reaches=(sum,threshold)=>sum>=threshold||threshold-sum<=Number.EPSILON*32*Math.max(Math.abs(sum),Math.abs(threshold));
function solve(prepared,metric,threshold){const {days,totalMeasured,allMissing,allMeasured,eligibleSessions}=prepared,i=METRICS.indexOf(metric),active=metric==='activeDays';
 const base={metric,threshold,eligibleSessions,measuredSessions:allMeasured[i],totalMissingSessions:allMissing[i],totalMeasured:allMeasured[i]?totalMeasured[i]:null,comparisonLimitedByMissing:allMissing[i]>0,scope:'observed-owner-summary-only'};
 if(!allMeasured[i]&&!active&&eligibleSessions)return {...base,status:'insufficient-data'};
 let left=0,sum=0,sessions=0,missing=0,measuredSessions=0,best=null;
 for(let right=0;right<days.length;right++){
   const d=days[right];sum+=d.values[i];sessions+=d.sessions;missing+=d.missing[i];measuredSessions+=d.measured[i];
   while(left<=right&&reaches(sum,threshold)){const start=days[left],end=d,calendarDays=end.ordinal-start.ordinal+1;
     // Identical minimum day spans tie deterministically on earliest start.
     if(!best||calendarDays<best.calendarDays||calendarDays===best.calendarDays&&start.ordinal<best.startOrdinal){best={startDay:start.key,endDay:end.key,endExclusiveDay:new Date((end.ordinal+1)*DAY_MS).toISOString().slice(0,10),startOrdinal:start.ordinal,calendarDays,value:sum,activeDays:right-left+1,sessions,windowMeasuredSessions:measuredSessions,missingSessions:missing,coverageComplete:missing===0};}
     const first=days[left++];sum-=first.values[i];sessions-=first.sessions;missing-=first.missing[i];measuredSessions-=first.measured[i];if(left>right)sum=0; // reset residual cancellation when window empties
   }
 }
 if(!best)return {...base,status:'not-reached'};const {startOrdinal,...result}=best;return {...base,status:'reached',...result};
}
export function shortestTimeSpan(rows,metric,threshold){validQuery(metric,threshold);return solve(prepareCalendar(rows),metric,threshold);}
/** Compute up to 100 chosen thresholds using a single grouped/sorted calendar
 * index and monotone two-pointer scan per query. Not training goal tracking. */
export function shortestTimeSpans(rows,queries){if(!Array.isArray(queries)||queries.length>MAX_QUERIES)throw RangeError('Invalid TimeSpan query list');for(const q of queries)validQuery(q?.metric,q?.threshold);const prepared=prepareCalendar(rows);return queries.map(q=>solve(prepared,q.metric,q.threshold));}
