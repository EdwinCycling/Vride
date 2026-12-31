import {BUTTERTUBS_SOUTH_STATION_SHIFT} from '../james-herriot-world.mjs';
import {planHerriot,physicalKey} from './herriot/placement.mjs';
import {localPoint,measurePlacement,placementIdentity,stableHash} from './placement-engine.mjs';
import {sourceSampler,physicalSight} from './placement-context.mjs';
import {HERRIOT_PADS} from '../james-herriot-pads.mjs';
import {DARROWBY_PILOT} from '../james-herriot-darrowby-plan.mjs';
import {HERRIOT_SECONDARY_PILOT} from '../james-herriot-secondary-plan.mjs';
import {DARROWBY_CROSSROADS_SITES,DARROWBY_CROSSROADS_WALLS} from '../james-herriot-darrowby-crossroads-plan.mjs';
const SECONDARY_ANCHORS=new Set(HERRIOT_SECONDARY_PILOT.map(p=>p.anchor));

// Anchors are measured in the original physical edge direction. Each site has
// a small search area, and stays empty when none of its positions are safe.
const sites=[
 ['dales-road','darrowby-square',230,'square','market'],
 ['dales-road','drovers',155,'pub','inn'],
 ['dales-road','skeldale',320,'surgery','village'],
 ['dales-road','darrowby-seven',190,'seven','village'],
 ['dales-road','darrowby-eight',345,'eight','village'],
 ['swaledale','swale-farm',225,'yard','farm'],
 ['swaledale','swale-flock',820,'flock','pasture'],
 ['wensleydale','wensley-farm',225,'yard','farm'],
 ['askrigg-road','askrigg-houses',470,'cottage','village'],
 ['askrigg-road','askrigg-shop',515,'baker','village'],
 ['upper-dale','upper-farm',610,'farmhouse','farm'],
 ['upper-dale','upper-cows',950,'friesian','pasture'],
 ['market-road','market-farm',570,'milkDelivery','farm'],
 ['tan-hill-road','tan-inn',610,'isolatedInn','moor'],
 ['fleet-moss-road','fleet-sheep',470,'swaledale','fell'],
 ['buttertubs-south','buttertubs-rock',390,'boulder','fell']
];
const wallSites=[
 ['dales-road',620,78,11],['dales-road',1050,54,-13],
 ['swaledale',360,65,-12],['swaledale',925,90,16],
 ['wensleydale',365,82,13],['askrigg-road',850,104,-16],
 ['askrigg-road',1370,65,13],['upper-dale',930,78,-15],
 ['buttertubs-south',670,58,14],['market-road',370,72,-12]
];
const floraSites=[
 ['dales-road',520,'oak','valley'],['dales-road',860,'ash','valley'],
 ['swaledale',120,'beech','valley'],['swaledale',490,'fern','stream'],
 ['swaledale',1030,'oak','valley'],['wensleydale',440,'ash','valley'],
 ['wensleydale',770,'fern','stream'],['askrigg-road',1050,'birch','valley'],
 ['upper-dale',1250,'oak','farm'],['upper-dale',1480,'hedge','pasture'],
 ['buttertubs-north',350,'heather','fell'],['buttertubs-north',590,'heather','fell'],
 ['buttertubs-south',820,'heather','fell'],['tan-hill-road',300,'heather','moor'],
 ['tan-hill-road',850,'grass','moor'],['fleet-moss-road',720,'heather','fell'],
 ['moor-return',1100,'heather','moor'],['moor-return',2300,'shrub','moor'],
 ['market-road',710,'ash','valley'],['upper-dale',1720,'shorthorn','pasture'],
 ['swaledale',1080,'lamb','pasture'],['wensleydale',920,'sheep','pasture'],
];
const id=n=>'yorkshire.1940.'+n;
const edge=n=>'herriot-'+n;
const offsets=[0,-18,18,-36,36,-60,60];
const sides=[1,-1];

