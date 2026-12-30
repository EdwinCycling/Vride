import {localPoint,stableHash,ObjectIndex,supportPlane,placeMeasured} from './placement-engine.mjs';
import {lifeSites} from './route-life.mjs';
import {routeCountries,worldRouteCountries} from '../route-countries.mjs';

export function placementCountries({world,itinerary,route}){
  if(world){const explicit=routeCountries(itinerary);if(explicit.length)return explicit;const legs=itinerary?.legs??[];return legs.every(leg=>worldRouteCountries([leg]).length)?worldRouteCountries(legs):[];}
  return routeCountries(route);
}

export function sourceSampler(samples) {
  const lines=new Map();
  for(const p of samples){if(!lines.has(p.segmentId))lines.set(p.segmentId,[]);lines.get(p.segmentId).push(p);}
  // A native edge can also occur in the rendered world samples. Keep the
  // canonical native sample at duplicate stations and preserve binary-search order.
  for(const [id,line] of lines){
    line.sort((a,b)=>a.segmentProgressMeters-b.segmentProgressMeters);
    const unique=[];
    for(const p of line){
      if(unique.at(-1)?.segmentProgressMeters===p.segmentProgressMeters)unique[unique.length-1]=p;
      else unique.push(p);
    }
    lines.set(id,unique);
  }
  return (id,station)=>{
    const a=lines.get(id);if(!a?.length||!Number.isFinite(station))return null;
    const s=Math.max(a[0].segmentProgressMeters,Math.min(a.at(-1).segmentProgressMeters,station));
    let lo=0,hi=a.length-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(a[m].segmentProgressMeters<=s)lo=m;else hi=m;}
    const p=a[lo],q=a[hi],t=(s-p.segmentProgressMeters)/(q.segmentProgressMeters-p.segmentProgressMeters||1);
    const mix=k=>p[k]+(q[k]-p[k])*t,tx=mix('tx'),tz=mix('tz'),n=Math.hypot(tx,tz);
    return n?{x:mix('x'),y:mix('y'),z:mix('z'),tx:tx/n,tz:tz/n}:null;
  };
}
export function physicalSight(sourceAt,id,station) {
  return [-60,-20,-4,4,20,60].map(d=>sourceAt(id,station+d)).filter(Boolean)
    .map(p=>({x:p.x,y:p.y+1.6,z:p.z}));
}
// Existing planned squares and surveyed buildings supply the context. Empty
// mountain roads never produce furniture. Offset proposals are remeasured.
export function villageCandidates(anchors,sourceAt) {
  const out=[];
  for(const a of anchors){
    if(!a.confirmed||![a.x,a.z,a.yaw,a.station].every(Number.isFinite))continue;
    const seed=stableHash(a.segment+':'+Math.round(a.x)+':'+Math.round(a.z));
    const sides=seed%2?[-1,1]:[1,-1];
    for(const side of sides){
      for(const [kind,x,z] of [['bench',side*(a.width/2+1.3),0],
        ['flowers',side*(a.width/2+1.2),-1.6],['fountain',0,-a.depth/2-2.2]]){
        if(kind==='fountain'&&a.place!=='square')continue;
        const p=localPoint(a,x,z);
        out.push({...p,yaw:a.yaw,kind,place:a.place,confirmed:true,segment:a.segment,station:a.station,
          side,doorClear:true,walkClear:true,snow:a.snow,sight:a.sight??physicalSight(sourceAt,a.segment,a.station)});
      }
    }
    if(a.place==='terrace'&&a.table===true&&a.open===true)
      out.push({...a,kind:'shade',walkClear:true,doorClear:true,sight:a.sight??physicalSight(sourceAt,a.segment,a.station)});
  }
  return out;
}
export function lifeCandidates({forest=[],anchors=[],land=[],race=[],sourceAt,season}) {
  const out=land.filter(p=>p.confirmed===true&&p.walkClear===true).map(p=>({...p,season,sight:p.sight??physicalSight(sourceAt,p.segment,p.station)}));
  for(const p of forest){
    if(p.biome!=='forest'||p.range!=='tall')continue;
    const f=sourceAt(p.edge,p.station);if(!f)continue;
    // At most a sparse subset of actual forest edges, with no regular roadside row.
    if(stableHash(p.edge+':'+Math.round(p.station)+':'+Math.round(p.x))%5)continue;
    const x=p.x+2.6*f.tx,z=p.z+2.6*f.tz;
    out.push({kind:'stump',place:'forest',confirmed:true,segment:p.edge,station:p.station,
      x,z,yaw:Math.atan2(f.x-x,f.z-z),side:p.side??1,walkClear:true,season,
      sight:physicalSight(sourceAt,p.edge,p.station)});
  }
  for(const a of anchors)if(a.place==='square'&&stableHash(a.segment+':'+Math.round(a.x)+':'+Math.round(a.z))%5===0){
    const p=localPoint(a,a.width/2+2.7,0);
    out.push({...p,yaw:a.yaw,kind:'stall',place:'square',confirmed:true,segment:a.segment,station:a.station,side:1,walkClear:true,season,sight:physicalSight(sourceAt,a.segment,a.station)});
  }
  for(const a of anchors)if(a.place==='cafe'&&a.confirmed&&a.doorClear&&a.walkClear)
    out.push({...a,kind:'bikes',sight:a.sight??physicalSight(sourceAt,a.segment,a.station)});
  for(const r of race)if(r.kind==='barrier'&&stableHash(r.routeId+':'+r.station+':'+r.side)%17===0){
    const p=localPoint(r,2.4,0);
    out.push({...p,yaw:r.yaw-Math.PI/2,kind:'photographer',place:'event',confirmed:true,
      segment:r.routeId,station:r.station,side:r.side,walkClear:true,fenced:true,
      goalStation:r.goalStation,lap:r.lap,passStations:r.passStations});
  }
  return out;
}
// Absolute event stations use the same leg lengths and climb records as timing.
export function raceEvents({length,laps=1,climbs=[],sprints=[],finish=true}) {
  if(!(length>0)||!Number.isInteger(laps)||laps<1||laps>99)return [];
  const out=[];
  for(let lap=1;lap<=laps;lap++){
    const offset=(lap-1)*length;
    for(const c of climbs){const s=c.summitMeters??c.end;
      if(Number.isFinite(s)&&s>0&&s<=length)out.push({kind:'summit',id:c.id,station:offset+s,lap});}
    for(const c of sprints){const s=c.finishMeters??c.end;
      if(Number.isFinite(s)&&s>0&&s<=length)out.push({kind:'sprint',id:c.id,station:offset+s,lap});}
  }
  if(finish)out.push({kind:'finish',id:'finish',station:length*laps,lap:laps});
  // A summit at the finish keeps its own identity without duplicating a gate.
  return out.filter(e=>e.kind==='finish'||!out.some(f=>f.kind==='finish'&&Math.abs(f.station-e.station)<150));
}

