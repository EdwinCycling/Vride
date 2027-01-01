// Hill Gate physical roundabout candidate. Input is the rendered WORLD graph,
// never the source atlas. No global activation: terrain and catalogue owners
// must pass their separate acceptance gates before the launcher uses this.
import {createElevationProfileSampler} from './world-route-runtime.js?v=45';
export const HILL_ROUNDABOUT_REVISION='hill-gate-roundabout-r1';
const NODE='hill-gate',CENTER=[792,198],R=20,ENTRY_R=8,WIDTH=7,LEVEL=100,TAU=2*Math.PI;
const BETA=Math.asin(ENTRY_R/(R+ENTRY_R)),MERGE=Math.sqrt(R*R+2*R*ENTRY_R);
const SPECS=Object.freeze([
 ['stelvio-gate-to-hill',2800,185,3022.990079769079,886.8904509652939,211.26488836274876],
 ['greenfell-climb',6800,144,7428.937830103088,703.0668691783129,163.26070455462926],
 ['greenfell-descent',6994,198,7442.211734694587,875.9489049463938,153.74368515535912],
 ['pine-trailhead-to-hill',4800,195,4797.489786513983,758.7542306267877,287.2554104362663],
 ['hill-to-bay',3900,195,3204.59656957927,704.2501399892956,236.99989540774897]
]);
const mod=x=>(x%TAU+TAU)%TAU,clamp=x=>Math.max(0,Math.min(1,x)),len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k],unit=(a,b)=>{const n=len(a,b);return[(b[0]-a[0])/n,(b[1]-a[1])/n];},dir=t=>[Math.cos(t),Math.sin(t)];
const distPoints=p=>p.reduce((s,x,i)=>s+(i?len(p[i-1],x):0),0), prefix=(id,part)=>'hill-rb-'+id+'-'+part;
const curveRows=(point,tangent,n)=>Array.from({length:n+1},(_,i)=>{const t=i/n,p=point(t),v=tangent(t),d=Math.hypot(...v);return {p,tx:v[0]/d,tz:v[1]/d};});
function makeCurve(rows){const stations=[0];for(let i=1;i<rows.length;i++)stations.push(stations[i-1]+len(rows[i-1].p,rows[i].p));const L=stations.at(-1);return {L,rows,stations,points:rows.map(r=>r.p),pose(m){m=Math.max(0,Math.min(L,m));let lo=0,hi=stations.length-1;while(hi-lo>1){const k=(lo+hi)>>1;if(stations[k]<m)lo=k;else hi=k;}const f=(m-stations[lo])/(stations[hi]-stations[lo]||1),a=rows[lo],b=rows[hi],x=a.p[0]+(b.p[0]-a.p[0])*f,z=a.p[1]+(b.p[1]-a.p[1])*f,tx=a.tx+(b.tx-a.tx)*f,tz=a.tz+(b.tz-a.tz)*f,n=Math.hypot(tx,tz);return{x,z,tx:tx/n,tz:tz/n};}};}
function cubic(a,b,u,v){const d=len(a,b),p=add(a,u,d/3),q=add(b,v,-d/3);return makeCurve(curveRows(t=>{const k=1-t;return [0,1].map(i=>k**3*a[i]+3*k*k*t*p[i]+3*k*t*t*q[i]+t**3*b[i]);},t=>{const k=1-t;return [0,1].map(i=>3*k*k*(p[i]-a[i])+6*k*t*(q[i]-p[i])+3*t*t*(b[i]-q[i]));},Math.max(16,Math.ceil(d/.35))));}
function arc(center,r,a,b){const sweep=b-a;return makeCurve(curveRows(t=>add(center,dir(a+sweep*t),r),t=>{const k=a+sweep*t,sign=Math.sign(sweep);return [-Math.sin(k)*sign,Math.cos(k)*sign];},Math.ceil(r*Math.abs(sweep)/.25)));}
const flat={y:()=>LEVEL,grade:()=>0};
// Piecewise continuous grade: six metre cubic fades, integral exact at the
// original anchor. The first 0.35m is flat for the shared merge owner.
function tailProfile(L,target,endGrade,level=LEVEL,maxPeak=.07){const start=.35,fade=6,dy=target-level,peak=(dy-endGrade*fade/2)/(L-start-fade),smooth=t=>t*t*(3-2*t),integ=t=>t**3-.5*t**4;
 if(L<2*fade+start||Math.abs(peak)>maxPeak)throw Error('Hill roundabout tail grade exceeds reviewed scope');
 const grade=m=>{m=Math.max(0,Math.min(L,m));if(m<=start)return 0;if(m<start+fade)return peak*smooth((m-start)/fade);if(m>L-fade)return peak+(endGrade-peak)*smooth((m-(L-fade))/fade);return peak;};
 const y=m=>{m=Math.max(0,Math.min(L,m));if(m<=start)return level;if(m<start+fade)return level+peak*fade*integ((m-start)/fade);const a=level+peak*fade/2;if(m<=L-fade)return a+peak*(m-start-fade);const k=(m-(L-fade))/fade;return a+peak*(L-fade-start-fade)+fade*(peak*k+(endGrade-peak)*integ(k));};
 if(Math.abs(y(L)-target)>1e-8)throw Error('Hill roundabout tail elevation closure');return {y,grade,peak};}
