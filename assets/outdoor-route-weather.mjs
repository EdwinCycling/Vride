/** Independent outdoor route forecast analysis. No network, provider, map, account or device dependencies. */
const EARTH_M=6371008.8, rad=Math.PI/180, deg=180/Math.PI;
const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const wrap=a=>((a%360)+360)%360;
function coordinate(x){
 if(!Array.isArray(x)||!valid(x[0],-180,180)||!valid(x[1],-90,90)||(x[2]!=null&&!valid(x[2],-12000,10000)))throw new RangeError('coordinates must be [longitude,latitude,elevation?]');
 return [x[0],x[1],x[2]??null];
}
function distance(a,b){
 const la=a[1]*rad,lb=b[1]*rad,dl=(b[0]-a[0])*rad;
 const h=Math.sin((lb-la)/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin(dl/2)**2;
 return 2*EARTH_M*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
export function routeBearingDegrees(a,b){
 a=coordinate(a);b=coordinate(b);
 const d=distance(a,b);
 if(d<1e-6||Math.abs(d-Math.PI*EARTH_M)<1e-3)return null;
 const la=a[1]*rad,lb=b[1]*rad,dl=(b[0]-a[0])*rad;
 return wrap(Math.atan2(Math.sin(dl)*Math.cos(lb),Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dl))*deg);
}
function destination(a,bearing,m){
 const phi=a[1]*rad,lambda=a[0]*rad,theta=bearing*rad,d=m/EARTH_M;
 const phi2=Math.asin(Math.max(-1,Math.min(1,Math.sin(phi)*Math.cos(d)+Math.cos(phi)*Math.sin(d)*Math.cos(theta))));
 const lambda2=lambda+Math.atan2(Math.sin(theta)*Math.sin(d)*Math.cos(phi),Math.cos(d)-Math.sin(phi)*Math.sin(phi2));
 return [wrap(lambda2*deg+180)-180,phi2*deg];
}
/** Wind direction is meteorological FROM north clockwise. Positive along = tailwind; positive across = toward rider's right. */
export function projectWind(speedKmh,fromDeg,bearingDeg){
 if(!valid(speedKmh,0,500)||!valid(fromDeg,0,360)||!valid(bearingDeg,0,360))return null;
 const angle=(fromDeg+180-bearingDeg)*rad;
 const clean=n=>Math.abs(n)<1e-10?0:n;
 return {tailwindKmh:clean(speedKmh*Math.cos(angle)),crosswindRightKmh:clean(speedKmh*Math.sin(angle))};
}
/** Preserve original geographic polyline; split long edges only into geodesic subsegments for weather analysis. No road or terrain mutation. */
export function compileOutdoorRoute(coordinates,{speedKmh,maxSegmentMeters=2000,maxSegmentSeconds=600}={}){
 if(!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>200000||!valid(speedKmh,1,100)||!valid(maxSegmentMeters,100,10000)||!valid(maxSegmentSeconds,60,1800))throw new RangeError('route and sampling limits required');
 const vertices=coordinates.map(coordinate),segments=[];let total=0,time=0,gain=0,allElevation=true;
 for(let i=1;i<vertices.length;i++){
   const a=vertices[i-1],b=vertices[i],m=distance(a,b);
   if(a[2]===null||b[2]===null)allElevation=false;
   if(m<0.01)continue;
   if(allElevation)gain+=Math.max(0,b[2]-a[2]);
   const bearing=routeBearingDegrees(a,b);
   if(bearing===null)throw new RangeError('ambiguous geographic segment');
   const duration=m/(speedKmh/3.6),n=Math.ceil(Math.max(m/maxSegmentMeters,duration/maxSegmentSeconds));
   if(segments.length+n>200000||total+m>2000000)throw new RangeError('route sampling size limit');
   for(let j=0;j<n;j++){
     const start=j===0?a.slice(0,2):destination(a,bearing,m*j/n);
     const end=j===n-1?b.slice(0,2):destination(a,bearing,m*(j+1)/n);
     const midpoint=destination(a,bearing,m*(j+0.5)/n),localBearing=routeBearingDegrees(start,end);
     if(localBearing===null)throw new RangeError('ambiguous split');
     segments.push(Object.freeze({id:'s'+segments.length,startMeters:total+j*m/n,endMeters:total+(j+1)*m/n,
       distanceMeters:m/n,startSeconds:time+j*duration/n,endSeconds:time+(j+1)*duration/n,durationSeconds:duration/n,
       bearingDeg:localBearing,longitude:midpoint[0],latitude:midpoint[1]}));
   }
   total+=m;time+=duration;
 }
 if(!segments.length)throw new RangeError('route has no length');
 return Object.freeze({segments:Object.freeze(segments),distanceMeters:total,durationSeconds:time,speedKmh,elevationGainMeters:allElevation?gain:null,
   start:Object.freeze(vertices[0].slice(0,2)),finish:Object.freeze(vertices.at(-1).slice(0,2)),etaKind:'constant-speed-estimate'});
}
function parseInstant(t){
 const m=typeof t==='string'&&t.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/);
 if(!m||+m[2]>23||+m[3]>59||+m[4]>59)throw new RangeError('explicit zoned timestamp required');
 const day=new Date(m[1]+'T00:00:00Z'),ms=Date.parse(t);
 if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==m[1]||!Number.isFinite(ms))throw new RangeError('invalid instant');
 return ms;
}
const iso=ms=>new Date(ms).toISOString();
export function createStartWindows({targetStart,beforeMinutes=60,afterMinutes=180,stepMinutes=30}={}){
 const ms=parseInstant(targetStart);
 for(const [x,min,max] of [[beforeMinutes,0,1440],[afterMinutes,0,1440],[stepMinutes,5,120]])if(!Number.isInteger(x)||!valid(x,min,max))throw new RangeError('invalid start-window limits');
 const offsets=new Set([0,-beforeMinutes,afterMinutes]);
 for(let offset=-beforeMinutes;offset<=afterMinutes;offset+=stepMinutes)offsets.add(offset);
 return [...offsets].sort((a,b)=>a-b).map(offsetMinutes=>Object.freeze({startAt:iso(ms+offsetMinutes*60000),offsetMinutes,isTargetTime:offsetMinutes===0}));
}
function validRoute(route){
 if(!Array.isArray(route?.segments)||!route.segments.length||!valid(route.durationSeconds,0.001,7200000)||!valid(route.distanceMeters,0.001,2000000)||!Array.isArray(route.start)||!Array.isArray(route.finish))throw new TypeError('compiled route required');
}
export function forecastCheckpoints(route,window){
 validRoute(route);const t=parseInstant(window?.startAt);
 return [{id:'start',kind:'start',at:iso(t),distanceMeters:0,longitude:route.start[0],latitude:route.start[1]},
  ...route.segments.map(s=>({id:s.id,kind:'segment',at:iso(t+(s.startSeconds+s.durationSeconds/2)*1000),distanceMeters:s.startMeters+s.distanceMeters/2,longitude:s.longitude,latitude:s.latitude,bearingDeg:s.bearingDeg,durationSeconds:s.durationSeconds})),
  {id:'finish',kind:'finish',at:iso(t+route.durationSeconds*1000),distanceMeters:route.distanceMeters,longitude:route.finish[0],latitude:route.finish[1]}];
}
function parseForecast(raw,checkpoint){
 try{
   if(raw?.sourceKind!=='forecast'||typeof raw.model!=='string'||!raw.model.trim()||parseInstant(raw.validAt)!==parseInstant(checkpoint.at)||parseInstant(raw.issuedAt)>parseInstant(raw.validAt))return null;
 }catch{return null;}
 const provenance=raw.model+'|'+iso(parseInstant(raw.issuedAt));
 const out={provenance,temperatureC:valid(raw.temperatureC,-90,70)?raw.temperatureC:null,windSpeedKmh:valid(raw.windSpeedKmh,0,500)?raw.windSpeedKmh:null,
   windFromDeg:valid(raw.windFromDeg,0,360)?raw.windFromDeg:null,rainProbabilityPct:valid(raw.rainProbabilityPct,0,100)?raw.rainProbabilityPct:null,
   lightState:['day','twilight','dark'].includes(raw.lightState)?raw.lightState:null};
 return out;
}
/** Forecast rows provided by a separately authorised adapter; evaluated locally against exact expected checkpoint/time.
 * No comparison with historical measured weather and no route-weather estimate masquerading as actual station data.
 */