// Adapt surveyed local building bounds and woodland roots without inventing cafes
// or terraces. Only clusters with residential or commercial buildings are used.
export function localPlacementSources({buildings=[],trees=[],samples,nearest,segment}){
  const lots=[],blocks=[],anchors=[],forest=[];
  for(const b of buildings){
    const a=Array.isArray(b.bounds)?b.bounds:[b.bounds?.minX,b.bounds?.minZ,b.bounds?.maxX,b.bounds?.maxZ];
    if(!a.every(Number.isFinite)||a[2]<=a[0]||a[3]<=a[1])continue;
    const x=(a[0]+a[2])/2,z=(a[1]+a[3])/2,w=a[2]-a[0],d=a[3]-a[1],n=nearest(x,z,70);
    if(!n)continue;
    blocks.push({x,z,width:w,depth:d,yaw:0});
    // A mapped private source complex reserves its real envelope only; do not
    // infer a public square, hospitality or new generic village cluster.
    if(b.nearSourceVillage===true)continue;
    lots.push({x,z,w,d,road:{x:n.x,z:n.z,station:n.segmentProgressMeters},use:b.use??b.usage,id:b.id});
  }
  for(const p of lots){
    if(!['residential','commerceAndServices','commercial','retail'].includes(p.use))continue;
    if(lots.filter(q=>q!==p&&Math.hypot(p.x-q.x,p.z-q.z)<55).length<2)continue;
    const dx=p.road.x-p.x,dz=p.road.z-p.z,dist=Math.hypot(dx,dz);if(dist<1)continue;
    const yaw=Math.atan2(dx,dz),c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
    const width=c*p.w+s*p.d,depth=s*p.w+c*p.d;
    anchors.push({x:p.x,z:p.z,yaw,width,depth,segment,station:p.road.station,place:'village',confirmed:true});
    // Reserve the approach to the road in front of the building.
    const len=Math.max(0,dist-depth/2-4);
    if(len>0)blocks.push({x:p.x+dx/dist*(depth/2+len/2),z:p.z+dz/dist*(depth/2+len/2),
      width:Math.min(3,width),depth:len,yaw});
  }
  for(const p of trees){
    if(![p.x,p.z].every(Number.isFinite))continue;
    const n=nearest(p.x,p.z,45);if(!n||n.d<6)continue;
    const radius=Number.isFinite(p.radius)?p.radius:2;
    blocks.push({x:p.x,z:p.z,radius,yaw:0});
    if(stableHash(segment+':'+Math.round(p.x)+':'+Math.round(p.z))%17)continue;
    forest.push({x:p.x+radius+2,z:p.z,edge:segment,station:n.segmentProgressMeters,biome:'forest',range:'tall',side:1});
  }
  return {samples,anchors,blocks,forest,habitats:forest};
}