function physicalEdge(id,from,to,curve,profile,role,oneWay=true){const nativePoseAt=m=>({...curve.pose(m),y:profile.y(m)}),nativeGradeAt=m=>profile.grade(m)*100;const nativeStationSamples=curve.stations.map(m=>{const p=nativePoseAt(m);return[m,p.x,p.y,p.z];});return {id,name:'Hill Gate roundabout',kind:'connector',from,to,lengthMeters:curve.L,geometryNativeExact:true,hillRoundaboutPhysical:role,...(oneWay?{allowedDirections:{forward:true,reverse:false}}:{}),mapPoints:curve.points,elevationProfile:curve.stations.map(m=>[m,profile.y(m)]),profileBaseMeters:profile.y(0),nativePoseAt,nativeGradeAt,nativeStationSamples,source:'Authored physical Hill Gate roundabout (revision 1)',landscape:'Greenfell foothills roundabout'};}
function canonicalNodeHeights(graph){const sums=new Map(graph.nodes.map(n=>[n.id,{n,sum:0,count:0}]));for(const e of graph.segments){const p=e.elevationProfile??[],a=p[0]?.[1]??e.profileBaseMeters??0,b=p.at(-1)?.[1]??a;for(const [id,y] of [[e.from,a],[e.to,b]]){const s=sums.get(id);s.sum+=y;s.count++;}}return new Map([...sums].map(([id,s])=>[id,Number.isFinite(Number(s.n.elevationMeters))?Number(s.n.elevationMeters):s.sum/Math.max(1,s.count)]));}
function sourceProfile(edge,heights){const p=edge.elevationProfile.map(x=>[...x]),lo=heights.get(edge.from)-p[0][1],hi=heights.get(edge.to)-p.at(-1)[1];return p.map(([m,y])=>[m,y+lo+(hi-lo)*m/edge.lengthMeters]);}
function trimEdge(edge,atStart,points,trim,profile,sampler,anchorId,anchorTangent){const L=edge.lengthMeters-trim,offset=atStart?trim:0,end=offset+L,local=m=>sampler(offset+Math.max(0,Math.min(L,m))),p=[[0,local(0)],...profile.filter(([m])=>m>offset&&m<end).map(([m,y])=>[m-offset,y]),[L,local(L)]];const out={...edge,from:atStart?anchorId:edge.from,to:atStart?edge.to:anchorId,lengthMeters:L,mapPoints:points,elevationProfile:p,profileBaseMeters:p[0][1],canonicalElevationAt:local,surfaceElevation:r=>local(r*L),hillRoundaboutSource:{originalLengthMeters:edge.lengthMeters,sourceFrom:offset,sourceTo:end,oldFrom:edge.from,oldTo:edge.to,anchorTangent:anchorTangent.map(x=>x*(atStart?1:-1)),...(edge.climb?{sourceClimb:{...edge.climb}}:{}),revision:HILL_ROUNDABOUT_REVISION}};
 if(edge.climb)out.climb={...edge.climb,startMeters:Math.max(0,(edge.climb.startMeters??0)-offset),summitMeters:Math.min(L,(edge.climb.summitMeters??edge.lengthMeters)-offset),lengthMeters:L,ascentMeters:Math.max(0,local(L)-local(0))};return out;}

