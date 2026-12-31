import {localPoint,overlaps,stableHash} from '../placement-engine.mjs';
import {isHistoricHerriotEdge} from '../placement-era.mjs';

const PREFIX='yorkshire.1940.';
const MAX_EVENTS=3,MIN_GAP=1400,STEP=.5,UP=16;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const assetNames={pass:'seven',frontage:'resident',crossing:'visitor',dog:'collie',bird:'curlew'};
const required=['ground','surfaceAt','roadDistance','protectedAt','obstacleAt','ownerAt',
  'siteAt','airClearAt','trafficClearAt','edgeInfo','riderOffsetAt'];

// Encounters are opt-in. The same scenery may continue to exist in any mode.
export function allowsHerriotEncounters(s){
  return s?.mode==='single'&&s.peloton===false&&s.live===false&&s.activity==='free-ride'&&s.paused===false;
}

function roadFrame(at,s,lo,hi){
  if(!Number.isFinite(s)||s<lo||s>hi)return null;
  const p=at(s),a=at(Math.max(lo,s-.2)),b=at(Math.min(hi,s+.2));
  if(!p||!a||!b||a.segmentId!==p.segmentId||b.segmentId!==p.segmentId||
     ![p.x,p.y,p.z,a.x,a.z,b.x,b.z].every(Number.isFinite))return null;
  const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
  if(n<.01)return null;
  return {...p,yaw:Math.atan2(dx,dz),tx:dx/n,tz:dz/n};
}
// Positive lateral is the rider's right, with local +Z forward.
function offset(f,lateral){return {x:f.x+f.tz*lateral,z:f.z-f.tx*lateral};}
function corners(frame,spec,visit){
  const nx=Math.max(2,Math.ceil(spec.width/STEP)),nz=Math.max(2,Math.ceil(spec.depth/STEP));
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    const p=localPoint(frame,(i/nx-.5)*spec.width,(j/nz-.5)*spec.depth);
    if(!visit(p.x,p.z,i,j))return false;
  }
  return true;
}
function bounds(item){
  const w=item.spec.width,d=item.spec.depth;
  return {x:item.x,z:item.z,y:item.y,yaw:item.yaw,width:w,depth:d,height:item.spec.height,
    kind:'herriot-encounter-sweep',objectId:item.eventId};
}
function conflict(index,box,ignore){
  return index.query(box,.2).some(b=>b.objectId!==ignore&&overlaps(b,box,.2));
}
function sourceLegs(route,env){
  if(!route||!Array.isArray(route.legs)||!route.legs.length||!Number.isFinite(route.distanceMeters)||
     route.distanceMeters<=0||typeof route.id!=='string')return null;
  let start=0,node=route.start;const legs=[];
  for(const l of route.legs){
    const e=env.edgeInfo(l.edgeId);
    if(!e||typeof l.reverse!=='boolean'||l.fromNodeId!==node||
       !Number.isFinite(e.lengthMeters)||e.lengthMeters<=0||
       (l.routeLengthMeters!==undefined&&Math.abs(l.routeLengthMeters-e.lengthMeters)>.01))return null;
    legs.push({edge:l.edgeId,reverse:l.reverse,start,length:e.lengthMeters,width:e.roadWidthMeters});
    start+=e.lengthMeters;node=l.toNodeId;
  }
  return Math.abs(start-route.distanceMeters)<.02?legs:null;
}
function sourceSite(env,x,z,kind,edge){
  const s=env.siteAt(x,z,kind,edge);
  return s&&s.approved===true&&typeof s.id==='string'&&s.id&&typeof s.kind==='string'?s:null;
}
function makeSpec(manifest,name){
  const a=manifest?.assets?.find(a=>a.id===PREFIX+name);
  if(!a||!Array.isArray(a.clearance)||a.clearance.length!==3||!a.clearance.every(v=>Number.isFinite(v)&&v>0)||
     !Array.isArray(a.size)||!a.size.every(v=>Number.isFinite(v)&&v>0)||!(a.maxSlopePct>0))return null;
  return {id:a.id,name,width:a.clearance[0],depth:a.clearance[1],height:a.clearance[2],
    bodyWidth:a.size[0],maxGrade:a.maxSlopePct/100};
}

