import {SIMULATED_HUEZ_SOURCE as source} from './simulated-huez-source.mjs?v=1';
import {mountHuezChurch} from './beta-route-packages/france/scene/huez-church.mjs';
import {loadSpectators,fansReady,makeSpectator} from './spectator-studio.mjs?v=1';
import {mountDutchBendCrowd} from './beta-route-packages/france/scene/huez-dutch-crowd.mjs?v=2';

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const authoredScale=i=>{let x=Math.imul(i+1,0x9e3779b1);x^=x>>>16;x=Math.imul(x,0x85ebca6b);x^=x>>>13;return .92+(x>>>0)/4294967296*.19;};
function inside([x,z],ring){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function edgeAxis(ring){let best=0,u=[1,0];for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],x=b[0]-a[0],z=b[1]-a[1],d=Math.hypot(x,z);if(d>best){best=d;u=[x/d,z/d];}}return u;}

// Match the existing IGN footprint exactly in the virtual XY system. The
// foundation must instead follow the *visible simulated terrain*. Heights,
// tower shape and spectators are illustrative and do not certify real roads.
export function planSimulatedHuezScenery({origin,nearest,ground,clearance}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const [oe,on]=origin,toLocal=([e,n])=>[e-oe,on-n];
 const ring=source.church.sourceFootprintXYZ[0][0].slice(0,-1).map(toLocal);
 const center=ring.reduce((a,p)=>[a[0]+p[0]/ring.length,a[1]+p[1]/ring.length],[0,0]);
 const near=nearest(...center,50);if(!near||near.d<7||!Number.isFinite(near.segmentProgressMeters))return null;
 const anchorM=near.segmentProgressMeters;
 const grounds=ring.map(p=>ground(...p)),tower=toLocal(source.church.tower.sourceXYZ),u=edgeAxis(ring),v=[-u[1],u[0]],half=1.35;
 const corners=[-1,1].flatMap(i=>[-1,1].map(j=>[tower[0]+half*(i*u[0]+j*v[0]),tower[1]+half*(i*u[1]+j*v[1])]));
 const validChurch=grounds.every(Number.isFinite)&&Math.max(...grounds)-Math.min(...grounds)<=5.5&&
  [center,...ring,...corners].every(p=>clearance(...p,1.2)&&(nearest(...p,8)?.d??Infinity)>=7)&&corners.every(p=>inside(p,ring));
 let church=null;
 if(validChurch){
  const maxGround=Math.max(...grounds),sourceRoofHeight=source.church.sourceRoofMinM-Math.max(...source.church.fineGroundAtSourceFootprintM);
  const roofMin=maxGround+sourceRoofHeight,eave=roofMin-2.1;
  const spireTop=ground(...tower)+source.church.tower.sourceXYZ[2]-source.church.tower.bareEarthAtSourceXYM,towerTop=spireTop-3.6;
  if([roofMin,eave,spireTop,towerTop].every(Number.isFinite)&&eave-maxGround>=2.5&&towerTop>roofMin){church={ring,grounds,center,tower,u,v,half,roofMin,eave,towerTop,spireTop,anchorM,visualOnly:true,collision:false,authoredTower:true,sourceId:source.church.stableId};}
 }
 const actors=[];let rejected=0;
 for(const [seed,a] of source.authoredCrowd.entries()){
  const [x,z]=toLocal(a.xy),q=nearest(x,z,50);
  if(!a.authoredEventSpectator||!q||q.d<6||!clearance(x,z,.85)){rejected++;continue;}
  // makeRoadIndex reuses its result; copy values before any future query.
  const {d:offset,segmentProgressMeters:stationM,x:roadX,z:roadZ,y:roadY}=q,y=ground(x,z);
  if(!Number.isFinite(y)||!Number.isFinite(roadY)||Math.abs(y-roadY)>6||church&&inside([x,z],ring)){rejected++;continue;}
  const samples=[[-.4,0],[.4,0],[0,-.4],[0,.4]].map(([dx,dz])=>ground(x+dx,z+dz));
  if(!samples.every(Number.isFinite)||samples.some(h=>Math.abs(h-y)>.24)||actors.some(p=>Math.hypot(p.x-x,p.z-z)<.83)){rejected++;continue;}
  const yaw=Math.atan2(roadX-x,roadZ-z),c=Math.cos(yaw),s=Math.sin(yaw),scale=authoredScale(seed);
  // Keep the entire footprint grounded; renderer independently grounds each
  // foot and may reject a detailed model at a steep source anchor.
  const footGround=[-1,1].map(i=>ground(x+c*i*.115*scale+s*.045*scale,z-s*i*.115*scale+c*.045*scale));
  if(!footGround.every(Number.isFinite)||footGround.some(h=>Math.abs(h-y)>.12)){rejected++;continue;}
  actors.push({x,y,z,yaw,seed,stationM,offset,side:0,footGround,authoredEventSpectator:true});
 }
 const flagCount=Math.min(21,Math.floor(actors.length/7));
 const flags=Array.from({length:flagCount},(_,i)=>actors[Math.min(actors.length-1,Math.floor((i+.5)*actors.length/flagCount))]);
 const exclusionRadius=Math.max(church?15:0,...actors.map(p=>distance([p.x,p.z],center)+4.5));
 const excludes=(x,z)=>{const d=distance([x,z],center);return d<exclusionRadius&&((!!church&&d<15)||actors.some(p=>Math.hypot(p.x-x,p.z-z)<4.5));};
 return {center,anchorM,church,actors,flags,excludes,terrainAt:ground,visualOnly:true,collision:false,authoredCrowd:true,
  stats:{sourceAnchors:source.authoredCrowd.length,accepted:actors.length,rejected,flags:flags.length,churchMounted:!!church,
   sourceFootprint:!!church,churchGroundRangeM:Math.max(...grounds)-Math.min(...grounds),minCrowdCenterlineDistanceM:actors.length?Math.min(...actors.map(p=>p.offset)):null,
   sourceKind:'mapped-footprint-and-authored-crowd-on-simulated-terrain',visualOnly:true,sourcePhysicalRoadSupport:false}};
}

