// Local, testTrainer-only bridge; the ordinary ride never imports this module.
import {ObjectIndex, overlaps} from '../placement-engine.mjs';
import {createScenePlacementProbe} from '../scene-placement-probe.mjs';
import {residentGait} from './resident-gait.mjs';
import {MARKET_WALK,marketWalkSeconds,marketWalkPose,marketWalkFeet,marketWalkAnchor,allowsMarketWalkStart} from './rare-pedestrian-pilot.mjs';
const allowed=new Set(['darrowby-market-side-lane-mouth','darrowby-market-side-lane-mid','darrowby-market-side-yard'].map(id=>JSON.stringify([MARKET_WALK.edge,id])));
const samePaving=p=>allowed.has(p.objectId)&&['yorkshire.1940.drive','yorkshire.1940.setts'].includes(p.assetId)&&p.height<=.151;
// A frustum can contain an actor that is physically hidden behind existing
// terrain or opaque mounted buildings. Require the complete enclosure rather
// than a centre hit. No planned/not-yet-mounted object can hide a spawn.
export function inspectMarketPedestrianVisibility({T,scene,camera,ground,pose,exclude=[]}){
 camera.updateMatrixWorld();const sphere=new T.Sphere(new T.Vector3(pose.x,pose.y+.9,pose.z),1.3),frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),view=camera.position;
 const base={range:view.distanceTo(sphere.center),camera:view.toArray()};
 if(!frustum.intersectsSphere(sphere))return {...base,visible:false,reason:'outside actual camera frustum'};
 const targets=[new T.Vector3(pose.x,pose.y+.9,pose.z)];for(const u of [-.65,.65])for(const v of [-.65,.65])for(const h of [0,1.9])targets.push(new T.Vector3(pose.x+u,pose.y+h,pose.z+v));
 const steps=Math.ceil(Math.hypot(pose.x-view.x,pose.z-view.z));for(let i=2;i<steps-2;i++){const f=i/steps;if(targets.every(q=>{const x=view.x+(q.x-view.x)*f,z=view.z+(q.z-view.z)*f,y=view.y+(q.y-view.y)*f,g=ground(x,z);return Number.isFinite(g)&&g>y+.25;}))return {...base,visible:false,reason:'full rendered terrain occlusion'};}
 const extent=new T.Box3().setFromPoints([view,sphere.center]).expandByScalar(1.3),tmp=new T.Box3(),opaque=[];const skip=new Set(exclude);
 scene.updateMatrixWorld(true);scene.traverseVisible(o=>{if(!o.isMesh||o.isInstancedMesh||!o.geometry?.attributes?.position)return;for(let a=o;a;a=a.parent)if(skip.has(a)||a.name==='Local QA Herriot Market pedestrian'||a.userData.placementGround)return;const mats=Array.isArray(o.material)?o.material:[o.material];if(mats.some(m=>!m||m.transparent||m.opacity<.995||m.alphaTest>0||m.depthWrite===false))return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);if(Math.max(tmp.max.x-tmp.min.x,tmp.max.z-tmp.min.z)>160||!tmp.intersectsBox(extent))return;opaque.push(o);});
 const ray=new T.Raycaster(),direction=new T.Vector3();if(targets.every(q=>{direction.subVectors(q,view);const len=direction.length();if(len<2)return false;ray.set(view,direction.normalize());ray.near=.1;ray.far=len-1;return ray.intersectObjects(opaque,false).length>0;}))return {...base,visible:false,reason:'full rendered opaque-object occlusion'};
 return {...base,visible:true,reason:'inside actual camera frustum without complete occlusion'};
}
export function createMarketPedestrianQA({T,scene,camera,route,edgeInfo,getItems,getKit,ground,paving,roadDistance,water,exclude=[]}){
 const anchor=marketWalkAnchor(route,edgeInfo);if(anchor===null)return null;
 const source={x:MARKET_WALK.a.x,z:MARKET_WALK.a.z},ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3(),box=new T.Box3(),frustum=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere();
 let status='idle',actor=null,phase=0,elapsed=0,previousDistance=0,items=null,pending=false,disposed=false,surface=null,lastView=null,stageWitness=null,survey=null,error=null,retireWitness=null,visibleFrames=0,walkingVisibleFrames=0,startWitness=null,finishWitness=null,lastPose=null,armed=false,requestedLod=null;
 const visible=(pose,cameraObject)=>{cameraObject.updateMatrixWorld();matrix.multiplyMatrices(cameraObject.projectionMatrix,cameraObject.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);sphere.center.set(pose.x,pose.y+.9,pose.z);sphere.radius=1.3;return frustum.intersectsSphere(sphere);};
 const groupAllowed=s=>s?.mode==='single'&&s.activity==='free-ride'&&s.peloton===false&&s.pacers===false&&s.live===false&&s.race===false;
 function release(){if(actor){scene.remove(actor);actor.userData.release?.();actor=null;}}
 const stop=(reason)=>{error=reason;status='HOLD';};
 function buildSurvey(){
  items=getItems();if(!Array.isArray(items)||!items.length)throw Error('Missing complete actual placement plan');
  const index=new ObjectIndex();for(const p of items){if(p.kind==='herriot-wall'&&Array.isArray(p.points)){for(let i=1;i<p.points.length;i++){const a=p.points[i-1],b=p.points[i],dx=b[0]-a[0],dz=b[2]-a[2];index.reserve({objectId:p.objectId,x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,yaw:Math.atan2(-dz,dx),width:Math.hypot(dx,dz)+.02,depth:.72});}continue;}if([p.x,p.z,p.width,p.depth,p.yaw??0].every(Number.isFinite)&&p.width>0&&p.depth>0)index.reserve({...p,yaw:p.yaw??0});}
  const probe=createScenePlacementProbe(T,scene,{areas:[{...source,radius:20}],exclude,herriotSupport:true});
  scene.updateMatrixWorld(true);const groundMeshes=[];
  scene.traverse(o=>{if(!o.isMesh||o.name!=='Herriot terrain'||!o.geometry?.attributes?.position)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);if(box.min.x<=source.x+8&&box.max.x>=source.x-8&&box.min.z<=source.z+8&&box.max.z>=source.z-8)groundMeshes.push(o);});
  if(!groundMeshes.length)throw Error('Actual mounted Herriot terrain missing at source');
  let rayCount=0,maxMeshError=0,minRoad=Infinity,maxRelief=0,maxLift=0,maxGrade=0,last=null;
  // Native triangle hit plus exact rendered height reference, no guessed support.
  const measure=(x,z)=>{const y=ground(x,z),d=roadDistance(x,z);if(!Number.isFinite(y)||!Number.isFinite(d)||d<3.095||water(x,z)!==false||paving(x,z)<.99)return null;
    ray.set(origin.set(x,y+.4,z),down);ray.near=0;ray.far=.8;const hit=ray.intersectObjects(groundMeshes,false)[0];rayCount++;
    if(!hit||Math.abs(hit.point.y-y)>.025)return null;maxMeshError=Math.max(maxMeshError,Math.abs(hit.point.y-y));minRoad=Math.min(minRoad,d);return {y:hit.point.y};};
  const footSurface=(x,z)=>measure(x,z);
  let old=0,gaitPhase=0,poses=0;
  for(let i=0;i<=Math.ceil(marketWalkSeconds*50);i++){
   const time=Math.min(marketWalkSeconds,i/50),p=marketWalkPose(time),g=residentGait(p.speed,false);gaitPhase+=(p.distance-old)/g.stride;old=p.distance;
   const feet=marketWalkFeet(p,gaitPhase,footSurface);if(!feet)throw Error('Actual native sole ray failed at '+time.toFixed(2));
   const body={...p,width:1.3,depth:1.3};const conflict=index.query(body,.10).find(o=>!samePaving(o)&&overlaps(body,o,.10));if(conflict)throw Error('Actual existing owner '+conflict.objectId);
   for(const u of [-.65,0,.65])for(const v of [-.65,0,.65]){const x=p.x+Math.cos(p.yaw)*u+Math.sin(p.yaw)*v,z=p.z-Math.sin(p.yaw)*u+Math.cos(p.yaw)*v,q=measure(x,z);if(!q||probe(x,z,q.y+.08,q.y+1.9,{groundContact:true,groundY:q.y}))throw Error('Native body terrain/obstacle at '+time.toFixed(2));}
   for(const f of feet.feet){maxRelief=Math.max(maxRelief,f.soleRelief);maxLift=Math.max(maxLift,Math.abs(feet.footY[f.key]));}
   if(last&&p.distance>last.d+.001){maxGrade=Math.max(maxGrade,Math.abs(feet.rootY-last.y)/(p.distance-last.d));}last={d:p.distance,y:feet.rootY};poses++;
  }
  if(maxGrade>.25)throw Error('Native path grade exceeds source guard');
  survey={poses,rayCount,maxMeshError,minRoad,maxRelief,maxLift,maxGrade,ownerCount:items.length,groundMeshes:groundMeshes.length,priorOwnerIds:items.map(p=>p.objectId)};
  // Every animation frame samples the exact same measured native terrain owner
  // reference. Full triangle and owner sweep above is repeated only if rearming.
  surface=(x,z)=>{const y=ground(x,z);return Number.isFinite(y)&&roadDistance(x,z)>=3.095&&paving(x,z)>=.99&&water(x,z)===false?{y}:null;};
 }
 async function stage(input){pending=true;try{
   buildSurvey();const kit=await getKit();if(disposed||!kit)return;
   const start=marketWalkPose(0),feet=marketWalkFeet(start,0,surface);if(!feet)throw Error('Missing staged foot support');const pose={...start,y:feet.rootY};
   const inspect=c=>inspectMarketPedestrianVisibility({T,scene,camera:c,ground,pose,exclude});if(!lastView||inspect(camera).visible||inspect(lastView).visible)throw Error('Stage location visible in current or prior actual camera');
   requestedLod=input.graphicsDetail>=55?'near':'far';const model=await kit.make(MARKET_WALK.asset,{articulated:true,lod:requestedLod,variant:MARKET_WALK.variant,seed:271});
   if(disposed){model.userData.release?.();return;}const current=inspect(camera),previous=lastView?inspect(lastView):{visible:true};if(current.visible||previous.visible){model.userData.release?.();throw Error('Visible during async actor load');}
   actor=model;actor.name='Local QA Herriot Market pedestrian';actor.userData.placementDynamic=true;actor.position.set(pose.x,pose.y,pose.z);actor.rotation.y=pose.yaw;actor.userData.update(0,0,'rest');scene.add(actor);lastPose=pose;status='staged';stageWitness={progress:input.progress,camera:camera.position.toArray(),current,previous,lod:requestedLod};
 }catch(e){stop(String(e.message??e));}finally{pending=false;}}
 function update(input){if(disposed)return;const previous=lastView;lastView=camera.clone();lastView.updateMatrixWorld();
  if(!armed||status==='HOLD'||status==='retired')return;
  if(!groupAllowed(input.session)){if(!actor){stop('Ineligible solo mode');return;}if(status==='staged')status='settled';}
  if(status==='idle'&&!pending&&input.progress<anchor-60&&input.progress>=anchor-320&&input.lap===1&&!input.session.paused&&previous){lastView=previous;void stage(input);return;}
  if(!actor)return;
  if(getItems()!==items){stop('Actual placement identity changed; keep actor safe in place');return;}
  const inView=visible(lastPose,camera);if(inView){visibleFrames++;if(status==='walking')walkingVisibleFrames++;}
  if(status==='staged'&&allowsMarketWalkStart({...input,qa:true,distance:anchor-input.progress,speed:input.speed,stagedHidden:true,clear:true,alreadySeen:false,occupied:false})){status='walking';startWitness={progress:input.progress,speed:input.speed,camera:camera.position.toArray()};}
  if(status==='staged'&&input.progress>anchor-40)status='settled';
  if(status==='walking'&&!input.session.paused){const next=Math.min(marketWalkSeconds,elapsed+Math.max(0,Math.min(.05,input.dt))),p=marketWalkPose(next),g=residentGait(p.speed,false),nextPhase=phase+(p.distance-previousDistance)/g.stride,feet=marketWalkFeet(p,nextPhase,surface);if(!feet){stop('Runtime foot support changed; actor retained safely');return;}phase=nextPhase;elapsed=next;previousDistance=p.distance;lastPose={...p,y:feet.rootY};actor.position.set(p.x,feet.rootY,p.z);actor.rotation.y=p.yaw;actor.userData.update(elapsed,p.distance,p.mode,{speed:p.speed,phase,footY:feet.footY});if(elapsed>=marketWalkSeconds){status='settled';finishWitness={progress:input.progress,elapsed,distance:p.distance,root:actor.position.toArray()};}}
  if(status==='settled'&&input.progress>anchor+40&&previous&&!visible(lastPose,camera)&&!visible(lastPose,previous)){retireWitness={progress:input.progress,current:false,previous:false};release();status='retired';}
 }
 return {arm:()=>{if(status!=='idle')return false;armed=true;return true;},update,audit:()=>({anchor,status,armed,pending,error,stageWitness,survey,startWitness,finishWitness,retireWitness,visibleFrames,walkingVisibleFrames,actorFrustum:actor&&lastPose?visible(lastPose,camera):null,elapsed,phase,lastPose,root:actor?.position.toArray()??null,actorMounted:!!actor,lod:requestedLod}),dispose:()=>{disposed=true;release();}};
}