export function herriotPlacementSites(samples,frames,manifest){
  if(!samples?.length||!manifest)return [];
  const at=sourceSampler(samples),assets=new Map(manifest.assets.map(a=>[a.id,a])),out=[];
  for(const f of frames??[]){
    const name=f.roadWidth<=2.841?'bridgeBeck':'bridgeRiver',a=assets.get(id(name));
    if(a)out.push({type:'bridge',asset:a,frame:f,segment:f.segmentId,anchor:f.id,station:f.station,x:f.x,z:f.z});
  }
  for(const [e,anchor,station,name,habitat] of [...sites,...floraSites.map(([e,s,n,h])=>[e,n+'-'+s,s,n,h])]){
    if(SECONDARY_ANCHORS.has(anchor))continue; // preserve the physical key at its one new measured source site
    const asset=assets.get(id(name));if(!asset||!asset.habitat.includes(habitat))continue;
    const segment=edge(e),pad=HERRIOT_PADS.find(p=>p.anchor===anchor),alternatives=[],sourceStation=station+(e==='buttertubs-south'&&station>=624?BUTTERTUBS_SOUTH_STATION_SHIFT:0);
    if(pad){
      alternatives.push({x:pad.x,z:pad.z,yaw:pad.yaw,station:pad.station??(anchor==='drovers'?125:anchor==='darrowby-square'?280:
        anchor==='skeldale'?330:anchor==='tan-inn'?590:165),side:1,rank:0});
      out.push({type:'asset',asset,segment,anchor,station,habitat,alternatives,x:pad.x,z:pad.z});continue;
    }
    for(const delta of offsets){
      const s=sourceStation+delta,f=at(segment,s);if(!f||s<0)continue;
      for(const side of sides)for(const extra of [0,6,14]){
        const offset=6+asset.clearance[1]/2+extra;
        const x=f.x-f.tz*side*offset,z=f.z+f.tx*side*offset;
        const yaw=Math.atan2(f.x-x,f.z-z);
        alternatives.push({x,z,yaw,station:s,side,rank:Math.abs(delta)+extra*1.4+(side<0?5:0)});
      }
    }
    if(alternatives.length)out.push({type:'asset',asset,segment,anchor,station:sourceStation,habitat,alternatives,
      x:alternatives[0].x,z:alternatives[0].z});
  }
  for(const pad of [...DARROWBY_PILOT,...HERRIOT_SECONDARY_PILOT,...DARROWBY_CROSSROADS_SITES]){
    const segment=pad.segment??edge('dales-road');
    if(pad.role==='wall'){out.push({type:'wall',segment,anchor:pad.anchor,station:pad.station,length:pad.length,offset:pad.side*pad.offset,x:pad.x,z:pad.z});continue;}
    const asset=assets.get(id(pad.asset));if(!asset||!asset.habitat.includes(pad.habitat))continue;
    out.push({type:'asset',asset,segment,anchor:pad.anchor,station:pad.station,habitat:pad.habitat,
      pilotRole:pad.role,alternatives:[{x:pad.x,z:pad.z,yaw:pad.yaw,station:pad.station,side:pad.side,rank:0,variant:pad.variant}],x:pad.x,z:pad.z});
  }
  for(const [e,station,offset,length,anchor] of DARROWBY_CROSSROADS_WALLS){
    const segment=edge(e),f=at(segment,station);if(f)out.push({type:'wall',segment,station,offset,length,
      anchor:'darrowby-crossroads-'+anchor,x:f.x-f.tz*offset,z:f.z+f.tx*offset});
  }
  for(const [e,station,length,offset] of wallSites){
    const segment=edge(e),sourceStation=station+(e==='buttertubs-south'&&station>=624?BUTTERTUBS_SOUTH_STATION_SHIFT:0),f=at(segment,sourceStation);if(f)out.push({type:'wall',segment,station:sourceStation,anchor:'wall-'+station,
      length,offset,x:f.x-f.tz*offset,z:f.z+f.tx*offset});
  }
  return out;
}

