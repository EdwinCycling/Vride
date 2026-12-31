// CPU-only candidate comparison. No runtime mounting or production flags.
import {createHerriotRareSource} from './herriot-rare-source.mjs';
import {planHerriotRareEncounters} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
const routeId='herriot-swaledale-reverse',perchId='["herriot-dales-road","dales-verge-stone"]:perch:0.25';
for(const detail of [35,85]){
 const s=await createHerriotRareSource({detail,sceneQuality:1,routeId});
 try{
  for(const leadMeters of [55,45,40,35]){
   const index=new ObjectIndex();for(const item of s.env.index.items)index.reserve(item);
   const result=planHerriotRareEncounters({...s,env:{...s.env,index},session,birdSurvey:{leadMeters,sameSideOnly:true},
     candidateAllowed:c=>c.kind==='bird'&&c.perch?.id===perchId});
   const e=result.events[0];if(!e){console.log(JSON.stringify({detail,leadMeters,approved:false}));continue;}
   const p=e.points[0],end=e.points.at(-1),startView=s.env.viewAt(e.trigger),visible=[];
   for(const speed of [3,5,24/3.6,9]){
    const progress=e.trigger+e.duration*speed,v=s.env.viewAt(progress),f=s.frameAt(progress);
    const dx=end.x-v.x,dz=end.z-v.z,angle=Math.acos(Math.max(-1,Math.min(1,(dx*f.tx+dz*f.tz)/Math.hypot(dx,dz))))*180/Math.PI;
    visible.push({speed,progress,headingDeg:+angle.toFixed(2),distanceM:+Math.hypot(dx,dz).toFixed(2)});
   }
   console.log(JSON.stringify({detail,leadMeters,approved:true,pathLength:e.pathLength,perchY:p.y,
     initialDistanceM:Math.hypot(p.x-startView.x,p.z-startView.z),minRoadClearanceM:Math.min(...e.points.map(p=>s.env.roadDistance(p.x,p.z))),
     visible,qualification:'source-only, actual-camera native acceptance required'}));
  }
 }finally{s.dispose();}
}
