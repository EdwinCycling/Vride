import {nextDay} from './analytics-summary.mjs';
import {decodeStravaPolyline} from './strava-map-geometry.mjs';

export const GOAL_METRICS=Object.freeze(['distanceMeters','movingSeconds','ascentMeters','rides']);
export const GOAL_PERIODS=Object.freeze(['week','month','year']);
export const PROFILE_SECONDS=Object.freeze([5,15,30,60,300,1200,3600]);
const LIMITS={distanceMeters:1e9,movingSeconds:1e8,ascentMeters:1e8,rides:100000};
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const keyFor=owner=>{
  if(typeof owner!=='string'||!owner.trim()||owner.length>256)throw Error('Geen geldig account.');
  return 'vride-analysis-goals-v1:'+encodeURIComponent(owner);
};
function validGoal(g){return !!g&&typeof g.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(g.id)&&
  GOAL_METRICS.includes(g.metric)&&GOAL_PERIODS.includes(g.period)&&finite(g.target)&&g.target>0&&
  g.target<=LIMITS[g.metric]&&(g.metric!=='rides'||Number.isInteger(g.target));}
function checkedGoals(goals){
  if(!Array.isArray(goals)||goals.length>16||goals.some(g=>!validGoal(g))||new Set(goals.map(g=>g.id)).size!==goals.length)
    throw Error('Ongeldige doelen.');
  return goals.map(({id,metric,period,target})=>({id,metric,period,target}));
}
export function loadGoals(storage,owner){
  const raw=storage.getItem(keyFor(owner));
  return raw===null?[]:checkedGoals(JSON.parse(raw));
}
export function saveGoals(storage,owner,goals){
  const clean=checkedGoals(goals);
  storage.setItem(keyFor(owner),JSON.stringify(clean));
  return clean;
}
function bucket(day,period){
  const d=new Date(day+'T00:00:00Z');
  if(period==='week'){
    const start=nextDay(day,-((d.getUTCDay()+6)%7));
    return [start,nextDay(start,7)];
  }
  if(period==='year')return [`${d.getUTCFullYear()}-01-01`,`${d.getUTCFullYear()+1}-01-01`];
  const start=day.slice(0,7)+'-01';
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
  return [start,d.toISOString().slice(0,10)];
}
/** Progress is measured only within the selected scope and the last applicable calendar bucket.
 * A clipped bucket, missing metric or partial archive is explicitly incomplete. */
