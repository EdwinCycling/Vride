// Historical overtake lifecycle policy, source audit only. No ride mounting.
// A rider can always change target lane freely. No intervention on the rider.
export const VEHICLE_ABORT_POLICY=Object.freeze({carLane:1.4,roadWidth:5.6,paddedWidth:2.439,paddedLength:4.327,vehicleHalfWidth:.740,playerHalfWidth:.45,playerHalfLength:1.10,bodyGap:1.5,edgeMargin:.10,mergeGap:8,deceleration:2.2,acceleration:1,driverLaneReturnSeconds:6,riderSmoothing:3});
const p=VEHICLE_ABORT_POLICY;
export const allowsOvertakeStart=({session,actualLane,targetLane,riderSpeed}={})=>session?.mode==='single'&&session.peloton===false&&session.live===false&&session.activity==='free-ride'&&session.paused===false&&Number.isFinite(actualLane)&&Number.isFinite(targetLane)&&Math.abs(actualLane+1.75)<.02&&Math.abs(targetLane+1.75)<.02&&Number.isFinite(riderSpeed)&&riderSpeed>=4&&riderSpeed<=8;
export function riderLaneStep(current,target,dt){if(![current,target,dt].every(Number.isFinite)||dt<0||dt>.05)return NaN;return current+(target-current)*Math.min(1,dt*p.riderSmoothing);}
// Only a *bounded speed forecast* may approve an anticipatory rear abort.
// It is not approval for unrestricted user braking/lane change at overlap.
// No rightward car shift into the road shoulder is considered legal.
export function anticipateRearAbort({rearCentreGap,carSpeed,riderMinimumSpeed,targetLane}={}){
 if(![rearCentreGap,carSpeed,riderMinimumSpeed,targetLane].every(Number.isFinite)||rearCentreGap<=0||carSpeed<0||riderMinimumSpeed<0)return {approved:false,reason:'unknown input'};
 if(riderMinimumSpeed<4)return {approved:false,reason:'rider speed floor unverified'};
 if(Math.abs(targetLane+1.75)<.02)return {approved:false,reason:'no changed target'};
 const relative=Math.max(0,carSpeed-riderMinimumSpeed),closing=relative*relative/(2*p.deceleration),minGap=rearCentreGap-closing-p.paddedLength/2-p.playerHalfLength;
 if(minGap<p.mergeGap)return {approved:false,reason:'no conservative longitudinal merge reserve',minGap,closing};
 return {approved:true,reason:'conditional rear abort',minGap,closing,carTargetSpeed:Math.max(3,riderMinimumSpeed-3),returnSeconds:p.driverLaneReturnSeconds};
}
export function optimisticRightLaneLimit(roadWidth=p.roadWidth){return Number.isFinite(roadWidth)?roadWidth/2-p.paddedWidth/2-p.edgeMargin:NaN;}
export function minimumRoadWidthForParallelClearance(riderTarget,requiredGap=0){return 2*(riderTarget+p.vehicleHalfWidth+p.playerHalfWidth+requiredGap+p.paddedWidth/2+p.edgeMargin);}
// This models a more favourable-than-physical emergency: instantly jump
// the car to the legal maximum right margin and accelerate away. If even
// that cannot protect the unrestricted rider target change, production HOLD.
export function sideBySideBound({riderTarget,carRelativeSpeed=4,dt=.05}={}){
 if(![riderTarget,carRelativeSpeed,dt].every(Number.isFinite)||dt<=0||dt>.05)return null;
 const limit=optimisticRightLaneLimit();let lane=-1.75,marginLost=null,intersection=null;
 for(let t=0;t<=1+1e-8;t+=dt){if(t>0)lane=riderLaneStep(lane,riderTarget,dt);const lateralGap=limit-lane-p.vehicleHalfWidth-p.playerHalfWidth,travel=carRelativeSpeed*t+.5*p.acceleration*t*t;
  if(travel<p.paddedLength/2+p.playerHalfLength&&lateralGap<p.bodyGap&&marginLost===null)marginLost={seconds:t,lane,lateralGap,travel};
  if(travel<1.683+p.playerHalfLength&&lateralGap<0&&intersection===null)intersection={seconds:t,lane,lateralGap,travel};
 }
 return {marginLost,intersection,maxCarLane:limit,qualification:'optimistic bound, not an actual trajectory or safe intervention'};
}
