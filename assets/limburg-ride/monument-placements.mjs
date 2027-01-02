import {measurePlacement,overlaps} from '../../assets/landscape-objects/placement-engine.mjs';

// Monument identities refer to mapped buildings, never to a displaced scenery slot.
export const monumentSites=Object.freeze([
  {id:274517393,name:'Broekhofkapel',kind:'brickChapel',source:'https://monumentenregister.cultureelerfgoed.nl/monumenten/506469',axis:'depth',coverage:.82},
  {id:277106948,name:"Mariakapel 't Rooth",kind:'marlChapel',source:'https://www.kerkgebouwen-in-limburg.nl/kerken/rooth-t/mariakapel-t-rooth',axis:'width',coverage:.52},
  {id:900591058,name:'Kalkoven Kurvers',kind:'kiln',source:'https://monumentenregister.cultureelerfgoed.nl/monumenten/507159',axis:'width',coverage:.78},
  {id:276810738,name:'Hoeve Blankenberg',kind:'courtyard',source:'https://monumentenregister.cultureelerfgoed.nl/monumenten/39743',mode:'mapped'}
]);
export const cafeSites=Object.freeze([
  {id:2813508754,buildingId:276771191,name:'Gasterij A Gen Kirk',address:'Oude Baan 24, Wahlwiller',
    source:'https://www.ontdekgulpenwittem.nl/eten-drinken/detail/gasterij-a-gen-kirk/73531/',
    addressSource:'https://api.pdok.nl/bzk/locatieserver/search/v3_1/lookup?id=adr-e403f7e3878feaf6454c376ea26ead2b'}
]);

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ringOf=b=>b.ring.slice(0,-1).map(([x,n])=>[x,-n]);
export function polygonArea(ring){
  return Math.abs(ring.reduce((a,p,i)=>{const q=ring[(i+1)%ring.length];return a+p[0]*q[1]-q[0]*p[1];},0))/2;
}
function edgeDistance(x,z,ring){
  let d=Infinity;
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,e]=ring[(i+1)%ring.length],dx=c-a,dz=e-b;
    const u=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
    d=Math.min(d,Math.hypot(x-a-u*dx,z-b-u*dz));
  }
  return d;
}
export function insidePolygon(x,z,ring){
  if(edgeDistance(x,z,ring)<.015)return true;
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
export function monumentPoint(p,u,v){
  return {x:p.x+Math.cos(p.yaw)*u+Math.sin(p.yaw)*v,
    z:p.z-Math.sin(p.yaw)*u+Math.cos(p.yaw)*v};
}
function fits(p,ring){
  // Check the whole boundary, including recesses of concave mapped footprints.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4],steps=Math.ceil(Math.max(p.width,p.depth)/.08);
    for(let j=0;j<=steps;j++){
      const t=j/steps,q=monumentPoint(p,(a[0]+(b[0]-a[0])*t)*p.width/2,(a[1]+(b[1]-a[1])*t)*p.depth/2);
      if(!insidePolygon(q.x,q.z,ring))return false;
    }
  }
  return insidePolygon(p.x,p.z,ring);
}

export function fitMonumentFootprint(ring,axis,frontDistance=()=>0){
  const area=polygonArea(ring);if(ring.length<3||area<4)return null;
  const choices=[];
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1];
    if(Math.hypot(dx,dz)<1)continue;
    const initial=axis==='depth'?Math.atan2(dx,dz):Math.atan2(-dz,dx);
    for(const yaw of [initial,initial+Math.PI]){
      const c=Math.cos(yaw),s=Math.sin(yaw),u=ring.map(([x,z])=>x*c-z*s),v=ring.map(([x,z])=>x*s+z*c);
      const u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v);
      const w=u1-u0,d=v1-v0,cu=(u0+u1)/2,cv=(v0+v1)/2;
      if((axis==='depth'&&d<w)||(axis==='width'&&w<d))continue;
      // A recessed or angled outline can have its bounding-box centre outside the usable area.
      const offsets=ring.length>5?[-.25,-.125,0,.125,.25]:[0];
      for(const du of offsets)for(const dv of offsets){
        const u=cu+du*w,v=cv+dv*d,center={x:u*c+v*s,z:-u*s+v*c,yaw};
        let lo=0,hi=Math.min(.997,1-2*Math.abs(du),1-2*Math.abs(dv));
        if(!fits({...center,width:w*.03,depth:d*.03},ring))continue;
        for(let step=0;step<9;step++){
          const scale=(lo+hi)/2;
          if(fits({...center,width:w*scale,depth:d*scale},ring))lo=scale;else hi=scale;
        }
        if(lo<.3)continue;
        const p={...center,width:w*lo,depth:d*lo},front=monumentPoint(p,0,p.depth/2);
        choices.push({...p,coverage:p.width*p.depth/area,frontDistance:frontDistance(front.x,front.z)});
      }
    }
  }
  // Opposite faces have the same area. Prefer the face visible from the road.
  choices.sort((a,b)=>Math.abs(a.coverage-b.coverage)>.002?b.coverage-a.coverage:a.frontDistance-b.frontDistance);
  return choices[0]??null;
}

