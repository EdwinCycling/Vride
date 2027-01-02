import {localPoint,measurePlacement,placeMeasured,placementSeed,supportPlane} from './placement-engine.mjs';
import {raceMarkers} from './race-placement.mjs';
import {isHistoricHerriotEdge} from './placement-era.mjs?v=1';

const specs={
  distanceBoard:{width:1.15,depth:.8,height:2.22},
  feather:{width:1.15,depth:.8,height:4.05},
  barrier:{width:2.35,depth:2.5,height:2.05},
  grandstand:{width:5.75,depth:8.4,height:4.7},
  briefing:{width:3.5,depth:3,height:1.7}
};
const labels={finish:'FINISH',summit:'KOM',sprint:'SPRINT'};
const localized={FR:{finish:'ARRIVÉE',summit:'SOMMET'},IT:{finish:'ARRIVO',summit:'CIMA'},AT:{finish:'ZIEL',summit:'BERG'}};
export function racePlacementTitle(kind,countries=[]){
  const codes=[...new Set(countries)];return codes.length===1?(localized[codes[0]]?.[kind]??labels[kind]):labels[kind];
}
const neutral=[{text:'vRide',color:'#245c78',ink:'#ffffff'},
  {text:'COURSE',color:'#a54132',ink:'#ffffff'},
  {text:'vRide',color:'#397359',ink:'#ffffff'}];
const point=(f,x,z=0)=>({...localPoint(f,x,z),yaw:f.yaw});
function approach(frameAt,s,length) {
  return [80,40,15,3].map(d=>{
    const f=frameAt(Math.max(0,s-d));
    return f&&{x:f.x,y:f.y+1.6,z:f.z};
  }).filter(Boolean);
}
function gateAt(frame,kind,env,sight) {
  const width=frame.halfWidth*2,extent=kind==='inflatable'?2.7:1.9,depth=kind==='inflatable'?4:2;
  const whole={...frame,width:width+extent*2,depth,height:6.5};
  if(env.index.conflict(whole,.2))return {ok:false,reason:'reserved'};
  const footX=frame.halfWidth+(extent+.45)/2;
  const plane=supportPlane(frame,footX*2,depth,env.ground);
  if(!plane)return {ok:false,reason:'terrain grade'};
  let baseY=-Infinity;
  for(const side of [-1,1]){
    const foot=point(frame,side*footX);
    const m=measurePlacement(foot,{width:extent-.45,depth,height:1},env,{relief:.12,plane});
    if(!m.ok)return m;
    baseY=Math.max(baseY,m.baseY);
  }
  if(Math.abs(baseY-frame.y)>.65)return {ok:false,reason:'gate ground contact'};
  for(const origin of sight){
    const n=Math.max(2,Math.ceil(Math.hypot(frame.x-origin.x,frame.z-origin.z)/2));
    for(let i=1;i<n;i++){
      const t=i/n,x=origin.x+(frame.x-origin.x)*t,z=origin.z+(frame.z-origin.z)*t,y=origin.y+(baseY+4.4-origin.y)*t;
      const h=env.ground(x,z);
      if(!Number.isFinite(h)||h>y-.06||env.obstacleAt(x,z,y-.08,y+.08,null)!==false)return {ok:false,reason:'sightline'};
    }
  }
  for(let x=-whole.width/2;x<=whole.width/2+.01;x+=.5)
    for(let z=-depth/2;z<=depth/2+.01;z+=.5){
      const p=localPoint(frame,x,z);
      if(env.obstacleAt(p.x,p.z,frame.y+3.9,frame.y+6.6,null)!==false)
        return {ok:false,reason:'overhead obstacle'};
    }
  return {ok:true,item:env.index.reserve({...whole,kind,y:baseY,tilt:{x:plane.slopeX,z:plane.slopeZ}})};
}

// A finish remains at its timing station. Increase the supported span only where the
// exact apron, terrain and obstacle measurements prove both feet clear.
function gate(frame,kind,env,sight){
  let result;
  for(const extra of [0,1.4,2.8]){
    const width=frame.halfWidth+extra;if(width>12)continue;
    const r=gateAt({...frame,halfWidth:width},kind,env,sight);
    if(r.ok){r.item.roadWidth=2*width;return r;}result=r;
  }
  return result??{ok:false,reason:'gate width'};
}
function roadside(kind,frame,side,offsets,env,options,turn=false){
  let result;
  for(const d of offsets){
    const f=point(frame,side*(frame.halfWidth+d));if(turn&&side<0)f.yaw+=Math.PI;
    result=placeMeasured(kind,f,specs[kind],env,options);
    if(result.ok)return result;
  }
  return result??{ok:false,reason:'no side'};
}

