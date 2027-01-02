import {ObjectIndex,localPoint,measurePlacement,placeMeasured,stableHash,supportPlane} from '../../assets/landscape-objects/placement-engine.mjs';
import {planRacePlacement} from '../../assets/landscape-objects/race-placement-planner.mjs';

// The event name is used on course furniture throughout this route.
export const amstelEventBrand=Object.freeze({text:'Amstel Gold Race',color:'#b5192a',ink:'#ffffff'});

// Include mapped side roads in the same clearance checks as the main ride line.
export function createRoadClearance(roads,model){
  const cells=new Map(),size=40;
  for(const road of roads)for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],ax=a[0],az=-a[1],bx=b[0],bz=-b[1];
    const radius=road.width/2,pad=radius+15,seg={ax,az,dx:bx-ax,dz:bz-az,radius};
    for(let x=Math.floor((Math.min(ax,bx)-pad)/size);x<=Math.floor((Math.max(ax,bx)+pad)/size);x++)
      for(let z=Math.floor((Math.min(az,bz)-pad)/size);z<=Math.floor((Math.max(az,bz)+pad)/size);z++){
        const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(seg);
      }
  }
  return (x,z,limit=100)=>{
    let d=model.roadDistance(x,z,limit);
    for(const a of cells.get(Math.floor(x/size)+','+Math.floor(z/size))??[]){
      const t=Math.max(0,Math.min(1,((x-a.ax)*a.dx+(z-a.az)*a.dz)/(a.dx*a.dx+a.dz*a.dz||1)));
      d=Math.min(d,Math.max(0,Math.hypot(x-a.ax-t*a.dx,z-a.az-t*a.dz)-a.radius));
    }
    return d;
  };
}

