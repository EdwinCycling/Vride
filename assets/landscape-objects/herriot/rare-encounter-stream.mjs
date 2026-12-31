import {allowsHerriotEncounters,sampleHerriotEncounter} from './rare-encounters.mjs';

const PASS_MAX_SPEED=10.5,MAX_RIDER_SPEED=16;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerpAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

/** One playback per ride. Progress is cumulative across laps. deltaSeconds is
 * monotonic frame time; reset and session changes cancel synchronously. */
export function createHerriotEncounterPlayback(plan,{visibleAt,stageEarly=false}={}){
  let rideId=null,active=null,lastProgress=null,settled=null,lastSuppression=null,lastAllowed=false,lastExit=null;
  const completed=new Set();
  const spent=new Set();
  function cancel(){if(active)spent.add(active.event.eventId);active=null;settled=null;}
  function reset(){cancel();spent.clear();completed.clear();lastProgress=null;rideId=null;lastSuppression=null;lastAllowed=false;lastExit=null;}
  function suppress(id){spent.add(id);if(active?.event.eventId===id)cancel();if(settled?.event.eventId===id)settled=null;}
  // Isolated QA checkpoint: only an already mounted idle bird may advance
  // within the same lap, still before its trigger. No reset or spent bypass.
  function idleCheckpoint(eventId,target){
    const e=plan?.events.find(e=>e.eventId===eventId&&e.kind==='bird');
    if(!e||!lastAllowed||active||settled||spent.has(eventId)||!Number.isFinite(lastProgress)||!Number.isFinite(target)||target<lastProgress||
       Math.floor(target/plan.length)!==Math.floor(lastProgress/plan.length)||target%plan.length>=e.trigger-1)return false;
    lastProgress=target;return true;
  }
  function tick({session,rideId:ride,routeId,progress,speedMps,riderOffset,riderPose,deltaSeconds,
    reset:resetNow=false,passClear,pathClear,viewClear,retireOnly=false}={}){
    if(resetNow){reset();return null;}
    if(routeId!==plan?.routeId||typeof ride!=='string'||!ride||!Number.isFinite(progress)||progress<0||
       !Number.isFinite(speedMps)||speedMps<0||!Number.isFinite(deltaSeconds)||deltaSeconds<0||
       !Number.isFinite(plan?.length)||plan.length<=0){cancel();return null;}
    if(ride!==rideId){reset();rideId=ride;}
    lastAllowed=allowsHerriotEncounters(session);
    if(!lastAllowed&&!(retireOnly&&active)){cancel();lastProgress=progress;return null;}
    // A discontinuous seek cannot start a crossing or resume a moving actor.
    if(lastProgress!==null&&(progress<lastProgress-.1||progress-lastProgress>MAX_RIDER_SPEED*(deltaSeconds+.15)||deltaSeconds>.5)){
      cancel();for(const e of plan.events)spent.add(e.eventId);lastProgress=progress;return null;
    }
    lastProgress=progress;
    const lap=Math.floor(progress/plan.length),local=progress-lap*plan.length;
    const state=(e,d,t,phase,mode,elapsed=0)=>({event:e,pose:sampleHerriotEncounter(e,d),
      distance:d,elapsed,phase,mode});
    if(active){
      const {event:e}=active;
      if(lap!==active.lap){cancel();return null;}
      active.elapsed+=deltaSeconds;
      const t=active.elapsed;
      let d,mode;
      if(e.kind==='pass'){
        d=Math.min(e.pathLength,t*active.vehicleSpeed);
        const p=sampleHerriotEncounter(e,d),gap=p.station-local;
        if(!Number.isFinite(riderOffset)||passClear?.(e,p)!==true||speedMps>PASS_MAX_SPEED||
           (Math.abs(gap)<Math.max(12,speedMps*1.5)&&
             (!Number.isFinite(p.lateral)||p.lateral-riderOffset-e.spec.bodyWidth/2-.6<1.5))){
          cancel();return null;
        }
        mode='drive';
      }else{
        const delay=e.kind==='dog'?.45:0;
        d=Math.min(e.pathLength,Math.max(0,t-delay)*e.speed);
        if(e.kind==='crossing'&&d<e.pathLength&&
           (speedMps>MAX_RIDER_SPEED||e.anchor-local<MAX_RIDER_SPEED*(Math.max(0,e.duration-t)+1))){
          cancel();return null;
        }
        mode=e.kind==='bird'?(t<.7?'takeoff':e.duration-t<.9?'glide':'flight'):
          e.kind==='dog'&&t<delay?'rest':'walk';
      }
      if(d<e.pathLength){
        const value=state(e,d,t,'active',mode,t);
        if(e.kind!=='pass'&&(pathClear?.(e,value.pose)!==true||
           (e.kind==='bird'&&viewClear?.(e,value.pose)!==true))){cancel();return null;}
        if(e.kind==='dog'&&t<.45&&riderPose&&[riderPose.x,riderPose.z].every(Number.isFinite)){
          const face=Math.atan2(riderPose.x-value.pose.x,riderPose.z-value.pose.z);
          value.pose.yaw=lerpAngle(value.pose.yaw,face,Math.min(1,t/.2));
        }
        return value;
      }
      // Do not accept an exit at runtime unless the real camera lost it.
      // This remains HOLD if the rider's changing speed exposes the end.
      if((e.kind==='pass'||e.kind==='bird')&&visibleAt?.(sampleHerriotEncounter(e,e.pathLength),{progress:local,riderPose,event:e})!==false){
        lastSuppression='visible-runtime-exit';cancel();return null;
      }
      if(e.kind==='bird'||e.kind==='pass')lastExit={eventId:e.eventId,progress:local,pose:sampleHerriotEncounter(e,e.pathLength),visible:false};
      completed.add(e.eventId);spent.add(e.eventId);active=null;
      // Cars keep moving until they are beyond the view distance. Never park
      // one in the lane. Ground actors may remain at a measured endpoint;
      // birds intentionally fly out of the surveyed path and are then removed.
      if(e.kind!=='pass'&&e.kind!=='bird')settled={event:e,lap,elapsed:t};
    }
    if(settled){
      const e=settled.event,p=sampleHerriotEncounter(e,e.pathLength);
      if(settled.lap===lap&&Math.abs(local-p.station)<=130)
        return state(e,e.pathLength,settled.elapsed,'settled',e.kind==='bird'?'perch':'rest',settled.elapsed);
      settled=null;
    }
    // A changed normal-pilot mode may let an already visible, committed
    // off-road flight retire naturally. It may never start another event.
    if(retireOnly)return null;
    for(const e of plan.events){
      if(spent.has(e.eventId))continue;
      if(local>e.trigger+6){spent.add(e.eventId);continue;}
      if(local>=e.trigger){
        const first=sampleHerriotEncounter(e,0);
        if(!first){spent.add(e.eventId);continue;}
        const vehicleSpeed=clamp(speedMps+3,6,13.5);
        if(e.kind==='pass'){
          const invalid=!Number.isFinite(riderOffset)||speedMps<1||speedMps>PASS_MAX_SPEED||passClear?.(e,first)!==true||typeof visibleAt!=='function';
          const entranceVisible=!invalid&&visibleAt(first,{progress:local,riderPose})!==false;
          const exitVisible=!invalid&&visibleAt(sampleHerriotEncounter(e,e.pathLength),{
            progress:local+e.pathLength/vehicleSpeed*speedMps,predict:true,riderPose})!==false;
          if(invalid||entranceVisible||exitVisible){lastSuppression=invalid?'pass-guard':entranceVisible?'visible-entrance':'visible-exit';spent.add(e.eventId);continue;}
        }
        if(e.kind==='crossing'&&(speedMps>MAX_RIDER_SPEED||
           e.anchor-local<MAX_RIDER_SPEED*(e.duration+1))){spent.add(e.eventId);continue;}
        if(e.kind==='bird'&&(speedMps<3||speedMps>MAX_RIDER_SPEED||typeof visibleAt!=='function'||
           visibleAt(sampleHerriotEncounter(e,e.pathLength),{progress:local+e.duration*speedMps,predict:true,riderPose,event:e})!==false)){
          lastSuppression='visible-bird-exit';spent.add(e.eventId);continue;
        }
        if(e.kind!=='pass'&&(pathClear?.(e,first)!==true||
           (e.kind==='bird'&&viewClear?.(e,first)!==true))){spent.add(e.eventId);continue;}
        active={event:e,lap,elapsed:0,vehicleSpeed};
        return state(e,0,0,'active',e.kind==='bird'?'takeoff':e.kind==='pass'?'drive':'rest',0);
      }
      // Load a stationary actor before its encounter, using the same identity.
      if(e.kind!=='pass'&&(e.trigger-local<=(e.kind==='bird'?300:110)||stageEarly&&e.kind==='bird'&&lap===0)&&e.trigger-local>0&&
        (e.kind!=='bird'||viewClear?.(e,sampleHerriotEncounter(e,0))===true))
        return state(e,0,0,'idle',e.kind==='bird'?'perch':'rest',0);
    }
    return null;
  }
  return {tick,reset,suppress,idleCheckpoint,status:()=>({lastSuppression,lastExit,spent:[...spent],completed:[...completed]})};
}