export function evaluateForecastWindow({route,window,forecasts,preferences={}}={}){
 const pts=forecastCheckpoints(route,window);
 if(!Array.isArray(forecasts)||forecasts.length>pts.length*2)throw new TypeError('forecast rows required');
 const policy={rainThresholdPct:10,windLimitKmh:25,veryWindyExtraKmh:15,coldTempC:5,hotTempC:30,...preferences};
 if(!valid(policy.rainThresholdPct,0,100)||!valid(policy.windLimitKmh,0,150)||!valid(policy.veryWindyExtraKmh,0,100)||!valid(policy.coldTempC,-90,70)||!valid(policy.hotTempC,-90,70)||policy.coldTempC>=policy.hotTempC)throw new RangeError('invalid forecast preference');
 const map=new Map();
 for(const x of forecasts){if(typeof x?.checkpointId!=='string')continue;if(map.has(x.checkpointId))map.set(x.checkpointId,null);else map.set(x.checkpointId,x);}
 const points=pts.map(p=>({p,w:parseForecast(map.get(p.id),p)}));
 const prov=new Set(points.map(x=>x.w?.provenance).filter(Boolean));
 const uniform=prov.size===1;
 let known=0,knownWindSeconds=0,knownTempSeconds=0,tail=0,cross=0,temp=0,head=0,maxWind=null,maxRain=null,darkSeconds=0,twilightSeconds=0,knownLightSeconds=0;
 const windProfile=[];let firstHead=0,secondHead=0,firstSeconds=0,secondSeconds=0;
 for(const {p,w} of points){
   if(w?.windSpeedKmh!==null&&w?.windSpeedKmh!==undefined)maxWind=Math.max(maxWind??0,w.windSpeedKmh);
   if(w?.rainProbabilityPct!==null&&w?.rainProbabilityPct!==undefined)maxRain=Math.max(maxRain??0,w.rainProbabilityPct);
   const v=w?projectWind(w.windSpeedKmh,w.windFromDeg,p.bearingDeg):null;
   if(p.kind==='segment'){
     const d=p.durationSeconds;
     if(w?.temperatureC!==null&&w?.temperatureC!==undefined){temp+=w.temperatureC*d;knownTempSeconds+=d;}
     if(v){
       knownWindSeconds+=d;tail+=v.tailwindKmh*d;cross+=Math.abs(v.crosswindRightKmh)*d;head+=Math.max(0,-v.tailwindKmh)*d;
       const start=route.segments[Number(p.id.slice(1))].startSeconds,end=start+d;
       const f=Math.max(0,Math.min(end,route.durationSeconds/2)-start),b=d-f;
       firstHead-=v.tailwindKmh*f;secondHead-=v.tailwindKmh*b;firstSeconds+=f;secondSeconds+=b;
     }
     if(w?.lightState){knownLightSeconds+=d;if(w.lightState==='dark')darkSeconds+=d;if(w.lightState==='twilight')twilightSeconds+=d;}
     if(v&&w.temperatureC!==null&&w.rainProbabilityPct!==null&&w.lightState!==null)known+=d;
     windProfile.push({distanceMeters:p.distanceMeters,at:p.at,bearingDeg:p.bearingDeg,tailwindKmh:v?.tailwindKmh??null,crosswindRightKmh:v?.crosswindRightKmh??null,windFromDeg:w?.windFromDeg??null});
   }
 }
 const dayStart=points[0].w?.lightState??null,dayFinish=points.at(-1).w?.lightState??null;
 const endsKnown=[points[0],points.at(-1)].every(({w})=>w&&w.temperatureC!==null&&w.windSpeedKmh!==null&&w.windFromDeg!==null&&w.rainProbabilityPct!==null&&w.lightState!==null);
 const complete=uniform&&endsKnown&&Math.abs(known-route.durationSeconds)<1e-5;
 const avgTemp=knownTempSeconds?temp/knownTempSeconds:null,penalties=[];
 if(complete){
   if(dayStart==='dark'||dayFinish==='dark'||darkSeconds>0)penalties.push({kind:'dark',points:2});
   else if(dayStart==='twilight'||dayFinish==='twilight'||twilightSeconds>0)penalties.push({kind:'twilight',points:0.5});
   if(maxRain>policy.rainThresholdPct)penalties.push({kind:'rain',points:maxRain/10});
   if(maxWind>policy.windLimitKmh)penalties.push({kind:'wind',points:2});
   if(maxWind>policy.windLimitKmh+policy.veryWindyExtraKmh)penalties.push({kind:'strong-wind',points:3});
   if(avgTemp<policy.coldTempC)penalties.push({kind:'cold',points:1});
   else if(avgTemp>policy.hotTempC)penalties.push({kind:'hot',points:2});
 }
 const score=complete?Math.max(1,Math.min(10,Math.round((10-penalties.reduce((s,p)=>s+p.points,0))*10)/10)):null;
 return {kind:'route-forecast-estimate',status:complete?'complete':points.some(p=>p.w)?'partial':'missing',window,finishAt:pts.at(-1).at,
   distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds,provenance:uniform?[...prov][0]:null,
   score,penalties,weatherCoverage:Math.min(1,known/route.durationSeconds),
   averageTemperatureC:complete?avgTemp:null,observedForecastAverageTemperatureC:avgTemp,
   maxWindKmh:complete?maxWind:null,knownMaxWindKmh:maxWind,maxRainProbabilityPct:complete?maxRain:null,
   windFirstHalfHeadwindKmh:complete&&firstSeconds?firstHead/firstSeconds:null,windSecondHalfHeadwindKmh:complete&&secondSeconds?secondHead/secondSeconds:null,windAverageCrosswindKmh:complete&&knownWindSeconds?cross/knownWindSeconds:null,
   averageTailwindKmh:complete&&knownWindSeconds?tail/knownWindSeconds:null,averageHeadwindKmh:complete&&knownWindSeconds?head/knownWindSeconds:null,averageCrosswindKmh:complete&&knownWindSeconds?cross/knownWindSeconds:null,
   daylight:{start:dayStart,finish:dayFinish,darkSeconds:complete?darkSeconds:null,twilightSeconds:complete?twilightSeconds:null,coverage:Math.min(1,knownLightSeconds/route.durationSeconds)},
   windProfile,missingReason:complete?null:!uniform?'missing-or-mixed-model-run':'missing-checkpoints-or-fields'};
}
export function rankForecastWindows(results){
 if(!Array.isArray(results))throw new TypeError('forecast results array required');
 return results.slice().sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity)||Math.abs(a.window.offsetMinutes)-Math.abs(b.window.offsetMinutes)||a.window.offsetMinutes-b.window.offsetMinutes);
}