export function createHillGateRoundabout(graph){
 if(graph.hillGateRoundabout)return graph;
 const oldNode=graph.nodes.find(n=>n.id===NODE);if(!oldNode||len([oldNode.x,oldNode.y],CENTER)>1e-8)throw Error('Hill Gate exact rendered source missing');
 const incident=graph.segments.filter(e=>e.from===NODE||e.to===NODE);if(incident.length!==SPECS.length)throw Error('Hill Gate arm inventory changed');
 const heights=canonicalNodeHeights(graph);if(Math.abs(heights.get(NODE)-LEVEL)>1e-8)throw Error('Hill Gate source level changed');
 const newNodes=[],newEdges=[],arms={},replaced=new Map(),ringNodes=[];
 const node=(id,p,y=LEVEL)=>{newNodes.push({id,x:p[0],y:p[1],elevationMeters:y,kind:'junction',name:'Hill Gate roundabout',hillRoundaboutNode:true});};
 for(const [id,oldL,i,physical,ax,az] of SPECS){const e=incident.find(q=>q.id===id);if(!e||e.lengthMeters!==oldL||Math.abs(distPoints(e.mapPoints)-physical)>1e-5)throw Error('Hill Gate source length changed: '+id);const atStart=e.from===NODE,out=atStart?e.mapPoints:[...e.mapPoints].reverse(),anchor=out[i];if(!anchor||len(anchor,[ax,az])>1e-6)throw Error('Hill Gate source anchor changed: '+id);
  const trim=distPoints(out.slice(0,i+1))/physical*oldL,profile=sourceProfile(e,heights),sample=createElevationProfileSampler(profile),m=atStart?trim:oldL-trim,y=sample(m),s=(sample(m+(atStart?.5:-.5))-sample(m-(atStart?.5:-.5)))*oldL/physical;
  const theta=Math.atan2(out[1][1]-CENTER[1],out[1][0]-CENTER[0]),radial=dir(theta),P=add(CENTER,radial,MERGE),v=unit(out[i-1],out[i+1]),tail=cubic(P,anchor,radial,v),tp=tailProfile(tail.L,y,s);
  const anchorId=prefix(id,'anchor'),mergeId=prefix(id,'merge'),entryId=prefix(id,'entry'),exitId=prefix(id,'exit'),tailId=prefix(id,'tail'),inId=prefix(id,'in'),outId=prefix(id,'out');
  // +z down in the atlas: decreasing angle is counterclockwise traffic.
  const entryAngle=theta-BETA,exitAngle=theta+BETA,entryP=add(CENTER,dir(entryAngle),R),exitP=add(CENTER,dir(exitAngle),R);
  const ec=add(P,dir(theta-Math.PI/2),ENTRY_R),xc=add(P,dir(theta+Math.PI/2),ENTRY_R);
  const entry=arc(ec,ENTRY_R,theta+Math.PI/2,theta+Math.PI-BETA),exit=arc(xc,ENTRY_R,theta-Math.PI+BETA,theta-Math.PI/2);
  // Both endpoints are tangent to the shared analytic ring and merge point.
  if(len(entry.points[0],P)>1e-7||len(entry.points.at(-1),entryP)>1e-7||len(exit.points[0],exitP)>1e-7||len(exit.points.at(-1),P)>1e-7)throw Error('Roundabout tangent closure '+id);
  node(anchorId,anchor,y);node(mergeId,P);node(entryId,entryP);node(exitId,exitP);ringNodes.push({id:entryId,theta:mod(entryAngle)},{id:exitId,theta:mod(exitAngle)});
  newEdges.push({...physicalEdge(tailId,mergeId,anchorId,tail,tp,'tail',false),name:e.name},{...physicalEdge(inId,mergeId,entryId,entry,flat,'entry'),name:'Enter Hill Gate roundabout'},{...physicalEdge(outId,exitId,mergeId,exit,flat,'exit'),name:'Exit to '+e.name});
  const rest=out.slice(i),points=atStart?rest:[...rest].reverse();replaced.set(id,trimEdge(e,atStart,points,trim,profile,sample,anchorId,v));
  arms[id]={id,anchorId,mergeId,entryId,exitId,tailId,inId,outId,oldFrom:e.from,oldTo:e.to,oldLength:oldL,trim,anchorPhysical:distPoints(out.slice(0,i+1)),tailLength:tail.L,entryLength:entry.L,exitLength:exit.L,peakGrade:tp.peak*100};
 }
 ringNodes.sort((a,b)=>b.theta-a.theta);const ringNext={};for(let i=0;i<ringNodes.length;i++){const a=ringNodes[i],b=ringNodes[(i+1)%ringNodes.length],angle=b.theta>=a.theta?b.theta-TAU:b.theta,curve=arc(CENTER,R,a.theta,angle),id='hill-rb-ring-'+i;newEdges.push({...physicalEdge(id,a.id,b.id,curve,flat,'ring'),name:'Continue Hill Gate roundabout'});ringNext[a.id]={id,to:b.id,length:curve.L};}
 const startSegments={...graph.startSegments};delete startSegments[NODE];const freeStart=arms['greenfell-climb'].exitId;for(const arm of Object.values(arms))startSegments[arm.exitId]=arm.outId;
 return {...graph,nodes:[...graph.nodes.filter(n=>n.id!==NODE),...newNodes],segments:[...graph.segments.map(e=>replaced.get(e.id)??e),...newEdges],junctions:[...(graph.junctions??[]).filter(j=>j.id!==NODE),...newNodes.map(n=>({id:n.id,name:n.name,nativeDynamicJunction:true,hillRoundaboutNode:true}))],startSegments,hillGateRoundabout:{revision:HILL_ROUNDABOUT_REVISION,node:NODE,center:CENTER,radius:R,width:WIDTH,entryRadius:ENTRY_R,level:LEVEL,arms,ringNext,freeStart}};
}
function ringPath(plan,from,to){const path=[];let n=from;while(n!==to){const next=plan.ringNext[n];if(!next||path.length>=10)throw Error('Hill roundabout route disconnected');path.push(next.id);n=next.to;}return path;}
const armIn=a=>['-'+a.tailId,a.inId],armOut=a=>[a.outId,a.tailId];
export function migrateHillGateCircuit(graph,definition,{allowOpen=false}={}){
 const plan=graph.hillGateRoundabout;if(!plan||definition.hillRoundaboutMigrated)return definition;
 const edges=definition.edges,source=definition.start;if(!Array.isArray(edges)||!edges.length)return definition;
 if(definition.physicalGraphRoute||edges.some(t=>t.replace(/^-/,'').startsWith('hill-rb-'))||source?.startsWith('hill-rb-')){const affected=edges.some(t=>plan.arms[t.replace(/^-/,'')]||t.replace(/^-/,'').startsWith('hill-rb-'));return affected?{...definition,hillRoundaboutMigrated:true,courseRevision:HILL_ROUNDABOUT_REVISION,recordKey:definition.id+'@'+HILL_ROUNDABOUT_REVISION}:definition;}
 // Full measured/source Greenfell climb windows now use the same physical
 // roundabout exit/entry and retain their existing trial ID under revision 1.
 if(definition.mountainSlice){const w=definition.mountainSlice,a=plan.arms[w.edgeId];if(a){if(w.from!==0||w.to!==a.oldLength)throw Error('Hill roundabout source slice needs explicit station remap');const rev=edges[0].startsWith('-'),d={...definition,mountainSlice:undefined,sourceMountainSlice:w,edges:[(rev?'-':'')+a.id],start:rev?a.oldTo:a.oldFrom};return migrateHillGateCircuit(graph,d,{allowOpen});}}
 if(!edges.some(t=>plan.arms[t.replace(/^-/,'')]))return definition;
 const byId=new Map(graph.segments.map(e=>[e.id,e])),oldEndpoint=(id)=>{if(plan.arms[id])return {from:plan.arms[id].oldFrom,to:plan.arms[id].oldTo};const e=byId.get(id),p=e?.pineTrailheadSource;return p?{from:p.oldFrom,to:p.oldTo}:e;};let n=source;const occurrences=[];
 for(const t of edges){const rev=t.startsWith('-'),id=t.replace(/^-/,'');const e=oldEndpoint(id);if(!e)throw Error('Unknown source edge '+id);const from=rev?e.to:e.from,to=rev?e.from:e.to;if(from!==n)throw Error('Hill roundabout source itinerary disconnected at '+id);occurrences.push({t,id,from,to});n=to;}
 let start=source;const out=[],first=occurrences[0],last=occurrences.at(-1);if(source===NODE){const a=plan.arms[first.id];start=a.exitId;out.push(...armOut(a));}
 for(let i=0;i<occurrences.length;i++){const e=occurrences[i],next=occurrences[i+1];out.push(e.t);if(e.to!==NODE)continue;const a=plan.arms[e.id];out.push(...armIn(a));if(next){const b=plan.arms[next.id];out.push(...ringPath(plan,a.entryId,b.exitId),...armOut(b));}else if(!allowOpen&&source===NODE){const b=plan.arms[first.id];out.push(...ringPath(plan,a.entryId,b.exitId));}}
 return {...definition,start,edges:out,sourceStart:source,sourceEdges:edges,hillRoundaboutMigrated:true,courseRevision:HILL_ROUNDABOUT_REVISION,recordKey:definition.id+'@'+HILL_ROUNDABOUT_REVISION};
}

// Shared analytic source geometry; Hill Gate retains its exact original parameters.
export const roundaboutGeometryPrimitives=Object.freeze({cubic,arc,canonicalNodeHeights,sourceProfile,tailProfile});
