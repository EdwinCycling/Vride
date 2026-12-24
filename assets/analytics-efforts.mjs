/** Recorded-sample analytics only. Continuous piecewise-linear interpolation
 * is bounded by adjacent observed points in the same contiguous run. No raw
 * GPS, storage, network, sensor inference, synthetic sample insertion, or API.
 * Do not interpret best mean power as FTP. Times use the recorded elapsed clock. */
export const DEFAULT_POWER_SECONDS=Object.freeze([60,1200,3600]);
export const DEFAULT_DISTANCE_METERS=Object.freeze([1000,1609.344,10000,16093.44,30000]);
export const MAX_EFFORT_SAMPLES=80000;
const EPS=1e-8;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
function validate(samples,targets,kind,options){
 if(!Array.isArray(samples))throw TypeError('Expected recorded samples array');
 if(samples.length>MAX_EFFORT_SAMPLES)throw RangeError('Recorded sample limit exceeded');
 if(!Array.isArray(targets)||targets.length>20||targets.some(n=>!finite(n)||n<=0||n>(kind==='power'?7*86400:1e7)))throw RangeError(kind==='power'?'Invalid power effort duration':'Invalid effort distance');
 const gap=options.maxGapSeconds??15;if(!finite(gap)||gap<=0||gap>60)throw RangeError('Invalid recorded gap limit');
 return gap;
}
function buildRuns(samples,field,gap){
 const runs=[];let current=[],validSamples=0,coveredSeconds=0,invalidSamples=0,recordedClockSamples=0;
 const breaks={missingOrInvalid:0,gap:0,segment:0,duplicateOrBackwardsClock:0,recordedClockMismatch:0,distanceReset:0,implausibleDistance:0};
 function flush(){if(current.length){runs.push(current);if(current.length>1)coveredSeconds+=current.at(-1).time-current[0].time;}current=[];}
 for(const row of samples){const time=row?.elapsed,value=row?.[field],seg=row?.segment??null,recorded=row?.recordedAt;const clock=recorded==null?null:typeof recorded==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(recorded)?Date.parse(recorded):NaN;
   if(!finite(time)||time<0||!finite(value)||value<0||value>(field==='power'?5000:1e7)||seg!==null&&(!Number.isSafeInteger(seg)||seg<0)||clock!==null&&!finite(clock)){
     invalidSamples++;if(current.length)breaks.missingOrInvalid++;flush();continue;}
   validSamples++;if(clock!==null)recordedClockSamples++;const previous=current.at(-1);let why=null;
   if(previous){const dt=time-previous.time;if(dt<=0)why='duplicateOrBackwardsClock';else if(seg!==previous.segment)why='segment';else if((clock===null)!==(previous.clock===null)||clock!==null&&Math.abs((clock-previous.clock)/1000-dt)>.001000001)why='recordedClockMismatch';else if(dt>gap)why='gap';else if(field==='distanceMeters'&&value<previous.value)why='distanceReset';else if(field==='distanceMeters'&&value-previous.value>dt*55)why='implausibleDistance';}
   if(why){breaks[why]++;flush();}
   current.push({time,value,segment:seg,clock});
 }
 flush();return {runs,coverage:{inputSamples:samples.length,validSamples,invalidSamples,recordedClockSamples,contiguousRuns:runs.length,eligibleRuns:runs.filter(r=>r.length>=2).length,coveredSeconds,breaks,maxGapSeconds:gap,clock:'recorded-elapsed-seconds',interpolation:'linear-between-observed-endpoints'}};
}
function lowerBound(a,x){let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>>1;if(a[m]<x)lo=m+1;else hi=m;}return lo;}
function upperBound(a,x){let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>>1;if(a[m]<=x)lo=m+1;else hi=m;}return lo;}
function exactIndex(a,x){const i=lowerBound(a,x);if(i<a.length&&Math.abs(a[i]-x)<EPS)return i;if(i>0&&Math.abs(a[i-1]-x)<EPS)return i-1;return -1;}
/** Ordered union of measured breakpoints x and x-shift in [first,last]. */
function* breakpoints(values,shift,first,last){yield first;if(last<=first)return;let i=upperBound(values,first),j=upperBound(values,first+shift),a=first;
 while(a<last){const p=i<values.length?values[i]:Infinity,q=j<values.length?values[j]-shift:Infinity;let b=Math.min(last,p,q);while(i<values.length&&values[i]<=b)i++;while(j<values.length&&values[j]-shift<=b)j++;if(b<=a){if(i>=values.length&&j>=values.length)b=last;else continue;}yield b;a=b;}
}
function arraysFor(run,withIntegral){const times=Float64Array.from(run,r=>r.time),values=Float64Array.from(run,r=>r.value),area=withIntegral?new Float64Array(run.length):null;if(area)for(let i=1;i<run.length;i++)area[i]=area[i-1]+(values[i-1]+values[i])*.5*(times[i]-times[i-1]);return {times,values,area,sourceSegment:run[0].segment};}
function valueAreaAt({times,values,area},t){const n=times.length;if(t<=times[0])return {value:values[0],area:0};if(t>=times[n-1])return {value:values[n-1],area:area[n-1]};const i=upperBound(times,t)-1,dt=t-times[i],v=values[i]+(values[i+1]-values[i])*dt/(times[i+1]-times[i]);return {value:v,area:area[i]+(values[i]+v)*.5*dt};}
function powerBestFor(runs,duration){let best=null;
 for(let r=0;r<runs.length;r++){
   const run=runs[r];if(!run)continue;const {times}=run,first=times[0],last=times.at(-1)-duration;if(last+EPS<first)continue;const endStart=Math.max(first,last);
   function evaluate(start){const left=valueAreaAt(run,start),right=valueAreaAt(run,start+duration),energy=Math.max(0,right.area-left.area),averageWatts=energy/duration;
     if(!best||averageWatts>best.averageWatts+EPS||Math.abs(averageWatts-best.averageWatts)<=EPS&&start<best.startSeconds-EPS){best={durationSeconds:duration,averageWatts,workKj:energy/1000,startSeconds:start,endSeconds:start+duration,interpolatedEndpoints:exactIndex(times,start)<0||exactIndex(times,start+duration)<0,runIndex:r,sourceSegment:run.sourceSegment,interpolation:'linear-between-observed-endpoints'};}return right.value-left.value;}
   // Moving integral derivative is p(t+D)-p(t), a line between each pair
   // of shifted/unshifted sample breakpoints. Maxima occur at a boundary
   // or the positive-to-negative derivative crossing inside that interval.
   let previous=null,derivative=null;
   for(const t of breakpoints(times,duration,first,endStart)){const nextDerivative=evaluate(t);if(previous!==null&&derivative>0&&nextDerivative<0){const extremum=previous+(t-previous)*derivative/(derivative-nextDerivative);if(extremum>previous&&extremum<t)evaluate(extremum);}previous=t;derivative=nextDerivative;}
 }
 return best;
}
export function bestRecordedPower(samples,durations=DEFAULT_POWER_SECONDS,options={}){
 const gap=validate(samples,durations,'power',options),{runs,coverage}=buildRuns(samples,'power',gap),prepared=runs.map(r=>r.length>=2?arraysFor(r,true):null);
 return {metric:'power',unit:'W',coverage,efforts:durations.map(durationSeconds=>({durationSeconds,best:powerBestFor(prepared,durationSeconds)}))};
}
/** Inverse piecewise-linear distance clock. For plateaus, a best-distance
 * window may leave a known distance at its latest observed time and finish
 * at its earliest arrival. Internal stationary duration is always retained. */
