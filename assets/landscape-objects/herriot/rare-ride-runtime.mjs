import {ObjectIndex} from '../placement-engine.mjs';
import {createScenePlacementProbe} from '../scene-placement-probe.mjs';
import {allowsHerriotEncounters,planHerriotRareEncounters,measureHerriotVehicleContacts} from './rare-encounters.mjs';
import {createHerriotEncounterStream} from './rare-encounter-stream.mjs';

const APPROVED_ROUTES=new Set(['herriot-swaledale','herriot-swaledale-reverse']);
const SOURCE_EDGE='herriot-dales-road',SOURCE_STATION=787;
export const herriotRareRouteAllowed=route=>APPROVED_ROUTES.has(route?.id);
export function herriotRareAnchor(route,edgeInfo){
  if(!herriotRareRouteAllowed(route))return null;
  let start=0,anchor=null;
  for(const leg of route.legs??[]){
    const edge=edgeInfo(leg.edgeId),length=edge?.lengthMeters;
    if(!Number.isFinite(length)||length<=0)return null;
    if(leg.edgeId===SOURCE_EDGE){if(anchor!==null)return null;anchor=start+(leg.reverse?length-SOURCE_STATION:SOURCE_STATION);}
    start+=length;
  }
  return Math.abs(start-route.distanceMeters)<.02?anchor:null;
}

// Integrates only the source-audited pass. Every final placement is rechecked
// against the mounted ride, at the rider's selected lane and real camera.
// No trainer, route, steering or speed mutation is available to this module.
export function createHerriotRareRideRuntime({T,scene,exclude,route,edgeInfo,frameAt,ground,surfaceAt,ownerAt,
  roadDistance,protectedAt,trafficClearAt,riderOffsetAt,viewAt,sightClearAt,visibleAt,getPlacementItems,getKit,getManifest}={}){
  const anchor=herriotRareAnchor(route,edgeInfo);
  if(anchor===null)return null;
  let generation=0,rideId=null,plan=null,stream=null,pending=false,attempted=false,lastState=null,error=null;
  let obstacleAt=null,env=null,lastDisabled=null;
  function reset(){generation++;stream?.dispose();stream=null;plan=null;pending=false;attempted=false;lastState=null;error=null;rideId=null;env=null;obstacleAt=null;}
  async function prepare(input){
    const token=generation;pending=true;attempted=true;
    try{
      const items=getPlacementItems(),kitPromise=getKit();
      if(!items||!kitPromise){attempted=false;return;}
      const [manifest,kit]=await Promise.all([getManifest(),kitPromise]);
      if(token!==generation)return;
      const f=frameAt(anchor);if(!f)throw Error('Missing surveyed road anchor');
      const index=new ObjectIndex();
      for(const p of items){
        if([p.x,p.z,p.width,p.depth,p.yaw??0].every(Number.isFinite)&&p.width>0&&p.depth>0)
          index.reserve({...p,yaw:p.yaw??0});
      }
      obstacleAt=createScenePlacementProbe(T,scene,{exclude,areas:[{x:f.x,z:f.z,radius:160}]});
      env={manifest,index,ground,surfaceAt,ownerAt,roadDistance,protectedAt,trafficClearAt,
        siteAt:()=>null,airClearAt:()=>false,edgeInfo,riderOffsetAt,viewAt,
        sightClearAt:(a,b,c)=>sightClearAt(a,b,c,obstacleAt),obstacleAt};
      plan=planHerriotRareEncounters({route,frameAt,env,session:input.session,
        candidateAllowed:c=>c.kind==='pass'&&c.edge===SOURCE_EDGE&&Math.abs(c.canonical-SOURCE_STATION)<.01,
        onCandidate:c=>{if(!c.ok)error=c.reason;}});
      if(plan.events.length!==1)return;
      stream=createHerriotEncounterStream({T,kit,scene,plan,visibleAt});
    }catch(e){if(token===generation)error=String(e?.message??e);}
    finally{if(token===generation)pending=false;}
  }
  function update(input){
    if(!input?.rideId||input.routeId!==route.id){reset();return null;}
    if(input.rideId!==rideId){reset();rideId=input.rideId;}
    if(!allowsHerriotEncounters(input.session)){
      lastDisabled='mode';stream?.update(input);lastState=null;return null;
    }
    lastDisabled=null;
    const local=input.progress%route.distanceMeters;
    if(!attempted&&!pending&&local>=anchor-220&&local<anchor-15)void prepare(input);
    if(!stream)return null;
    lastState=stream.update({...input,passClear:(event,p)=>{
      if(input.passClear?.(event,p)!==true||trafficClearAt(p.station,event.edge)!==true)return false;
      return !!measureHerriotVehicleContacts(env,{...p,edge:event.edge,width:event.spec.width,depth:event.spec.depth},event.spec);
    }});
    return lastState;
  }
  return {update,reset,dispose:reset,audit:()=>({anchor,pending,attempted,error,disabled:lastDisabled,playback:stream?.status(),
    events:plan?.events.map(e=>({eventId:e.eventId,sourceId:e.sourceId,anchor:e.anchor,pathLength:e.pathLength,
      gradeMax:Math.max(...e.points.map(p=>Math.hypot(p.normal?.x??0,p.normal?.z??0)))}))??[],
    state:lastState&&{eventId:lastState.event.eventId,phase:lastState.phase,pose:lastState.pose,distance:lastState.distance}})};
}
