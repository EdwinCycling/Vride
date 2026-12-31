// Bounded lifecycle for the single measured Upper Dale retreat.
// Normal entry is restricted by collie-pilot-policy; local QA uses the same path.
import {T} from './workshop.mjs';
import {allowsCollieNormalStart} from './collie-pilot-policy.mjs';
import {collieGait,collieFoot} from './collie-gait.mjs';
import {allowsCollieSession,colliePilotAnchor,applyCollieRetreatFrame,collieRetreatPose,measureCollieFeet,sampleColliePath,COLLIE_PILOT} from './collie-retreat.mjs';
const LEAD=35,NEAR=100;
export function createCollieRetreatRuntime({scene,route,edgeInfo,getKit,getPlan,ground,inspectVisibility,pathClear,normalPilot=false}={}){
 const anchor=colliePilotAnchor(route,edgeInfo);if(anchor===null||[getKit,getPlan,ground,inspectVisibility,pathClear].some(x=>typeof x!=='function'))return null;
 let rideId=null,generation=0,attempted=false,pending=false,model=null,kit=null,plan=null,initial=null,nearReady=false,phase='idle',spent=false,error=null,motionTime=0,motion=null,retiring=false,hiddenWitness=null,lastProgress=0;
 function release(){if(model){scene.remove(model);model.userData.release?.();model=null;} }
 function reset(){generation++;release();rideId=null;attempted=false;pending=false;kit=null;plan=null;initial=null;nearReady=false;phase='idle';spent=false;error=null;motionTime=0;motion=null;retiring=false;hiddenWitness=null,lastProgress=0;}
 const visible=pose=>inspectVisibility(pose??motion?.pose??initial)?.visible!==false;
 function restAtLast(){if(!model||!kit||!plan)return;const distance=motion?.distance??0,pose=sampleColliePath(plan,distance);if(!pose)return;const footY=measureCollieFeet(model,ground,0,motion?.phase??0,pose);if(!footY)return;const g=ground(pose.x,pose.z);if(!Number.isFinite(g)||Math.abs(g-pose.y)>.015)return;
   if(kit.follow(model,()=>pose,0,distance)){const phase=motion?.phase??0;model.userData.update(0,distance,'settle',{speed:0,phase,footY});model.updateMatrixWorld(true);motion={mode:'settle',speed:0,distance,done:false,pose,phase,footY};}}
 function retire(){retiring=true;spent=true;if(model&&!visible()){release();phase='retired';}}
 async function stage(input){
  const token=generation;attempted=true;pending=true;
  try{
   const p=getPlan(input),k=await getKit();if(token!==generation)return;
   if(!p?.ok||!k||p.anchor!==anchor||p.sourceId!==COLLIE_PILOT.sourceId)throw Error(p?.reason??'Source unavailable');
   const a=sampleColliePath(p,0),w=inspectVisibility(a);hiddenWitness=w;
   if(input.progress>50||w?.visible!==false||w.reason!=='outside actual camera frustum')throw Error('No actual hidden start');
   const actor=await k.make('collie',{articulated:true,lod:'near',seed:42});
   if(token!==generation){actor.userData.release?.();return;}
   // Recheck after asynchronous creation: never display the model in an
   // already visible frame, even if the earlier framing witness was valid.
   const now=inspectVisibility(a);if(lastProgress>50||now?.visible!==false||now.reason!=='outside actual camera frustum'){actor.userData.release?.();throw Error('Hidden stage changed');}
   if(!k.follow(actor,()=>a,0,0)){actor.userData.release?.();throw Error('Idle support unavailable');}
   const footY=measureCollieFeet(actor,ground,0,0);if(!footY){actor.userData.release?.();throw Error('Idle ground IK unavailable');}
   actor.userData.update(0,0,'settle',{speed:0,phase:0,footY});
   model=actor;kit=k;plan=p;initial=a;model.userData.objectId=COLLIE_PILOT.sourceId;model.visible=true;scene.add(model);
  }catch(e){if(token===generation)error=String(e?.message??e);}
  finally{if(token===generation)pending=false;}
 }
 function valid(input){return allowsCollieSession(input?.session)&&Number.isFinite(input?.graphicsDetail)&&input.graphicsDetail>=85&&input.graphicsDetail<=100;}
 function update(input){
  if(!input?.rideId||input.routeId!==route.id||!Number.isFinite(input.progress)){reset();return;}
  if(input.rideId!==rideId){reset();rideId=input.rideId;}lastProgress=input.progress;
  if(input.hidden){generation++;pending=false;attempted=true;retire();release();return;}
  const eligible=valid(input);
  if(!eligible&&!input.holdPause){generation++;pending=false;attempted=true;retire();}
  if(input.holdPause){if(!model&&pending){generation++;attempted=true;pending=false;}if(input.session?.mode!=='single'||input.session?.live!==false||input.session?.peloton!==false||input.session?.activity!=='free-ride'){retiring=true;spent=true;}return;}
  if(!eligible&&phase!=='moving'){retire();return;}
  if(!attempted&&eligible&&input.progress>=0&&input.progress<=50&&(!normalPilot||allowsCollieNormalStart({route,graphicsDetail:input.graphicsDetail,progress:input.progress,session:input.session}))){void stage(input);return;}
  if(!model)return;
  if(phase==='idle'&&!spent){
   if(input.progress>=anchor-NEAR&&input.progress<anchor-LEAD-1&&!nearReady){
    const p=getPlan(input,model);const exact=p?.ok&&p.sourceId===plan.sourceId&&p.anchor===plan.anchor&&p.poses.length===plan.poses.length&&p.poses.every((a,i)=>Math.hypot(a.x-plan.poses[i].x,a.z-plan.poses[i].z)<.005&&Math.abs(a.y-plan.poses[i].y)<.015);
    if(exact&&pathClear(initial)===true){plan=p;nearReady=true;}else{error='Near actual scene rejected';retire();return;}
   }
   if(input.progress>=anchor-LEAD){
    if(!nearReady||input.progress>anchor-LEAD+2||!eligible||retiring){error='Measured approach not ready';retire();return;}
    phase='moving';spent=true;motionTime=0;
   }
  }
  if(phase==='moving'){
   const dt=Number(input.deltaSeconds);if(!Number.isFinite(dt)||dt<0||dt>.15){error='Unsafe time step';retiring=true;phase='settled';restAtLast();retire();return;}
   motionTime+=dt;
   // Initial and every proposed pose must remain inside the reserved path.
   // No change to rider speed, steering, trainer or collision.
   const proposed=sampleColliePath(plan,collieRetreatPose(motionTime).distance);if(!proposed||pathClear(proposed)!==true){error='Live owner guard changed';phase='settled';restAtLast();retire();return;}
   const next=applyCollieRetreatFrame({actor:model,kit,plan,ground,seconds:motionTime,state:motion??{}});
   if(!next){error='Live ground IK guard changed';phase='settled';restAtLast();retire();return;}
   motion=next;
   if(next.done){phase='settled';retiring=true;retire();}
  }
  if(retiring&&phase!=='moving')retire();
 }
 function pawGround(){if(!model||!motion)return null;model.updateMatrixWorld(true);const axis=new T.Vector3(0,1,0).transformDirection(model.matrixWorld),g=collieGait(motion.speed);
   return ['FL','FR','HL','HR'].map((key,i)=>{const a=model.getObjectByName('ColliePaw_'+key),p=a.getWorldPosition(new T.Vector3()).addScaledVector(axis,-.025),y=ground(p.x,p.z);return {key,stance:collieFoot(g,motion.phase,i).stance||motion.speed===0,clearance:p.y-y};});}
 return {update,dispose:reset,idleCheckpoint:target=>!!model&&phase==='idle'&&!spent&&!retiring&&Number.isFinite(target)&&target>=0&&target<anchor-LEAD-1,audit:()=>({sourceId:COLLIE_PILOT.sourceId,anchor,normalPilot,phase,pending,attempted,nearReady,spent,retiring,error,hiddenWitness,mounted:!!model,modelUuid:model?.uuid??null,visible:model?visible():false,motion,pawGround:pawGround()})};
}