// A junction apron is real pavement, not a road-centre chord. The conservative
// circular envelope keeps arch supports/furniture outside the rendered junction.
export function placementApronHalfWidth(frame,width,aprons=[]){
  for(const a of aprons){
    const dx=a.x-frame.x,dz=a.z-frame.z,r=a.radius;
    if(!(Number.isFinite(r)&&r>0))continue;
    const along=dx*frame.tx+dz*frame.tz;
    if(Math.abs(along)>=r)continue;
    const across=Math.abs(-dx*frame.tz+dz*frame.tx),reach=Math.sqrt(r*r-along*along);
    if(across-reach<=width)width=Math.max(width,across+reach);
  }
  return width;
}
export function placementApronClearance(x,z,aprons=[],clearance=Infinity){
  for(const a of aprons)if(Number.isFinite(a.radius)&&a.radius>0)
    clearance=Math.min(clearance,Math.max(0,Math.hypot(x-a.x,z-a.z)-a.radius));
  return clearance;
}

// A replacement for existing reference-backed forecourt bicycle positions, not
// permission to invent parking or build a second rack beside existing bikes.
export function authoredBikeRack({parked,cars=[],ground,clear,roadDistance}){
  if(parked.length!==3||!parked.every(p=>[p[0],p[1],p[2],p[3]].every(Number.isFinite)))return null;
  const frame={x:parked.reduce((n,p)=>n+p[0],0)/3,z:parked.reduce((n,p)=>n+p[2],0)/3,yaw:parked[1][3]};
  const [,width,depth,height]=lifeSites.bikes;
  const spec={width,depth,height},plane=supportPlane(frame,spec.width,spec.depth,ground,.13);
  if(!plane)return null;
  const index=new ObjectIndex();for(const p of cars)if([p[0],p[2],p[3]].every(Number.isFinite))
    index.reserve({kind:'existing car',x:p[0],z:p[2],yaw:p[3],width:4.3,depth:1.9});
  const result=placeMeasured('bikes',frame,spec,{index,ground,roadDistance,water:()=>false,obstacleAt:(x,z)=>!clear(x,z),walkMargin:1.5},
    {plane,relief:.05,meta:{segment:'ventoux-chalet-forecourt',place:'cafe'}});
  return result.ok?result.item:null;
}

// An umbrella may occupy its own table's terrace surface, but never the
// separate access path through the same coordinates. Protected geometry is not
// removed: only the intended table-area reservation is exempted.
export function pavedPlacementBlocked(paths,x,z,ignore=null){
  return paths.some(({a,b,width,purpose,terraceId})=>{
    if(purpose==='terrace'&&ignore?.table&&terraceId&&ignore.terraceId===terraceId)return false;
    const dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz)<width/2+.75;
  });
}