export function goalProgress(goal,rows,{start,end,asOfDay,archivePartial=false}){
  if(!validGoal(goal)||!validDay(start)||!validDay(end)||!validDay(asOfDay)||start>=end)
    throw Error('Ongeldige doelperiode.');
  const through=end<=asOfDay?nextDay(end,-1):asOfDay;
  const [bucketStart,bucketEnd]=bucket(through,goal.period);
  const upper=nextDay(through),lower=start>bucketStart?start:bucketStart;
  const inRange=rows.filter(r=>validDay(r?.day)&&r.day>=lower&&r.day<upper&&r.day<end);
  const values=goal.metric==='rides'?inRange.map(()=>1):inRange.map(r=>r[goal.metric]).filter(finite);
  const value=through<start?null:values.length?values.reduce((a,b)=>a+b,0):inRange.length?null:0;
  const expectedEnd=bucketEnd<nextDay(asOfDay)?bucketEnd:nextDay(asOfDay);
  const complete=!archivePartial&&start<=bucketStart&&through>=start&&upper>=expectedEnd&&values.length===inRange.length;
  return {start:bucketStart,end:bucketEnd,through,value,measuredCount:values.length,rideCount:inRange.length,
    complete,percent:value===null?null:100*value/goal.target,remaining:value===null?null:Math.max(0,goal.target-value),
    daysRemaining:Math.max(0,Math.round((Date.parse(bucketEnd)-Date.parse(upper))/86400000))};
}
function sample(points,max=80){
  if(points.length<=max)return points;
  return Array.from({length:max},(_,i)=>points[Math.round(i*(points.length-1)/(max-1))]);
}
const wrap=x=>((x+540)%360)-180;
// Approximate local point-to-segment distance in metres, including dateline crossings.
function segmentDistance([lat,lon],[a,b],[c,d]){
  const scale=111195,cos=Math.max(0.01,Math.cos(lat*Math.PI/180));
  const x1=wrap(b-lon)*cos*scale,y1=(a-lat)*scale,x2=wrap(d-lon)*cos*scale,y2=(c-lat)*scale;
  const dx=x2-x1,dy=y2-y1,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(x1*dx+y1*dy)/den)):0;
  return Math.hypot(x1+t*dx,y1+t*dy);
}
function coverage(a,b){
  return a.filter(p=>{
    for(let i=1;i<b.length;i++)if(segmentDistance(p,b[i-1],b[i])<=150)return true;
    return false;
  }).length/a.length;
}
const nameKey=s=>String(s||'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
/** Suggest similar rides. Geometry takes precedence over names when both are available. */
export function matchRides(rows,referenceId,polylines=new Map()){
  const ref=rows.find(r=>r.id===referenceId);
  if(!ref||!finite(ref.distanceMeters)||ref.distanceMeters<=0)return [];
  const refShape=sample(decodeStravaPolyline(polylines.get(ref.id))),refName=nameKey(ref.routeName),out=[];
  for(const row of rows){
    if(row.id===ref.id||row.type!==ref.type||!finite(row.distanceMeters)||row.distanceMeters<=0)continue;
    const difference=100*Math.abs(row.distanceMeters-ref.distanceMeters)/ref.distanceMeters;
    if(difference>10)continue;
    const shape=refShape.length?sample(decodeStravaPolyline(polylines.get(row.id))):[];
    let method,overlap=null;
    if(refShape.length&&shape.length){
      overlap=Math.min(coverage(refShape,shape),coverage(shape,refShape));
      if(overlap<0.8)continue;
      method='route-shape';
    }else{
      if(!refName||nameKey(row.routeName)!==refName||Math.abs(row.distanceMeters-ref.distanceMeters)>Math.max(250,ref.distanceMeters*0.05))continue;
      if(finite(ref.ascentMeters)&&finite(row.ascentMeters)&&Math.abs(row.ascentMeters-ref.ascentMeters)>Math.max(50,ref.ascentMeters*0.1))continue;
      method='name-distance';
    }
    out.push({row,method,overlap,distanceDifferencePercent:difference});
  }
  return out.sort((a,b)=>(b.overlap??-1)-(a.overlap??-1)||a.distanceDifferencePercent-b.distanceDifferencePercent||String(b.row.day).localeCompare(String(a.row.day)));
}
export function compareRides(a,b){
  return ['distanceMeters','movingSeconds','ascentMeters','averageSpeedKmh','averagePower','averageHeartRate'].map(key=>{
    const reference=finite(a?.[key])?a[key]:null,other=finite(b?.[key])?b[key]:null;
    const delta=reference===null||other===null?null:other-reference;
    return {key,reference,other,delta,percent:delta===null||reference===0?null:100*delta/reference};
  });
}
/** Best actual recorded power for each duration, with the next ride as context. */
export function powerProfile(results,rows){
  const byId=new Map(rows.map(r=>[r.id,r])),unique=new Map();
  for(const r of results||[])if(r&&byId.has(r.id)&&Array.isArray(r.power)){
    const power=unique.get(r.id)||new Map();
    for(const p of r.power)if(PROFILE_SECONDS.includes(p?.durationSeconds)&&finite(p.watts)&&p.watts>0)
      power.set(p.durationSeconds,Math.max(power.get(p.durationSeconds)||0,p.watts));
    unique.set(r.id,power);
  }
  return PROFILE_SECONDS.map(durationSeconds=>{
    const values=[];
    for(const [id,power] of unique){
      const watts=power.get(durationSeconds);
      if(finite(watts)&&watts>0)values.push({watts,id,day:byId.get(id).day,routeName:byId.get(id).routeName});
    }
    values.sort((a,b)=>b.watts-a.watts||String(b.day).localeCompare(String(a.day)));
    const best=values[0];
    return {durationSeconds,watts:best?.watts??null,rideId:best?.id??null,day:best?.day??null,
      routeName:best?.routeName??null,secondWatts:values[1]?.watts??null};
  });
}
