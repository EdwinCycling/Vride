import {createElevationProfileSampler} from './world-route-runtime.js?v=45';
import {getPienzaClimbs,getConnectorClimbs} from './ride-climb-records.js?v=19';
import {getFlandersClimbs} from './flanders-climbs.mjs';
import {hillGateRouteClimbs} from './hill-gate-climb-group.mjs?v=1';
import {PROFILE_CLIMB_RULES,detectProfileRises,profileHash} from './profile-climb-rises.mjs?v=1';

// Short profile climbs supplement the existing named, timed climbs. A 4 m
// descent separates hills; smaller undulations remain part of the same climb.
// The shorter tier requires a sustained, steeper rise to reject small ripples.
export {PROFILE_CLIMB_RULES,detectProfileRises};
const EPS=1e-6,cap=(v,a,b)=>Math.max(a,Math.min(b,v));
const samplesByEdge=new WeakMap();
function elevationFor(edge){
  if(samplesByEdge.has(edge))return samplesByEdge.get(edge);
  const f=edge.canonicalElevationAt??(edge.nativePoseAt?(m=>edge.nativePoseAt(m).y):
    edge.elevationProfile?.length>=2?createElevationProfileSampler(edge.elevationProfile):null);
  samplesByEdge.set(edge,f);return f;
}

/** Compile the same directed physical legs used by a world itinerary.
 * Existing authored gates retain their identities and take precedence. */
export function worldClimbCoverage(graph,legs,{loop=false}={}){
  const edges=new Map((graph?.segments??[]).map(e=>[e.id,e])),parts=[],named=[];
  let distance=0;
  for(const [index,leg] of (legs??[]).entries()){
    const edge=edges.get(leg.edgeId),length=Math.min(edge?.lengthMeters??0,leg.routeLengthMeters??Infinity);
    if(!edge||!(length>0))continue;
    const reverse=!!leg.reverse,dir=reverse?'reverse':'forward',offset=distance;
    const sample=elevationFor(edge);
    if(!sample){parts.push({offset,length,edge,reverse,sample:null});distance+=length;continue;}
    parts.push({offset,length,edge,reverse,sample});
    const authored=[...(!reverse&&edge.climb?[edge.climb]:[]),
      ...getPienzaClimbs(edge,dir),...getConnectorClimbs(edge,dir),...getFlandersClimbs(edge,dir)];
    for(const c of authored){
      const start=c.startMeters,end=c.summitMeters;
      if(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end<=length+EPS&&end>start)
        named.push({...c,start:offset+start,end:offset+end,legIndex:index,sourceKind:c.sourceKind??'authored'});
    }
    distance+=length;
  }
  for(const c of hillGateRouteClimbs(graph,legs??[]))
    named.push({...c,start:c.start,end:c.end,sourceKind:'authored-group'});
  const ranges=named.map(c=>[c.start,c.end]).sort((a,b)=>a[0]-b[0]);
  const at=(part,m)=>part.sample(part.reverse?part.edge.lengthMeters-cap(m-part.offset,0,part.length):cap(m-part.offset,0,part.length));
  const sections=[];let section=[];
  const flush=()=>{if(section.length>1)sections.push(section);section=[];};
  for(const part of parts){
    if(!part.sample){flush();continue;}
    const end=part.offset+part.length,step=PROFILE_CLIMB_RULES.step;
    const stations=[part.offset,end];
    // Anchor samples to the physical edge, so the same climb has the same
    // foot, summit and record identity in every itinerary using that edge.
    for(let d=step;d<part.edge.lengthMeters;d+=step){
      const local=part.reverse?part.edge.lengthMeters-d:d;
      if(local>EPS&&local<part.length-EPS)stations.push(part.offset+local);
    }
    for(const [a,b] of ranges)for(const d of [a,b])if(d>part.offset+EPS&&d<end-EPS)stations.push(d);
    stations.sort((a,b)=>a-b);
    for(const m of [...new Set(stations)]){
      const y=at(part,m);
      if(!Number.isFinite(y)){flush();continue;}
      // Do not bridge a missing or discontinuous physical profile.
      if(section.length&&Math.abs(section.at(-1)[0]-m)<EPS){
        if(Math.abs(section.at(-1)[1]-y)>.5){flush();section.push([m,y]);}
        continue;
      }
      if(section.length&&ranges.some(([a,b])=>(section.at(-1)[0]+m)/2>a-EPS&&(section.at(-1)[0]+m)/2<b+EPS)){flush();}
      section.push([m,y]);
    }
  }
  flush();
  const generated=[];
  for(const points of sections)for(const rise of detectProfileRises(points)){
    if(ranges.some(([a,b])=>rise.startMeters<b-EPS&&rise.summitMeters>a+EPS))continue;
    const touched=parts.filter(p=>p.offset<rise.summitMeters-EPS&&p.offset+p.length>rise.startMeters+EPS);
    const profile=points.filter(([m])=>m>=rise.startMeters-EPS&&m<=rise.summitMeters+EPS)
      .map(([m,y])=>[+(m-rise.startMeters).toFixed(3),+y.toFixed(3)]);
    const signature=touched.map(p=>[p.edge.id,p.reverse,...[rise.startMeters,rise.summitMeters].map(m=>{
      const local=cap(m-p.offset,0,p.length);return (p.reverse?p.edge.lengthMeters-local:local).toFixed(3);
    })].join(':')).join('|');
    const key='terrain-climb-v1:'+profileHash(signature+':'+JSON.stringify(profile));
    const principal=touched.reduce((best,p)=>{
      const a=Math.max(rise.startMeters,p.offset),b=Math.min(rise.summitMeters,p.offset+p.length);
      const gain=at(p,b)-at(p,a);
      return !best||gain>best.gain?{part:p,gain}:best;
    },null);
    if(!principal)continue;
    generated.push({...rise,id:key,name:principal.part.edge.name||principal.part.edge.id,
      sourceKind:'terrain-profile',category:null,profileKey:key,profile});
  }
  return {distanceMeters:distance,loop,named,generated};
}