// A replacement may occupy its own building, while all other reservations remain
// protected. The same geometry checks used by roadside objects apply here.
export function measureMonumentModules(modules,{buildingId,height,station,terrain,model,roadDistance,obstacles}){
  if(!obstacles||!Number.isFinite(station))return {ok:false,reason:'missing geometry'};
  const own=a=>a.kind==='building'&&a.buildingId===buildingId;
  const conflict=(b,pad)=>obstacles.query(b,pad).find(a=>!own(a)&&overlaps(a,b,pad))??null;
  const env={index:{conflict},walkMargin:1.5,ground:(x,z)=>terrain.ground(x,z),
    water:(x,z)=>terrain.water(x,z),roadDistance,
    obstacleAt:(x,z)=>!!conflict({x,z,width:.08,depth:.08,yaw:0},.05)};
  const sight=[-15,15].map(d=>{const p=model.position(station+d);return {x:p.x,y:p.y+1.6,z:p.z};});
  const measurements=[];
  for(const m of modules){
    const r=measurePlacement(m,{width:m.width,depth:m.depth,height},env,{relief:.12,sight});
    if(!r.ok)return {ok:false,reason:r.reason};
    measurements.push(r);
  }
  return {ok:true,measurements};
}

export function resolveMonumentTerraces(plans,terraces){
  return plans.map(p=>p.mode==='facade'&&!terraces.some(t=>t.sourceId===p.id)
    ?{...p,mode:'mapped',placementReason:'terrace clearance or sightline'}:p);
}

export function planMonuments({buildings,cafes=[],terrain,model,roadDistance,obstacles}){
  const plans=[];
  for(const site of monumentSites){
    const matches=buildings.filter(b=>b.id===site.id&&b.name===site.name);
    if(matches.length!==1)continue;
    const building=matches[0],ring=ringOf(building);
    if(ring.length<3)continue;
    const center=ring.reduce((a,[x,z])=>({x:a.x+x/ring.length,z:a.z+z/ring.length}),{x:0,z:0});
    const nearest=model.nearest(center.x,center.z,100);
    if(!nearest)continue;
    const label=site.kind==='kiln'?'Kalkovens Kurvers':site.name;
    // A mapped footprint does not establish a monument entrance.
    if(site.mode==='mapped'||!site.entranceEvidence){
      plans.push({...site,...center,label,station:nearest.station,buildingId:building.id,mode:'mapped'});continue;
    }
    const distance=(x,z)=>Math.min(roadDistance(x,z),model.nearest(x,z,100)?.distance??100);
    const pose=fitMonumentFootprint(ring,site.axis,distance);
    if(!pose||pose.coverage<site.coverage)continue;
    const heights=[];
    for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){
      const p=monumentPoint(pose,(i/6-.5)*pose.width,(j/6-.5)*pose.depth);
      const y=terrain.ground(p.x,p.z);
      if(!Number.isFinite(y)||terrain.water(p.x,p.z)){heights.length=0;break;}
      heights.push(y);
    }
    if(heights.length!==49)continue;
    const count=site.kind==='kiln'?6:1,modules=[];
    for(let i=0;i<count;i++){
      const center=monumentPoint(pose,((i+.5)/count-.5)*pose.width,0);
      const module={...center,yaw:pose.yaw,width:pose.width/count,depth:pose.depth};
      const front=[-.4,0,.4].map(t=>{
        const p=monumentPoint(module,t*module.width,module.depth/2);
        return terrain.ground(p.x,p.z);
      });
      if(!front.every(Number.isFinite)||Math.max(...front)-Math.min(...front)>(site.kind==='kiln'?.5:.2))break;
      const y=front.reduce((a,b)=>a+b,0)/front.length;
      modules.push({...module,y,base:Math.min(...heights)-.25});
    }
    if(modules.length!==count)continue;
    const at=model.nearest(pose.x,pose.z,100);
    if(!at)continue;
    const check=measureMonumentModules(modules,{buildingId:building.id,height:site.kind==='kiln'?4:5,
      station:at.station,terrain,model,roadDistance,obstacles});
    if(!check.ok){
      plans.push({...site,...center,label,station:at.station,buildingId:building.id,mode:'mapped',
        placementReason:check.reason});
      continue;
    }
    for(let i=0;i<modules.length;i++)modules[i].y=check.measurements[i].y;
    plans.push({...site,...pose,label,station:at.station,modules,buildingId:building.id,mode:'kit'});
  }
  for(const site of cafeSites){
    const points=cafes.filter(c=>c.id===site.id&&c.name===site.name);
    const matches=buildings.filter(b=>b.id===site.buildingId);
    if(points.length!==1||matches.length!==1)continue;
    const c=points[0],x=c.x,z=-c.north;
    if(!insidePolygon(x,z,ringOf(matches[0])))continue;
    const nearest=model.nearest(x,z,100);
    if(nearest)plans.push({...site,x,z,label:site.name,station:nearest.station,mode:'facade'});
  }
  return plans;
}
