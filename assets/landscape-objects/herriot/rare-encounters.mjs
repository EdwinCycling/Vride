import {localPoint,overlaps,stableHash} from '../placement-engine.mjs';
import {isHistoricHerriotEdge} from '../placement-era.mjs';

const PREFIX='yorkshire.1940.';
const MAX_EVENTS=3,MIN_GAP=1400,STEP=.5,UP=16;
// Runtime-only vehicle roadability is deliberately separate from the
// manifest's static placement limit (3%): a moving car may follow a measured
// road up to 7%, but only after all four wheel contacts and swept clearance
// are verified. No trainer/ride-physics command is emitted.
export const HERRIOT_VEHICLE_MAX_ROAD_GRADE=.07;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const assetNames={pass:'seven',frontage:'resident',crossing:'visitor',dog:'collie',bird:'lapwing'};
const required=['ground','surfaceAt','roadDistance','protectedAt','obstacleAt','ownerAt',
  'siteAt','airClearAt','trafficClearAt','edgeInfo','riderOffsetAt','viewAt','sightClearAt'];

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
// Match the ride surface lane convention. Positive is the rider's right.
function offset(f,lateral){return {x:f.x-f.tz*lateral,z:f.z+f.tx*lateral};}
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
function conflict(env,box,ignore){
  return env.index.query(box,.2).some(b=>!(ignore&&(b.objectId===ignore||env.supportOwns?.(b,ignore)===true))&&overlaps(b,box,.2));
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

/** Probe four actual wheel contact points on one authored road edge. Static
 * asset placement remains governed by spec.maxGrade; this is only for a
 * moving vehicle and rejects any contact surface above the explicit cap. */
export function measureHerriotVehicleContacts(env,{x,z,yaw,station,edge,width,depth},spec){
  if(!env?.surfaceAt||!env?.ownerAt||![x,z,yaw,station,width,depth].every(Number.isFinite)||
     width<=0||depth<=0||!spec)return null;
  const wheelX=Math.min(width*.36,spec.bodyWidth*.5),wheelZ=depth*.31;
  const contacts=[];
  for(const lateral of [-wheelX,wheelX])for(const longitudinal of [-wheelZ,wheelZ]){
    const p=localPoint({x,z,yaw},lateral,longitudinal);
    const s=env.surfaceAt(p.x,p.z,station,edge);
    if(!s||s.kind!=='road'||s.edgeId!==edge||s.walkable!==true||!s.ownerId||
       !Number.isFinite(s.y)||!(s.edgeClearanceM>=.25)||env.ownerAt(p.x,p.z,{edge})!==s.ownerId)return null;
    contacts.push({x:p.x,z:p.z,y:s.y,lateral,longitudinal,ownerId:s.ownerId});
  }
  const left=contacts.filter(p=>p.lateral<0),right=contacts.filter(p=>p.lateral>0);
  const rear=contacts.filter(p=>p.longitudinal<0),front=contacts.filter(p=>p.longitudinal>0);
  const avg=a=>a.reduce((n,p)=>n+p.y,0)/a.length;
  const longitudinalGrade=(avg(front)-avg(rear))/(2*wheelZ);
  const lateralGrade=(avg(right)-avg(left))/(2*wheelX);
  if(!Number.isFinite(longitudinalGrade)||!Number.isFinite(lateralGrade)||
     Math.hypot(longitudinalGrade,lateralGrade)>HERRIOT_VEHICLE_MAX_ROAD_GRADE+1e-6)return null;
  // Local up-vector from both measured axes; visual pitch/roll follows terrain.
  const nx=-(lateralGrade*Math.cos(yaw)+longitudinalGrade*Math.sin(yaw));
  const nz=lateralGrade*Math.sin(yaw)-longitudinalGrade*Math.cos(yaw);
  return {contacts,longitudinalGrade,lateralGrade,normal:{x:nx,y:1,z:nz}};
}

// Every point is checked against the actual surface and the shared index.
// Nothing is reserved until the complete sweep has passed.
function surveyPath(raw,env,spec,meta,onSurveySample){
  const points=[],boxes=[];let total=0,last=null,lastSurface=null;
  for(let i=0;i<raw.length;i++){
    const p=raw[i];
    if(!p||![p.x,p.z,p.yaw,p.station].every(Number.isFinite))return null;
    const surf=env.surfaceAt(p.x,p.z,p.station,meta.edge);
    if(!surf||!Number.isFinite(surf.y)||typeof surf.ownerId!=='string'||!surf.ownerId||
       !['ground','road'].includes(surf.kind)||surf.walkable!==true)return null;
    if(meta.kind==='pass'&&(surf.kind!=='road'||surf.edgeId!==meta.edge))return null;
    if(!['pass','crossing','bird'].includes(meta.kind)&&surf.kind!=='ground')return null;
    if(['frontage','dog'].includes(meta.kind)){
      const site=sourceSite(env,p.x,p.z,meta.kind,meta.edge);
      if(!site||site.id!==meta.site?.id)return null;
    }
    if(env.ownerAt(p.x,p.z,meta)!==surf.ownerId)return null;
    const airborne=meta.kind==='bird',y=airborne?p.y:surf.y;
    if(!Number.isFinite(y))return null;
    const ignore=airborne&&p.perchSupport?p.perchSupport:null;
    const box={x:p.x,z:p.z,y,yaw:p.yaw,width:airborne?1.2:spec.width,
      depth:airborne?1.2:spec.depth,height:airborne?1.2:spec.height};
    if(conflict(env,box,ignore))return null;
    if(last){
      const d=dist(last,p);
      if(d>STEP+.02||Math.abs(y-last.y)>(airborne?.65:.12)+1e-6)return null;
      const maxRoadGrade=meta.kind==='pass'?HERRIOT_VEHICLE_MAX_ROAD_GRADE:spec.maxGrade;
      if(!airborne&&d>.001&&Math.abs(surf.y-lastSurface.y)/d>maxRoadGrade+.005)return null;
      total+=d;
    }
    if(airborne){
      const g=env.ground(p.x,p.z),rd=env.roadDistance(p.x,p.z);
      if(!Number.isFinite(g)||!Number.isFinite(rd)||y<g-.02||
         (rd<2&&y<surf.y+5.5&&!ignore)||env.airClearAt(p.x,y,p.z,.6,ignore)!==true)return null;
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
      const maxRoadGrade=meta.kind==='pass'?HERRIOT_VEHICLE_MAX_ROAD_GRADE:spec.maxGrade;
      if(!ok||high-low>maxRoadGrade*Math.max(spec.width,spec.depth)+.04)return null;
      if(meta.kind==='pass'&&env.trafficClearAt(p.station,meta.edge)!==true)return null;
    }
    let normal=null;
    if(meta.kind==='pass'){
      const contacts=measureHerriotVehicleContacts(env,{...p,width:spec.width,depth:spec.depth,edge:meta.edge},spec);
      if(!contacts)return null;
      normal=contacts.normal;
    }
    const point={x:p.x,y,z:p.z,yaw:p.yaw,station:p.station,distance:total,ownerId:surf.ownerId,
      ...(normal?{normal}:{}),
      ...(Number.isFinite(p.lateral)?{lateral:p.lateral}:{}),
      ...(p.perchSupport?{perchSupport:p.perchSupport}:{})};
    points.push(point);boxes.push(box);last=point;lastSurface=surf;onSurveySample?.(point);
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
    // A longer measured continuation is a separate survey experiment. The
    // default 100m path and its existing HOLD runtime are not changed.
    const continuation=Number.isFinite(ctx.passContinuationMeters)?ctx.passContinuationMeters:0;
    if(continuation<0||continuation>700||(continuation>0&&continuation<100))return null;
    const start=s-30,end=s+70+continuation;
    const returnStart=continuation>0?s+110:s+45;
    if(start<lo+15||end>hi-15)return null;
    const make=m=>{
      const f=frame(m);if(!f)return null;
      const half=c.width/2,right=half-spec.width/2-.30,left=-right;
      const a=smooth((m-start)/20),b=smooth((m-returnStart)/20);
      const lateral=mix(mix(left,right,a),left,b);
      // Check the rider's naturally chosen lane. The planner never moves it.
      const rider=env.riderOffsetAt(m,edge);
      if(!Number.isFinite(rider)||Math.abs(rider)+.6>half-.25)return null;
      if(m>=s-15&&m<=returnStart+5&&right-spec.width/2-rider-.6<1.5)return null;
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
    const lateral=side*(c.offset??c.width/2+3.1);
    const pos=offset(f,lateral),site=sourceSite(env,pos.x,pos.z,'frontage',edge);
    if(!site||!['frontage','yard'].includes(site.kind))return null;c.site=site;
    return rawPath(24,t=>{const m=mix(a,b,t),q=frame(m);return q?
      {...offset(q,lateral),yaw:q.yaw,station:m}:null;});
  }
  if(kind==='crossing'){
    const f=frame(s);if(!f)return null;
    const reach=c.width/2+2.6,start=offset(f,-side*reach);
    const site=sourceSite(env,start.x,start.z,'crossing',edge);
    const end=offset(f,side*reach),other=sourceSite(env,end.x,end.z,'crossing',edge);
    if(!site||!other||![site,other].every(s=>['frontage','yard','field-gate'].includes(s.kind)))return null;c.site=site;
    return rawPath(Math.ceil(2*reach/.4),t=>({...offset(f,mix(-side*reach,side*reach,t)),
      yaw:f.yaw-side*Math.PI/2,station:s}));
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
    const f=frame(s),a=c.perch;if(!f||!a||typeof env.perchAt!=='function')return null;
    const verified=env.perchAt(a.x,a.z,edge);
    if(verified?.approved!==true||verified.id!==a.id||!Number.isFinite(verified.perchY))return null;
    const sameSide=ctx.birdDeparture==='away',reach=c.width/2+(sameSide?35:10);
    const end=offset(f,(sameSide?side:-side)*reach);
    if(sameSide){end.x+=f.tx*8;end.z+=f.tz*8;}
    const endSurface=env.surfaceAt(end.x,end.z,s,edge),endGround=env.ground(end.x,end.z);
    // The destination is an airborne exit, not an invented landing/perch.
    // It must still be over measured, owned terrain and pass the full flight
    // corridor, obstruction and rider-clearance survey below.
    if(!['moor','pasture','wall'].includes(a.kind)||!Number.isFinite(verified.perchY)||
       !endSurface||!Number.isFinite(endSurface.y)||!endSurface.ownerId||!Number.isFinite(endGround))return null;
    const start={x:a.x,z:a.z},out=offset(f,side*(c.width/2+16));
    const p1={x:out.x+f.tx*3,z:out.z+f.tz*3},p2={x:end.x-f.tx*3,z:end.z-f.tz*3};
    c.site=a;
    return rawPath(200,t=>{
      const m=s+3*Math.sin(Math.PI*t),q=frame(m);if(!q)return null;
      const bez=t=>{const u=1-t;return {x:u**3*start.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t**3*end.x,
        z:u**3*start.z+3*u*u*t*p1.z+3*u*t*t*p2.z+t**3*end.z};};
      const p=bez(t);
      const ground=env.ground(p.x,p.z),surface=env.surfaceAt(p.x,p.z,m,edge);
      if(!Number.isFinite(ground)||!Number.isFinite(surface?.y))return null;
      const base=Math.max(ground,surface.y);
      const peak=Number.isFinite(ctx.flightPeak)?ctx.flightPeak:7;
      // The first pose is the surveyed stone top, not an already airborne
      // bird hovering 2.8m over its supposed perch. Climb progressively.
      const airborneY=base+2.8+peak*Math.sin(Math.PI*t)+(sameSide?5*t:0);
      const y=mix(verified.perchY,airborneY,smooth(t/.08));
      const r=t<.999?bez(t+.001):bez(t-.001);
      const yaw=t<.999?Math.atan2(r.x-p.x,r.z-p.z):Math.atan2(p.x-r.x,p.z-r.z);
      return {...p,y,yaw,station:m,perchSupport:t<.035?a.supportId:null};
    });
  }
  return null;
}
function timing(kind,c,path,birdLead=55){
  const speed=kind==='pass'?null:kind==='dog'?3.2:kind==='bird'?7:1.35;
  const duration=speed?path.length/speed+(kind==='dog'?.45:0):null;
  const lead=kind==='pass'?0:kind==='crossing'?Math.ceil((duration+2)*UP):kind==='dog'?35:birdLead;
  return {speed,duration,trigger:c.station-lead,anchor:c.station};
}

/** Source geometry and explicit probes are mandatory. No coordinator hooks. */
export function planHerriotRareEncounters({route,frameAt,env,session,onCandidate,candidateAllowed=()=>true,passSurvey=null,birdSurvey=null}={}){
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
    // Additional candidate positions are explicit source stations, never
    // generated scenery or an override of the same sweep checks.
    if(passSurvey?.edge===l.edge&&Number.isFinite(passSurvey.canonical)&&passSurvey.canonical>=60&&passSurvey.canonical<l.length-60){
      const canonical=passSurvey.canonical,station=l.start+(l.reverse?l.length-canonical:canonical),sourceId=l.edge+'@'+canonical.toFixed(1),eventId=sourceId+'|pass';
      candidates.push({kind:'pass',edge:l.edge,station,canonical,side:1,width:l.width,sourceId,eventId,priority:0,lo:l.start,hi:l.start+l.length});
    }
    // A dedicated continuation audit must not spend time generating unrelated
    // bird/frontage/dog hints. All physical path checks still run unchanged.
    if(passSurvey)continue;
    for(let canonical=60+seed%40;canonical<l.length-60;canonical+=step){
      const station=l.start+(l.reverse?l.length-canonical:canonical);
      const f=roadFrame(frameAt,station,l.start+.21,l.start+l.length-.21);
      if(!f||f.segmentId!==l.edge)continue;
      for(const kind of ['pass','frontage','crossing','dog']){
        const canonicalSide=stableHash(l.edge+'|'+canonical+'|'+kind)%2?1:-1;
        const side=l.reverse?-canonicalSide:canonicalSide;
        const sourceId=l.edge+'@'+canonical.toFixed(1),key=sourceId+'|'+kind;
        candidates.push({kind,edge:l.edge,station,canonical,side,width:l.width,sourceId,
          priority:stableHash(key),eventId:key,lo:l.start,hi:l.start+l.length});
      }
    }
    // Optional source-owner hints only propose locations. Every metre is
    // surveyed again below, including all footprint and camera checks.
    for(const hint of typeof env.encounterSites==='function'?env.encounterSites(l.edge)??[]:[]){
      if(!['frontage','crossing','dog'].includes(hint.kind)||typeof hint.id!=='string'||
         !Number.isFinite(hint.canonicalStation)||hint.canonicalStation<20||hint.canonicalStation>l.length-20||
         ![1,-1].includes(hint.side)||!Number.isFinite(hint.offset)||hint.offset<=l.width/2)continue;
      const station=l.start+(l.reverse?l.length-hint.canonicalStation:hint.canonicalStation);
      const side=l.reverse?-hint.side:hint.side,sourceId=l.edge+'@'+hint.id,eventId=sourceId+'|'+hint.kind;
      candidates.push({kind:hint.kind,edge:l.edge,station,canonical:hint.canonicalStation,side,offset:hint.offset,
        width:l.width,sourceId,eventId,priority:stableHash(eventId),lo:l.start,hi:l.start+l.length});
    }
    // Perches come from actually mounted wall meshes, in canonical source metres.
    for(const perch of typeof env.perchSites==='function'?env.perchSites(l.edge)??[]:[]){
      if(perch?.approved!==true||![perch.x,perch.z,perch.perchY,perch.canonicalStation].every(Number.isFinite)||
         perch.canonicalStation<20||perch.canonicalStation>l.length-20||!perch.id)continue;
      const station=l.start+(l.reverse?l.length-perch.canonicalStation:perch.canonicalStation);
      const f=roadFrame(frameAt,station,l.start+.21,l.start+l.length-.21);
      if(!f||f.segmentId!==l.edge)continue;
      const side=Math.sign(-(perch.x-f.x)*f.tz+(perch.z-f.z)*f.tx);
      if(!side)continue;
      const sourceId=l.edge+'@wall:'+perch.id,eventId=sourceId+'|bird';
      candidates.push({kind:'bird',edge:l.edge,station,canonical:perch.canonicalStation,side,width:l.width,
        sourceId,eventId,priority:stableHash(eventId),lo:l.start,hi:l.start+l.length,perch});
    }
  }
  // Survey the broad Dales road first for overtaking, then use stable source order.
  const rank=c=>c.kind==='pass'&&c.edge==='herriot-dales-road'?0:1;
  candidates.sort((a,b)=>rank(a)-rank(b)||a.priority-b.priority||a.eventId.localeCompare(b.eventId)||a.station-b.station);
  const events=[],kinds=new Set(),sources=new Set();
  for(const c of candidates){
    if(candidateAllowed(c)!==true)continue;
    if(events.length>=MAX_EVENTS)break;
    if(kinds.has(c.kind)||sources.has(c.sourceId)||events.some(e=>Math.abs(e.anchor-c.station)<MIN_GAP))continue;
    const name=c.kind==='bird'&&['lapwing','curlew','skylark','grouse'].includes(c.perch?.species)?c.perch.species:null;
    const baseSpec=name?makeSpec(env.manifest,name):specs[c.kind];
    const spec=baseSpec,ctx={at:frameAt,lo:c.lo+.21,hi:c.hi-.21,env,
      passContinuationMeters:passSurvey?.edge===c.edge&&Math.abs(passSurvey.canonical-c.canonical)<.01?passSurvey.continuationMeters:0};
    if(!spec)continue;
    let raw=null,path=null;
    const departures=birdSurvey?.sameSideOnly===true?[['away',7],['away',12],['away',18]]:[['away',7],['away',12],['away',18],['over',7],['over',12],['over',18]];
    for(const [departure,peak] of c.kind==='bird'?departures:[[null,null]]){
      ctx.flightPeak=peak;ctx.birdDeparture=departure;
      raw=pathFor(c.kind,c,ctx,spec);
      if(!raw)continue;
      path=surveyPath(raw,env,spec,c,passSurvey?.onSample);
      if(path)break;
    }
    if(!raw){onCandidate?.({...c,ok:false,reason:'site or corridor'});continue;}
    if(!path){onCandidate?.({...c,ok:false,reason:'surface or clearance'});continue;}
    // Alternative bird lead is a source-survey-only option. The accepted
    // runtime keeps its original 55m trigger until a new native witness.
    const birdLead=Number.isFinite(birdSurvey?.leadMeters)&&birdSurvey.leadMeters>=30&&birdSurvey.leadMeters<=55?birdSurvey.leadMeters:55;
    const tm=timing(c.kind,c,path,birdLead);
    if(tm.trigger<0){onCandidate?.({...c,ok:false,reason:'lead distance'});continue;}
    // The camera owner supplies its real pose. Check the approach and the
    // conflict point against terrain and solid geometry before reserving.
    const views=c.kind==='pass'?[c.station-30,c.station]:[tm.trigger,c.station-25];
    const targets=c.kind==='pass'?[path.points[Math.min(path.points.length-1,200)]]:
      [path.points[0],path.points[Math.floor(path.points.length/2)]];
    const clear=views.every(s=>{
      const v=env.viewAt(s,c.edge);
      return v&&[v.x,v.y,v.z].every(Number.isFinite)&&targets.every(p=>
        env.sightClearAt(v,{x:p.x,y:p.y+Math.min(1,spec.height*.65),z:p.z},c)===true);
    });
    if(!clear){onCandidate?.({...c,ok:false,reason:'camera sightline'});continue;}
    const event={...c,...tm,spec,points:path.points,pathLength:path.length,
      siteId:c.site?.id??null,landingId:c.landing?.id??null,
      seed:stableHash(c.eventId),owners:[...new Set(path.points.map(p=>p.ownerId))]};
    delete event.site;delete event.landing;delete event.priority;delete event.perch;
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
    ...(a.perchSupport&&b.perchSupport===a.perchSupport?{perchSupport:a.perchSupport}:{}),
    ...(Number.isFinite(a.lateral)&&Number.isFinite(b.lateral)?{lateral:mix(a.lateral,b.lateral,t)}:{}),
    ...(a.normal&&b.normal?{normal:{x:mix(a.normal.x,b.normal.x,t),y:1,z:mix(a.normal.z,b.normal.z,t)}}:{})};
}
