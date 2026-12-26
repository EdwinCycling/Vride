const keys=['power','heartRate','cadence','speed','grade'];
const field={power:'Power',heartRate:'HeartRate',cadence:'Cadence',speed:'Speed',grade:'Grade'};
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function valid(key,v){return typeof v==='number'&&Number.isFinite(v)&&(key==='heartRate'?v>0:key==='grade'?true:v>=0);}
// Integrate only recorded values inside the climb's moving-clock interval.
// A missing sensor is not zero; a real zero watt/coasting sample is valid.
export function summarizeClimbTelemetry(samples,start,end,{maxGapSeconds=12}={}){
 const blank=Object.fromEntries(keys.flatMap(k=>[['average'+field[k],null],['maximum'+field[k],null]]));
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return blank;
 const points=(Array.isArray(samples)?samples:[]).filter(s=>Number.isFinite(s?.elapsed)&&s.elapsed>=start&&s.elapsed<=end).sort((a,b)=>a.elapsed-b.elapsed);
 if(!points.length)return blank;
 const values={...blank};
 for(const k of keys){let sum=0,weight=0,peak=-Infinity;for(let i=0;i<points.length;i++){
  const p=points[i],v=p[k];if(!valid(k,v))continue;
  // Midpoint weighting; do not extend a sample across long recording gaps.
  const l=Math.max(start,p.elapsed-maxGapSeconds/2,i?(points[i-1].elapsed+p.elapsed)/2:start);
  const r=Math.min(end,p.elapsed+maxGapSeconds/2,i+1<points.length?(points[i+1].elapsed+p.elapsed)/2:end);
  const w=Math.max(0,r-l);sum+=v*w;weight+=w;peak=Math.max(peak,v);
 }
 if(weight>0)values['average'+field[k]]=sum/weight;
 if(Number.isFinite(peak))values['maximum'+field[k]]=peak;
 }
 return values;
}
// Repair historical UI only if the original sample window is trustworthy.
// Older Pienza attempts used wall time; if that ride was paused, don't infer
// a moving-time interval. Existing persisted values always win.
export function resolveClimbResultMetrics(climb,ride){
 const result={...climb};if(!climb||!ride)return result;
 const hasMoving=Number.isFinite(climb.sampleStartedElapsed)&&Number.isFinite(climb.sampleEndedElapsed);
 const start=hasMoving?climb.sampleStartedElapsed:climb.startedElapsed,end=hasMoving?climb.sampleEndedElapsed:climb.endedElapsed;
 if(!hasMoving&&climb.sampleClock!=='moving'&&Number(ride.pausedSeconds)>2)return result;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||(!hasMoving&&Math.abs((end-start)-Number(climb.elapsedSeconds))>3))return result;
 const samples=(Array.isArray(ride.samples)?ride.samples:[]).filter(s=>Number.isFinite(s?.elapsed)&&s.elapsed>=start&&s.elapsed<=end).sort((a,b)=>a.elapsed-b.elapsed);
 if(samples.length<2||samples[0].elapsed-start>12||end-samples.at(-1).elapsed>12||samples.some((p,i)=>i&&p.elapsed-samples[i-1].elapsed>24))return result;
 const stats=summarizeClimbTelemetry(samples,start,end);
 for(const [k,v] of Object.entries(stats))if(!Number.isFinite(result[k])&&Number.isFinite(v))result[k]=v;
 return result;
}
export function climbProgressMetrics(data){
 const total=Number(data?.totalDistanceMeters),gain=Number(data?.expectedAscentMeters),elapsed=Number(data?.elapsedSeconds);
 const distance=Number.isFinite(total)&&total>0&&Number.isFinite(data?.distanceMeters)?clamp(data.distanceMeters,0,total):null;
 const climbed=Number.isFinite(gain)&&gain>0&&Number.isFinite(data?.gainMeters)?clamp(data.gainMeters,0,gain):null;
 const remaining=distance===null?null:total-distance;
 const elevationRemaining=climbed===null?null:gain-climbed;
 const speed=Number(data?.averageSpeed);let eta=null;
 if(remaining===0)eta=0;
 else if(distance!==null&&distance>=100&&Number.isFinite(elapsed)&&elapsed>=10&&remaining!==null){
  const movingMps=Number.isFinite(speed)&&speed>0?speed/3.6:distance/elapsed;
  if(movingMps>.25)eta=remaining/movingMps;
 }
 return {distance,remaining,percent:distance===null?null:100*distance/total,climbed,elevationRemaining,elevationPercent:climbed===null?null:100*climbed/gain,etaSeconds:eta};
}


// The moving ride clock controls the map; it is restored after the climb.
// Five depths, then back to the overview. Each step lasts ten seconds.
export function routeMapZoom(elapsed,transitionSeconds=.8){
 if(!Number.isFinite(elapsed)||elapsed<0)return 0;
 const step=Math.floor(elapsed/10),phase=step%8,within=elapsed%10;
 const depth=n=>4-Math.abs(4-(n%8));
 if(step===0)return 0;
 const t=transitionSeconds>0?clamp(within/transitionSeconds,0,1):1;
 const smooth=t*t*(3-2*t);
 return (depth(step-1)+(depth(step)-depth(step-1))*smooth)/4;
}
export const routeMapScale = zoom => 2 ** (4 * clamp(Number(zoom)||0,0,1));


// Net elevation through the actual oriented climb profile, never a linear
// distance percentage. Works for GPX tuple samples and French XYZ rows.
export function climbHeightGained(climb,profile,distance){
 if(!Array.isArray(profile)||profile.length<2||!Number.isFinite(distance))return null;
 const station=p=>Array.isArray(p)?p[0]:p.s_m,height=p=>Array.isArray(p)?p[1]:p.z_m;
 const hAt=m=>{let lo=0,hi=profile.length-1;if(m<=station(profile[0]))return height(profile[0]);if(m>=station(profile[hi]))return height(profile[hi]);while(hi-lo>1){let i=(lo+hi)>>1;if(station(profile[i])<=m)lo=i;else hi=i;}const a=profile[lo],b=profile[hi],t=(m-station(a))/(station(b)-station(a)||1);return height(a)+(height(b)-height(a))*t;};
 const foot=Number(climb.startMeters)||0,total=Number(climb.lengthMeters)||Number(climb.summitMeters)-foot,ascent=Number(climb.ascentMeters);
 if(!Number.isFinite(total)||total<=0||!Number.isFinite(ascent)||ascent<=0)return null;
 const gained=hAt(foot+clamp(distance,0,total))-hAt(foot);
 return Number.isFinite(gained)?clamp(gained,0,ascent):null;
}