export function mountSimulatedHuezScenery(THREE,scene,plan,document){
 if(!plan)return null;
 const church=plan.church?mountHuezChurch(THREE,scene,plan.church,document):null;
 const crowd=plan.actors.length?mountDutchBendCrowd(THREE,scene,plan):null;
 const fans={mountFan:seed=>makeSpectator(THREE,'bend7:'+seed,true)};
 let manager=null,requestManager=null,lastUpdate=-Infinity,lastMode=null;
 function update(camera,time,station,detail){
  const {x,z,dx,dz}=camera,d=Math.hypot(x-plan.center[0],z-plan.center[1]);
  if(church)church.group.visible=d<1800;
  if(!crowd)return;
  crowd.group.visible=d<650;
  if(!crowd.group.visible)return;
  if(detail>=85)loadSpectators();
  if(detail>=65&&(detail<85||!fansReady())&&d<100&&!manager&&!requestManager){
   requestManager=import('./ride-roadside-models.js?v=7').then(m=>{
    manager=m.createDetailedRoadsideModels(THREE,()=>{lastUpdate=-Infinity;});lastUpdate=-Infinity;
   }).catch(()=>{});
  }
  const mode=detail>=65&&d<100?(detail>=85&&fansReady()?fans:manager):null;
  if(mode!==lastMode||time-lastUpdate>.25){crowd.updateNearby(station,mode,{x,z,dx,dz});lastUpdate=time;lastMode=mode;}
  crowd.animate(time,station);
 }
 return {church,crowd,update,stats:()=>({...plan.stats,...(crowd?{crowd:{...crowd.stats}}:{})}),dispose(){crowd?.dispose();church?.dispose();}};
}
