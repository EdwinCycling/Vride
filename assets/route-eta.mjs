import {aerodynamicDragForceN} from './cycling-physics.js';

export const DEFAULT_ETA_POWER_W = 160;
export const DEFAULT_ETA_RIDER_KG = 75;
export const ETA_FTP_FRACTION = 0.70;
const G = 9.81;
const BIKE_KG = 8; // normal vRide rideSpeedStep mass adds 8 kg
const UNKNOWN = Object.freeze({estimatedSeconds:null,estimateQuality:'unknown',distanceMeters:null,ascentMeters:null});
const NO_PROGRESS=Object.freeze({etaSeconds:null,distancePct:null,ascentPct:null,etaPct:null});
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const finite = value => typeof value === 'number' && Number.isFinite(value);
const surfaceDefaults = {
  road:[.0045,18], asphalt:[.0045,18], paved:[.0045,18], track:[.0033,18],
  cobbles:[.0075,15], cobblestone:[.0075,15], gravel:[.009,15], 'limestone-gravel':[.012,15],
  dirt:[.012,13], singletrail:[.014,12], mtb:[.014,12], sand:[.027,10],
};
const modes = input => surfaceDefaults[String(input ?? '').toLowerCase().trim()] ?? surfaceDefaults.road;

function steadySpeed(grade, watts, mass, surface, descent) {
  const [rollingResistance,surfaceCap] = modes(surface);
  const cap=descent?Math.min(surfaceCap,16):surfaceCap;
  const roadForce = mass * G * (Math.sin(Math.atan(clamp(grade,-.40,.40))) + rollingResistance);
  const requiredPower = v => (roadForce + aerodynamicDragForceN(v))*v;
  if (requiredPower(cap) <= watts) return cap;
  let lo=0.25,hi=cap;
  for(let i=0;i<20;i++) {
    const v=(lo+hi)/2;
    if(requiredPower(v)>watts) hi=v; else lo=v;
  }
  return (lo+hi)/2;
}

function readProfile(profile) {
  if (!Array.isArray(profile) || profile.length<2 || profile.length>100000) return null;
  let prev=-Infinity;
  const points=[];
  for(const sample of profile) {
    const m=Array.isArray(sample)?sample[0]:sample?.distanceM??sample?.distance;
    const h=Array.isArray(sample)?sample[1]:sample?.elevationM??sample?.elevation;
    if(!finite(m)||!finite(h)||m<0||m<=prev||(!points.length&&m!==0))return null;
    points.push({m,h,surface:sample?.surface});
    prev=m;
  }
  return points;
}

/**
 * Planning ETA using vRide's still-air aero constants with steady speed per
 * segment and surface-specific rolling resistance/safe descent speed. Does
 * not know drafting, stops, wind or trainer calibration. Accepts normalized
 * catalogue profiles or [metres,height] pairs; no inferred grade if absent.
 */
export function estimateRideEta({profile,distanceMeters,direction=1,laps=1,targetPowerW,riderMassKg,surface='road',routeType}={}) {
  const count=finite(laps)?clamp(Math.trunc(laps),1,99):1;
  const targetMeters=distanceMeters*count;
  let points=readProfile(profile);
  if(!points)return finite(targetMeters)&&targetMeters>0?{...UNKNOWN,distanceMeters:targetMeters}:UNKNOWN;
  const length=points.at(-1).m;
  if(direction===-1||direction==='reverse') {
    // Surface metadata describes the leg starting at that point.
    points=points.map((p,i)=>({...p,m:length-p.m,surface:points[i-1]?.surface})).reverse();
  }
  const descent=routeType==='descent';
  const personalPower=!descent && finite(targetPowerW)&&targetPowerW>=25&&targetPowerW<=800;
  const personalMass=!descent && finite(riderMassKg)&&riderMassKg>=30&&riderMassKg<=250;
  const w=personalPower?targetPowerW:DEFAULT_ETA_POWER_W;
  const mass=(personalMass?riderMassKg:DEFAULT_ETA_RIDER_KG)+BIKE_KG;
  let seconds=0,ascent=0;
  const stations=[{m:0,seconds:0,ascent:0}];
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i],dm=q.m-p.m,dh=q.h-p.h;
    const grade=dh/dm;
    // Coast on actual downward slopes; short climbs or flat portions use the generic effort.
    seconds+=dm/steadySpeed(grade,descent&&grade<=-.03?0:w,mass,p.surface??surface,descent);
    ascent+=Math.max(0,dh);
    stations.push({m:q.m,seconds,ascent});
  }
  // Reject non-finite math rather than showing a plausible but false ETA.
  if(!(seconds>0)||!finite(seconds)||!finite(ascent)||!finite(count*length)||!finite(count*seconds)||!finite(count*ascent))return UNKNOWN;
  return {estimatedSeconds:count*seconds,estimateQuality:personalPower||personalMass?'personal':'route-model',
    distanceMeters:count*length,ascentMeters:count*ascent,lapDistanceMeters:length,
    lapSeconds:seconds,lapAscentMeters:ascent,laps:count,stations};
}

