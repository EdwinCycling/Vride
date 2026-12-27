// HOLD design-only planning tool; never imported by ride.html or shipped by Netlify.
// A pair of new gravel turning lanes on the fictional Pine world geometry.
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {estimateRideEta} from '../assets/route-eta.mjs';
import {pathToFileURL} from 'node:url';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
const E='east-bay-to-pine-trailhead',T='pine-hollow-mtb',H='pine-trailhead-to-hill',N=60;
const specs=[{id:'pine-revision-east-turn',a:E,b:T,ka:.35,kb:.5,from:'pine-revision-east-road',to:'pine-revision-trail-in'},
 {id:'pine-revision-west-turn',a:T,b:H,ka:.5,kb:.35,from:'pine-revision-trail-out',to:'pine-revision-hill-road'}];
const splits={
 [E]:[{suffix:'main',to:specs[0].from},{suffix:'stem',from:specs[0].from}],
 [T]:[{suffix:'entry',to:specs[0].to},{suffix:'body',from:specs[0].to,to:specs[1].from},{suffix:'exit',from:specs[1].from}],
 [H]:[{suffix:'stem',to:specs[1].to},{suffix:'main',from:specs[1].to}]
};
const sub=(a,b)=>a.map((v,i)=>v-b[i]),norm=a=>Math.hypot(...a),unit=a=>a.map(v=>v/(norm(a)||1)),add=(a,b,k)=>a.map((v,i)=>v+k*b[i]),cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const angle=(a,b)=>Math.abs(Math.atan2(cross(a,b),a[0]*b[0]+a[1]*b[1]))*180/Math.PI;
const sampler=edge=>{const f=createPolylineSampler(edge.mapPoints);return m=>f(m/edge.lengthMeters);};
const tangent=(f,m)=>unit(sub(f(m+.25),f(m-.25)));
const slope=(h,m)=>(h(m+.05)-h(m-.05))/.1;
const dist=(a,b)=>norm(sub(a,b));
function cutPoints(e,from,to){const xy=sampler(e),along=[0];for(let i=1;i<e.mapPoints.length;i++)along.push(along.at(-1)+dist(e.mapPoints[i],e.mapPoints[i-1]));const L=along.at(-1),a=from/e.lengthMeters*L,b=to/e.lengthMeters*L;return [xy(from),...e.mapPoints.filter((_,i)=>along[i]>a+1e-8&&along[i]<b-1e-8),xy(to)];}
function cutProfile(e,h,from,to){return [[0,h(from)],...e.elevationProfile.filter(p=>p[0]>from+1e-8&&p[0]<to-1e-8).map(([m,y])=>[m-from,y]),[to-from,h(to)]];}
function nearestCross(p,q,a,b){const u=sub(q,p),v=sub(b,a),d=cross(u,v);if(Math.abs(d)<1e-9)return null;const t=cross(sub(a,p),v)/d,s=cross(sub(a,p),u)/d;return t>=0&&t<=1&&s>=0&&s<=1?t:null;}
function buildArc(spec,edges,h,indices,other,allIndex){
 const a=edges.get(spec.a),b=edges.get(spec.b),A=sampler(a),B=sampler(b),am=a.lengthMeters-N,bm=N,p0=A(am),p3=B(bm),ta=tangent(A,am),tb=tangent(B,bm),chord=dist(p0,p3),p1=add(p0,ta,chord*spec.ka),p2=add(p3,tb,-chord*spec.kb);
 let arcLengthM=0,minRadiusM=Infinity,previous=p0,points=[];const count=600;
 for(let i=0;i<=count;i++){const t=i/count,k=1-t,p=p0.map((v,j)=>k**3*v+3*k*k*t*p1[j]+3*k*t*t*p2[j]+t**3*p3[j]),d=p0.map((v,j)=>3*(k*k*(p1[j]-v)+2*k*t*(p2[j]-p1[j])+t*t*(p3[j]-p2[j]))),dd=p0.map((v,j)=>6*(k*(p2[j]-2*p1[j]+v)+t*(p3[j]-2*p2[j]+p1[j])));minRadiusM=Math.min(minRadiusM,norm(d)**3/Math.max(1e-10,Math.abs(cross(d,dd))));arcLengthM+=dist(p,previous);points.push({p,m:arcLengthM});previous=p;}
 const startY=h(a,am),endY=h(b,bm),sg=slope(m=>h(a,m),am),eg=slope(m=>h(b,m),bm),y=m=>{const t=m/arcLengthM,t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*startY+(t3-2*t2+t)*arcLengthM*sg+(-2*t3+3*t2)*endY+(t3-t2)*arcLengthM*eg;};
 const profile=Array.from({length:Math.ceil(arcLengthM)+1},(_,i)=>{const m=arcLengthM*i/Math.ceil(arcLengthM);return [m,i===Math.ceil(arcLengthM)?endY:y(m)];});
 const sampled=createElevationProfileSampler(profile),maxGradePercent=Math.max(...profile.slice(1).map(([m],i)=>Math.abs((sampled(m)-sampled(profile[i][0]))/(m-profile[i][0])*100))),entryTurnDeg=angle(ta,unit(sub(points[1].p,p0))),exitTurnDeg=angle(tb,unit(sub(p3,points.at(-2).p)));
 let mergeEntryM=0,mergeExitM=0,foreignM=Infinity,centralM=Infinity,unapprovedIntersections=0;
 const widthGap=id=>id===T?3:5.7;
 for(const {p,m} of points){const n=other.nearest(p[0],p[1],20);if(n)foreignM=Math.min(foreignM,n.d);for(const [id,index] of indices){const n=index.nearest(p[0],p[1],20);if(!n)continue;const gap=widthGap(id);if(n.d>=gap)continue;if(id===a.id&&m<arcLengthM*.35)mergeEntryM=Math.max(mergeEntryM,m);else if(id===b.id&&arcLengthM-m<arcLengthM*.35)mergeExitM=Math.max(mergeExitM,arcLengthM-m);else unapprovedIntersections++;}}
 // Check actual planar intersections, independent of sample-distance clearance.
 // A shared endpoint or clipping of an intentional merge is not a new crossing.
 for(let i=1;i<points.length;i++){const u=points[i-1],v=points[i];for(const k of allIndex.queryRect(Math.min(u.p[0],v.p[0])-.01,Math.min(u.p[1],v.p[1])-.01,Math.max(u.p[0],v.p[0])+.01,Math.max(u.p[1],v.p[1])+.01)){const p=allIndex.points[k],q=allIndex.points[k+1];if(!q||p.segmentId!==q.segmentId)continue;const t=nearestCross(u.p,v.p,[p.x,p.z],[q.x,q.z]);if(t===null)continue;const m=u.m+(v.m-u.m)*t;if(!(p.segmentId===a.id&&m<=mergeEntryM+.5||p.segmentId===b.id&&arcLengthM-m<=mergeExitM+.5))unapprovedIntersections++;}}
 for(const {p,m} of points){if(m<=mergeEntryM+.5||arcLengthM-m<=mergeExitM+.5)continue;for(const [id,index] of indices){const n=index.nearest(p[0],p[1],20);if(n)centralM=Math.min(centralM,n.d-widthGap(id));}}
 const centerline=points.map(v=>v.p),segment={id:spec.id,name:'Pine Hollow fictional rounded gravel bypass',kind:'connector',from:spec.from,to:spec.to,lengthMeters:arcLengthM,mapPoints:centerline,elevationProfile:profile,profileBaseMeters:startY,source:'HOLD fictional virtual network revision',revisionOnly:true};
 return {id:spec.id,a:a.id,b:b.id,arcLengthM,minRadiusM,entryTurnDeg,exitTurnDeg,maxGradePercent,gradeEntryErrorPP:Math.abs((sampled(.01)-sampled(0))/.01-sg)*100,gradeExitErrorPP:Math.abs((sampled(arcLengthM)-sampled(arcLengthM-.01))/.01-eg)*100,distanceDeltaM:arcLengthM-2*N,anchors:{incoming:am,outgoing:bm,startY,endY,entryGradePP:sg*100,exitGradePP:eg*100},control:[p0,p1,p2,p3],clearance:{foreignM:Number.isFinite(foreignM)?foreignM:null,centralMarginM:Number.isFinite(centralM)?centralM:null,mergeEntryM,mergeExitM,centralIndependentM:arcLengthM-mergeEntryM-mergeExitM,unapprovedIntersections},segment};
}
const negate=s=>s[0]==='-'?s.slice(1):'-'+s;
const fromOf=(token,map)=>token[0]==='-'?map.get(token.slice(1)).to:map.get(token).from;
function routeEta(compiled){const p=[];for(const leg of compiled.profileLegs){const n=Math.max(1,Math.ceil(leg.lengthMeters/25));for(let i=0;i<n;i++){const m=leg.lengthMeters*i/n,y=leg.sampleElevation(leg.reverse?leg.lengthMeters-m:m);p.push({distanceM:leg.startMeters+m,elevationM:y,surface:leg.edge.kind==='trail'?'mtb':leg.edge.revisionOnly&&leg.edge.id.includes('turn')?'gravel':'road'});}}const l=compiled.profileLegs.at(-1);p.push({distanceM:compiled.distanceMeters,elevationM:l.sampleElevation(l.reverse?0:l.lengthMeters)});return estimateRideEta({profile:p,distanceMeters:compiled.distanceMeters}).estimatedSeconds;}
export function planPineJunctionRevision(graph,{includeRuntimeDraft=false}={}){
 const edges=new Map(graph.segments.map(e=>[e.id,e])),cache=new WeakMap(),samplerH=e=>{if(!cache.has(e))cache.set(e,createElevationProfileSampler(e.elevationProfile));return cache.get(e);},h=(e,m)=>samplerH(e)(m),samples=makeRoadSamples(graph.segments,(profile,m)=>{const k=graph.segments.find(e=>e.elevationProfile===profile);return k?h(k,m):createElevationProfileSampler(profile)(m);}),ids=[E,T,H],indices=new Map(ids.map(id=>[id,makeRoadIndex(samples.filter(p=>p.segmentId===id))])),other=makeRoadIndex(samples.filter(p=>!ids.includes(p.segmentId))),allIndex=makeRoadIndex(samples);
 const connectors=specs.map(s=>buildArc(s,edges,h,indices,other,allIndex));let connectorSeparationM=Infinity;for(const p of connectors[0].segment.mapPoints)for(const q of connectors[1].segment.mapPoints)connectorSeparationM=Math.min(connectorSeparationM,dist(p,q));
 const nodes=[...graph.nodes],segments=graph.segments.filter(e=>!ids.includes(e.id)),expanded=new Map();
 for(const id of ids){const e=edges.get(id),marks=id===E?[0,e.lengthMeters-N,e.lengthMeters]:id===H?[0,N,e.lengthMeters]:[0,N,e.lengthMeters-N,e.lengthMeters];const list=[];for(let i=0;i<marks.length-1;i++){const spec=splits[id][i],s=marks[i],t=marks[i+1],newId=`pine-revision-${id}-${spec.suffix}`,from=spec.from??e.from,to=spec.to??e.to,pts=cutPoints(e,s,t),profile=cutProfile(e,samplerH(e),s,t);for(const [nodeId,xy,y] of [[from,pts[0],profile[0][1]],[to,pts.at(-1),profile.at(-1)[1]]])if(!nodes.some(n=>n.id===nodeId))nodes.push({id:nodeId,name:'Pine Hollow revised junction',x:xy[0],y:xy[1],elevationMeters:y,kind:'junction'});segments.push({...e,id:newId,from,to,lengthMeters:t-s,mapPoints:pts,elevationProfile:profile,profileBaseMeters:profile[0][1],revisionOnly:true,revisionParent:id,revisionStationFrom:s,logicalOnly:true,surfaceSource:{id,from:s/e.lengthMeters,to:t/e.lengthMeters}});list.push(newId);}expanded.set(id,list);}
 segments.push(...connectors.map(a=>a.segment));const draftEdges=new Map(segments.map(e=>[e.id,e]));
 // The physical originals stay intact; logical slicing references original surface ownership.
 const remap=(id,node,reverse=false)=>{const list=expanded.get(id);if(!list)return id;return (reverse?[...list].reverse():list).find(x=>{const e=draftEdges.get(x);return e.from===node||e.to===node;});};
 const dynamicNodes=new Set(["pine-trailhead",...connectors.flatMap(x=>[x.segment.from,x.segment.to])]);
 const junctions=(graph.junctions??[]).map(j=>({...j,...(dynamicNodes.has(j.id)?{nativeDynamicJunction:true}:{}),...Object.fromEntries(['branches','reverseBranches'].filter(k=>j[k]).map(k=>[k,j[k].map(b=>({...b,edge:remap(b.edge,j.id,k==='reverseBranches')}))]))}));
 for(const id of dynamicNodes){if(junctions.some(j=>j.id===id))continue;const incident=segments.filter(e=>e.from===id||e.to===id);junctions.push({id,name:'Pine revised turning lane',nativeDynamicJunction:true,branches:incident.map((e,i)=>({edge:e.id,label:e.name,side:i===0?'left':i===1?'straight':'right',default:!e.id.endsWith('-turn')&&i===0}))});}
 const startSegments=Object.fromEntries(Object.entries(graph.startSegments??{}).map(([node,id])=>[node,remap(id,node)]));
 const draft={...graph,nodes,segments,junctions,startSegments};
 const [east,entry,exit,hill]=[expanded.get(E)[1],expanded.get(T)[0],expanded.get(T)[2],expanded.get(H)[0]];
 const pairs=new Map([[`${east}|${entry}`,specs[0].id],[`${exit}|${hill}`,specs[1].id],[`${negate(entry)}|${negate(east)}`,negate(specs[0].id)],[`${negate(hill)}|${negate(exit)}`,negate(specs[1].id)]]);
 function migrate(route,open=false){let tokens=route.edges.flatMap(token=>{const rev=token.startsWith('-'),id=rev?token.slice(1):token,list=expanded.get(id);return list?(rev?[...list].reverse().map(negate):list):[token];}),start=route.start;const replacements=[];
  if(!open&&tokens.length>1){const join=pairs.get(`${tokens.at(-1)}|${tokens[0]}`);if(join){tokens=[...tokens.slice(1,-1),join];start=fromOf(tokens[0],draftEdges);replacements.push(join);}}
  const output=[];for(let i=0;i<tokens.length;i++){const joint=pairs.get(`${tokens[i]}|${tokens[i+1]}`);if(joint){output.push(joint);replacements.push(joint);i++;}else output.push(tokens[i]);}
  const candidate={...route,start,edges:output},old=open?compileWorldTimeTrial(graph,route):compileWorldCircuit(graph,route,{includeProfileLegs:true}),fresh=open?compileWorldTimeTrial(draft,candidate):compileWorldCircuit(draft,candidate,{includeProfileLegs:true});const changed=replacements.length>0;
  return {id:route.id,oldName:route.name,newName:candidate.name,oldStart:route.start,newStart:start,closed:fresh.closed,oldDistanceM:old.distanceMeters,newDistanceM:fresh.distanceMeters,distanceDeltaM:fresh.distanceMeters-old.distanceMeters,oldAscentM:old.ascentMeters,newAscentM:fresh.ascentMeters,oldEtaDefaultSeconds:changed?routeEta(old):null,newEtaDefaultSeconds:changed?routeEta(fresh):null,replacements,edges:output};
 }
 return {...(includeRuntimeDraft?{runtimeDraft:{graph:draft,physicalGraph:{...graph,nodes,segments:[...graph.segments,...connectors.map(x=>x.segment)]}}}:{}),status:'HOLD',runtimeEnabled:false,source:'Authored fictional revision, no GPX or production claim',connectors,connectorSeparationM,circuits:WORLD_CIRCUITS.map(c=>migrate(c)),timeTrials:WORLD_TIME_TRIALS.map(t=>migrate(t,true)),proposedNodes:nodes.filter(n=>!graph.nodes.some(o=>o.id===n.id)),draftEdges:segments.filter(e=>e.revisionOnly).map(e=>({id:e.id,from:e.from,to:e.to,lengthMeters:e.lengthMeters,parent:e.revisionParent,stationFrom:e.revisionStationFrom})),blocked:['actual terrain fit and mesh support','joint pavement merge ownership and z-fighting check','runtime free-ride choice remap/route station owners','browser F/R and actual route picker cache/ETA/segment migration']};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const result=planPineJunctionRevision(buildWorldRouteGeometry(WORLD_MAP_GRAPH));console.log(JSON.stringify(result,null,2));}
