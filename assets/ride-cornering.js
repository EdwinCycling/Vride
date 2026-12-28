const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const CORNER_PLANNING_DECEL=1.4;
const STRIDE=4;
function curvature(a,b,c){
  if(!a||!b||!c)return 0;
  const ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;
  const l=Math.hypot(ax,az),r=Math.hypot(bx,bz);
  if(l<1||r<1)return 0;
  return Math.atan2(ax*bz-az*bx,ax*bx+az*bz)/((l+r)/2);
}
/** Limit lateral acceleration (v²/r). Slow hairpins need no braking when
 * already below the limit. Plan along the approach, then release at the apex. */
export function previewRideCorner(sample,station,speed){
  const look=clamp(Math.max(0,speed)**2/(2*CORNER_PLANNING_DECEL)+25,35,180);
  let a=sample(station-STRIDE),b=sample(station),here=0,ahead=0,limit=Infinity;
  const brakeConstraints=[];
  for(let distance=0;distance<=look;distance+=STRIDE){
    const c=sample(station+distance+STRIDE),curve=curvature(a,b,c);
    a=b;b=c;
    if(distance===0)here=curve;
    else if(distance<=32&&Math.abs(curve)>Math.abs(ahead))ahead=curve;
    if(Math.abs(curve)<.006)continue;
    const targetSpeed=Math.max(4.5,Math.sqrt(5.2/Math.abs(curve)));
    const at=station+distance;
    brakeConstraints.push({station:at,targetSpeed});
    limit=Math.min(limit,Math.sqrt(targetSpeed**2+2*CORNER_PLANNING_DECEL*distance));
  }
  const blend=smoothstep(.003,.018,Math.abs(here));
  return {maxSpeed:limit,lateralMeters:clamp(here*27,-.55,.55)*blend+clamp(-ahead*10,-.55,.55)*(1-blend),
    curvature:here,aheadCurvature:ahead,brakeConstraints};
}
export function trimRideCornerSpeed(speed,limit,dt,naturalAcceleration=0){
  if(!(speed>limit)||!Number.isFinite(speed)||!Number.isFinite(limit)||!Number.isFinite(dt)||dt<=0)return speed;
  const natural=Number.isFinite(naturalAcceleration)?clamp(naturalAcceleration,-3,3):0;
  const trim=clamp(natural+CORNER_PLANNING_DECEL+.8*(speed-limit),0,4);
  return speed-Math.min(speed-limit,dt*trim);
}
export function createSharedCornerLimit(sample){
  const cache=new Map(),cell=4;
  return station=>{
    if(!Number.isFinite(station))return Infinity;
    const bucket=Math.floor(station/cell)*cell;
    let points=cache.get(bucket);
    if(!points){
      points=previewRideCorner(sample,bucket,23).brakeConstraints;
      if(cache.size>=512)cache.delete(cache.keys().next().value);
      cache.set(bucket,points);
    }
    let limit=Infinity;
    for(const p of points){
      if(p.station<station-cell)continue;
      limit=Math.min(limit,Math.sqrt(p.targetSpeed**2+2*CORNER_PLANNING_DECEL*Math.max(0,p.station-station)));
    }
    return limit;
  };
}
export function stepRideCornerOffset(current,target,dt){
  if(!Number.isFinite(current)||!Number.isFinite(target)||!Number.isFinite(dt)||dt<=0)return Number.isFinite(current)?current:0;
  const t=Math.min(dt,.1),delta=clamp(target,-.55,.55)-clamp(current,-.55,.55);
  return clamp(current+clamp(delta*-Math.expm1(-t/.32),-.78*t,.78*t),-.55,.55);
}
