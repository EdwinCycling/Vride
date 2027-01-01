// Isolated authored trailhead prototype. No public activation or runtime mount.
// Same analytic curves and grade integral as Hill Gate, independently bounded
// to the actual four Pine source arms. The existing MTB remains a real trail.
import {roundaboutGeometryPrimitives} from './hill-gate-roundabout.mjs?v=3';
import {createElevationProfileSampler} from './world-route-runtime.js?v=45';
export const PINE_TRAILHEAD_REVISION='pine-trailhead-roundabout-r1';
// Physical F/R QA 9c91e4a4, release candidate only; native ordinary launcher and integrated release checks still required.
export const PINE_TRAILHEAD_PUBLIC_REVISION=PINE_TRAILHEAD_REVISION;
const {cubic,arc,canonicalNodeHeights,sourceProfile,tailProfile}=roundaboutGeometryPrimitives;
const NODE='pine-trailhead',CENTER=[3564,528],LEVEL=30.8,R=18,ENTRY_R=8,WIDTH=7,TAU=Math.PI*2,BETA=Math.asin(ENTRY_R/(R+ENTRY_R)),MERGE=Math.sqrt(R*R+2*R*ENTRY_R);
const SPECS=[
 {id:'east',edgeId:'east-bay-to-pine-trailhead',reverse:true,index:186,length:2500,physical:2012.768744122525,anchor:[3650.8276820491587,551.7152169858813]},
 {id:'hill',edgeId:'pine-trailhead-to-hill',reverse:false,index:188,length:4704.6391202003015,physical:4702.178776748971,anchor:[3481.22205100649,563.2406960443611]},
 {id:'mtb-start',edgeId:'pine-hollow-mtb',reverse:false,index:31,length:15000,physical:14948.657743426544,anchor:[3600.853498345613,445.58121455138195]},
 {id:'mtb-finish',edgeId:'pine-hollow-mtb',reverse:true,index:38,length:15000,physical:14948.657743426538,anchor:[3500.645771473385,462.878677515129]}
];
const mod=x=>(x%TAU+TAU)%TAU,len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]),unit=(a,b)=>b.map((x,i)=>(x-a[i])/len(a,b)),add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),dir=t=>[Math.cos(t),Math.sin(t)],pathLength=p=>p.reduce((s,x,i)=>s+(i?len(x,p[i-1]):0),0),prefix=(id,part)=>'pine-rb-'+id+'-'+part,flat={y:()=>LEVEL,grade:()=>0};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function physicalEdge(id,from,to,curve,profile,role,{gravel=false,sourceStation=null,sourceReverse=false}={}){
 const pose=m=>({...curve.pose(m),y:profile.y(m)}),nativeGradeAt=m=>profile.grade(m)*100;
 return {id,name:'Pine Hollow trailhead',kind:gravel?'trail':'connector',from,to,lengthMeters:curve.L,geometryNativeExact:true,pineRoundaboutPhysical:role,...(role!=='tail'?{allowedDirections:{forward:true,reverse:false}}:{}),mapPoints:curve.points,elevationProfile:curve.stations.map(m=>[m,profile.y(m)]),profileBaseMeters:profile.y(0),nativePoseAt:pose,nativeGradeAt,nativeStationSamples:curve.stations.map(m=>{const p=pose(m);return[m,p.x,p.z];}),...((gravel&&role==='tail')?{pineTrailTaper:{sourceStation,sourceReverse,blendStart:5,blendEnd:curve.L}}:{}),source:'Authored Pine Hollow trailhead physical junction, revision 1',landscape:'Pine Hollow woodland trailhead'};
}
function trimSource(edge,atStart,atEnd,profile){
 const offset=atStart?.trim??0,end=edge.lengthMeters-(atEnd?.trim??0),length=end-offset,p=atStart?.index??0,q=edge.mapPoints.length-1-(atEnd?.index??0),points=edge.mapPoints.slice(p,q+1),sample=createElevationProfileSampler(profile),local=m=>sample(offset+Math.max(0,Math.min(length,m)));
 if(!(length>0&&points.length>=2))throw Error('Pine source trim emptied route');
 const source={originalLengthMeters:edge.lengthMeters,sourceFrom:offset,sourceTo:end,oldFrom:edge.from,oldTo:edge.to,anchors:{...(atStart?{start:atStart.tangent}:{}),...(atEnd?{end:atEnd.tangent.map(v=>-v)}:{})},revision:PINE_TRAILHEAD_REVISION};
 const result={...edge,from:atStart?.anchorId??edge.from,to:atEnd?.anchorId??edge.to,lengthMeters:length,mapPoints:points,elevationProfile:[[0,local(0)],...profile.filter(([m])=>m>offset&&m<end).map(([m,y])=>[m-offset,y]),[length,local(length)]],profileBaseMeters:local(0),canonicalElevationAt:local,surfaceElevation:r=>local(r*length),pineTrailheadSource:source};
 // Keep all distant source scenery at identical original stations and XY.
 if(edge.id==='pine-hollow-mtb'&&edge.scenery){const ratio=x=>(x*edge.lengthMeters-offset)/length,scenery=structuredClone(edge.scenery);for(const b of scenery.footbridges??[])b.at=ratio(b.at);if(scenery.footbridge)scenery.footbridge.at=ratio(scenery.footbridge.at);if(scenery.pond)scenery.pond.at=ratio(scenery.pond.at);if(scenery.ravine){scenery.ravine.from=ratio(scenery.ravine.from);scenery.ravine.to=ratio(scenery.ravine.to);}result.scenery=scenery;}
 return result;
}
export function createPineTrailheadRoundabout(graph){
 if(graph.pineTrailheadRoundabout)return graph;
 if(!graph.hillGateRoundabout)throw Error('Pine prototype requires current Hill Gate source graph');
 const old=graph.nodes.find(n=>n.id===NODE);if(!old||len([old.x,old.y],CENTER)>1e-8||old.elevationMeters!==30)throw Error('Pine canonical node changed');
 const original=graph.segments.filter(e=>e.from===NODE||e.to===NODE);if(original.length!==3)throw Error('Pine source incident inventory changed');
 const heights=canonicalNodeHeights(graph),profiles=new Map(original.map(e=>[e.id,sourceProfile(e,heights)])),arms={},nodes=[],segments=[],ringNodes=[];
 const node=(id,p,y=LEVEL)=>nodes.push({id,x:p[0],y:p[1],elevationMeters:y,kind:'junction',name:'Pine Hollow trailhead',pineRoundaboutNode:true});
 for(const a of SPECS){const e=original.find(q=>q.id===a.edgeId),out=a.reverse?[...e.mapPoints].reverse():e.mapPoints,i=a.index;if(e.lengthMeters!==a.length||Math.abs(pathLength(out)-a.physical)>1e-6||len(out[i],a.anchor)>1e-6)throw Error('Pine source anchor changed '+a.id);const trim=pathLength(out.slice(0,i+1))/a.physical*a.length,m=a.reverse?a.length-trim:trim,profile=createElevationProfileSampler(profiles.get(e.id)),y=profile(m),sign=a.reverse?-1:1,grade=(profile(m+sign*.5)-profile(m-sign*.5))*a.length/a.physical,tangent=unit(out[i-1],out[i+1]),theta=Math.atan2(a.anchor[1]-CENTER[1],a.anchor[0]-CENTER[0]),radial=dir(theta),P=add(CENTER,radial,MERGE),tail=cubic(P,a.anchor,radial,tangent),tp=tailProfile(tail.L,y,grade,LEVEL,a.id==='mtb-finish'?.145:.065),gravel=e.kind==='trail';
  const entryAngle=theta-BETA,exitAngle=theta+BETA,entryP=add(CENTER,dir(entryAngle),R),exitP=add(CENTER,dir(exitAngle),R),ec=add(P,dir(theta-Math.PI/2),ENTRY_R),xc=add(P,dir(theta+Math.PI/2),ENTRY_R),entry=arc(ec,ENTRY_R,theta+Math.PI/2,theta+Math.PI-BETA),exit=arc(xc,ENTRY_R,theta-Math.PI+BETA,theta-Math.PI/2);
  if(len(entry.points[0],P)>1e-7||len(entry.points.at(-1),entryP)>1e-7||len(exit.points[0],exitP)>1e-7||len(exit.points.at(-1),P)>1e-7)throw Error('Pine tangent closure '+a.id);
  const anchorId=prefix(a.id,'anchor'),mergeId=prefix(a.id,'merge'),entryId=prefix(a.id,'entry'),exitId=prefix(a.id,'exit'),tailId=prefix(a.id,'tail'),inId=prefix(a.id,'in'),outId=prefix(a.id,'out');node(anchorId,a.anchor,y);node(mergeId,P);node(entryId,entryP);node(exitId,exitP);ringNodes.push({id:entryId,theta:mod(entryAngle)},{id:exitId,theta:mod(exitAngle)});
  segments.push({...physicalEdge(tailId,mergeId,anchorId,tail,tp,'tail',{gravel,sourceStation:m,sourceReverse:a.reverse}),name:e.name},{...physicalEdge(inId,mergeId,entryId,entry,flat,'entry'),name:'Enter Pine Hollow trailhead'},{...physicalEdge(outId,exitId,mergeId,exit,flat,'exit'),name:'Exit to '+e.name});
  arms[a.id]={...a,trim,station:m,tangent,anchorId,mergeId,entryId,exitId,tailId,inId,outId,tailLength:tail.L,entryLength:entry.L,exitLength:exit.L,peakGrade:tp.peak*100,anchorGrade:grade*100,anchorElevation:y};
 }
 ringNodes.sort((a,b)=>b.theta-a.theta);const ringNext={};for(let i=0;i<ringNodes.length;i++){const a=ringNodes[i],b=ringNodes[(i+1)%ringNodes.length],angle=b.theta>=a.theta?b.theta-TAU:b.theta,curve=arc(CENTER,R,a.theta,angle),id='pine-rb-ring-'+i;segments.push({...physicalEdge(id,a.id,b.id,curve,flat,'ring'),name:'Continue Pine Hollow trailhead'});ringNext[a.id]={id,to:b.id,length:curve.L};}
 const replacements=new Map(original.map(e=>[e.id,trimSource(e,Object.values(arms).find(a=>a.edgeId===e.id&&!a.reverse),Object.values(arms).find(a=>a.edgeId===e.id&&a.reverse),profiles.get(e.id))]));
 const startSegments={...graph.startSegments};delete startSegments[NODE];for(const a of Object.values(arms))startSegments[a.exitId]=a.outId;
 return {...graph,nodes:[...graph.nodes.filter(n=>n.id!==NODE),...nodes],segments:[...graph.segments.map(e=>replacements.get(e.id)??e),...segments],junctions:[...(graph.junctions??[]).filter(j=>j.id!==NODE),...nodes.map(n=>({id:n.id,name:n.name,nativeDynamicJunction:true,pineRoundaboutNode:true}))],startSegments,pineTrailheadRoundabout:{revision:PINE_TRAILHEAD_REVISION,node:NODE,center:CENTER,radius:R,width:WIDTH,entryRadius:ENTRY_R,level:LEVEL,arms,ringNext,freeStart:arms['mtb-start'].exitId}};
}
const armFor=(plan,id,reverse,arrival)=>id==='pine-hollow-mtb'?plan.arms[arrival===reverse?'mtb-start':'mtb-finish']:Object.values(plan.arms).find(a=>a.edgeId===id);
const enter=a=>['-'+a.tailId,a.inId],exit=a=>[a.outId,a.tailId];
function ring(plan,from,to){const out=[];for(let n=from;n!==to;){const q=plan.ringNext[n];if(!q||out.length>=8)throw Error('Pine route ring disconnected');out.push(q.id);n=q.to;}return out;}
export function migratePineTrailheadCircuit(graph,definition,{allowOpen=false}={}){
 const plan=graph.pineTrailheadRoundabout;if(!plan||definition.pineTrailheadMigrated)return definition;
 const src=definition.edges;if(!src?.length||!src.some(t=>Object.values(plan.arms).some(a=>a.edgeId===t.replace(/^-/,'') )))return definition;
 const byId=new Map(graph.segments.map(s=>[s.id,s])),occ=[];let current=definition.start;
 for(const token of src){const reversed=token.startsWith('-'),id=token.replace(/^-/,'');const e=byId.get(id);if(!e)throw Error('Unknown Pine circuit edge '+id);const s=e.pineTrailheadSource??e,from=reversed?(s.oldTo??s.to):(s.oldFrom??s.from),to=reversed?(s.oldFrom??s.from):(s.oldTo??s.to);if(from!==current)throw Error('Pine source itinerary disconnected at '+id+' expected '+current+' got '+from);occ.push({token,id,reversed,from,to});current=to;}
 const first=occ[0],last=occ.at(-1);let start=definition.start;const output=[];
 if(start===NODE){const a=armFor(plan,first.id,first.reversed,false);start=a.exitId;output.push(...exit(a));}
 for(let i=0;i<occ.length;i++){const a=occ[i],b=occ[i+1];output.push(a.token);if(a.to!==NODE)continue;const inbound=armFor(plan,a.id,a.reversed,true);output.push(...enter(inbound));if(b){const outbound=armFor(plan,b.id,b.reversed,false);output.push(...ring(plan,inbound.entryId,outbound.exitId),...exit(outbound));}else if(!allowOpen&&definition.start===NODE){const outbound=armFor(plan,first.id,first.reversed,false);output.push(...ring(plan,inbound.entryId,outbound.exitId));}}
 const revision=[definition.courseRevision,PINE_TRAILHEAD_REVISION].filter(Boolean).join('+');return {...definition,start,edges:output,pineTrailheadMigrated:true,pineSourceStart:definition.start,pineSourceEdges:src,courseRevision:revision,recordKey:definition.id+'@'+revision};
}
// A local QA start is mapped to a real outward exit, never against entry traffic.
export function pineTrailheadFreeStart(graph,startId,direction='forward'){
 const p=graph.pineTrailheadRoundabout;if(!p)return startId?.startsWith('pine-rb-')?{startId:NODE,direction:startId==='pine-rb-mtb-finish-exit'?'reverse':direction}:{startId,direction};
 if(startId===NODE||startId===p.freeStart)return {startId:p.arms[direction==='reverse'?'mtb-finish':'mtb-start'].exitId,direction:'forward'};
 return {startId,direction:startId?.startsWith('pine-rb-')?'forward':direction};
}
export function suppressPineTrailheadGeneric(segment,station){
 if(!segment)return false;if(segment.pineRoundaboutPhysical)return true;
 const s=segment.pineTrailheadSource;return !!(s&&(s.anchors.start&&station<22||s.anchors.end&&segment.lengthMeters-station<22));
}