/** Track route-distance gates through leg boundaries and laps. Only an
 * uninterrupted crossing of the foot and summit produces a record. */
export function createProfileClimbTracker(plan,{previewMeters=200,maxStep=100}={}){
  let previous=null,active=null,lastFinished=null;
  const reset=()=>{previous=active=lastFinished=null;};
  const blank=()=>({active:null,upcoming:null,finished:null});
  return {reset,tick(progress,elapsed){
    if(!Number.isFinite(progress)||!Number.isFinite(elapsed)||progress<0){reset();return blank();}
    const length=plan.distanceMeters,loop=plan.loop&&length>0;
    if(!loop&&progress>length+EPS){reset();return blank();}
    const lap=loop?Math.floor(progress/length):0,base=lap*length;
    const events=(loop&&lap>0?[base-length,base,base+length]:[base,...(loop?[base+length]:[])])
      .flatMap(b=>plan.generated.map(c=>({climb:c,start:b+c.startMeters,end:b+c.summitMeters,lap:loop?Math.round(b/length)+1:1})));
    const delta=previous?progress-previous.progress:0;
    const continuous=!!previous&&delta>=0&&delta<=maxStep&&elapsed>=previous.elapsed;
    let finished=null;
    const crossTime=m=>continuous&&delta>0?previous.elapsed+(elapsed-previous.elapsed)*cap((m-previous.progress)/delta,0,1):elapsed;
    if(!continuous)active=null;
    if(active){
      if(previous.progress<active.end+EPS&&progress>=active.end-EPS){
        if(active.eligible){finished={...active,endedElapsed:crossTime(active.end),elapsedSeconds:Math.max(0,crossTime(active.end)-active.startedElapsed)};lastFinished=finished;}
        active=null;
      }else if(progress<active.start||progress>active.end)active=null;
    }
    // A valid update can cross both gates of a short climb between frames.
    if(!active&&!finished&&continuous&&delta>0){
      const e=events.find(e=>previous.progress<=e.start&&progress>=e.end);
      if(e){const startedElapsed=crossTime(e.start),endedElapsed=crossTime(e.end);
        finished={...e,eligible:true,startedElapsed,endedElapsed,elapsedSeconds:Math.max(0,endedElapsed-startedElapsed)};lastFinished=finished;}
    }
    if(!active){
      const e=events.find(e=>progress>=e.start-EPS&&progress<e.end-EPS);
      if(e&&!(lastFinished?.start===e.start&&lastFinished?.climb.id===e.climb.id)){
        const crossed=continuous&&previous.progress<=e.start+EPS&&progress>=e.start-EPS;
        const atStart=Math.abs(progress-e.start)<.05;
        active={...e,eligible:crossed||atStart,startedElapsed:crossed?crossTime(e.start):elapsed};
      }
    }
    const next=events.filter(e=>e.start>=progress&&e.start-progress<=previewMeters).sort((a,b)=>a.start-b.start)[0];
    const result={active:active?{...active,distanceMeters:cap(progress-active.start,0,active.end-active.start),elapsedSeconds:Math.max(0,elapsed-active.startedElapsed)}:null,
      upcoming:next?{...next,distanceMeters:next.start-progress}:null,finished};
    previous={progress,elapsed};return result;
  }};
}

export function profileClimbGain(climb,distance){
  const p=climb?.profile;if(!p?.length||!Number.isFinite(distance))return null;
  const d=cap(distance,0,climb.lengthMeters);
  let lo=0,hi=p.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(p[m][0]<d)lo=m;else hi=m;}
  const [a,y]=p[lo],[b,z]=p[hi],height=y+(z-y)*cap((d-a)/(b-a||1),0,1);
  return Math.max(0,height-p[0][1]);
}
