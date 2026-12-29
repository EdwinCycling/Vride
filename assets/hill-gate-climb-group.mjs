// Directed physical climb grouping for the guarded Hill Gate graph. A climb
// is not a new ride segment: it is a view over the exact existing road legs.
const cached=new WeakMap(),EPS=1e-5,cap=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function height(edge,m){if(edge.canonicalElevationAt)return edge.canonicalElevationAt(m);if(edge.nativePoseAt)return edge.nativePoseAt(m).y;const p=edge.elevationProfile;let i=1;while(i<p.length-1&&p[i][0]<m)i++;const a=p[i-1],b=p[i],f=cap((m-a[0])/(b[0]-a[0]||1),0,1);return a[1]+(b[1]-a[1])*f;}
export function hillGateClimbGroups(graph){if(!graph?.hillGateRoundabout)return [];if(cached.has(graph))return cached.get(graph);const plan=graph.hillGateRoundabout,edges=new Map(graph.segments.map(e=>[e.id,e])),groups=[];
 for(const a of Object.values(plan.arms)){const src=edges.get(a.id),meta=src.hillRoundaboutSource,original=meta?.sourceClimb;if(!original||Math.abs(original.startMeters)>EPS||Math.abs(original.summitMeters-meta.originalLengthMeters)>EPS)continue;
  // Full directed authored climbs only. A partial climb window must have its
  // own explicit source mapping instead of being silently extended.
  const steps=a.oldFrom===plan.node?[{edgeId:a.outId,reverse:false},{edgeId:a.tailId,reverse:false},{edgeId:a.id,reverse:false}]:[{edgeId:a.id,reverse:false},{edgeId:a.tailId,reverse:true},{edgeId:a.inId,reverse:false}];let offset=0;
  for(const s of steps){const e=edges.get(s.edgeId);s.offset=offset;s.lengthMeters=e.lengthMeters;s.fromNodeId=s.reverse?e.to:e.from;s.toNodeId=s.reverse?e.from:e.to;offset+=s.lengthMeters;}
  const sample=m=>{m=cap(m,0,offset);const s=steps.find(s=>m<=s.offset+s.lengthMeters+EPS)??steps.at(-1),local=cap(m-s.offset,0,s.lengthMeters);return height(edges.get(s.edgeId),s.reverse?s.lengthMeters-local:local);};const profile=[];
  for(const s of steps){const n=Math.max(2,Math.ceil(s.lengthMeters/10));for(let i=profile.length?1:0;i<=n;i++){const m=s.offset+s.lengthMeters*i/n;profile.push([m,sample(m)]);}}const ascent=profile.slice(1).reduce((sum,p,i)=>sum+Math.max(0,p[1]-profile[i][1]),0);if(!(ascent>0&&sample(offset)>sample(0)))continue;
  const id='hill-gate-climb-'+a.id,profileKey=[plan.revision,id,offset.toFixed(5),ascent.toFixed(5)].join(':');const climb={...original,id,segmentId:a.id,direction:'forward',startMeters:0,summitMeters:offset,lengthMeters:offset,ascentMeters:ascent,summitElevationMeters:sample(offset),profileKey,courseRevision:plan.revision};groups.push({id,steps,climb,profile,sample,segment:{id,to:steps.at(-1).toNodeId,lengthMeters:offset,elevationProfile:profile}});
 }
 cached.set(graph,groups);return groups;
}
function same(s,l){return s.edgeId===l.edgeId&&s.reverse===!!l.reverse;}
export function hillGateRouteClimbs(graph,legs=[]){const groups=hillGateClimbGroups(graph);if(!groups.length||!legs.length)return [];const edges=new Map(graph.segments.map(e=>[e.id,e])),length=l=>Math.min(edges.get(l.edgeId)?.lengthMeters??0,l.routeLengthMeters??Infinity),events=[];let routeM=0;
 for(let i=0;i<legs.length;i++){const leg=legs[i],L=length(leg),group=groups.find(g=>g.steps.some(s=>same(s,leg)));if(!group){routeM+=L;continue;}const startStep=group.steps.findIndex(s=>same(s,leg)),groupStart=group.steps[startStep].offset,consumed=[];let n=i,k=startStep,end=routeM,groupEnd=groupStart;
  while(n<legs.length&&k<group.steps.length&&same(group.steps[k],legs[n])){const s=group.steps[k],extent=length(legs[n]);consumed.push(n);end+=extent;groupEnd=s.offset+extent;n++;k++;if(extent<s.lengthMeters-EPS)break;}
  const full=groupStart<EPS&&groupEnd>=group.climb.lengthMeters-EPS,courseAscent=group.profile.filter(([m])=>m>groupStart&&m<groupEnd).map(p=>p[1]),ys=[group.sample(groupStart),...courseAscent,group.sample(groupEnd)],ascentMeters=ys.slice(1).reduce((sum,y,j)=>sum+Math.max(0,y-ys[j]),0);if(end>routeM+EPS)events.push({id:group.id,name:full?group.climb.name:group.climb.name+' · partial',...(full?{category:group.climb.category,categoryStatus:group.climb.categoryStatus,profileKey:group.climb.profileKey}:{}),start:routeM,end,lengthMeters:end-routeM,ascentMeters,courseRevision:group.climb.courseRevision,fullCourse:full,consumedLegIndices:consumed,groupStart,groupEnd});i=n-1;routeM=end;
 }
 return events;
}
export function hillGateClimbLocation(graph,state){if(!state)return null;for(const group of hillGateClimbGroups(graph)){const step=group.steps.find(s=>s.edgeId===state.segmentId&&s.fromNodeId===state.fromNodeId&&s.toNodeId===state.toNodeId);if(step){const distance=step.offset+cap(state.segmentProgressMeters,0,step.lengthMeters);return {group,step,distance,globalStart:state.progressMeters-distance};}}return null;}
// Tracks one directed attempt across physical legs. Starting partway through
// is displayed but cannot create a full-course record; a seek or U-turn
// invalidates continuity. Exact summit crossing is emitted only once.
export function createHillGateClimbTracker(graph,{maxStep=100}={}){let previous=null,active=null,completed=null;const reset=()=>{previous=active=completed=null;};
 return {reset,tick(state,elapsed){if(!state||!Number.isFinite(state.progressMeters)||!Number.isFinite(elapsed)){reset();return {active:null,finished:null,handled:false};}const m=state.progressMeters,loc=hillGateClimbLocation(graph,state),delta=previous?m-previous.m:0,continuous=!!previous&&delta>=-EPS&&delta<=maxStep&&elapsed>=previous.t;let finished=null;
  if(active){const sameGroup=loc?.group.id===active.group.id&&Math.abs(loc.globalStart-active.start)<.001;const finish=active.start+active.group.climb.lengthMeters;
   if(continuous&&previous.m<finish+EPS&&m>=finish-EPS&&(sameGroup||!loc)){const t=delta>EPS?previous.t+(elapsed-previous.t)*cap((finish-previous.m)/delta,0,1):elapsed;finished={...active,distance:active.group.climb.lengthMeters,endedElapsed:t};completed={id:active.group.id,start:active.start};active=null;}
   else if(!continuous||!sameGroup)active=null;
  }
  if(loc&&!active&&!(completed?.id===loc.group.id&&Math.abs(completed.start-loc.globalStart)<.001)){const crossed=continuous&&previous.m<=loc.globalStart+EPS&&m>=loc.globalStart-EPS,atStart=loc.distance<=.05;const eligible=crossed||atStart;const t=crossed&&delta>EPS?previous.t+(elapsed-previous.t)*cap((loc.globalStart-previous.m)/delta,0,1):elapsed;active={group:loc.group,start:loc.globalStart,distance:loc.distance,startDistance:eligible?0:loc.distance,startedElapsed:t,eligible};}
  if(active&&loc)active.distance=Math.max(active.distance,loc.distance);previous={m,t:elapsed};return {active,finished,handled:!!loc||!!finished};
 }};
}