function atDistance(plan,metres) {
  const cycle=Math.min(plan.laps-1,Math.floor(metres/plan.lapDistanceMeters));
  const local=metres-cycle*plan.lapDistanceMeters;
  let lo=0,hi=plan.stations.length-1;
  while(hi-lo>1){
    const mid=Math.floor((hi+lo)/2);
    if(plan.stations[mid].m<=local)lo=mid;else hi=mid;
  }
  const a=plan.stations[lo],b=plan.stations[hi],t=(local-a.m)/(b.m-a.m);
  return {seconds:cycle*plan.lapSeconds+a.seconds+t*(b.seconds-a.seconds),
    ascent:cycle*plan.lapAscentMeters+a.ascent+t*(b.ascent-a.ascent)};
}

/** O(1) while unchanged; duration adjusts gently using moving calibrated samples only. */
export function createRideEtaTracker(plan) {
  if (!plan?.stations) {
    if (!finite(plan?.distanceMeters) || plan.distanceMeters<=0) return {update:()=>({...NO_PROGRESS})};
    let distancePct=0;
    return {update:({distanceMeters,paused,connected=true,telemetryFresh=true,finished}={})=>{
      if(finished)distancePct=100;
      else if(!paused&&connected&&telemetryFresh&&finite(distanceMeters))distancePct=Math.max(distancePct,clamp(100*distanceMeters/plan.distanceMeters,0,100));
      return {...NO_PROGRESS,distancePct};
    }};
  }
  let tuned=1, oldM=0, oldTime=null, modeledWindow=0, actualWindow=0, frozen=false;
  let result={etaSeconds:plan.estimatedSeconds,distancePct:0,ascentPct:plan.ascentMeters>0?0:null,etaPct:0};
  const finish=()=>{
    frozen=true;
    result={etaSeconds:0,distancePct:100,ascentPct:plan.ascentMeters>0?100:null,etaPct:100};
  };
  return {
    update({distanceMeters,movingSeconds,paused=false,connected=true,telemetryFresh=true,finished=false}={}) {
      if(frozen)return {...result};
      if(finished){finish();return {...result};}
      const time=finite(movingSeconds)&&movingSeconds>=0?movingSeconds:null;
      const dt=oldTime!==null&&time!==null?time-oldTime:null;
      oldTime=time;
      if(paused||!connected||!telemetryFresh||!finite(distanceMeters)||distanceMeters<=oldM)return {...result};
      const nextM=clamp(distanceMeters,0,plan.distanceMeters);
      if(nextM===plan.distanceMeters){finish();return {...result};}
      const next=atDistance(plan,nextM);
      const old=atDistance(plan,oldM);
      const dm=nextM-oldM;
      // Background/resume jumps and near-stops cannot poison the pace.
      if(dt>0&&dt<=15&&dm/dt>=.75&&dm/dt<=23) {
        modeledWindow+=next.seconds-old.seconds;
        actualWindow+=dt;
        if(actualWindow>=12&&modeledWindow>0){
          const observed=clamp(actualWindow/modeledWindow,.45,2.8);
          tuned+=.22*(observed-tuned);
          modeledWindow=0;actualWindow=0;
        }
      }
      oldM=nextM;
      result={etaSeconds:Math.max(0,plan.estimatedSeconds-next.seconds)*tuned,
        distancePct:Math.min(99.999,100*nextM/plan.distanceMeters),
        ascentPct:plan.ascentMeters>0?clamp(100*next.ascent/plan.ascentMeters,0,100):null,
        etaPct:Math.min(99.999,100*next.seconds/plan.estimatedSeconds)};
      return {...result};
    },
  };
}


// Convert distance since this ride's own start into the loaded centerline.
export function rideEtaDrivenSpan({length,start=0,loop=false,direction=1}={}) {
  if(!finite(length)||length<=0||!finite(start)||![1,-1].includes(direction))return null;
  const origin=loop?((start%length)+length)%length:clamp(start,0,length);
  const distanceMeters=loop?length:direction===-1?origin:length-origin;
  if(distanceMeters<=0)return null;
  return {distanceMeters, stationAt(distance){
    const d=finite(distance)?clamp(distance,0,distanceMeters):0;
    const s=origin+d*direction;
    return loop?((s%length)+length)%length:clamp(s,0,length);
  }};
}

// Sample the driven centerline, not accumulated sensor elevation; one fixed
// resolution keeps ETA and ascent coherent between the catalogue and cockpit.
export function sampleRideEtaProfile(distanceMeters, sampleAt) {
  if (!finite(distanceMeters) || distanceMeters<=0 || typeof sampleAt!=='function') return null;
  const count=clamp(Math.ceil(distanceMeters/25),1,3000);
  return Array.from({length:count+1},(_,i)=>{
    const distance=i===count?distanceMeters:i*distanceMeters/count;
    const point=sampleAt(distance);
    if(typeof point==='number') return {distance,elevation:point};
    return {distance,elevation:point?.elevationMeters??point?.elevation,surface:point?.surfaceKind??point?.surface};
  });
}

// vRide initializes profile settings to factory FTP/weight. Do not mark the
// estimate personal merely because those defaults exist in the settings object.
export function rideEtaPowerInputs({ftp, weight}={}, defaults={ftp:220,weight:75}) {
  const customFtp=finite(ftp)&&ftp>=50&&ftp<=800&&ftp!==defaults.ftp;
  const customWeight=finite(weight)&&weight>=30&&weight<=250&&weight!==defaults.weight;
  return {targetPowerW:customFtp?ftp*ETA_FTP_FRACTION:undefined,riderMassKg:customWeight?weight:undefined};
}
