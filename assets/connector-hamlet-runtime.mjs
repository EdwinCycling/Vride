import { CONNECTOR_HAMLET_PILOT,stageConnectorHamlet } from './connector-hamlet-pilot.mjs';
import { createScenePlacementProbe } from './landscape-objects/scene-placement-probe.mjs';

// Snapshot the deterministic retained source owners used by the actual
// native boot. Actual rendered triangles are independently checked below.
export function captureConnectorOwners({spots,worldShrubs,worldRocks,worldFlowers,sharedLandscapeOccupancy,worldHabitatPlacements,renderedDefaultTrees,renderedRetention}){
 const groups=[spots,worldShrubs,worldRocks,worldFlowers,sharedLandscapeOccupancy,worldHabitatPlacements];
 if(!groups.every(Array.isArray))return {complete:false,owners:[],counts:{},invalid:1,invalidGroups:['missing inventory source']};
 const ownerGroups=['tree','shrub','rock','flower'];
 if(renderedRetention!==undefined&&!ownerGroups.every(g=>renderedRetention?.[g] instanceof Set))return {complete:false,owners:[],counts:{},invalid:1,invalidGroups:['missing rendered retention']};
 const owners=[],counts={},ids={},invalidGroups={},suppressed={};let invalid=0;
 const kept=(group,p)=>renderedRetention===undefined||renderedRetention[group].has(p);
 function add(group,x,z,radius,ext={},keep=true){
  if(!keep){suppressed[group]=(suppressed[group]??0)+1;ids[group]=(ids[group]??0)+1;return;}
  if(![x,z,radius].every(Number.isFinite)||radius<=0){invalid++;invalidGroups[group]=(invalidGroups[group]??0)+1;return;}
  const owner=group+':'+(ids[group]??0);ids[group]=(ids[group]??0)+1;counts[group]=(counts[group]??0)+1;owners.push({owner,x,z,radius,...ext});
 }
 const defaults=[];
 for(const p of spots){const q=p[4];if(!q&&p[3]===undefined){defaults.push(p);continue;}add(q?'native-tree':'tree',p[0],p[2],q?.radius??Math.max(1,p[3]*2.5),{species:q?.species,rootY:q?.rootY},kept('tree',p));}
 for(const p of worldShrubs)if(!p[5])add('shrub',p[0],p[2],p[3]*1.3,{},kept('shrub',p));
 for(const p of worldRocks)if(!p[6])add('rock',p[0],p[2],p[3]*1.4,{},kept('rock',p));
 for(const p of worldFlowers)if(!p[5])add('flower',p[0],p[2],p[3]*.35,{},kept('flower',p));
 for(const p of sharedLandscapeOccupancy)add('shared',p.x,p.z,p.radius??Math.hypot(p.width??1,p.depth??1)/2);
 for(const p of worldHabitatPlacements)add('habitat',p.x,p.z,p.radius??Math.hypot(p.width??1,p.depth??1)/2);
 // Undefined source override is supported by the renderer. Append the actual
 // already-consumed draw bounds without renumbering any existing owners.
 for(const p of defaults)add('tree-rendered-default',p[0],p[2],renderedDefaultTrees?.get(p),{},kept('tree',p));
 return {complete:invalid===0&&owners.length>0,owners,counts,invalid,invalidGroups,suppressed};
}
const hold=(reason,extra={})=>({status:'HOLD',reason,releaseReady:false,...extra});
export const connectorOwnerSignature=inventory=>inventory?.complete?JSON.stringify(inventory.owners):null;

