import {aerodynamicDragForceN} from './cycling-physics.js';
import {isVrideRide} from './vride-history-store.mjs';

export const DEFAULT_ETA_POWER_W = 160;
export const DEFAULT_ETA_RIDER_KG = 75;
export const ETA_FTP_FRACTION = 0.85;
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
export function estimateRideEta({profile,distanceMeters,direction=1,laps=1,targetPowerW,riderMassKg,surface='road',routeType,estimateBasis,completedRoutes,routeId,courseRevision,recordKey,routeAscentMeters}={}) {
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
  let basis=descent?'standard':estimateBasis??(personalPower||personalMass?'profile':'standard');
  const completed=!descent&&direction!==-1&&direction!=='reverse'?matchingLapSeconds(completedRoutes,{routeId,courseRevision,recordKey,distanceMeters,profileLength:length,ascentMeters:finite(routeAscentMeters)?routeAscentMeters:ascent,modelSeconds:seconds}):null;
  if(completed!==null){const scale=completed/seconds;for(const station of stations)station.seconds*=scale;seconds=completed;basis='same-course';}
  return {estimatedSeconds:count*seconds,estimateQuality:completed!==null||personalPower||personalMass?'personal':'route-model',estimateBasis:basis,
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

// ETA-only identity. Existing timed/course record identities remain untouched.
// A generic course gets a conservative directed fingerprint of the actual
// rendered graph source. A changed/missing source must not match old rides.
export function worldCircuitEtaIdentity(graph,circuit){
  if(!circuit||circuit.closed!==true||typeof circuit.id!=='string'||!circuit.id||!finite(circuit.distanceMeters)||circuit.distanceMeters<=0||!Array.isArray(circuit.legs)||!circuit.legs.length)return null;
  const result=revision=>({routeId:circuit.id,courseRevision:revision,recordKey:circuit.id+'@'+revision,distanceMeters:circuit.distanceMeters});
  if(typeof circuit.courseRevision==='string'&&circuit.courseRevision&&circuit.recordKey===circuit.id+'@'+circuit.courseRevision)return result(circuit.courseRevision);
  if(!Array.isArray(graph?.segments)||!Array.isArray(graph?.nodes))return null;
  const edges=new Map(graph.segments.map(e=>[e.id,e])),nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  let length=0;const source=[];
  for(const leg of circuit.legs){const e=edges.get(leg.edgeId),from=nodes.get(leg.fromNodeId),to=nodes.get(leg.toNodeId);
    if(!e||!from||!to||!finite(e.lengthMeters)||e.lengthMeters<=0||!Array.isArray(e.mapPoints)||e.mapPoints.length<2||!Array.isArray(e.elevationProfile)||e.elevationProfile.length<2)return null;
    if((leg.reverse?e.to:e.from)!==leg.fromNodeId||(leg.reverse?e.from:e.to)!==leg.toNodeId)return null;
    const node=n=>[n.id,n.worldPosition??[n.x,n.y],n.elevationMeters??null];
    source.push([leg.edgeId,!!leg.reverse,node(from),node(to),e.lengthMeters,e.mapPoints,e.geometryPoints??null,e.elevationProfile,e.sourceElevationProfile??null,e.kind??null,e.surfaceKind??null,e.roadFinish??null,e.roadWidthMeters??null]);length+=e.lengthMeters;
  }
  if(Math.abs(length-circuit.distanceMeters)>.001)return null;
  let json;try{json=JSON.stringify(source,(_k,v)=>{if(typeof v!=='number')return v;const mm=Math.round(v*10000);if(!Number.isSafeInteger(mm))throw Error('Invalid physical ETA source');return mm;});}catch{return null;}
  let a=0x811c9dc5,b=0x9e3779b9;for(let i=0;i<json.length;i++){const c=json.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x85ebca6b);}
  const hex=n=>(n>>>0).toString(16).padStart(8,'0');return result('eta-world-r1-'+hex(a)+hex(b));
}

// A recent owner-native calibration is intentionally bounded, local and
// based on measured moving effort, not an imported ride summary. No raw ride
// records, timestamps or identifying activity IDs are given to the worker.
const CALIBRATION_AGE_MS=90*86400000, MIN_DURATION=1200, MAX_DURATION=21600;
const MEDIAN_LIMIT=12;
const validDuration=(ride,now)=>{
  if(!isVrideRide(ride)||ride.legacy||ride.recoveredCheckpoint||ride.archiveStored||ride.testTrainer||ride.raceMode||ride.timeTrial||ride.raceResult)return false;
  const start=Date.parse(ride.startedAt),end=Date.parse(ride.endedAt),duration=ride.durationSeconds,distance=ride.distanceMeters;
  return finite(start)&&finite(end)&&end>start&&end<=now+120000&&now-end<=CALIBRATION_AGE_MS&&finite(duration)&&duration>=MIN_DURATION&&duration<=MAX_DURATION&&end-start>=duration*950&&finite(distance)&&distance>=5000&&distance/duration>=1.2&&distance/duration<=20;
};
function nativeAveragePower(ride){
  const duration=ride.durationSeconds,covered=ride.rideEnergy?.covered;
  if(finite(ride.workKj)&&ride.workKj>=0&&finite(covered)&&covered>=duration*.8&&covered<=duration*1.1){const power=1000*ride.workKj/covered;return finite(power)&&power<=800?power:null;}
  if(!Array.isArray(ride.samples))return null;
  let energy=0,seconds=0,old=null;
  for(const sample of ride.samples){const at=sample?.elapsed,p=sample?.power;if(!finite(at)||at<0||at>duration+15||!finite(p)||p<0||p>800){old=null;continue;}
    if(old){const dt=at-old.at;if(dt>0&&dt<=15){const span=Math.min(dt,Math.max(0,duration-old.at));energy+=(old.p+p)*.5*span;seconds+=span;}}
    old={at,p};
  }
  return seconds>=duration*.8&&seconds<=duration*1.01?energy/seconds:null;
}
function weightedMedian(entries,key){
  if(!entries.length)return null;const rows=[...entries].sort((a,b)=>a[key]-b[key]),total=rows.reduce((n,r)=>n+r.weight,0);let sum=0;
  for(let i=0;i<rows.length;i++){sum+=rows[i].weight;if(Math.abs(sum-total/2)<1e-10)return (rows[i][key]+(rows[i+1]?.[key]??rows[i][key]))/2;if(sum>total/2)return rows[i][key];}return rows.at(-1)[key];
}
const closeDistance=(a,b)=>finite(a)&&finite(b)&&b>0&&Math.abs(a-b)<=Math.min(200,Math.max(15,b*.02));
const sameCourseDistance=(a,b)=>finite(a)&&finite(b)&&b>0&&Math.abs(a-b)<=Math.max(2,b*.001);
const closeAscent=(a,b)=>finite(a)&&finite(b)&&b>=0&&Math.abs(a-b)<=Math.max(20,b*.10);
function completedLap(ride,weight){
  const c=ride.worldCircuit,goal=ride.lapGoal;
  // Require the actual lap-stop completion flags; manually stopped or old
  // records without explicit intent/finish proof cannot establish a course time.
  if(ride.lapGoalFinished!==true||ride.openCourseFinished!==true||ride.lapGoalEnabled!==true||ride.lapEndMode!=='stop'||!Number.isInteger(goal)||goal<1||goal>99||!c||typeof c.routeId!=='string'||!c.routeId||typeof c.courseRevision!=='string'||!c.courseRevision||c.recordKey!==c.routeId+'@'+c.courseRevision||!finite(c.distanceMeters)||c.distanceMeters<=0||!closeDistance(ride.distanceMeters,goal*c.distanceMeters)||!finite(ride.ascentMeters)||ride.ascentMeters<0)return null;
  return {routeId:c.routeId,courseRevision:c.courseRevision,recordKey:c.recordKey,distanceMeters:c.distanceMeters,ascentMeters:ride.ascentMeters/goal,lapSeconds:ride.durationSeconds/goal,weight};
}
function matchingLapSeconds(completed,{routeId,courseRevision,recordKey,distanceMeters,profileLength,ascentMeters,modelSeconds}){
  if(!Array.isArray(completed)||typeof routeId!=='string'||!courseRevision||recordKey!==routeId+'@'+courseRevision||!sameCourseDistance(profileLength,distanceMeters))return null;
  const plausible=completed.filter(c=>c.routeId===routeId&&c.courseRevision===courseRevision&&c.recordKey===recordKey&&sameCourseDistance(c.distanceMeters,distanceMeters)&&closeAscent(c.ascentMeters,ascentMeters)&&c.lapSeconds>=modelSeconds*.45&&c.lapSeconds<=modelSeconds*2.2);
  return weightedMedian(plausible,'lapSeconds');
}
// Factory FTP is not a measured personal setting. Use the 85% FTP
// or 160W fallback if an authenticated owner's recent telemetry is absent.
export function rideEtaPowerInputs({ftp, weight}={}, defaults={ftp:220,weight:75},{history=[],now=Date.now()}={}) {
  const customFtp=finite(ftp)&&ftp>=50&&ftp<=800&&ftp!==defaults.ftp;
  const customWeight=finite(weight)&&weight>=30&&weight<=250&&weight!==defaults.weight;
  const rows=(Array.isArray(history)?history:[]).filter(r=>validDuration(r,now)).sort((a,b)=>Date.parse(b.endedAt)-Date.parse(a.endedAt));
  const efforts=[],completedRoutes=[],seen=new Set();
  for(const ride of rows){if(seen.has(ride.id))continue;seen.add(ride.id);
    const ageDays=Math.max(0,(now-Date.parse(ride.endedAt))/86400000),sampleWeight=(1-ageDays/180)*clamp(ride.durationSeconds/2400,.75,1.5),power=nativeAveragePower(ride);
    // Reject very low recovery efforts and implausible sensor spikes; do not
    // let a single short workout or one very long ride dominate the median.
    const suitable=finite(power)&&power>=Math.max(40,customFtp?ftp*.65:40)&&power<=Math.min(550,customFtp?ftp*1.12:550);
    if(suitable&&efforts.length<MEDIAN_LIMIT)efforts.push({power,weight:sampleWeight});
    const lap=(suitable||power===null)?completedLap(ride,sampleWeight):null;if(lap&&completedRoutes.length<MEDIAN_LIMIT)completedRoutes.push(lap);
    if(efforts.length>=MEDIAN_LIMIT&&completedRoutes.length>=MEDIAN_LIMIT)break;
  }
  const observed=weightedMedian(efforts,'power');
  return {targetPowerW:observed===null?(customFtp?ftp*ETA_FTP_FRACTION:undefined):Math.round(clamp(observed,customFtp?ftp*.65:40,customFtp?ftp*1.05:550)),riderMassKg:customWeight?weight:undefined,
    estimateBasis:observed!==null?'recent-power':customFtp?'ftp':customWeight?'profile':'standard',...(completedRoutes.length?{completedRoutes}:{})};
}
const labels={en:{'same-course':'Based on your previous completed ride(s) on this exact route','recent-power':'Based on your recent vRide effort','ftp':'Estimated at 85% of your FTP','profile':'Route model with your training settings','standard':'Standard route estimate (160 W, 75 kg)'},nl:{'same-course':'Gebaseerd op je eerdere voltooide rit(ten) op exact deze route','recent-power':'Gebaseerd op je recente vRide-inspanning','ftp':'Geschat op 85% van je FTP','profile':'Routemodel met jouw trainingsinstellingen','standard':'Standaardschatting (160 W, 75 kg)'},de:{'same-course':'Basierend auf deinen abgeschlossenen Fahrten auf genau dieser Strecke','recent-power':'Basierend auf deiner letzten vRide-Leistung','ftp':'Geschätzt bei 85 % deiner FTP','profile':'Streckenmodell mit deinen Trainingseinstellungen','standard':'Standardschätzung (160 W, 75 kg)'}};
export const etaBasisLabel=(basis,language='en')=>(labels[language]??labels.en)[basis]??'';

// Cache only aggregate calibration. Browser adapter supplies its existing
// authenticated local history; changing account or invalidating history must
// not reuse an old owner's calibration or read an unverified namespace.
export function createRideEtaSource({getOwner,getReadyOwner,readHistory,enabled=()=>true,clock=()=>Date.now()}={}){
  let cache=null,generation=0;
  return {invalidate(){cache=null;generation++;},get(settings,defaults){
    const owner=enabled()?getOwner?.():null,ready=!!owner&&owner===getReadyOwner?.(),now=clock(),currentOwner=ready?owner:null;
    const key=JSON.stringify([generation,currentOwner,settings?.ftp,settings?.weight,defaults?.ftp,defaults?.weight,Math.floor(now/86400000)]);
    if(cache?.scopeKey===key)return cache;
    let rows=[];
    if(ready){try{rows=readHistory?.(owner)??[];}catch{rows=[];}}
    const rider=rideEtaPowerInputs(settings,defaults,{history:rows,now});
    // Re-check the scope after reading; never return stale history after a switch.
    if(ready&&(!enabled()||owner!==getOwner?.()||owner!==getReadyOwner?.()))return {scopeKey:null,rider:rideEtaPowerInputs(settings,defaults)};
    cache={scopeKey:key,rider};return cache;
  }};
}