function inverseAt({times,values},distance,latest){const n=values.length,q=Math.max(values[0],Math.min(values[n-1],distance)),i=exactIndex(values,q);
 if(i>=0){const value=values[i],index=latest?upperBound(values,value)-1:lowerBound(values,value);return {time:times[index],interpolated:false};}
 const next=upperBound(values,q),prev=next-1;if(next>=n||prev<0)return null;return {time:times[prev]+(times[next]-times[prev])*(q-values[prev])/(values[next]-values[prev]),interpolated:true};
}
function distanceBestFor(runs,target){let best=null;
 for(let r=0;r<runs.length;r++){
   const run=runs[r];if(!run)continue;const {values}=run,first=values[0],last=values.at(-1)-target;if(last+EPS<first)continue;const endStart=Math.max(first,last);
   // Inverse-clock duration is linear between shifted sample-distance
   // breakpoints. At plateaus choose exact boundary departure/arrival.
   for(const x of breakpoints(values,target,first,endStart)){const a=inverseAt(run,x,true),b=inverseAt(run,x+target,false);if(!a||!b)continue;const timeSeconds=b.time-a.time;if(timeSeconds<=0||!finite(timeSeconds))continue;
     if(!best||timeSeconds<best.timeSeconds-EPS||Math.abs(timeSeconds-best.timeSeconds)<=EPS&&a.time<best.startSeconds-EPS)best={distanceMeters:target,timeSeconds,averageSpeedKmh:target/timeSeconds*3.6,startDistanceMeters:x,endDistanceMeters:x+target,startSeconds:a.time,endSeconds:b.time,interpolatedEndpoints:a.interpolated||b.interpolated,runIndex:r,sourceSegment:run.sourceSegment,interpolation:'linear-between-observed-endpoints'};
   }
 }
 return best;
}
export function bestRecordedDistance(samples,distances=DEFAULT_DISTANCE_METERS,options={}){
 const gap=validate(samples,distances,'distance',options),{runs,coverage}=buildRuns(samples,'distanceMeters',gap),prepared=runs.map(r=>r.length>=2?arraysFor(r,false):null);
 return {metric:'distance',unit:'s',coverage,efforts:distances.map(distanceMeters=>({distanceMeters,best:distanceBestFor(prepared,distanceMeters)}))};
}
export function analyzeRecordedEfforts(samples,options={}){return {power:bestRecordedPower(samples,options.powerDurations??DEFAULT_POWER_SECONDS,options),distance:bestRecordedDistance(samples,options.distancesMeters??DEFAULT_DISTANCE_METERS,options)};}
