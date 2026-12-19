// Pure plan/validation for rare, visual-only crossings; no rider control hooks.
export const WILDLIFE_CROSSING={spacing:1800,startMin:92,startMax:165,duration:2.05,maxSpeed:40,clearance:30,halfWidth:8};
function rand(key){
 let n=2166136261;
 for(const c of key)n=Math.imul(n^c.charCodeAt(0),16777619);
 return (n>>>0)/4294967296;
}
export function crossingCandidates(rideId,routeKey,position) {
 if(!rideId||!routeKey||!Number.isFinite(position))return [];
 const s=WILDLIFE_CROSSING,k=Math.floor((position+s.startMin)/s.spacing);
 return Array.from({length:2},(_,i)=>k+i).flatMap(cell=>{
  const key=rideId+'|'+routeKey+'|'+cell;
  const station=cell*s.spacing+250+rand(key+'|distance')*1300;
  return rand(key+'|chance')<.24 && station-position>=s.startMin && station-position<=s.startMax ?
   [{key,station,type:rand(key+'|species')<.34?'bird':'hare',side:rand(key+'|side')<.5?-1:1}] : [];
 });
}
export function wildlifeCrossingPose(plan,phase,probe) {
 const s=WILDLIFE_CROSSING,lat=plan.side*s.halfWidth*(1-2*Math.max(0,Math.min(1,phase)));
 const {road,surfaceY,groundAt}=probe;
 const x=road.x-road.tz*lat,z=road.z+road.tx*lat;
 const ground=groundAt(x,z), pave=surfaceY(plan.station,lat);
 const y=Number.isFinite(pave)?pave:ground;
 return {x,z,y,yaw:Math.atan2(road.tz*plan.side,-road.tx*plan.side)};
}
export function validateWildlifeCrossing(plan,context) {
 const s=WILDLIFE_CROSSING,{position,maxMeters=Infinity,speedMps,paused,movingForward,roadAt,groundAt,isWater,roadClearance,canUse,surfaceY}=context;
 const lead=plan.station-position;
 if(paused||!movingForward||typeof canUse!=='function'||typeof surfaceY!=='function'||!Number.isFinite(speedMps)||speedMps<1||speedMps>s.maxSpeed||
  lead<s.startMin||lead>s.startMax||lead-speedMps*s.duration<s.clearance||plan.station+24>=maxMeters)return null;
 const road=roadAt(plan.station,position),before=roadAt(plan.station-20,position),after=roadAt(plan.station+20,position);
 if([road,before,after].some(p=>!p||!/^(road|paved|coast|connector|hills|gpx-climb|gpx-descent|gpx-route|gpx-connector|wind)$/.test(p.kind)||![p.x,p.z,p.y,p.tx,p.tz].every(Number.isFinite)))return null;
 const dot=(a,b)=>a.tx*b.tx+a.tz*b.tz;
 if(dot(before,road)<.994||dot(road,after)<.994||[before,after].some(p=>Math.abs(p.y-road.y)>1.05)||
   !canUse({station:plan.station,center:road,before,after}))return null;
 const cross={road,surfaceY,groundAt};
 for(let i=0;i<=16;i++){
  const p=wildlifeCrossingPose(plan,i/16,cross);
  if(!Number.isFinite(p.y)||Math.abs(p.y-road.y)>1||isWater(p.x,p.z)||
   ((i===0||i===16)&&roadClearance(p.x,p.z)<5.5)||
   (i>=5&&i<=11&&!Number.isFinite(surfaceY(plan.station,plan.side*s.halfWidth*(1-2*i/16)))))return null;
 }
 return cross;
}


// Air event starts well ahead and can pass behind the rider. The height is
// independent of the ride/camera and always based on current road and ground.
export const WILDLIFE_FLYOVER_SECONDS=4.2;
export function wildlifeFlyoverPose(plan,phase,context) {
 const u=Math.max(0,Math.min(1,phase)),station=plan.station+30-162*u;
 const road=context.roadAt(station,context.position);
 if(!road||![road.x,road.z,road.y,road.tx,road.tz].every(Number.isFinite))return null;
 const lateral=plan.side*(12-18*u),x=road.x-road.tz*lateral,z=road.z+road.tx*lateral;
 const ground=context.groundAt(x,z);
 if(!Number.isFinite(ground))return null;
 return {x,z,y:Math.max(road.y,ground)+4.8+1.6*Math.sin(Math.PI*u),yaw:Math.atan2(-road.tx+plan.side*road.tz*.11,-road.tz-plan.side*road.tx*.11)};
}

const APPROVED_WORLD_EDGES=new Set(['pienza-route','coast-west','coast-east','stelvio-ai-climb','stelvio-ridge-continuation','greenfell-climb','greenfell-descent']);
export function canUseWorldWildlifeCrossing({center,before,after,segmentLength,pacerNear=false,liveRider=false,joinNear=false}){
 if(pacerNear||liveRider||joinNear||!Number.isFinite(segmentLength)||!APPROVED_WORLD_EDGES.has(center?.id))return false;
 return [before,center,after].every(p=>p?.id===center.id&&p.kind!=='deck'&&Number.isFinite(p.ratio)&&Math.min(p.ratio,1-p.ratio)*segmentLength>=65);
}
