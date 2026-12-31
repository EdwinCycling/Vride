// A single source-audited off-road retreat; no runtime attachment here.
// A native scene must supply its actual ground, owner and obstacle probes.
import {collieGait,collieFoot,COLLIE_TOE} from './collie-gait.mjs';
import {T} from './workshop.mjs';
export const COLLIE_PILOT=Object.freeze({
 routeId:'herriot-high-dales-reverse',recordKey:'herriot-high-dales-reverse@herriot-dales-r2-485ae6673f934f6b',length:28837.287371616414,
 edge:'herriot-upper-dale',station:1020,side:1,sourceId:'["herriot-upper-dale","solo-collie-retreat-1020"]',
 start:Object.freeze({x:-14627.568205281796,z:-15543.598000221371}),end:Object.freeze({x:-14634.764435477384,z:-15540.103108095409})
});
const half=1.25,step=.18,margin=.1,length=8,keys=['FL','FR','HL','HR'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),magnitude=Math.hypot;
export const allowsCollieSession=s=>s?.mode==='single'&&s.peloton===false&&s.live===false&&s.activity==='free-ride'&&s.paused===false;
export function colliePilotAnchor(route,edgeInfo){
 if(route?.id!==COLLIE_PILOT.routeId||route.recordKey!==COLLIE_PILOT.recordKey||Math.abs(route.distanceMeters-COLLIE_PILOT.length)>.02)return null;
 let start=0,anchor=null;for(const leg of route.legs??[]){const e=edgeInfo(leg.edgeId),l=e?.lengthMeters;if(!Number.isFinite(l)||l<=0)return null;
  if(leg.edgeId===COLLIE_PILOT.edge){if(anchor!==null||leg.reverse!==false||l<COLLIE_PILOT.station+70)return null;anchor=start+COLLIE_PILOT.station;}start+=l;}
 return Math.abs(start-route.distanceMeters)<.02?anchor:null;
}
const bad=reason=>({ok:false,reason});
export function planCollieRetreat({route,edgeInfo,frameAt,session,ground,roadDistance,ownerAt,protectedAt,obstacleAt,conflict,viewAt,sightClear}={}){
 if(!allowsCollieSession(session))return bad('mode');
 const anchor=colliePilotAnchor(route,edgeInfo);if(anchor===null)return bad('route source');
 if([frameAt,ground,roadDistance,ownerAt,protectedAt,obstacleAt,conflict,viewAt,sightClear].some(f=>typeof f!=='function'))return bad('missing scene probe');
 const f=frameAt(anchor),{start,end}=COLLIE_PILOT,dx=end.x-start.x,dz=end.z-start.z,len=magnitude(dx,dz),tx=dx/len,tz=dz/len,yaw=Math.atan2(tx,tz);
 if(!f||f.segmentId!==COLLIE_PILOT.edge||Math.abs(len-length)>.01||Math.abs(magnitude(start.x-f.x,start.z-f.z)-(f.roadWidthMeters??f.width??5.6)/2-4.7)>.18)return bad('source position mismatch');
 // The source face-away vector must point out of the surveyed right verge.
 if(!Number.isFinite(f.tx)||!Number.isFinite(f.tz)||tx*(-f.tz)+tz*f.tx<.98)return bad('source orientation mismatch');
 let prev=null,maxGrade=0,maxCrossfall=0,minRoadBody=Infinity;const poses=[];
 const n=Math.ceil(len/step),N=Math.ceil(2*half/.5);
 const owner='terrain:herriot';
 function validGround(x,z){const y=ground(x,z),rd=roadDistance(x,z);if(!Number.isFinite(y)||!Number.isFinite(rd)||rd<3.44||ownerAt(x,z)!==owner||protectedAt(x,z)!==false||obstacleAt(x,z,y+.08,y+.95,y)!==false)return null;minRoadBody=Math.min(minRoadBody,rd);return y;}
 for(let i=0;i<=n;i++){
  const distance=len*i/n,x=start.x+tx*distance,z=start.z+tz*distance,y=validGround(x,z);if(y===null)return bad('centre support');
  if(conflict({x,z,width:2*half,depth:2*half,yaw},margin)!==false)return bad('owner reservation');
  if(prev){const height=Math.abs(y-prev.y),grade=height/(distance-prev.distance);maxGrade=Math.max(maxGrade,grade);if(height>.1||grade>.25)return bad('adjacent grade');}
  for(let u=0;u<=N;u++)for(let v=0;v<=N;v++){
   const a=(u/N-.5)*2*half,b=(v/N-.5)*2*half,yy=validGround(x+tz*a+tx*b,z-tx*a+tz*b);if(yy===null)return bad('full body support');
   const d=magnitude(a,b);if(d&&Math.abs(yy-y)/d>.25)return bad('body slope');if(Math.abs(b)<=.26&&Math.abs(a)>.1){maxCrossfall=Math.max(maxCrossfall,Math.abs(yy-y)/Math.max(d,.001));if(maxCrossfall>.22)return bad('body crossfall');}
  }
  const h=.24,front=validGround(x+tx*h,z+tz*h),back=validGround(x-tx*h,z-tz*h),right=validGround(x+tz*h,z-tx*h),left=validGround(x-tz*h,z+tx*h);
  if([front,back,right,left].some(v=>v===null))return bad('tangent support');
  const pitch=-Math.atan((front-back)/(2*h)),roll=Math.atan((right-left)/(2*h));
  const pose={x,y,z,yaw,pitch,roll,distance,reserved:true};poses.push(pose);prev=pose;
 }
 for(const lead of [70,35]){const eye=viewAt(anchor-lead);const probe={...poses[0],y:poses[0].y+.55};if(!eye||sightClear(eye,probe)!==true)return bad('rider sight');}
 return {ok:true,sourceId:COLLIE_PILOT.sourceId,anchor,length:len,poses,maxGrade,maxCrossfall,minRoadBody};
}
export function sampleColliePath(plan,distance){if(!plan?.ok||!Number.isFinite(distance))return null;const t=clamp(distance,0,plan.length)/plan.length*(plan.poses.length-1),i=Math.min(plan.poses.length-2,Math.floor(t)),a=plan.poses[i],b=plan.poses[i+1],u=t-i;const pose={reserved:true};for(const k of ['x','y','z','yaw','pitch','roll','distance'])pose[k]=a[k]+(b[k]-a[k])*u;return pose;}
// Real ground IK: express each contact target in the model tangent plane.
// The ground callback measures the ACTUAL terrain below the moving toe.
// No arbitrary offset, no root animation/suspension or jumping.
export function measureCollieFeet(actor,ground,speed,phase,pose=null){
 if(!actor||typeof ground!=='function'||![speed,phase].every(Number.isFinite))return null;
 actor.updateMatrixWorld(true);let matrix=actor.matrixWorld;if(pose){matrix=new T.Matrix4().compose(new T.Vector3(pose.x,pose.y,pose.z),new T.Quaternion().setFromEuler(new T.Euler(pose.pitch,pose.yaw,pose.roll,'YXZ')),actor.scale);if(actor.parent)matrix.premultiply(actor.parent.matrixWorld);}
 const gait=collieGait(speed),axis=new T.Vector3(0,1,0).transformDirection(matrix),result={};
 if(axis.y<.92)return null;
 for(let i=0;i<keys.length;i++){
  const key=keys[i],hip=actor.getObjectByName('Leg_'+key);if(!hip)return null;
  const f=collieFoot(gait,phase,i);let offset=0,error=Infinity;
  for(let j=0;j<5;j++){
   const p=new T.Vector3(hip.position.x,offset,hip.position.z+f.z).applyMatrix4(matrix);const y=ground(p.x,p.z);if(!Number.isFinite(y))return null;
   error=y-p.y;if(Math.abs(error)<.001)break;offset+=error/axis.y;
  }
  if(Math.abs(error)>.002||Math.abs(offset)>.05)return null;result[key]=offset;
 }
 return result;
}
// Smooth 0.5s stationary startle, then acceleration/cruise/settle. Integrate
// path distance, not time-only footsteps. Refuge stays at the exact endpoint.
const accelerate=.8,decelerate=1.1,cruise=1.8,hold=.5;
const speedRamp=t=>t*t*(3-2*t),integral=t=>t*t*t-.5*t*t*t*t;
const moving=(length-cruise*(accelerate+decelerate)/2)/cruise,total=hold+accelerate+moving+decelerate;
export function collieRetreatPose(seconds){
 const t=Math.max(0,seconds-hold);if(seconds<hold)return {mode:'startle',speed:0,distance:0,done:false};
 if(t<accelerate){const u=t/accelerate;return {mode:'trot',speed:cruise*speedRamp(u),distance:cruise*accelerate*integral(u),done:false};}
 const a=cruise*accelerate/2;if(t<accelerate+moving)return {mode:'trot',speed:cruise,distance:a+cruise*(t-accelerate),done:false};
 if(seconds<total){const u=clamp((t-accelerate-moving)/decelerate,0,1);return {mode:'settle',speed:cruise*(1-speedRamp(u)),distance:a+cruise*moving+cruise*decelerate*(u-integral(u)),done:false};}
 return {mode:'rest',speed:0,distance:length,done:true};
}
// The holder owns visibility, measured source reservations and lifetime. This
// only applies one normal movement frame. Existing passive collies unaffected.
export function applyCollieRetreatFrame({actor,kit,plan,ground,seconds,state={},lookSide=1}={}){
 if(!actor||!kit||!plan?.ok||typeof ground!=='function'||!Number.isFinite(seconds)||seconds<0)return null;
 const motion=collieRetreatPose(seconds),pose=sampleColliePath(plan,motion.distance),g=collieGait(motion.speed);
 if(!pose)return null;const actualY=ground(pose.x,pose.z);if(!Number.isFinite(actualY)||Math.abs(actualY-pose.y)>.015)return null;
 if(Number.isFinite(state.distance)&&motion.distance+1e-8<state.distance)return null;
 const phase=(state.phase??0)+Math.max(0,motion.distance-(state.distance??0))/g.stride;
 const footY=measureCollieFeet(actor,ground,motion.speed,phase,pose);if(!footY)return null;
 if(!kit.follow(actor,()=>pose,seconds,motion.distance))return null;
 // 'settle' at speed zero retains measured ground offsets without resetting.
 actor.userData.update(motion.mode==='startle'?seconds:seconds-hold,motion.distance,motion.done?'settle':motion.mode,{speed:motion.speed,phase,lookSide,footY});
 actor.updateMatrixWorld(true);return {...motion,pose,phase,footY};
}