export function planPreviewPlacement({data,model,terrain,buildings,fences,sideRoads,routeId='agr-heiweg-bemelerberg'}){
  const obstacles=new ObjectIndex(32),roadDistance=createRoadClearance(sideRoads,model);
  for(const b of buildings){
    const xs=b.ring.map(p=>p[0]),zs=b.ring.map(p=>-p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    if(x1>x0&&z1>z0)obstacles.reserve({x:(x0+x1)/2,z:(z0+z1)/2,width:x1-x0,depth:z1-z0,yaw:0,kind:'building',buildingId:b.id});
  }
  for(const fence of fences)for(let i=1;i<fence.points.length;i++){
    const a=fence.points[i-1],b=fence.points[i],dx=b[0]-a[0],dz=a[1]-b[1],len=Math.hypot(dx,dz);
    if(len>.1)obstacles.reserve({x:(a[0]+b[0])/2,z:-(a[1]+b[1])/2,width:fence.kind==='hedge'?1.2:.5,
      depth:len,yaw:Math.atan2(dx,dz),kind:'boundary'});
  }
  // Match the shared placement coordinator's walking clearance.
  const env={index:obstacles,walkMargin:.15,ground:(x,z)=>terrain.ground(x,z),water:(x,z)=>terrain.water(x,z),roadDistance,
    obstacleAt:(x,z)=>!!obstacles.conflict({x,z,width:.08,depth:.08,yaw:0},.05)};
  const startItems=[];
  const start=model.frameAt(0);
  for(const extra of [0,1.4,2.8]){
    const half=start.halfWidth+extra,foot=half+1.175;
    const whole={...start,width:2*half+3.8,depth:2,height:6.5};
    const plane=supportPlane(start,2*foot,2,env.ground);
    if(!plane||obstacles.conflict(whole,.2))continue;
    const feet=[-1,1].map(side=>measurePlacement(
      {...localPoint(start,side*foot,0),yaw:start.yaw},{width:1.45,depth:2,height:1},env,{relief:.12,plane}));
    if(feet.some(f=>!f.ok||Math.abs(f.y-start.y)>.65))continue;
    startItems.push(obstacles.reserve({...whole,kind:'arch',y:Math.max(...feet.map(f=>f.y)),
      tilt:{x:plane.slopeX,z:plane.slopeZ},roadWidth:2*half,label:'START',routeId,station:0}));
    break;
  }
  findStart: if(!startItems.length)for(const at of [0,2,5,10,15]){
    const frame=model.frameAt(at);
    for(const side of [1,-1])for(const offset of [2.4,3.8,5.2,6.5,8,10,12]){
      const p=localPoint(frame,side*(frame.halfWidth+offset),0);
      const r=placeMeasured('distanceBoard',{...p,yaw:frame.yaw+(side>0?-Math.PI/2:Math.PI/2)},
        {width:1.15,depth:.8,height:2.22},env,
        {relief:.12,meta:{label:'START',routeId,station:0,placementStation:at,side}});
      if(r.ok){startItems.push(r.item);break findStart;}
    }
  }
  const highlights=data.climbs.filter(c=>c.rise>=40);
  const events=[...highlights.map(c=>({kind:'summit',id:c.name,station:c.end})),
    {kind:'finish',id:'finish',station:model.length}];
  const race=planRacePlacement({routeId,events,frameAt:model.frameAt,env,countryCodes:['NL']});
  const items=[...startItems,...race.items];
  function sideFrame(s,side,offset){
    const f=model.frameAt(s),p=localPoint(f,side*(f.halfWidth+offset),0);
    return {...p,yaw:f.yaw+(side>0?-Math.PI/2:Math.PI/2)};
  }
  for(const c of data.climbs){
    if(c.rise<15)continue;
    for(const side of [1,-1]){
      const r=placeMeasured('climbBoard',sideFrame(c.start,side,1.8),{width:1.15,depth:.8,height:2.22},env,
        {relief:.12,meta:{routeId,station:c.start,climbName:c.name,climbLength:Math.round(c.end-c.start),
          climbAscent:c.rise,signType:'foot',side}});
      if(r.ok){items.push(r.item);break;}
    }
  }
  for(const target of [...highlights.map(c=>c.end),model.length]){
    for(const side of [1,-1])for(let d=18;d<=58;d+=4){
      const s=Math.max(0,Math.min(model.length,target-d)),f=sideFrame(s,side,2.1);
      const r=placeMeasured('barrier',f,{width:2.35,depth:2.5,height:2.05},env,
        {relief:.12,meta:{routeId,station:s,side,animationSeed:stableHash(target+':'+side+':'+d)}});
      if(r.ok)items.push(r.item);
    }
  }
  // Photographers stand behind a measured barrier at selected climb tops.
  for(const [i,target] of [...highlights.map(c=>c.end),model.length].entries()){
    const side=i%2?1:-1;
    if(!items.some(p=>p.kind==='barrier'&&p.side===side&&Math.abs(p.station-(target-32))<25))continue;
    for(const offset of [6.8,8.5,10]){
      const r=placeMeasured('photographer',sideFrame(Math.max(0,target-32),side,offset),
        {width:1.8,depth:1.8,height:2.1},env,
        {relief:.12,meta:{routeId,station:target-32,side,fenced:true,variant:i%4}});
      if(r.ok){items.push(r.item);break;}
    }
  }
  for(let s=240;s<model.length-100;s+=650)for(const side of [1,-1]){
    const f=sideFrame(s,side,11),sample=terrain.sample(f.x,f.z);
    if(sample?.cover!==3)continue;
    const species=stableHash(String(s))%3?'cow':'sheep';
    for(let i=0;i<3;i++){
      const q=localPoint(f,(i-1)*3.3,((i%2)-.5)*3);
      const r=placeMeasured('wildlife',{...q,yaw:f.yaw},{width:2.2,depth:2.5,height:2.4},env,
        {relief:.1,meta:{routeId,station:s,species,animationSeed:stableHash(s+':'+side+':'+i)}});
      if(r.ok)items.push(r.item);
    }
  }
  for(const b of buildings){
    if(!['church','chapel','school','hotel'].includes(b.kind))continue;
    const ring=b.ring.slice(0,-1),cx=ring.reduce((a,p)=>a+p[0],0)/ring.length;
    const cz=-ring.reduce((a,p)=>a+p[1],0)/ring.length,near=model.nearest(cx,cz,55);
    if(!near)continue;
    const f=model.frameAt(near.station),yaw=Math.atan2(f.x-cx,f.z-cz);
    for(const [kind,w,d,h] of [['bench',2,.88,1.04],['flowers',1.65,.86,1.1]]){
      for(const offset of [7,10,14,18]){
        const q=localPoint({x:cx,z:cz,yaw},kind==='bench'?2.2:-2.2,offset);
        const r=placeMeasured(kind,{...q,yaw},{width:w,depth:d,height:h},env,
          {relief:.12,meta:{routeId,station:near.station,variant:Number(b.id)%4}});
        if(r.ok){items.push(r.item);break;}
      }
    }
  }
  if(routeId==='limburgs-mooiste'){
    for(const b of buildings){
      if(stableHash(String(b.id))%7!==0||!['house','residential','terrace','yes','detached'].includes(b.kind))continue;
      const ring=b.ring.slice(0,-1);if(ring.length<3)continue;
      const x=ring.reduce((a,p)=>a+p[0],0)/ring.length,z=-ring.reduce((a,p)=>a+p[1],0)/ring.length;
      const near=model.nearest(x,z,24);if(!near||near.distance<7)continue;
      const f=model.frameAt(near.station),yaw=Math.atan2(f.x-x,f.z-z);
      for(const offset of [2.4,-2.4]){
        const q=localPoint({x,z,yaw},offset,Math.min(near.distance-4,9));
        const r=placeMeasured('flowers',{...q,yaw},{width:1.65,depth:.86,height:1.1},env,
          {relief:.12,meta:{routeId,station:near.station,variant:stableHash(String(b.id))%4}});
        if(r.ok){items.push(r.item);break;}
      }
    }
  }
  for(const item of items){
    if(['arch','inflatable','distanceBoard','barrier','grandstand'].includes(item.kind)){
      item.eventBrand=amstelEventBrand;
      if(item.kind==='barrier')item.brand=amstelEventBrand;
    }
  }
  return {items,decisions:race.decisions,obstacles,roadDistance};
}
