import {ObjectIndex} from '../placement-engine.mjs';
import {createScenePlacementProbe} from '../scene-placement-probe.mjs';
import {allowsHerriotEncounters,planHerriotRareEncounters} from './rare-encounters.mjs';
import {createHerriotEncounterStream} from './rare-encounter-stream.mjs';
import {createHerriotWallPerches} from './wall-perches.mjs';
import {isHerriotReversePilotRoute} from './rare-pilot-policy.mjs';

const APPROVED_ROUTES=new Set(['herriot-swaledale','herriot-swaledale-reverse']);
const SOURCE_EDGE='herriot-dales-road',SOURCE_STATION=732;
const WALL_ID=JSON.stringify([SOURCE_EDGE,'dales-verge-stone']),PERCH_ID=WALL_ID+':perch:0.25';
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
  roadDistance,protectedAt,trafficClearAt,riderOffsetAt,viewAt,sightClearAt,visibleAt,getPlacementItems,getKit,getManifest,getWall,getWallSource,warmWall,releaseWarmWall,
  surveyOnly=false,stageAtStart=false,nearVariant=false,inspectVisibility,visibilityAudit,normalPilot=false}={}){
  const anchor=herriotRareAnchor(route,edgeInfo);
  if(anchor===null)return null;
  if(normalPilot&&(!isHerriotReversePilotRoute(route)||stageAtStart!==true||nearVariant!==true))return null;
  // Only the independently native-surveyed reverse starting perspective
  // may stage early, and only through the explicit local QA entry point.
  const reverseStart=stageAtStart===true&&route.id==='herriot-swaledale-reverse';
  const closerLead=reverseStart&&nearVariant===true?35:55;
  let generation=0,rideId=null,plan=null,stream=null,pending=false,attempted=false,lastState=null,error=null;
  let obstacleAt=null,env=null,lastDisabled=null,wall=null,perch=null,warmRequested=false,stageWitness=null,nearRevalidated=false,stageDetail=null,stageGraphicDetail=null,retiring=false;
  function releaseWarm(){if(warmRequested){releaseWarmWall?.(WALL_ID);warmRequested=false;}}
  function reset(){generation++;stream?.dispose();releaseWarm();stream=null;plan=null;pending=false;attempted=false;lastState=null;error=null;rideId=null;env=null;obstacleAt=null;wall=null;perch=null;stageWitness=null;nearRevalidated=false;stageDetail=null;stageGraphicDetail=null;retiring=false;}
  async function prepare(input){
    const token=generation;pending=true;attempted=true;
    try{
      const items=getPlacementItems(),kitPromise=getKit();wall=getWall?.(WALL_ID);
      const chosenDetail=nearVariant?input.graphicsDetail:35;
      if(nearVariant&&(!Number.isFinite(chosenDetail)||chosenDetail<55))throw Error('Detailed bird variant requires high graphics detail');
      if(normalPilot&&chosenDetail<85)throw Error('Normal pilot requires D85+');
      stageGraphicDetail=chosenDetail;
      stageDetail=chosenDetail>=55?'near':'far';
      if(!wall&&!warmRequested)warmRequested=warmWall?.(WALL_ID,chosenDetail)===true;
      if(!items||!kitPromise||!wall){attempted=false;return;}
      const [manifest,kit]=await Promise.all([getManifest(),kitPromise]);
      if(token!==generation)return;
      if(wall.detailed!==(stageDetail==='near'))throw Error('Prewarmed wall LOD does not match staged variant');
      const f=frameAt(anchor);if(!f)throw Error('Missing surveyed road anchor');
      const sourceSite=getWallSource?.(manifest);
      const perches=createHerriotWallPerches(T,[{...wall,sourceSite}]);
      perch=perches.sites(SOURCE_EDGE).find(p=>p.id===PERCH_ID);
      if(!perch)throw Error('Measured mounted stone perch unavailable');
      const index=new ObjectIndex();
      for(const p of items){
        if(p.kind==='herriot-wall'&&Array.isArray(p.points)){
          for(let i=1;i<p.points.length;i++){const a=p.points[i-1],b=p.points[i],dx=b[0]-a[0],dz=b[2]-a[2];
            index.reserve({kind:'herriot-wall',x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,yaw:Math.atan2(-dz,dx),width:Math.hypot(dx,dz)+.02,depth:.72});}continue;
        }
        if([p.x,p.z,p.width,p.depth,p.yaw??0].every(Number.isFinite)&&p.width>0&&p.depth>0)
          index.reserve({...p,yaw:p.yaw??0});
      }
      obstacleAt=createScenePlacementProbe(T,scene,{exclude,areas:[{x:f.x,z:f.z,radius:160}]});
      const ray=new T.Raycaster(),origin=new T.Vector3(),down=new T.Vector3(0,-1,0);
      function airClearAt(x,y,z,r,ignore){
        for(const [u,v] of [[0,0],[r,0],[-r,0],[0,r],[0,-r],[r*.7,r*.7],[-r*.7,r*.7],[r*.7,-r*.7],[-r*.7,-r*.7]]){
          const xx=x+u,zz=z+v;
          if(obstacleAt(xx,zz,y-.1,y+1.2))return false;
          ray.set(origin.set(xx,y+5,zz),down);ray.near=0;ray.far=10;
          const hits=ray.intersectObject(wall.object,true);
          if(ignore===WALL_ID){if(hits[0]&&hits[0].point.y>y+.09)return false;}
          else if(hits.some(h=>h.point.y>=y-.1&&h.point.y<=y+1.2))return false;
        }return true;
      }
      env={manifest,index,ground,surfaceAt,ownerAt,roadDistance,protectedAt,trafficClearAt,
        siteAt:()=>null,airClearAt,edgeInfo,riderOffsetAt,viewAt,perchSites:edge=>edge===SOURCE_EDGE?[perch]:[],
        perchAt:perches.at,supportOwns:perches.owns,wallSource:sourceSite,
        sightClearAt:(a,b,c)=>sightClearAt(a,b,c,obstacleAt),obstacleAt};
      plan=planHerriotRareEncounters({route,frameAt,env,session:input.session,birdSurvey:nearVariant?{leadMeters:closerLead,sameSideOnly:true}:null,
        candidateAllowed:c=>c.kind==='bird'&&c.edge===SOURCE_EDGE&&c.perch?.id===PERCH_ID&&Math.abs(c.canonical-SOURCE_STATION)<.01,
        onCandidate:c=>{if(!c.ok)error=c.reason;}});
      if(plan.events.length!==1){releaseWarm();return;}
      // The diagnostic deliberately does not instantiate any bird model or
      // playback. Its only mounted object is the already-owned hidden wall.
      if(surveyOnly)return;
      if(reverseStart){
        const event=plan.events[0],witness=inspectVisibility?.(event.points[0],{event});
        stageWitness=witness??null;
        if(input.progress>50||wall.object.visible!==false||witness?.visible!==false||witness.reason!=='outside actual camera frustum'){
          error='Actual reverse start is not a hidden framing witness';releaseWarm();return;
        }
      }
      stream=createHerriotEncounterStream({T,kit,scene,plan,visibleAt,visibilityAudit,stageEarly:reverseStart,
        perchVisible:()=>getWall?.(WALL_ID)?.object?.visible===true});
    }catch(e){if(token===generation){error=String(e?.message??e);releaseWarm();}}
    finally{if(token===generation)pending=false;}
  }
  function update(input){
    if(!input?.rideId||input.routeId!==route.id){reset();return null;}
    if(input.rideId!==rideId){reset();rideId=input.rideId;}
    const mounted=getWall?.(WALL_ID),guardedInput={...input,passClear:()=>false,
      pathClear:(event,p)=>(!p.perchSupport||mounted?.object===wall?.object)&&env?.airClearAt(p.x,p.y,p.z,.6,p.perchSupport??null)===true,
      viewClear:(_event,p)=>!p.perchSupport||mounted?.object===wall?.object};
    const invalidMode=!allowsHerriotEncounters(input.session),changedDetail=normalPilot&&stageGraphicDetail!==null&&input.graphicsDetail!==stageGraphicDetail;
    if(normalPilot&&(retiring||invalidMode||changedDetail)){
      if(pending){generation++;pending=false;attempted=true;}
      if(!stream){attempted=true;releaseWarm();return null;}
      // Real pause freezes an already-visible pose without a pop. An
      // invisible early actor can retire immediately; no new activation.
      if(input.hidden){stream.dispose();stream=null;retiring=true;releaseWarm();lastState=null;return null;}
      if(input.holdPause&&stream.currentVisible(guardedInput)){
        if(changedDetail||input.session?.mode!=='single'||input.session?.live||input.session?.peloton||input.session?.activity!=='free-ride')retiring=true;
        lastDisabled='paused pose held';return lastState;
      }
      retiring=true;lastDisabled='retiring existing actor';
      lastState=stream.retire(guardedInput);
      if(!stream.isMounted())releaseWarm();return lastState;
    }
    if(invalidMode){
      lastDisabled='mode';if(pending){generation++;pending=false;attempted=true;}
      stream?.update(input);releaseWarm();lastState=null;return null;
    }
    lastDisabled=null;
    const local=input.progress%route.distanceMeters;
    if(!attempted&&!pending&&(surveyOnly||reverseStart&&input.progress<=50||!reverseStart&&local>=anchor-300)&&local<anchor-closerLead-1)void prepare(input);
    if(!stream)return null;
    if(nearVariant&&(input.graphicsDetail>=55?'near':'far')!==stageDetail){
      error='Graphics detail changed during staged encounter';stream.dispose();stream=null;releaseWarm();lastState=null;return null;
    }
    // At the real approach, audit the rendered scene again: objects that
    // streamed in during the long loop cannot be inferred from start view.
    // Keep the original plan, source ID and exact wall mesh; never replan or
    // reset spent playback during the idle checkpoint.
    if(reverseStart&&!nearRevalidated&&local>=anchor-100&&local<anchor-closerLead-1&&mounted?.object?.visible===true){
      let perchVerified=false;
      try{
        if(mounted.object!==wall.object)throw Error('Existing wall changed before takeoff');
        const f=frameAt(anchor),freshPerches=createHerriotWallPerches(T,[{...mounted,sourceSite:env.wallSource}]);
        const fresh=freshPerches.sites(SOURCE_EDGE).find(p=>p.id===PERCH_ID);
        if(!fresh||Math.abs(fresh.perchY-perch.perchY)>.015)throw Error('Actual stone top changed before takeoff');
        perchVerified=true;
        obstacleAt=createScenePlacementProbe(T,scene,{exclude,areas:[{x:f.x,z:f.z,radius:160}]});
        for(const p of plan.events[0].points){
          const s=surfaceAt(p.x,p.z,p.station,SOURCE_EDGE),g=ground(p.x,p.z),rd=roadDistance(p.x,p.z);
          if(!s||s.ownerId!==p.ownerId||!Number.isFinite(g)||!Number.isFinite(rd)||p.y<g-.02||
             rd<2&&p.y<s.y+5.5&&!p.perchSupport||!env.airClearAt(p.x,p.y,p.z,.6,p.perchSupport??null))throw Error('Actual near-scene flight corridor changed');
        }
        nearRevalidated=true;
      }catch(e){error=String(e?.message??e);
        if(normalPilot&&perchVerified){retiring=true;lastState=stream.retire(guardedInput);if(!stream.isMounted())releaseWarm();return lastState;}
        stream.dispose();stream=null;releaseWarm();lastState=null;return null;}
    }
    if(reverseStart&&!nearRevalidated&&local>=anchor-closerLead-1){
      error='Actual near-scene validation did not complete before takeoff';
      if(normalPilot){retiring=true;lastState=stream.retire(guardedInput);if(!stream.isMounted())releaseWarm();return lastState;}
      stream.dispose();stream=null;releaseWarm();lastState=null;return null;
    }
    lastState=stream.update(guardedInput);
    if(stream.hasSpent())releaseWarm();
    return lastState;
  }
  return {update,reset,dispose:reset,idleCheckpoint:target=>stream?.idleCheckpoint(target)===true,
    inspect:()=>{
      if(!surveyOnly||lastDisabled||plan?.events.length!==1||!perch)return null;
      const event=plan.events[0],p=event.points[0];
      return {eventId:event.eventId,perch:{x:p.x,y:p.y,z:p.z},wallVisible:getWall?.(WALL_ID)?.object?.visible??null,
        witness:inspectVisibility?.(p,{event})??null};
    },
    audit:()=>({anchor,pending,attempted,error,disabled:lastDisabled,warmRequested,normalPilot,retiring,wallVisible:wall?.object?.visible??null,
    wallUuid:wall?.object?.uuid??null,stageWitness,nearRevalidated,stageDetail,closerLead,playback:stream?.status(),
    perch:perch&&{id:perch.id,x:perch.x,z:perch.z,y:perch.perchY},events:plan?.events.map(e=>({eventId:e.eventId,sourceId:e.sourceId,anchor:e.anchor,pathLength:e.pathLength,
      gradeMax:Math.max(...e.points.map(p=>Math.hypot(p.normal?.x??0,p.normal?.z??0)))}))??[],
    state:lastState&&{eventId:lastState.event.eventId,phase:lastState.phase,pose:lastState.pose,distance:lastState.distance}})};
}