// Explicit local-only QA; neither a production URL nor a non-test ride may
// activate the unpublished Pine geometry or invalidate prepared catalogue rows.
export function pineTrailheadMode(testTrainer,params,hillActive){
 const publicEnabled=PINE_TRAILHEAD_PUBLIC_REVISION===PINE_TRAILHEAD_REVISION;
 const flag=testTrainer===true?params?.get('qaPineTrailheadRoundabout'):null;
 const active=!!hillActive&&(flag==='on'?true:flag==='off'?false:publicEnabled);
 return {active,publicEnabled,preparedCompatible:active===publicEnabled};
}
// Transform only the Pine-owned rendered legs; the existing Hill atlas and
// every unrelated authored route remain in their normal atlas coordinates.
export function pineTrailheadAtlasGraph(atlas,rendered){
 const plan=rendered?.pineTrailheadRoundabout;if(!plan)return atlas;
 const project=([x,z])=>[500+x/13.2,250+z/13.2],byId=new Map(rendered.segments.map(e=>[e.id,e]));
 const nodes=atlas.nodes.filter(n=>n.id!==NODE);
 for(const n of rendered.nodes)if(n.pineRoundaboutNode){const [x,y]=project([n.x,n.y]);nodes.push({...n,x,y});}
 const segments=atlas.segments.map(e=>{const q=byId.get(e.id);return q?.pineTrailheadSource?{...q,mapPoints:q.mapPoints.map(project)}:e;});
 for(const q of rendered.segments)if(q.pineRoundaboutPhysical)segments.push({...q,mapPoints:q.mapPoints.map(project)});
 return {...atlas,nodes,segments,junctions:rendered.junctions,startSegments:rendered.startSegments,pineTrailheadRoundabout:plan,...(rendered.pineTerrainLedRevision?{pineTerrainLedRevision:rendered.pineTerrainLedRevision}:{})};
}
export function pineTrailheadAtlasStarts(starts,atlas){if(!atlas.pineTrailheadRoundabout)return starts;const node=atlas.nodes.find(n=>n.id===atlas.pineTrailheadRoundabout.freeStart);return starts.map(p=>p.id===NODE?{...p,id:node.id,x:node.x,y:node.y}:p);}
