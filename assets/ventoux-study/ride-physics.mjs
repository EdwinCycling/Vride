import {sampleRoute} from './study-model.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function windComponents(a,b,bearingDegrees,windSpeed){
  const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
  // Meteorological bearing describes the direction FROM which the wind blows.
  const angle=bearingDegrees*Math.PI/180,wx=-Math.sin(angle)*windSpeed,wz=Math.cos(angle)*windSpeed;
  return {tail:wx*dx/l+wz*dz/l,cross:wx*(-dz/l)+wz*(dx/l)};
}
export function rideConditions(route,d,{windBearing=0,windSpeed=2}={}){
  const a=sampleRoute(route,Math.max(0,d-5)),b=sampleRoute(route,Math.min(route.lengthMeters,d+5));
  if(a.height===null||b.height===null)return null;
  const span=Math.min(route.lengthMeters,d+5)-Math.max(0,d-5);
  const grade=(b.height-a.height)/(span||1);
  const wind=windComponents(a.point,b.point,windBearing,windSpeed);
  const p=sampleRoute(route,Math.max(0,d-8)).point,q=sampleRoute(route,d).point,
    r=sampleRoute(route,Math.min(route.lengthMeters,d+8)).point;
  const u=[q[0]-p[0],q[1]-p[1]],v=[r[0]-q[0],r[1]-q[1]],cross=Math.abs(u[0]*v[1]-u[1]*v[0]);
  const radius=cross>1e-5?Math.hypot(...u)*Math.hypot(...v)*Math.hypot(r[0]-p[0],r[1]-p[1])/(2*cross):Infinity;
  return {grade,wind,curveSpeed:Math.min(16.7,Math.sqrt(Math.max(8,radius)*2.8))};
}
export function advanceRide(speed,seconds,conditions,{watts=180,mass=82}={}){
  if(!conditions||!Number.isFinite(speed)||seconds<=0)return speed;
  const v=clamp(speed,0,16.7),g=9.81,grade=conditions.grade,angle=Math.atan(grade);
  const relative=v-conditions.wind.tail,air=Math.hypot(relative,conditions.wind.cross);
  const aero=.5*1.15*.32*air*relative,rolling=mass*g*.004*Math.cos(angle),gravity=mass*g*Math.sin(angle);
  const drive=Math.max(0,watts)*.97/Math.max(1.5,v);
  let next=v+(drive-aero-rolling-gravity)/mass*Math.min(.1,seconds);
  if(next>conditions.curveSpeed)next=Math.max(conditions.curveSpeed,v-3*Math.min(.1,seconds));
  return clamp(next,.4,16.7);
}