/** Minimal adapter. The caller owns the kit, scene and render loop. A generation
 * token prevents an async model from appearing after pause, reset or mode change. */
export function createHerriotEncounterStream({T,kit,scene,plan,visibleAt,visibilityAudit=visibleAt,perchVisible=()=>true,stageEarly=false}={}){
  if(!T?.Vector3||!kit?.make||!scene?.add||!scene?.remove)throw TypeError('Scene and shared Herriot kit required');
  const playback=createHerriotEncounterPlayback(plan,{visibleAt,stageEarly});
  const up=new T.Vector3(0,1,0),normal=new T.Vector3(),tilt=new T.Quaternion(),yaw=new T.Quaternion();
  let generation=0,current=null,model=null,latest=null,pending=null,hiddenIdleApplied=false;
  function detach(){generation++;if(model)scene.remove(model);model=null;current=null;pending=null;latest=null;hiddenIdleApplied=false;}
  function apply(s){
    if(!model||!s?.pose)return;
    const hiddenIdle=s.event.kind==='bird'&&s.phase==='idle'&&perchVisible()!==true;
    if(hiddenIdle&&hiddenIdleApplied){model.visible=false;return;}
    hiddenIdleApplied=hiddenIdle;
    const p=s.pose;model.position.set(p.x,p.y+.015,p.z);
    yaw.setFromAxisAngle(up,p.yaw);
    if(p.normal){normal.set(p.normal.x,p.normal.y,p.normal.z).normalize();tilt.setFromUnitVectors(up,normal);model.quaternion.copy(tilt).multiply(yaw);}
    else model.quaternion.copy(yaw);
    model.visible=!hiddenIdle;
    model.userData.update?.(s.elapsed,s.event.kind==='bird'?0:s.distance,s.mode);
  }
  function update(input){
    if(!allowsHerriotEncounters(input?.session)&&current&&!input?.retireOnly)playback.suppress(current);
    const state=playback.tick(input);
    if(!state){detach();return null;}
    latest=state;
    if(current!==state.event.eventId){
      // Do not introduce a bird in the visible frame or halfway through its
      // takeoff. While idle it may wait until the actual perch is out of view.
      if(state.event.kind==='bird'&&(state.phase!=='idle'||visibleAt?.(state.pose,{event:state.event,progress:input.progress,riderPose:input.riderPose})!==false)){
        if(state.phase!=='idle')playback.suppress(state.event.eventId);
        return null;
      }
      detach();current=state.event.eventId;latest=state;
      const token=generation,e=state.event;
      pending=Promise.resolve().then(()=>kit.make(e.spec.id,{seed:e.seed,variant:e.seed%4,lod:'near',
        articulated:e.kind==='bird'})).then(root=>{
        if(token!==generation||current!==e.eventId)return;
        if(e.kind==='pass'&&latest?.elapsed>.3){playback.suppress(e.eventId);detach();return;}
        if(e.kind==='bird'&&(latest?.phase!=='idle'||visibleAt?.(latest.pose,{event:e,progress:input.progress,riderPose:input.riderPose})!==false)){
          playback.suppress(e.eventId);detach();return;
        }
        model=root;model.userData.objectId=e.eventId;model.userData.sourceId=e.sourceId;
        model.userData.animationSeed=e.seed;model.userData.placementDynamic=true;scene.add(model);apply(latest);
      }).catch(()=>{if(token===generation){playback.suppress(e.eventId);detach();}});
    }
    apply(state);return state;
  }
  function currentVisible(input){return !!model&&model.visible!==false&&!!latest?.pose&&
    visibleAt?.(latest.pose,{event:latest.event,progress:input?.progress,riderPose:input?.riderPose})===true;}
  function retire(input){
    if(!currentVisible(input)){if(current)playback.suppress(current);detach();return null;}
    if(latest?.phase==='active'&&latest.event.kind==='bird')return update({...input,retireOnly:true});
    // A still-visible perched bird becomes passive: suppress the trigger,
    // retain its exact pose and only remove the existing model out of view.
    if(current)playback.suppress(current);
    return latest;
  }
  return {update,reset(){playback.reset();detach();},dispose(){playback.reset();detach();},
    currentVisible,retire,isMounted:()=>!!model,
    idleCheckpoint:target=>!!model&&latest?.phase==='idle'&&latest.event.kind==='bird'&&playback.idleCheckpoint(latest.event.eventId,target),
    hasSpent:()=>playback.status().spent.length>0,
    ready:()=>pending??Promise.resolve(),status:()=>({...playback.status(),mounted:!!model,modelUuid:model?.uuid??null,
      // Frame-polling audit uses only actual render visibility/frustum. It
      // is NOT the full optical guard: entry and exit still use visibleAt.
      visible:!!model&&model.visible!==false&&!!latest?.pose&&visibilityAudit?.(latest.pose,{event:latest.event})===true})};
}