function measuredSlope(p,a,ground){
  const w=a.clearance[0],d=a.clearance[1],ys=[];
  for(const x of [-w/2,0,w/2])for(const z of [-d/2,0,d/2]){
    const q=localPoint(p,x,z),y=ground(q.x,q.z);if(!Number.isFinite(y))return Infinity;ys.push(y);
  }
  return 100*(Math.max(...ys)-Math.min(...ys))/Math.min(w,d);
}
function centre(p,a){
  const x=(a.min[0]+a.max[0])/2,z=(a.min[2]+a.max[2])/2;
  return {...localPoint(p,x,z),yaw:p.yaw};
}
function clearSight(origin,target,env){
  const n=Math.max(2,Math.ceil(Math.hypot(target.x-origin.x,target.z-origin.z)/2));
  for(let k=1;k<n;k++){
    const t=k/n,x=origin.x+(target.x-origin.x)*t,z=origin.z+(target.z-origin.z)*t,y=origin.y+(target.y-origin.y)*t;
    const h=env.ground(x,z);
    if(!Number.isFinite(h)||h>y-.06||env.obstacleAt(x,z,y-.08,y+.08)!==false)return false;
  }
  return true;
}
// Test a walk from the entrance to the verge, including its ground grade.
export function clearHerriotAccess(entrance,road,env){
  if(!road)return false;
  const at=t=>({x:entrance.x+(road.x-entrance.x)*t,z:entrance.z+(road.z-entrance.z)*t});
  const endDistance=env.roadDistance(road.x,road.z);
  if(!Number.isFinite(endDistance)||endDistance>1.25)return false;
  let lo=0,hi=1;
  for(let k=0;k<16;k++){const t=(lo+hi)/2,p=at(t);if(env.roadDistance(p.x,p.z)>1.25)lo=t;else hi=t;}
  const end=at(lo),n=Math.max(2,Math.ceil(Math.hypot(end.x-entrance.x,end.z-entrance.z)));
  const walkGround=env.walkGround??env.ground;
  let previous={...entrance,y:walkGround(entrance.x,entrance.z)};
  if(!Number.isFinite(previous.y))return false;
  for(let k=1;k<=n;k++){
    const {x,z}=at(lo*k/n),y=walkGround(x,z),step=Math.hypot(x-previous.x,z-previous.z);
    if(!Number.isFinite(y)||env.water(x,z)||Math.abs(y-previous.y)>Math.max(.15,step*.45)||
       env.obstacleAt(x,z,y+.08,y+2,y)!==false||env.index.conflict({x,z,yaw:0,width:1.5,depth:1.5},.1))return false;
    previous={x,z,y};
  }
  return !Number.isFinite(road.y)||Math.abs(previous.y-road.y)<=1.5;
}
// Parked period vehicles need an actually clear driveway, not a narrow
// pedestrian path. Check three lateral lines through the complete approach;
// no driving is animated or routed and the road itself is never occupied.
export function clearHerriotParkingAccess(entrance,road,env,width){
 if(!road||!Number.isFinite(width))return false;const dx=road.x-entrance.x,dz=road.z-entrance.z,l=Math.hypot(dx,dz),half=Math.max(1.6,width/2+.25),h=env.walkGround??env.ground;if(l<.5)return false;
 const nx=dz/l,nz=-dx/l;
 for(const side of [-half,0,half]){
  const from={x:entrance.x+nx*side,z:entrance.z+nz*side},to={x:road.x+nx*side,z:road.z+nz*side,y:road.y};
  if(!clearHerriotAccess(from,to,env))return false;
  let previous={...from,y:h(from.x,from.z)};if(!Number.isFinite(previous.y))return false;
  for(let d=.5;d<=l;d+=.5){const x=from.x+dx*d/l,z=from.z+dz*d/l;if(env.roadDistance(x,z)<=1.25)break;const y=h(x,z);if(!Number.isFinite(y)||Math.abs(y-previous.y)>.18*.5+.015||env.water(x,z)||env.obstacleAt(x,z,y+.08,y+2.6,y)!==false||env.index.conflict({x,z,yaw:0,width:.4,depth:.4},.1))return false;previous={x,z,y};}
 }
 return true;
}
function safeWall(site,at,env){
  const points=[],parts=[],n=site.path?site.path.length-1:Math.ceil(site.length/.95);
  if(site.path&&(!Array.isArray(site.path)||n<1||n>150||site.path.some((p,i)=>!Number.isFinite(p?.x)||!Number.isFinite(p?.z)||(i&&!(Math.hypot(p.x-site.path[i-1].x,p.z-site.path[i-1].z)>=.1&&Math.hypot(p.x-site.path[i-1].x,p.z-site.path[i-1].z)<=.98)))))return null;
  for(let i=0;i<=n;i++){
    const f=site.path?site.path[i]:at(site.segment,site.station-site.length/2+i*site.length/n);
    if(!f)return null;
    const x=site.path?f.x:f.x-f.tz*site.offset,z=site.path?f.z:f.z+f.tx*site.offset,y=env.ground(x,z);
    if(!Number.isFinite(y)||env.water(x,z)||env.roadDistance(x,z)<2||
       env.obstacleAt(x,z,y+.08,y+1.35)!==false)return null;
    if(i&&Math.abs(y-points.at(-1)[1])/Math.max(.1,Math.hypot(x-points.at(-1)[0],z-points.at(-1)[2]))>.6)return null;
    points.push([x,y+.015,z]);
    if(i){
      const a=points[i-1],dx=x-a[0],dz=z-a[2],len=Math.hypot(dx,dz);
      const b={x:(x+a[0])/2,z:(z+a[2])/2,yaw:Math.atan2(-dz,dx),width:len+.02,depth:.72};
      if(env.index.conflict(b,.18))return null;
      parts.push(b);
    }
  }
  return {points,parts};
}

