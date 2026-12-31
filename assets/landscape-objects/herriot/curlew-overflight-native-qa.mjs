// Inactive loopback-native curlew proof. Neither this module nor the source
// policy is imported by a normal production ride.
import {createScenePlacementProbe} from '../scene-placement-probe.mjs';
import {CURLEW_FLIGHT as F,curlewFlightPose,isCurlewFlightRoute,curlewFlightSolo,allowsCurlewStart} from './curlew-overflight-pilot.mjs';
export function createCurlewOverflightQA({T,scene,camera,route,getItems,getKit,ground,actualRoad,padClearance,exclude=[]}){
 if(!isCurlewFlightRoute(route))return null;
 const sphere=new T.Sphere(),matrix=new T.Matrix4(),frustum=new T.Frustum();let status='idle',armed=false,actor=null,loaded=null,pending=false,disposed=false,survey=null,error=null,items=null,t=F.start,entry=null,exit=null,lastCamera=null,lastProgress=null,lastSpeed=null,stable=0,flightVisibleFrames=0,pass=null,lod=null,closest=null;
 const witness=(p,c)=>{c.updateMatrixWorld();matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);sphere.center.set(p.x,p.y+.17,p.z);sphere.radius=.6;return {visible:frustum.intersectsSphere(sphere),range:c.position.distanceTo(sphere.center),camera:c.position.toArray()};};
 const hold=reason=>{error=reason;status='HOLD';};
 const release=()=>{if(actor){scene.remove(actor);actor.userData.release?.();actor=null;}if(loaded){loaded.userData.release?.();loaded=null;}};
 async function prepare(input){pending=true;try{
  items=getItems();if(!Array.isArray(items)||!items.length)throw Error('Missing complete actual placement plan');
  const areas=[];for(let s=F.start;s<=F.end;s+=1){const p=curlewFlightPose(s);areas.push({x:p.x,z:p.z,radius:28});}
  const probe=createScenePlacementProbe(T,scene,{areas,exclude});let minGround=Infinity,minRoad=Infinity,minPad=Infinity,minOwner=Infinity,maxStep=0,last=null,n=0,ownerId=null;
  for(let i=-600;i<=3000;i++){
   const p=curlewFlightPose(i/50);if(last)maxStep=Math.max(maxStep,Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z));last=p;n++;
   const g=ground(p.x,p.z);if(!Number.isFinite(g)||p.y-g<4.5)throw Error('Actual terrain clearance at '+(i/50));minGround=Math.min(minGround,p.y-g);
   const pad=padClearance(p.x,p.z);if(!Number.isFinite(pad)||pad<=20)throw Error('Actual pad clearance at '+(i/50));minPad=Math.min(minPad,pad);
   const road=actualRoad(p.x,p.z);if(road){if(road.id!==F.edge||!Number.isFinite(road.y)||p.y-road.y<5.5)throw Error('Actual road clearance at '+(i/50)+' edge '+road.id+' birdY '+p.y+' roadY '+road.y+' gap '+(p.y-road.y));minRoad=Math.min(minRoad,p.y-road.y);}
   for(const o of items){if(![o.x,o.y,o.z,o.width,o.depth,o.height].every(Number.isFinite))continue;if(Math.hypot(p.x-o.x,p.z-o.z)<Math.hypot(o.width,o.depth)/2+1.6){const top=Math.max(o.y,...(Array.isArray(o.points)?o.points.map(q=>q[1]):[]))+o.height,c=p.y-top;if(c<minOwner){minOwner=c;ownerId=o.objectId;}if(c<=2.1)throw Error('Actual shared owner clearance '+o.objectId+' at '+(i/50));}}
   // Actual scene geometry/instances, including any tall vegetation in the
   // swept corridor. No owner or tree excluded. Conservative 2.1m downward
   // clearance and .6m horizontal body support in the nine probes.
   for(const [u,v] of [[0,0],[.6,0],[-.6,0],[0,.6],[0,-.6],[.42,.42],[-.42,.42],[.42,-.42],[-.42,-.42]])if(probe(p.x+u,p.z+v,p.y-2.1,p.y+1.2))throw Error('Actual scene air/vegetation at '+(i/50));
  }
  if(maxStep>.5)throw Error('Discontinuous flight sweep');survey={n,maxStep,minGround,minRoad,minPad,minOwner:Number.isFinite(minOwner)?minOwner:null,ownerId,ownerCount:items.length,ownerIds:items.map(o=>o.objectId),probe:probe.stats?.()??null};
  const kit=await getKit();if(disposed||!kit)return;lod=input.graphicsDetail>=55?'near':'far';const model=await kit.make('curlew',{articulated:true,lod,seed:'dales-overflight'});if(disposed){model.userData.release?.();return;}loaded=model;status='ready';
 }catch(e){hold(String(e.message??e));}finally{pending=false;}}
 function update(input){if(disposed)return;const previous=lastCamera;lastCamera=camera.clone();lastCamera.updateMatrixWorld();
  if(!armed||status==='HOLD'||status==='retired')return;
  const valid=curlewFlightSolo(input.session);if(!valid&&!actor){hold('Ineligible solo mode');release();return;}
  if(lastSpeed!==null&&Number.isFinite(input.speed)&&input.dt>0&&Math.abs((input.speed-lastSpeed)/input.dt)<=.15)stable+=input.dt;else stable=0;lastSpeed=input.speed;
  if(status==='idle'&&!pending&&input.progress>=F.station-320&&input.progress<F.station-110&&input.lap===1&&!input.session.paused)void prepare(input);
  if(status==='ready'){
   if(getItems()!==items){hold('Placement plan changed before entry');release();return;}
   const pose=curlewFlightPose(F.start),cur=witness(pose,camera),prior=previous?witness(pose,previous):{visible:true,range:0};
   if(allowsCurlewStart({qa:true,route,session:input.session,progress:input.progress,speed:input.speed,acceleration:stable>=1?0:Infinity,lap:input.lap,entryHidden:!cur.visible&&!prior.visible,entryRange:Math.min(cur.range,prior.range),clear:true,occupied:false})){
    actor=loaded;loaded=null;actor.name='Local QA Herriot curlew overflight';actor.userData.placementDynamic=true;actor.position.set(pose.x,pose.y,pose.z);actor.rotation.set(pose.pitch,pose.yaw,pose.bank,'YXZ');actor.userData.update(0,0,'flight');scene.add(actor);entry={progress:input.progress,speed:input.speed,current:cur,previous:prior,lod};status='flight';lastProgress=input.progress;
   }else if(input.progress>F.station-12*Math.max(4,Math.min(9,input.speed))+.75){hold('Missed stable hidden entry window');release();}
   return;
  }
  if(status!=='flight'||!actor||input.session.paused)return;
  if(getItems()!==items){hold('Placement plan changed during flight; retain actor');return;}
  if(lastProgress!==null&&Math.abs(input.progress-lastProgress)>Math.max(3,Math.abs(input.speed)*.2)){hold('Unverified rider seek during flight; retain actor');return;}lastProgress=input.progress;
  t=Math.min(F.end,t+Math.max(0,Math.min(.05,input.dt)));const pose=curlewFlightPose(t);actor.position.set(pose.x,pose.y,pose.z);actor.rotation.set(pose.pitch,pose.yaw,pose.bank,'YXZ');actor.userData.update(t-F.start,(t-F.start)*18,'flight');
  const cur=witness(pose,camera);if(cur.visible)flightVisibleFrames++;
  const rider=input.rider;if(rider&&[rider.x,rider.y,rider.z].every(Number.isFinite)){const h=Math.hypot(pose.x-rider.x,pose.z-rider.z);if(!closest||h<closest.horizontal)closest={t,horizontal:h,eyeGap:pose.y-(rider.y+1.52),riderProgress:input.progress};}
  if(t===F.end){const prior=previous?witness(pose,previous):{visible:true,range:0};if(!cur.visible&&!prior.visible&&cur.range>150&&prior.range>150){exit={t,current:cur,previous:prior,progress:input.progress};release();status='retired';}else hold('Endpoint still in actual view; no disappearing, no unchecked continuation');}
 }
 return {arm:()=>{if(status!=='idle')return false;armed=true;return true;},update,audit:()=>({status,armed,pending,error,survey,entry,exit,t,closest,flightVisibleFrames,actorMounted:!!actor,pose:actor?curlewFlightPose(t):null,actorFrustum:actor?witness(curlewFlightPose(t),camera).visible:null,lod,root:actor?.position.toArray()??null}),dispose:()=>{disposed=true;release();}};
}

