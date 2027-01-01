const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const CORNER_PLANNING_DECEL=1.1;
export const CORNER_LATERAL_ACCEL=6.5;
export const CORNER_MAX_NET_DECEL=1.6;
const cornerTargetSpeed=curve=>Math.max(4.5,Math.sqrt(CORNER_LATERAL_ACCEL/Math.abs(curve)));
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
  const look=clamp(Math.max(0,speed)**2/(2*CORNER_PLANNING_DECEL)+25,35,300);
  let a=sample(station-STRIDE),b=sample(station),here=0,ahead=0,limit=Infinity;
  const brakeConstraints=[];
  for(let distance=0;distance<=look;distance+=STRIDE){
    const c=sample(station+distance+STRIDE),curve=curvature(a,b,c);
    a=b;b=c;
    if(distance===0)here=curve;
    else if(distance<=32&&Math.abs(curve)>Math.abs(ahead))ahead=curve;
    if(Math.abs(curve)<.006)continue;
    const targetSpeed=cornerTargetSpeed(curve);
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
  // Ramp the net slowdown smoothly, accounting for coasting and gravity.
  // A small correction near the limit should never cause a hard brake pulse.
  const net=Math.min(CORNER_MAX_NET_DECEL,.65+.6*(speed-limit));
  const trim=Math.max(0,natural+net);
  return speed-Math.min(speed-limit,dt*trim);
}
export function cornerBrakeDeceleration(previous,free,limited,dt){
  if(![previous,free,limited,dt].every(Number.isFinite)||dt<=0)return 0;
  // Holding a constant speed can require trim on a descent. Only report an
  // actual slowdown attributable to braking to the rider.
  return Math.max(0,Math.min(free-limited,previous-limited)/dt);
}
// Sample curvature on a fixed distance grid so the same bend keeps the same
// entry, exit and target speed while the rider moves. Nearby samples in the
// same direction belong to one bend, including short gaps in the road data.
export function createCornerBrakePlanner(sample){
  const stride=4,maxGap=3,maxSpan=256;
  const points=new Map(),plans=new Map();
  function point(index){
    if(points.has(index))return points.get(index);
    const at=index*stride,curve=curvature(sample(at-stride),sample(at),sample(at+stride));
    const value=Math.abs(curve)<.006?null:{direction:Math.sign(curve),speed:cornerTargetSpeed(curve)};
    if(points.size>=8192){points.clear();plans.clear();}
    points.set(index,value);return value;
  }
  function planFor(index){
    if(plans.has(index))return plans.get(index);
    const firstPoint=point(index);if(!firstPoint)return null;
    let first=index,last=index,targetSpeed=firstPoint.speed;
    const members=[index],direction=firstPoint.direction;
    for(const step of [-1,1]){
      let gap=0;
      for(let n=1;n<=maxSpan;n++){
        const i=index+step*n,p=point(i);
        if(!p){if(++gap>=maxGap)break;continue;}
        if(p.direction!==direction)break;
        gap=0;members.push(i);first=Math.min(first,i);last=Math.max(last,i);targetSpeed=Math.min(targetSpeed,p.speed);
      }
    }
    const plan={id:direction+':'+first,entryStation:first*stride-stride,exitStation:last*stride+stride,targetSpeed,direction,lastIndex:last};
    for(const i of members)plans.set(i,plan);
    return plan;
  }
  let lastBucket=null,lastLook=null,lastPlans=[];
  function plansAt(station,speed){
    if(!Number.isFinite(station)||!Number.isFinite(speed))return [];
    const bucket=Math.floor(station/stride),look=Math.ceil(clamp(Math.max(0,speed)**2/(2*CORNER_PLANNING_DECEL)+25,35,300)/16)*4;
    if(bucket===lastBucket&&look===lastLook)return lastPlans;
    const found=[];
    for(let i=bucket-1;i<=bucket+look;i++){
      if(!point(i))continue;
      const plan=planFor(i);
      if(plan.exitStation>=station)found.push(plan);
      i=Math.max(i,plan.lastIndex);
    }
    lastBucket=bucket;lastLook=look;lastPlans=found;return found;
  }
  function reset(){points.clear();plans.clear();lastBucket=lastLook=null;lastPlans=[];}
  return {plansAt,reset};
}
export function limitingCornerPlan(plans,station){
  let plan=null,limit=Infinity;
  for(const p of plans){
    if(p.exitStation<station)continue;
    const speed=Math.sqrt(p.targetSpeed**2+2*CORNER_PLANNING_DECEL*Math.max(0,p.entryStation-station));
    if(speed<limit){limit=speed;plan=p;}
  }
  return {plan,limit};
}
export function createSharedCornerLimit(sample){
  const planner=createCornerBrakePlanner(sample);
  const limitAt=station=>limitingCornerPlan(planner.plansAt(station,23),station).limit;
  limitAt.reset=planner.reset;
  return limitAt;
}
export function stepRideCornerOffset(current,target,dt){
  if(!Number.isFinite(current)||!Number.isFinite(target)||!Number.isFinite(dt)||dt<=0)return Number.isFinite(current)?current:0;
  const t=Math.min(dt,.1),delta=clamp(target,-.55,.55)-clamp(current,-.55,.55);
  return clamp(current+clamp(delta*-Math.expm1(-t/.32),-.78*t,.78*t),-.55,.55);
}