export function planHerriotLandscape(sitesToPlan,samples,manifest,env,season='summer'){
  if(!manifest||!sitesToPlan?.length)return {items:[],decisions:[]};
  const at=sourceSampler(samples),items=[],decisions=[];
  const chosenSeason=['spring','summer','autumn'].includes(season)?season:'autumn';
  const ordered=[...sitesToPlan].sort((a,b)=>
    ((a.type==='bridge'?0:a.type==='wall'?5:a.pilotRole==='decor'||a.pilotRole==='paving'?4:HERRIOT_PADS.some(p=>p.anchor===a.anchor)?1:2)-
     (b.type==='bridge'?0:b.type==='wall'?5:b.pilotRole==='decor'||b.pilotRole==='paving'?4:HERRIOT_PADS.some(p=>p.anchor===b.anchor)?1:2))||
    a.segment.localeCompare(b.segment)||a.station-b.station||a.anchor.localeCompare(b.anchor));
  for(const site of ordered){
    const key=physicalKey(site),reject=reason=>decisions.push({kind:'herriot',key,ok:false,reason});
    if(site.type==='wall'){
      const wall=safeWall(site,at,env);if(!wall){reject('terrain or clearance');continue;}
      wall.parts.forEach(p=>env.index.reserve({...p,kind:'herriot-wall'}));
      const p=wall.points[Math.floor(wall.points.length/2)];
      const xs=wall.points.map(q=>q[0]),zs=wall.points.map(q=>q[2]),a=wall.points[0],b=wall.points.at(-1);
      const chord=Math.hypot(b[0]-a[0],b[2]-a[2]);
      const curved=wall.points.some(q=>Math.abs((b[0]-a[0])*(q[2]-a[2])-(b[2]-a[2])*(q[0]-a[0]))/Math.max(1,chord)>.7);
      const high=['wall-1050','wall-850','wall-930'].includes(site.anchor);
      const wallType=high?'wallHigh':curved?'wallCurve':'wallLow';
      items.push({...placementIdentity({objectId:key}),kind:'herriot-wall',assetId:id(wallType),high,near:36,x:p[0],y:p[1],z:p[2],yaw:0,
        width:2*Math.max(...xs.map(x=>Math.abs(x-p[0])))+1,depth:2*Math.max(...zs.map(z=>Math.abs(z-p[2])))+1,height:high?1.4:.9,
        points:wall.points,segment:site.segment,station:site.station,season:chosenSeason});
      decisions.push({kind:'herriot-wall',key,ok:true,reason:'approved'});continue;
    }
    const a=site.asset;
    if(site.type==='bridge'){
      const f=site.frame,span=a.bridge.span,first=at(site.segment,site.station-span/2),last=at(site.segment,site.station+span/2);
      if(!first||!last||f.roadWidth>a.bridge.clearWidth){reject('bridge width');continue;}
      const grade=(last.y-first.y)/span;
      const yaw=Math.atan2(-f.tz,f.tx),frame={x:f.x,z:f.z,yaw};
      const bankOk=[first,last].every(p=>Number.isFinite(env.ground(p.x,p.z))&&Math.abs(env.ground(p.x,p.z)-p.y)<1.5);
      const bounds={...frame,width:a.size[0]+.4,depth:a.size[2]+.3};
      if(!bankOk||Math.abs(grade)>.02||env.index.conflict(bounds,.1)){reject('bridge banks or grade');continue;}
      const p={...frame,y:f.y-.07,station:site.station,segment:site.segment,anchor:site.anchor,
        id:a.id,region:manifest.region,year:1940,habitat:'stream',slope:grade*100,roadWidth:f.roadWidth,
        width:a.clearance[0],depth:a.clearance[1],headroom:a.clearance[2],
        grounded:true,sightClear:true,doorsClear:true,junctionClear:true,waterChecked:true,roadClear:true,accessClear:true,
        waterMatch:true,banks:true};
      const result=planHerriot(manifest,[p],{season:chosenSeason,reserve:()=>{env.index.reserve({...bounds,kind:'herriot-bridge'});return true;}});
      if(!result.accepted.length){reject(result.skipped[0]?.reason??'bridge');continue;}
      items.push({...placementIdentity({objectId:key}),kind:'herriot',assetId:a.id,x:p.x,y:p.y,z:p.z,yaw,
        roll:Math.atan(grade),width:bounds.width,depth:bounds.depth,height:a.size[1],variant:0,near:a.lod.near,segment:site.segment,station:site.station,season:chosenSeason});
      decisions.push({kind:'herriot-bridge',key,ok:true,reason:'approved'});continue;
    }
    let placed=false,lastReason='no suitable ground';
    const candidates=site.alternatives.map(p=>({...p,slope:measuredSlope(p,a,env.ground)}))
      .filter(p=>p.slope<=a.maxSlopePct).sort((a,b)=>a.rank-b.rank||a.slope-b.slope);
    for(const p of candidates){
      const c=centre(p,a),spec={width:a.clearance[0],depth:a.clearance[1],height:a.clearance[2]};
      const natural=['plant','animal'].includes(a.category);
      const relief=natural?Math.max(.22,Math.min(4,a.maxSlopePct/100*Math.min(spec.width,spec.depth))):.30;
      const m=measurePlacement(c,spec,env,{relief});
      if(!m.ok){lastReason=m.reason;continue;}
      const target={x:c.x,y:m.y+spec.height*.67,z:c.z};
      if(!physicalSight(at,site.segment,p.station).some(o=>clearSight(o,target,env))){lastReason='sightline';continue;}
      if(natural)m.y=env.ground(p.x,p.z)+.015;
      // Vegetation and animals have no doorway. Their full footprint and sight
      // have already been checked above.
      const entrance=localPoint({...p},0,a.max[2]+.5),road=at(site.segment,p.station);
      const access=site.pilotRole==='parking'?clearHerriotParkingAccess(entrance,road,env,a.clearance[0]):natural||site.pilotRole==='paving'||site.pilotRole==='decor'||clearHerriotAccess(entrance,road,env);
      if(!access){lastReason='access';continue;}
      const point={...p,y:m.y,station:p.station,segment:site.segment,anchor:site.anchor,id:a.id,
        region:manifest.region,year:1940,habitat:site.habitat,slope:p.slope,roadWidth:1,
        width:a.clearance[0],depth:a.clearance[1],headroom:a.clearance[2],
        grounded:true,sightClear:true,doorsClear:access,junctionClear:true,waterChecked:true,roadClear:true,accessClear:access,
        sweptClear:true,leftHand:true,hostChecked:true};
      const result=planHerriot(manifest,[point],{season:chosenSeason,reserve:()=>{
        env.index.reserve({...c,...spec,kind:'herriot'});
        if(site.pilotRole==='building'||site.pilotRole==='parking'||['drovers','darrowby-square','skeldale'].includes(site.anchor)){
          // Keep the approved entrance corridor free after subsequent decor.
          const dx=road.x-entrance.x,dz=road.z-entrance.z,l=Math.hypot(dx,dz);
          if(l>3){const to= Math.max(0,l-3.5),from=Math.min(to,1.3);if(to-from>.5)env.index.reserve({x:entrance.x+dx/l*(from+to)/2,z:entrance.z+dz/l*(from+to)/2,yaw:p.yaw,width:site.pilotRole==='parking'?Math.max(3.2,a.clearance[0]+.5):2.1,depth:to-from,kind:'herriot-access',owner:key});}
        }
        return true;}});
      if(!result.accepted.length){lastReason=result.skipped[0]?.reason??'rejected';continue;}
      const item=result.accepted[0];
      items.push({...placementIdentity({objectId:key}),kind:'herriot',assetId:a.id,x:p.x,y:m.y,z:p.z,yaw:p.yaw,
        width:spec.width,depth:spec.depth,height:spec.height,variant:item.variant,seed:item.seed,near:a.lod.near,segment:site.segment,station:p.station,season:chosenSeason});
      decisions.push({kind:'herriot',key,ok:true,reason:'approved',id:a.id});placed=true;break;
    }
    if(!placed)reject(lastReason);
  }
  return {items,decisions};
}

export const herriotPlanSignature=sites=>stableHash((sites??[]).map(s=>[s.segment,s.anchor,s.station]).join('|'));
