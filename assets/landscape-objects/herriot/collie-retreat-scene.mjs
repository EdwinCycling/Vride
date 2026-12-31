// Actual-scene adapter. No authored path relocation or fabricated terrain.
import {ObjectIndex} from '../placement-engine.mjs';
import {createScenePlacementProbe} from '../scene-placement-probe.mjs';
import {COLLIE_PILOT,planCollieRetreat,colliePilotAnchor} from './collie-retreat.mjs';
import {createCollieRetreatRuntime} from './collie-retreat-runtime.mjs';
export function createCollieSceneQA({T,scene,exclude,route,edgeInfo,frameAt,ground,roadDistance,ownerAt,protectedAt,viewAt,sightGround,inspectVisibility,getPlacement,getKit,normalPilot=false}={}){
 const anchor=colliePilotAnchor(route,edgeInfo);if(anchor===null)return null;
 let snapshot=null;
 function getPlan(input,actor=null){
  const placement=getPlacement(),f=frameAt(anchor);
  if(!placement?.items?.length||!f)return {ok:false,reason:'Actual placement/road frame unavailable'};
  const index=new ObjectIndex();
  const reserve=(p)=>index.reserve({...p,yaw:p.yaw??0});
  for(const p of placement.items){
   if(p.kind==='herriot-wall'&&Array.isArray(p.points)){
    for(let i=1;i<p.points.length;i++){const a=p.points[i-1],b=p.points[i],dx=b[0]-a[0],dz=b[2]-a[2];reserve({kind:p.kind,objectId:p.objectId,x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,yaw:Math.atan2(-dz,dx),width:Math.hypot(dx,dz)+.02,depth:.72});}continue;
   }
   if([p.x,p.z,p.width,p.depth,p.yaw??0].every(Number.isFinite)&&p.width>0&&p.depth>0)reserve(p);
   else if(!Number.isFinite(p.x)||!Number.isFinite(p.z)||Math.hypot(p.x-f.x,p.z-f.z)<80)return {ok:false,reason:'Unresolved nearby physical owner bounds'};
  }
  for(const p of placement.privateRoads??[]){for(let i=1;i<p.rows.length;i++){
   const q=[...p.rows[i-1],...p.rows[i]],loX=Math.min(...q.map(a=>a.x)),hiX=Math.max(...q.map(a=>a.x)),loZ=Math.min(...q.map(a=>a.z)),hiZ=Math.max(...q.map(a=>a.z));
   reserve({kind:'herriot-private-road',ownerId:p.ownerId,x:(loX+hiX)/2,z:(loZ+hiZ)/2,width:hiX-loX+.1,depth:hiZ-loZ+.1,yaw:0});
  }}
  const probe=createScenePlacementProbe(T,scene,{areas:[{x:f.x,z:f.z,radius:160}],exclude:[...exclude,actor],herriotSupport:true});
  const obstacleAt=(x,z,lo,hi,y)=>probe(x,z,lo,hi,{groundContact:true,groundY:y});
  const conflict=(box,m)=>!!index.conflict(box,m);
  function sightClear(a,b){const n=Math.max(2,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.5));for(let i=1;i<n;i++){
   const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t,g=sightGround(x,z);
   if(!Number.isFinite(g)||g>y-.1||obstacleAt(x,z,y-.08,y+.08,g))return false;
  }return true;}
  const plan=planCollieRetreat({route,edgeInfo,frameAt,session:input.session,ground,roadDistance,ownerAt,protectedAt,obstacleAt,conflict,viewAt,sightClear});
  if(plan.ok)snapshot={conflict,obstacleAt};return plan;
 }
 function pathClear(pose){
  if(!snapshot||snapshot.conflict({...pose,width:2.5,depth:2.5},.1))return false;
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
  for(const u of [-1.25,0,1.25])for(const v of [-1.25,0,1.25]){
   const x=pose.x+c*u+s*v,z=pose.z-s*u+c*v,y=ground(x,z);
   if(!Number.isFinite(y)||roadDistance(x,z)<3.44||ownerAt(x,z)!=='terrain:herriot'||protectedAt(x,z)!==false||snapshot.obstacleAt(x,z,y+.08,y+.95,y)!==false)return false;
  }
  return true;
 }
 return createCollieRetreatRuntime({scene,route,edgeInfo,getKit,getPlan,ground,inspectVisibility,pathClear,normalPilot});
}