// The current physical selected edge and three wheel/road ray hits are checked
// by ride.html after the actual nearby road tiles are streamed. Run once on
// explicit QA action only; no per-frame rays, no exclusions of road/verge.
function* connectorPrepareSteps({T,scene,stageOptions,inventory,placement,contact,exclude=[],probeFactory=createScenePlacementProbe}){
 if(!inventory?.complete)return hold('complete current physical owners required',{ownerCount:inventory?.owners?.length??0,invalid:inventory?.invalid??null,invalidGroups:inventory?.invalidGroups??null});
 if(!placement?.stream||placement.pending||placement.error||!Array.isArray(placement.items))return hold('complete current physical owners required',{planner:{key:placement?.key??null,pending:!!placement?.pending,ready:!!placement?.stream,error:placement?.error??null,itemCount:placement?.items?.length??null}});
 if(contact?.id!==CONNECTOR_HAMLET_PILOT.edge||!Number.isFinite(contact.station)||Math.abs(contact.station-CONNECTOR_HAMLET_PILOT.station)>70||contact.hits?.length!==3||!contact.hits.every(h=>h===true))return hold('actual nearby wheel/road contact required');
 const dynamic=[];
 const staged=stageConnectorHamlet({...stageOptions,fourthYardMaskReady:true,ownerResolver:site=>{
  for(const item of placement.items){
   if(![item.x,item.z].every(Number.isFinite))return {reason:'dynamic owner coordinates missing'};
   if(Math.hypot(item.x-site.x,item.z-site.z)>160)continue;
   if(!item.objectId||![item.width,item.depth].every(Number.isFinite)||item.width<=0||item.depth<=0)return {reason:'dynamic owner dimensions missing'};
   dynamic.push({owner:item.objectId,x:item.x,z:item.z,radius:Math.hypot(item.width,item.depth)/2});
  }
  return {owners:[...inventory.owners,...dynamic],complete:true};
 }});
 if(staged.status!=='PREVIEW_ONLY')return staged;
 yield;
 const probe=probeFactory(T,scene,{areas:staged.envelope,exclude});let sceneChecks=0;
 for(const p of staged.envelope)for(let dx=-p.radius;dx<=p.radius;dx+=.35)for(let dz=-p.radius;dz<=p.radius;dz+=.35){
  if(dx*dx+dz*dz>p.radius*p.radius)continue;
  const x=p.x+dx,z=p.z+dz,y=stageOptions.ground(x,z);sceneChecks++;
  if(!Number.isFinite(y))return hold('physical terrain missing',{sceneChecks});
  if(probe(x,z,y+.08,y+12)!==false)return hold('existing physical scene blocks pilot',{sceneChecks,hit:{x,y,z}});
  if(sceneChecks%128===0)yield;
 }
 return {...staged,status:'READY_PREVIEW',physicalProof:{sceneChecks,ownerCount:inventory.owners.length,dynamicCount:dynamic.length,counts:inventory.counts,contact},ownerSignature:connectorOwnerSignature(inventory),planKey:placement.key,planItems:placement.items,planSignature:JSON.stringify(placement.items)};
}

// Same complete deterministic grid in manual QA and budgeted production.
export function prepareConnectorPreview(options){const steps=connectorPrepareSteps(options);let q;do{q=steps.next();}while(!q.done);return q.value;}
export async function prepareConnectorPreviewAsync(options,{stillCurrent=()=>true,yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0))}={}){
 const steps=connectorPrepareSteps(options);let q;
 do{if(!stillCurrent())return hold('physical route changed during preflight');q=steps.next();if(!q.done)await yieldControl();}while(!q.done);
 return stillCurrent()?q.value:hold('physical route changed during preflight');
}
export function connectorApproachProgress({routeId,edgeId,station,direction,progress,maxAhead=360}){
 if(!['alpine-valley-leckhampton','alpine-valley-leckhampton-reverse'].includes(routeId)||edgeId!==CONNECTOR_HAMLET_PILOT.edge||![station,progress,maxAhead].every(Number.isFinite)||![-1,1].includes(direction))return null;
 const remaining=(CONNECTOR_HAMLET_PILOT.station-station)*direction;
 return remaining>=0&&remaining<=maxAhead?progress+remaining:null;
}
// All installation steps return undo functions. No staged preview can become a
// release claim; any changed owner signature/key or installer failure rolls
// back this detached layer and fourth mask only, leaving original scene intact.
export function activateConnectorPreview(prepared,{mount,installMask,registerYard,current}){
 if(prepared?.status!=='READY_PREVIEW'||prepared.releaseReady!==false||prepared.yardAtlas?.count!==4)return hold('safe preview required');
 const undos=[];let active=false;
 const rollback=()=>{active=false;while(undos.length){try{undos.pop()();}catch{}}};
 const unchanged=()=>{const q=current();return q?.key===prepared.planKey&&q?.items===prepared.planItems&&q?.itemSignature===prepared.planSignature&&q?.ownerSignature===prepared.ownerSignature;};
 try{
  if(!unchanged())return hold('physical owners changed before preview');
  for(const action of [()=>mount(prepared.site),()=>installMask(prepared.yardAtlas),()=>registerYard(prepared.site)]){
   const undo=action();if(typeof undo!=='function')throw Error('preview installer did not provide rollback');undos.push(undo);
  }
  if(!unchanged()){rollback();return hold('physical owners changed during preview');}
  active=true;return {status:'MOUNTED_PREVIEW',releaseReady:false,physicalProof:prepared.physicalProof,rollback,verify:()=>{if(!active)return false;if(!unchanged()){rollback();return false;}return true;},get active(){return active;}};
 }catch(error){rollback();return hold('preview installation failed',{message:String(error?.message??error)});}
}