// Every point is checked against the actual surface and the shared index.
// Nothing is reserved until the complete sweep has passed.
function surveyPath(raw,env,spec,meta){
  const points=[],boxes=[];let total=0,last=null,lastSurface=null;
  for(let i=0;i<raw.length;i++){
    const p=raw[i];
    if(!p||![p.x,p.z,p.yaw,p.station].every(Number.isFinite))return null;
    const surf=env.surfaceAt(p.x,p.z,p.station,meta.edge);
    if(!surf||!Number.isFinite(surf.y)||typeof surf.ownerId!=='string'||!surf.ownerId||
       !['ground','road'].includes(surf.kind)||surf.walkable!==true)return null;
    if(meta.kind==='pass'&&(surf.kind!=='road'||surf.edgeId!==meta.edge))return null;
    if(!['pass','crossing','bird'].includes(meta.kind)&&surf.kind!=='ground')return null;
    if(env.ownerAt(p.x,p.z,meta)!==surf.ownerId)return null;
    const airborne=meta.kind==='bird',y=airborne?p.y:surf.y;
    if(!Number.isFinite(y))return null;
    const ignore=airborne&&p.perchSupport?p.perchSupport:null;
    const box={x:p.x,z:p.z,y,yaw:p.yaw,width:airborne?1.2:spec.width,
      depth:airborne?1.2:spec.depth,height:airborne?1.2:spec.height};
    if(conflict(env.index,box,ignore))return null;
    if(last){
      const d=dist(last,p);
      if(d>STEP+.02||Math.abs(y-last.y)>(airborne?.65:.12)+1e-6)return null;
      if(!airborne&&d>.001&&Math.abs(surf.y-lastSurface.y)/d>spec.maxGrade+.005)return null;
      total+=d;
    }
    if(airborne){
      const g=env.ground(p.x,p.z),rd=env.roadDistance(p.x,p.z);
      if(!Number.isFinite(g)||!Number.isFinite(rd)||y<g-.02||
         (rd<2&&y<surf.y+5.5)||env.airClearAt(p.x,y,p.z,.6,ignore)!==true)return null;
    }else{
      let low=Infinity,high=-Infinity,owner=surf.ownerId;
      const ok=corners(box,spec,(x,z)=>{
        const q=env.surfaceAt(x,z,p.station,meta.edge);
        if(!q||!Number.isFinite(q.y)||!q.ownerId||q.walkable!==true||env.ownerAt(x,z,meta)!==q.ownerId)return false;
        if(meta.kind==='pass'&&(q.kind!=='road'||q.edgeId!==meta.edge||!(q.edgeClearanceM>=.25)))return false;
        if(meta.kind!=='pass'&&meta.kind!=='crossing'&&
           (q.kind!=='ground'||env.roadDistance(x,z)<1.5))return false;
        if(meta.kind==='crossing'&&!['ground','road'].includes(q.kind))return false;
        if(env.protectedAt(x,z,meta)!==false||env.obstacleAt(x,z,q.y+.08,q.y+spec.height,null)!==false)return false;
        if(env.roadDistance(x,z)<1.5&&q.kind==='ground')return false;
        low=Math.min(low,q.y);high=Math.max(high,q.y);
        return true;
      });
      if(!ok||high-low>spec.maxGrade*Math.max(spec.width,spec.depth)+.04)return null;
      if(meta.kind==='pass'&&env.trafficClearAt(p.station,meta.edge)!==true)return null;
    }
    const point={x:p.x,y,z:p.z,yaw:p.yaw,station:p.station,distance:total,ownerId:surf.ownerId,
      ...(Number.isFinite(p.lateral)?{lateral:p.lateral}:{}),
      ...(p.perchSupport?{perchSupport:p.perchSupport}:{})};
    points.push(point);boxes.push(box);last=point;lastSurface=surf;
  }
  return total>.5?{points,boxes,length:total}:null;
}
function rawPath(n,make){
  const out=[];for(let i=0;i<=n;i++){const p=make(i/n);if(!p)return null;out.push(p);}return out;
}
function pathFor(kind,c,ctx,spec){
  const {at,lo,hi,env}=ctx,{station:s,side,edge}=c;
  const frame=m=>roadFrame(at,m,lo,hi);
  if(kind==='pass'){
    const start=s-40,end=s+650;
    if(start<lo+15||end>hi-15)return null;
    const make=m=>{
      const f=frame(m);if(!f)return null;
      const half=c.width/2,right=half-spec.width/2-.30,left=-right;
      const a=smooth((m-start)/25),b=smooth((m-(s+625))/25);
      const lateral=mix(mix(left,right,a),left,b);
      // Check the rider's naturally chosen lane. The planner never moves it.
      const rider=env.riderOffsetAt(m,edge);
      if(!Number.isFinite(rider)||Math.abs(rider)+.6>half-.25)return null;
      if(m>=s-15&&m<=s+625&&right-spec.bodyWidth/2-rider-.6<1.5)return null;
      return {...offset(f,lateral),yaw:f.yaw,station:m,lateral};
    };
    // Cheap width, lane and curvature checks before the half-metre sweep.
    let prev=null;
    for(let m=start;m<=end;m+=5){
      const p=make(m),f=frame(m);
      if(!p||!f||(prev&&angle(prev.yaw,f.yaw)>.12))return null;
      prev=f;
    }
    return rawPath(Math.ceil((end-start)/.45),t=>make(mix(start,end,t)));
  }
  if(kind==='frontage'){
    const a=s-4,b=s+4;if(a<lo+1||b>hi-1)return null;
    const f=frame(s);if(!f)return null;
    const pos=offset(f,side*(c.width/2+3.1)),site=sourceSite(env,pos.x,pos.z,'frontage',edge);
    if(!site||!['frontage','yard'].includes(site.kind))return null;c.site=site;
    return rawPath(24,t=>{const m=mix(a,b,t),q=frame(m);return q?
      {...offset(q,side*(c.width/2+3.1)),yaw:q.yaw,station:m}:null;});
  }
  if(kind==='crossing'){
    const f=frame(s);if(!f)return null;
    const reach=c.width/2+2.6,start=offset(f,-side*reach);
    const site=sourceSite(env,start.x,start.z,'crossing',edge);
    if(!site||!['frontage','yard','field-gate'].includes(site.kind))return null;c.site=site;
    return rawPath(Math.ceil(2*reach/.4),t=>({...offset(f,mix(-side*reach,side*reach,t)),
      yaw:f.yaw+side*Math.PI/2,station:s}));
  }
  if(kind==='dog'){
    const f=frame(s);if(!f)return null;
    const start=offset(f,side*(c.width/2+2.8));
    const site=sourceSite(env,start.x,start.z,'dog',edge);
    if(!site||!['yard','pasture','farm'].includes(site.kind))return null;c.site=site;
    const end=offset(f,side*(c.width/2+11.8)),endSite=sourceSite(env,end.x,end.z,'dog',edge);
    if(!endSite||endSite.id!==site.id)return null;
    return rawPath(40,t=>{
      const m=s+4*smooth(t),q=frame(m);if(!q)return null;
      const p=offset(q,side*(c.width/2+2.8+9*smooth(t)));
      const before=offset(q,side*(c.width/2+2.8+9*Math.max(0,smooth(t)-.02)));
      const after=offset(q,side*(c.width/2+2.8+9*Math.min(1,smooth(t)+.02)));
      return {...p,yaw:Math.atan2(after.x-before.x,after.z-before.z),station:m};
    });
  }
  if(kind==='bird'){
    const f=frame(s);if(!f)return null;
    const reach=c.width/2+10,start=offset(f,side*reach),end=offset(f,-side*reach);
    const a=sourceSite(env,start.x,start.z,'bird',edge),b=sourceSite(env,end.x,end.z,'bird',edge);
    if(!a||!b||!['moor','pasture','wall'].includes(a.kind)||!['moor','pasture','wall'].includes(b.kind)||
       !Number.isFinite(a.perchY)||!Number.isFinite(b.perchY))return null;
    c.site=a;c.landing=b;
    return rawPath(100,t=>{
      const m=s+3*Math.sin(Math.PI*t),q=frame(m);if(!q)return null;
      const p=offset(q,side*mix(reach,-reach,t));
      const ground=env.ground(p.x,p.z),surface=env.surfaceAt(p.x,p.z,m,edge);
      if(!Number.isFinite(ground)||!Number.isFinite(surface?.y))return null;
      const base=Math.max(ground,surface.y);
      const y=base+9*Math.sin(Math.PI*t)+(a.perchY-base)*(1-smooth(t/.08))+
        (b.perchY-base)*smooth((t-.92)/.08);
      const r=offset(q,side*mix(reach,-reach,Math.min(1,t+.001)));
      const yaw=Math.atan2(r.x-p.x,r.z-p.z);
      return {...p,y,yaw,station:m,perchSupport:t<.03?a.supportId:t>.97?b.supportId:null};
    });
  }
  return null;
}
function timing(kind,c,path){
  const speed=kind==='pass'?null:kind==='dog'?3.2:kind==='bird'?7:1.35;
  const duration=speed?path.length/speed+(kind==='dog'?.45:0):null;
  const lead=kind==='pass'?0:kind==='crossing'?Math.ceil((duration+2)*UP):kind==='dog'?35:55;
  return {speed,duration,trigger:c.station-lead,anchor:c.station};
}