// Events are absolute ridden stations from the existing route/lap/climb/sprint
// timing model. A final finish is supplied explicitly. An open ride has none.
export function planRacePlacement(config){const it=planRacePlacementSteps(config);for(let n=it.next();;n=it.next())if(n.done)return n.value;}
export function* planRacePlacementSteps({routeId,events=[],frameAt,env,countryCodes=[]}) {
  const items=[],decisions=[],deferredFlags=[];
  // Pienza's authored gravel verge and solid earth shoulders can extend beyond
  // nominal road width. Only its finite finish uses measured wider side
  // candidates; all original positions and actual obstacle checks stay first.
  const pienzaFinishFallback=routeId==='pienza'||routeId==='pienza-reverse';
  // These finite-route offset candidates were witnessed on the actual Flanders
  // access and reverse approach. Retry only these exact relative stations/sides;
  // the normal measured reservations remain first, no support owner is excluded.
  const flandersFinishFlagOffsets=routeId==='scenic-flanders-border'?
    {'125:-1':6.5,'112.5:-1':5.2,'75:1':6.5,'62.5:1':5.2,'62.5:-1':5.2,'50:1':5.2,'37.5:1':5.2,'37.5:-1':5.2,'12.5:1':5.2}:
    routeId==='scenic-flanders-border-return'?{'37.5:-1':6.5,'25:1':5.2,'25:-1':5.2}:null;
  if(!routeId||typeof frameAt!=='function')return {items,decisions};
  const valid=events.filter(e=>Number.isFinite(e.station)&&e.station>0&&Object.hasOwn(labels,e.kind));
  const priority={finish:0,summit:1,sprint:2};
  const ordered=[...valid].sort((a,b)=>priority[a.kind]-priority[b.kind]||a.station-b.station);
  const log=(meta,kind,result)=>{decisions.push({...meta,kind,ok:result.ok,reason:result.reason||'approved'});if(result.ok)items.push(result.item);};
  const prepared=[],skippedApproaches=new Set();
  const modernFrameAt=(station,goalStation)=>{
    const f=frameAt(station);if(!f)return null;
    if(isHistoricHerriotEdge(f.segmentId)){
      const key=[goalStation,station,f.segmentId].join('|');
      if(!skippedApproaches.has(key)){
        skippedApproaches.add(key);decisions.push({routeId,kind:'historicApproach',station,goalStation,segment:f.segmentId,ok:false,reason:'historic race kit unavailable'});
      }
      return null;
    }
    // Do not leak era metadata into a contemporary gate's existing reservation.
    const {segmentId,...physical}=f;return physical;
  };
  for(const e of ordered){
    yield;
    const source=frameAt(e.station);if(!source||!Number.isFinite(source.halfWidth))continue;
    if(isHistoricHerriotEdge(source.segmentId)){
      decisions.push({routeId,kind:'historicEvent',event:e.kind,eventId:e.id??e.kind,station:e.station,goalStation:e.station,lap:e.lap??1,segment:source.segmentId,ok:false,reason:'historic race kit unavailable'});
      continue;
    }
    const {segmentId,...frame}=source;
    const meta={routeId,event:e.kind,eventId:e.id??e.kind,station:e.station,goalStation:e.station,lap:e.lap??1};
    const label=racePlacementTitle(e.kind,countryCodes);
    const sight=approach(frameAt,e.station);
    if(e.kind==='sprint'){
      const side=1, f=point(frame,side*(frame.halfWidth+1.2));
      log(meta,'distanceBoard',placeMeasured('distanceBoard',f,specs.distanceBoard,env,{sight,meta:{...meta,side,label}}));
      continue;
    }
    const kind=e.kind==='finish'?'inflatable':'arch',g=gate(frame,kind,env,sight);
    if(g.ok)Object.assign(g.item,meta,{label,roadWidth:g.item.roadWidth});
    log(meta,kind,g);
    if(!g.ok){
      let r;for(const side of [1,-1]){r=roadside('distanceBoard',frame,side,[1.2,2.4,3.8],env,{sight,meta:{...meta,side,label}});if(r.ok)break;}
      log(meta,'distanceBoard',r);
    }
    prepared.push(e);
    for(const marker of raceMarkers({length:e.station,distances:[5000,3000,2000,1000,500,300,200,100]})){
      yield;
      if(marker.meters===0)continue;
      const s=e.station-marker.meters,f=modernFrameAt(s,e.station);if(!f)continue;
      const m={...meta,station:s,goalStation:e.station,meters:marker.meters};
      const kind=marker.meters===1000?'arch':'distanceBoard';
      let r=kind==='arch'?gate(f,kind,env,approach(frameAt,s)):null;
      if(r?.ok){Object.assign(r.item,m,{label:'1 KM',roadWidth:r.item.roadWidth});log(m,kind,r);continue;}
      for(const side of [1,-1]){
        r=roadside('distanceBoard',f,side,[1.2,2.4,3.8],env,{sight:approach(frameAt,s),meta:{...m,side}});
        if(r.ok)break;
      }
      if(!r?.ok&&pienzaFinishFallback&&e.kind==='finish'&&marker.meters===1000){
        for(const side of [1,-1]){
          r=roadside('distanceBoard',f,side,[5.2,6.5],env,{sight:approach(frameAt,s),meta:{...m,side}});
          if(r.ok)break;
        }
      }
      log(m,'distanceBoard',r||{ok:false,reason:'no side'});
    }
  }
  let dogs=false;
  for(const e of prepared){
    yield;
    // The special jury is one composite reservation, behind its own barrier.
    // It is placed before the regular barrier sections.
    if(e.kind==='finish'&&!dogs){
      for(const d of [35,45,65,85]){
        const s=e.station-d,f=modernFrameAt(s,e.station);if(!f)continue;
        const side=1;
        const meta={routeId,event:e.kind,station:s,goalStation:e.station,lap:e.lap??1,side,special:true,fenced:true};
        const r=roadside('briefing',f,side,[2.35,4,5.5],env,{sight:approach(frameAt,s),meta});
        if(r.ok){log(meta,'briefing',r);dogs=true;break;}
      }
    }
    if(e.kind==='finish')for(const side of [1,-1])for(const d of [22,38,70]){
      yield;
      const s=e.station-d,f=modernFrameAt(s,e.station);if(!f)continue;

      const meta={routeId,event:e.kind,station:s,goalStation:e.station,lap:e.lap??1,side};
      const r=roadside('grandstand',f,side,[4.4,6,8],env,{relief:.08,sight:approach(frameAt,s),meta},true);
      log(meta,'grandstand',r);
    }
    for(let d=145;d>=5;d-=2.5)for(const side of [1,-1]){
      yield;
      const s=e.station-d,f=modernFrameAt(s,e.station);if(!f)continue;
      // Frame +X points away from the road for both sides.

      const meta={routeId,event:e.kind,station:s,goalStation:e.station,lap:e.lap??1,side,
        brand:neutral[placementSeed(routeId,'panel',s,side)%neutral.length],fenced:true};
      const r=roadside('barrier',f,side,[1.5,2.4,3.3,4.2],env,{relief:.12,align:true,meta},true);
      log(meta,'barrier',r);
      if(Math.round(d*2)%25===0){
        const flag=point(f,side*(f.halfWidth+3.9));
        const q=placeMeasured('feather',flag,specs.feather,env,{meta:{...meta,phase:(s%23)/4}});
        const wider=flandersFinishFlagOffsets?.[`${d}:${side}`];
        const offsets=e.kind==='finish'?(pienzaFinishFallback?[5.2,6.5]:Number.isFinite(wider)?[wider]:null):null;
        if(!q.ok&&offsets)deferredFlags.push({f,side,meta,q,offsets});
        else log(meta,'feather',q);
      }
    }
    // Temporary shelters sit behind an approved fence, clear of the riding lane.
    for(const d of [105,55])for(const side of [1,-1]){
      yield;
      const s=e.station-d,f=modernFrameAt(s,e.station);if(!f)continue;
      const barrier=items.find(p=>p.kind==='barrier'&&p.goalStation===e.station&&p.side===side&&Math.abs(p.station-s)<2);if(!barrier)continue;
      const meta={routeId,event:e.kind,station:s,goalStation:e.station,lap:e.lap??1,side,label:'vRide',fenced:true};
      let result;
      for(const offset of [4.6,6.1,7.6]){
        const base=point(barrier,offset);
        result=placeMeasured('canopy',base,{width:4.4,depth:4.4,height:3.35},env,{relief:.08,sight:approach(frameAt,s),meta});
        if(result.ok)break;
      }
      log(meta,'canopy',result);
    }
  }
  // Retry flags only after all existing barrier, shelter and other event
  // reservations have been made. A wider flag may not displace any approved item.
  for(const {f,side,meta,q,offsets} of deferredFlags){
    yield;
    const r=roadside('feather',f,side,offsets,env,{sight:approach(frameAt,meta.station),meta:{...meta,phase:(meta.station%23)/4}});
    log(meta,'feather',r.ok?r:q);
  }
  return {items,decisions};
}
