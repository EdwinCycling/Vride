// Inactive QA contract. Explicitly imported by the local source/native harness,
// never by normal ride dispatch. Does not own the trainer or the route.
import {residentGait,residentFoot} from './resident-gait.mjs';
const A={x:-15254.928040386998,z:-13112.669808870254},B={x:-15258.455476907802,z:-13111.816684208217};
export const MARKET_WALK=Object.freeze({edge:'herriot-dales-road',station:271,asset:'yorkshire.1940.visitor',variant:1,a:Object.freeze(A),b:Object.freeze(B),width:1.3,length:Math.hypot(B.x-A.x,B.z-A.z),pace:1.25,ramp:.3,buffer:2,accel:2});
const {length:L,pace:V,ramp:R}=MARKET_WALK,tx=(B.x-A.x)/L,tz=(B.z-A.z)/L,total=L/V+R;
export const marketWalkSeconds=total;
const records=new Map([['herriot-swaledale','herriot-swaledale@herriot-dales-r2-a9f3703f246290f3'],['herriot-swaledale-reverse','herriot-swaledale-reverse@herriot-dales-r2-e397105b1e9c47df']]);
export function marketWalkAnchor(route,edgeInfo){
 if(typeof edgeInfo!=='function'||!records.has(route?.id)||records.get(route.id)!==route.recordKey||Math.abs(route.distanceMeters-22470.675681683344)>.02)return null;
 let start=0,anchor=null;for(const leg of route.legs??[]){const e=edgeInfo(leg.edgeId),n=e?.lengthMeters;if(!(n>0)||typeof leg.reverse!=='boolean')return null;if(leg.edgeId===MARKET_WALK.edge){if(anchor!==null)return null;anchor=start+(leg.reverse?n-MARKET_WALK.station:MARKET_WALK.station);}start+=n;}
 return Math.abs(start-route.distanceMeters)<.02?anchor:null;
}
export function allowsMarketWalkStart({qa=false,session,distance,speed,stagedHidden=false,clear=false,alreadySeen=false,occupied=true,lap,graphicsDetail}={}){
 const T=total+MARKET_WALK.buffer;return qa===true&&session?.mode==='single'&&session.activity==='free-ride'&&session.peloton===false&&session.live===false&&session.pacers===false&&session.paused===false&&session.race===false&&lap===1&&graphicsDetail>=35&&graphicsDetail<=100&&stagedHidden===true&&clear===true&&alreadySeen===false&&occupied===false&&Number.isFinite(distance)&&distance>=0&&distance<=60&&Number.isFinite(speed)&&speed>=2&&distance>=speed*T+.5*MARKET_WALK.accel*T*T;
}
// Integrate a linear starting and stopping ramp. Phase is distance driven and
// must be retained by the caller over pause or graphics switches.
export function marketWalkPose(t){
 if(!Number.isFinite(t)||t<0||t>total)return null;
 const rem=total-t,speed=t<R?V*t/R:rem<R?V*rem/R:V;
 const distance=t<R?.5*V*t*t/R:rem<R?L-.5*V*rem*rem/R:V*(t-R/2);
 return {x:A.x+tx*distance,z:A.z+tz*distance,yaw:Math.atan2(tx,tz),distance,speed,mode:t<R?'start':rem<R?'settle':'walk'};
}
// Use actual surface provider, with independent native owner/protected and
// reservation checks. For horizontal sole geometry use the highest sampled
// ground point to avoid penetration; reject a pronounced toe/heel lip.
export function marketWalkFeet(pose,phase,surfaceAt){
 if(!pose||!Number.isFinite(phase)||typeof surfaceAt!=='function')return null;
 const root=surfaceAt(pose.x,pose.z);if(!root||!Number.isFinite(root.y))return null;
 const tx=Math.sin(pose.yaw),tz=Math.cos(pose.yaw),gait=residentGait(pose.speed,false),footY={},feet=[];
 for(const [i,key] of ['L','R'].entries()){
  const f=residentFoot(gait,phase,i),hip=i===0?.11:-.11,footZ=f.z;let high=-Infinity,low=Infinity;
  for(const u of [-.063,0,.063])for(const v of [-.0725,.045,.1625]){
   const x=pose.x+tz*(hip+u)+tx*(footZ+v),z=pose.z-tx*(hip+u)+tz*(footZ+v),s=surfaceAt(x,z);
   if(!s||!Number.isFinite(s.y))return null;high=Math.max(high,s.y);low=Math.min(low,s.y);
  }
  if(high-low>.025||Math.abs(high-root.y)>.08)return null;
  footY[key]=high-root.y;feet.push({key,stance:f.stance,soleLow:low,soleHigh:high,soleRelief:high-low,targetY:high+f.y+.068});
 }
 return {rootY:root.y,footY,feet};
}