/** Source geometry and explicit probes are mandatory. No coordinator hooks. */
export function planHerriotRareEncounters({route,frameAt,env,session,onCandidate}={}){
  const empty=reason=>({routeId:route?.id??null,courseKey:route?.recordKey??null,events:[],reason});
  if(!allowsHerriotEncounters(session))return empty('single free ride required');
  if(typeof frameAt!=='function'||!env?.index||!['query','reserve'].every(k=>typeof env.index[k]==='function')||
     !required.every(k=>typeof env[k]==='function'))return empty('physical probes required');
  const legs=sourceLegs(route,env);if(!legs)return empty('complete historic course required');
  const specs=Object.fromEntries(Object.entries(assetNames).map(([k,n])=>[k,makeSpec(env.manifest,n)]));
  if(Object.values(specs).some(s=>!s))return empty('central manifest required');
  const candidates=[];
  for(const l of legs){
    if(!isHistoricHerriotEdge(l.edge)||!Number.isFinite(l.width)||l.width<=0)continue;
    const seed=stableHash(l.edge),step=120;
    for(let canonical=60+seed%40;canonical<l.length-60;canonical+=step){
      const station=l.start+(l.reverse?l.length-canonical:canonical);
      const f=roadFrame(frameAt,station,l.start+.21,l.start+l.length-.21);
      if(!f||f.segmentId!==l.edge)continue;
      for(const kind of ['pass','frontage','crossing','dog','bird']){
        const side=stableHash(l.edge+'|'+canonical+'|'+kind)%2?1:-1;
        const sourceId=l.edge+'@'+canonical.toFixed(1),key=sourceId+'|'+kind;
        candidates.push({kind,edge:l.edge,station,canonical,side,width:l.width,sourceId,
          priority:stableHash(key),eventId:key,lo:l.start,hi:l.start+l.length});
      }
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.eventId.localeCompare(b.eventId)||a.station-b.station);
  const events=[],kinds=new Set(),sources=new Set();
  for(const c of candidates){
    if(events.length>=MAX_EVENTS)break;
    if(kinds.has(c.kind)||sources.has(c.sourceId)||events.some(e=>Math.abs(e.anchor-c.station)<MIN_GAP))continue;
    const spec=specs[c.kind],ctx={at:frameAt,lo:c.lo+.21,hi:c.hi-.21,env};
    const raw=pathFor(c.kind,c,ctx,spec);
    if(!raw){onCandidate?.({...c,ok:false,reason:'site or corridor'});continue;}
    const path=surveyPath(raw,env,spec,c);
    if(!path){onCandidate?.({...c,ok:false,reason:'surface or clearance'});continue;}
    const tm=timing(c.kind,c,path);
    if(tm.trigger<0){onCandidate?.({...c,ok:false,reason:'lead distance'});continue;}
    const event={...c,...tm,spec,points:path.points,pathLength:path.length,
      siteId:c.site?.id??null,landingId:c.landing?.id??null,
      seed:stableHash(c.eventId),owners:[...new Set(path.points.map(p=>p.ownerId))]};
    delete event.site;delete event.landing;delete event.priority;
    // Sweeps are conservative 2D reservations shared with every other owner.
    for(const box of path.boxes)env.index.reserve({...box,objectId:c.eventId,ownerId:c.sourceId});
    events.push(event);kinds.add(c.kind);sources.add(c.sourceId);
    onCandidate?.({...c,ok:true,reason:'approved'});
  }
  events.sort((a,b)=>a.trigger-b.trigger||a.eventId.localeCompare(b.eventId));
  return {routeId:route.id,courseKey:route.recordKey??null,length:route.distanceMeters,events,reason:'surveyed'};
}

export function sampleHerriotEncounter(event,metres){
  const p=event?.points;if(!p?.length||!Number.isFinite(metres))return null;
  const d=clamp(metres,0,event.pathLength);
  let lo=0,hi=p.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(p[m].distance<=d)lo=m;else hi=m;}
  const a=p[lo],b=p[hi],t=(d-a.distance)/(b.distance-a.distance||1);
  const yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*t;
  return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),yaw,
    station:mix(a.station,b.station,t),distance:d,
    ...(Number.isFinite(a.lateral)&&Number.isFinite(b.lateral)?{lateral:mix(a.lateral,b.lateral,t)}:{})};
}
