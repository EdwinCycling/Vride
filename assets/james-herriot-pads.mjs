import {DARROWBY_PILOT,DARROWBY_FRONTAGE} from './james-herriot-darrowby-plan.mjs';
import {HERRIOT_SECONDARY_PILOT,ASKRIGG_FRONTAGE,REETH_FRONTAGE,BUTTERTUBS_COMMUNITY_FRONTAGE} from './james-herriot-secondary-plan.mjs';
import {DARROWBY_CROSSROADS_SURFACE,DARROWBY_CROSSROADS_PADS,DARROWBY_YARDS} from './james-herriot-darrowby-crossroads-plan.mjs';
// Authored earthworks for the historical sites. Heights and orientations are
// fixed in world metres so the terrain and placement planner share the same lots.
export const HERRIOT_PADS=Object.freeze([
 DARROWBY_CROSSROADS_SURFACE,...DARROWBY_CROSSROADS_PADS,...DARROWBY_YARDS,
 ...DARROWBY_PILOT.filter(p=>p.role!=='wall').sort((a,b)=>(a.role==='building'?2:a.role==='paving'?1:0)-(b.role==='building'?2:b.role==='paving'?1:0)),
 {anchor:'drovers',x:-15123.7256,z:-13175.7464,y:227.144127,yaw:.325255, width:17,depth:17,feather:5,group:'darrowby'},
 {anchor:'darrowby-square',x:-15270.900462,z:-13132.509988,y:235.361231,yaw:.227708,width:34,depth:23,feather:5,group:'darrowby'},
 {anchor:'skeldale',x:-15319.046194,z:-13121.083363,y:236.297974,yaw:.193340,width:24,depth:20,feather:5,group:'darrowby'},
 {anchor:'darrowby-seven',x:-15178.165156,z:-13133.211248,y:231.478617,yaw:-1.268246,width:4,depth:6,feather:2.5,group:'darrowby',station:190},
 {anchor:'darrowby-eight',x:-15329.421780,z:-13096.104655,y:236.601673,yaw:-1.375161,width:4,depth:6,feather:2.5,group:'darrowby',station:345},
 {anchor:'swale-farm',x:-16645.54405,z:-13196.63883,y:273.19921,yaw:2.779987,width:30,depth:28,feather:30,roundBlend:true,walkMeters:60,access:{x:-16626.793899,z:-13246.211321,y:281.057826},station:135,group:'swale-farm'},
 {anchor:'wensley-farm',x:-16127.155988,z:-15730.669845,y:259.543,yaw:-.176920,width:30,depth:28,feather:25,roundBlend:true,walkMeters:60,access:{x:-16136.459943,z:-15678.492867,y:257.692988},station:165,group:'wensley-farm'},
 {anchor:'tan-inn',x:-17511.13112,z:-14935.03936,y:289.23623,yaw:-2.037,width:22,depth:20,feather:30,roundBlend:true,access:{x:-17526.316900,z:-14942.680836,y:290.105716},station:1140,group:'tan-inn'},
 ...HERRIOT_SECONDARY_PILOT.filter(p=>p.role==='building'||p.role==='decor'||p.role==='parking')
]);
// Keep the full foundation level even across the fine terrain's boundary triangles.
const foundationMargin=4,padFrames=new WeakMap(),pavingGroups=new WeakMap();
function frameFor(p){
 let f=padFrames.get(p);if(!f){
  const margin=p.margin??foundationMargin,c=Math.cos(p.yaw),s=Math.sin(p.yaw),hw=p.width/2+margin,hd=p.depth/2+margin;
  f={c,s,hw,hd,bx:Math.abs(c)*hw+Math.abs(s)*hd+p.feather*Math.SQRT2,bz:Math.abs(s)*hw+Math.abs(c)*hd+p.feather*Math.SQRT2};
  if(p.access){const dx=p.access.x-p.x,dz=p.access.z-p.z,length=Math.hypot(dx,dz),outer=p.accessOuter??18,tail=p.accessTail??18;f.access={dx,dz,length,start:hd,inner:p.accessInner??2.2,outer,tail,bx:Math.abs(dx)+outer+tail,bz:Math.abs(dz)+outer+tail};}
  padFrames.set(p,f);
 }
 return f;
}

// Metre-space pedestrian frontage. It is an off-road terrain material/grade
// strip, not a road mesh or new routable edge. Its centre stands 6.2m from
// the existing main axis; the only altered terrain is the narrow verge band.
const frontageCell=12,frontageIndex=new Map(),frontageBounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
for(const line of DARROWBY_FRONTAGE)for(let i=1;i<line.points.length;i++){
 const a=line.points[i-1],b=line.points[i],x0=Math.min(a[0],b[0]),x1=Math.max(a[0],b[0]),z0=Math.min(a[2],b[2]),z1=Math.max(a[2],b[2]);
 frontageBounds.x0=Math.min(frontageBounds.x0,x0);frontageBounds.x1=Math.max(frontageBounds.x1,x1);frontageBounds.z0=Math.min(frontageBounds.z0,z0);frontageBounds.z1=Math.max(frontageBounds.z1,z1);
 for(let x=Math.floor((x0-2.1)/frontageCell);x<=Math.floor((x1+2.1)/frontageCell);x++)for(let z=Math.floor((z0-2.1)/frontageCell);z<=Math.floor((z1+2.1)/frontageCell);z++){
  const key=x+':'+z,list=frontageIndex.get(key)??[];list.push({a,b,side:line.side});frontageIndex.set(key,list);
 }
}
const smoothFrontage=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function herriotFrontageAt(x,z,extra=0){
 const edge=2.1+Math.max(0,extra);if(x<frontageBounds.x0-edge||x>frontageBounds.x1+edge||z<frontageBounds.z0-edge||z>frontageBounds.z1+edge)return null;
 const radius=Math.ceil(Math.max(0,extra)/frontageCell),cx=Math.floor(x/frontageCell),cz=Math.floor(z/frontageCell);let best=null;
 for(let ix=cx-radius;ix<=cx+radius;ix++)for(let iz=cz-radius;iz<=cz+radius;iz++)for(const {a,b,side} of frontageIndex.get(ix+':'+iz)??[]){
  const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz))),distance=Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);
  if(distance>edge||best&&distance>=best.distance)continue;
  const station=a[3]+(b[3]-a[3])*t,fade=smoothFrontage(85,104,station)*(1-smoothFrontage(390,410,station));
  best={distance,station,side,y:a[1]+(b[1]-a[1])*t,weight:fade*(1-smoothFrontage(.9,1.45,distance)),gradeWeight:fade*(1-smoothFrontage(.9,2.1,distance))};
 }
 return best;
}

// Independent compact-lane band: do not alter Darrowby's existing frontage
// index or any remote patch. This is a material strip, not a routable path.
const askriggBounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity},askriggPieces=[];
for(const line of ASKRIGG_FRONTAGE)for(let i=1;i<line.points.length;i++){const a=line.points[i-1],b=line.points[i];askriggPieces.push({a,b});askriggBounds.x0=Math.min(askriggBounds.x0,a[0],b[0]);askriggBounds.x1=Math.max(askriggBounds.x1,a[0],b[0]);askriggBounds.z0=Math.min(askriggBounds.z0,a[2],b[2]);askriggBounds.z1=Math.max(askriggBounds.z1,a[2],b[2]);}
export function askriggFrontageAt(x,z,extra=0){
 const edge=1.35+Math.max(0,extra);if(x<askriggBounds.x0-edge||x>askriggBounds.x1+edge||z<askriggBounds.z0-edge||z>askriggBounds.z1+edge)return null;let best=null;
 for(const {a,b} of askriggPieces){const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz))),distance=Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);if(distance>edge||best&&distance>=best.distance)continue;const station=a[3]+(b[3]-a[3])*t,fade=smoothFrontage(44,56,station)*(1-smoothFrontage(136,148,station));best={distance,station,y:a[1]+(b[1]-a[1])*t,weight:fade*(1-smoothFrontage(.7,1.05,distance)),gradeWeight:fade*(1-smoothFrontage(.75,1.35,distance))};}
 return best;
}

// Independent Reeth visual strip. Bounded by real source stations and offset;
// no graph edge, no support mesh, and no global change to historical villages.
const reethBounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity},reethPieces=[];
for(const line of REETH_FRONTAGE)for(let i=1;i<line.points.length;i++){const a=line.points[i-1],b=line.points[i];reethPieces.push({a,b,fade:line.fade});reethBounds.x0=Math.min(reethBounds.x0,a[0],b[0]);reethBounds.x1=Math.max(reethBounds.x1,a[0],b[0]);reethBounds.z0=Math.min(reethBounds.z0,a[2],b[2]);reethBounds.z1=Math.max(reethBounds.z1,a[2],b[2]);}
export function reethFrontageAt(x,z,extra=0){
 const edge=1.35+Math.max(0,extra);if(x<reethBounds.x0-edge||x>reethBounds.x1+edge||z<reethBounds.z0-edge||z>reethBounds.z1+edge)return null;let best=null;
 for(const {a,b,fade} of reethPieces){const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz))),distance=Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);if(distance>edge||best&&distance>=best.distance)continue;const station=a[3]+(b[3]-a[3])*t,w=smoothFrontage(fade[0],fade[1],station)*(1-smoothFrontage(fade[2],fade[3],station));best={distance,station,fade:w,y:a[1]+(b[1]-a[1])*t,weight:w*(1-smoothFrontage(.7,1.05,distance)),gradeWeight:w*(1-smoothFrontage(.75,1.35,distance))};}
 return best;
}

// Local stone market verge, separate source ownership; no height modification.
const communityPoints=BUTTERTUBS_COMMUNITY_FRONTAGE,communityBounds={x0:Math.min(...communityPoints.map(p=>p[0])),x1:Math.max(...communityPoints.map(p=>p[0])),z0:Math.min(...communityPoints.map(p=>p[2])),z1:Math.max(...communityPoints.map(p=>p[2]))};
function communityFrontageAt(x,z,extra=0){
 const edge=1.35+Math.max(0,extra);if(x<communityBounds.x0-edge||x>communityBounds.x1+edge||z<communityBounds.z0-edge||z>communityBounds.z1+edge)return null;let best=null;
 for(let i=1;i<communityPoints.length;i++){const a=communityPoints[i-1],b=communityPoints[i],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz))),distance=Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);if(distance>edge||best&&distance>=best.distance)continue;const station=a[3]+(b[3]-a[3])*t,fade=smoothFrontage(692,700,station)*(1-smoothFrontage(740,748,station));best={distance,fade,weight:fade*(1-smoothFrontage(.7,1.05,distance))};}
 return best;
}

export function shapeHerriotPadHeight(x,z,base,pads=HERRIOT_PADS){
 let y=base;
 // Only the Darrowby terrain patch sees this narrow grade. Preserve a gentle
 // cut/fill limit and let the measured foundation/entrance pads take priority.
 const walk=herriotFrontageAt(x,z);if(walk?.gradeWeight&&pads.some(p=>p.group==='darrowby'))y+=walk.gradeWeight*Math.max(-.75,Math.min(.75,walk.y-y));
 for(const p of pads){
  const dx=x-p.x,dz=z-p.z,{c,s,hw,hd,bx,bz}=frameFor(p);
  if(Math.abs(dx)>bx||Math.abs(dz)>bz)continue;
  const u=Math.abs(c*dx-s*dz)-hw,v=Math.abs(s*dx+c*dz)-hd;
  const d=p.roundBlend?Math.hypot(Math.max(0,u),Math.max(0,v)):Math.max(0,u,v);if(d>=p.feather)continue;
  const t=d/p.feather,weight=1-t*t*(3-2*t);
  y+=weight*(p.y-y);
 }
 // Grade the narrow entrance approach into the road verge. The same surface
 // is used by terrain, road supports and the placement access audit.
 for(const p of pads){
  if(!p.access)continue;
  const {dx,dz,length,start,inner,outer,tail,bx,bz}=frameFor(p).access;
  if(length<=start||Math.abs(x-p.x)>bx||Math.abs(z-p.z)>bz)continue;
  const u=((x-p.x)*dz-(z-p.z)*dx)/length,v=((x-p.x)*dx+(z-p.z)*dz)/length;
  if(v<start||v>length+tail||Math.abs(u)>outer)continue;
  const t=Math.max(0,Math.min(1,(v-start)/(length-start)));
  const smooth=(a,b,n)=>{const q=Math.max(0,Math.min(1,(n-a)/(b-a)));return q*q*(3-2*q);};
  const weight=(1-smooth(inner,outer,Math.abs(u)))*(1-smooth(length,length+tail,v));
  const grade=p.y+(p.access.y-.15-p.y)*t;
  y+=(grade-y)*weight;
 }
 // The old pub forecourt exit and the next short frontage seam have
 // measured steep spots. Smooth the narrow strip between the building cores,
 // never the original doorway/footprint or the actual road surface.
 if(walk?.gradeWeight&&pads.some(p=>p.anchor==='drovers')){
  const blend=(a,b,c,d)=>smoothFrontage(a,b,walk.station)*(1-smoothFrontage(c,d,walk.station));
  const along=walk.side===1?Math.max(blend(133,137,143,149),blend(154,158,164,168),blend(176,179,183,187),blend(192,195,201,205),blend(212,215,221,225),blend(250,253,259,263)):Math.max(blend(176,179,183,187),blend(196,199,205,209)),across=1-smoothFrontage(.9,1.65,walk.distance);
  if(along&&across){let safe=1;for(const p of pads){if(p.group!=='darrowby')continue;const dx=x-p.x,dz=z-p.z,{c,s,bx,bz}=frameFor(p);if(Math.abs(dx)>bx||Math.abs(dz)>bz)continue;
    const u=Math.abs(c*dx-s*dz)-p.width/2,v=Math.abs(s*dx+c*dz)-p.depth/2,d=Math.hypot(Math.max(0,u),Math.max(0,v));safe=Math.min(safe,smoothFrontage(.05,.55,d));if(!safe)break;
   }
   y+=safe*along*across*Math.max(-.66,Math.min(.66,walk.y-y));
  }
 }
 // Only smooth minor grade variation in the narrow Askrigg material band.
 // Do not alter exact building foundations, market roots or driveway grades;
 // leave large height differences visible instead of painting a flat platform.
 const ask=askriggFrontageAt(x,z);if(ask?.gradeWeight&&pads.some(p=>p.group==='askrigg')){
  let safe=1;for(const p of pads){if(p.group!=='askrigg')continue;const dx=x-p.x,dz=z-p.z,{c,s,bx,bz,access}=frameFor(p);if(Math.abs(dx)>Math.max(bx,access?.bx??0)||Math.abs(dz)>Math.max(bz,access?.bz??0))continue;
   const u=Math.abs(c*dx-s*dz)-p.width/2,v=Math.abs(s*dx+c*dz)-p.depth/2,d=Math.hypot(Math.max(0,u),Math.max(0,v));safe=Math.min(safe,smoothFrontage(.1,.8,d));
   if(access){const a=Math.abs((dx*access.dz-dz*access.dx)/access.length),b=(dx*access.dx+dz*access.dz)/access.length;const axial=smoothFrontage(access.start-.65,access.start,b)*(1-smoothFrontage(access.length,access.length+.65,b));safe=Math.min(safe,1-axial*(1-smoothFrontage(access.inner,access.inner+.65,a)));}if(!safe)break;
  }
  y+=safe*ask.gradeWeight*(1-smoothFrontage(.8,1.15,Math.abs(ask.y-y)))*Math.max(-.28,Math.min(.28,ask.y-y));
 }
 return y;
}
export function herriotPadRegions(pads){
 const groups=new Map();
 for(const p of pads){
  const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
  const ex=c*(p.width/2+(p.margin??foundationMargin))+s*(p.depth/2+(p.margin??foundationMargin))+p.feather,
   ez=s*(p.width/2+(p.margin??foundationMargin))+c*(p.depth/2+(p.margin??foundationMargin))+p.feather;
  const b=groups.get(p.group)??{x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity,pads:[]};
  b.x0=Math.min(b.x0,p.x-ex);b.x1=Math.max(b.x1,p.x+ex);
  b.z0=Math.min(b.z0,p.z-ez);b.z1=Math.max(b.z1,p.z+ez);
  if(p.access){
   const rim=Math.max(p.accessOuter??18,p.accessTail??18)+1;
   b.x0=Math.min(b.x0,p.access.x-rim);b.x1=Math.max(b.x1,p.access.x+rim);
   b.z0=Math.min(b.z0,p.access.z-rim);b.z1=Math.max(b.z1,p.access.z+rim);
  }
  b.pads.push(p);groups.set(p.group,b);
 }
 return [...groups.values()];
}

// Keep planted geometry out of the surveyed foundations and their entrance walks.
export function herriotPadClearance(x,z,radius=0,pads=HERRIOT_PADS){
  const r=Math.max(0,Number.isFinite(radius)?radius:0)+1;
  const walk=herriotFrontageAt(x,z,r);if(walk&&walk.distance<.9+r&&walk.station>92&&walk.station<402&&pads.some(p=>p.group==='darrowby'))return true;
  const ask=askriggFrontageAt(x,z,r);if(ask&&ask.distance<.7+r&&ask.station>48&&ask.station<144&&pads.some(p=>p.group==='askrigg'))return true;
  const reeth=reethFrontageAt(x,z,r);if(reeth&&reeth.distance<.7+r&&reeth.fade>.05&&pads.some(p=>p.group==='reeth'))return true;
  const community=communityFrontageAt(x,z,r);if(community&&community.distance<.7+r&&community.fade>.05&&pads.some(p=>p.group==='buttertubs-community'))return true;
  return pads.some(p=>{
    const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=c*dx-s*dz,v=s*dx+c*dz;
    const lot=Math.abs(u)<=p.width/2+(p.margin??foundationMargin)+r&&Math.abs(v)<=p.depth/2+(p.margin??foundationMargin)+r;
    const walk=Math.abs(u)<=2+r&&v>=p.depth/2-r&&v<=p.depth/2+(p.walkMeters??24)+r;
    return lot||walk;
  });
}

// Stone-sett and gravel forecourts sit on the same fine terrain grid, so the
// small gaps between independently reserved library panels remain a coherent
// yard/lane rather than strips of grass. No riding-surface or model is changed.
export function herriotPavingInfluence(x,z,pads=HERRIOT_PADS){
  let value=pads.some(p=>p.group==='darrowby')?(herriotFrontageAt(x,z)?.weight??0):0,list=pavingGroups.get(pads);
  for(const p of pads){
    if(p.group!=='darrowby-crossroads')continue;
    const dx=x-p.x,dz=z-p.z,{c,s,access}=frameFor(p);
    if(p.role==='surface'){
      const u=c*dx-s*dz,v=s*dx+c*dz;
      const edge=Math.hypot(Math.max(0,Math.abs(u)-p.width/2+.6),Math.max(0,Math.abs(v)-p.depth/2+.6));
      value=Math.max(value,1-smoothFrontage(0,1.1,edge));
      if(access&&Math.abs(dx)<access.bx&&Math.abs(dz)<access.bz){
        const across=(dx*access.dz-dz*access.dx)/access.length,along=(dx*access.dx+dz*access.dz)/access.length;
        const d=Math.hypot(across,Math.max(0,p.depth/2-.6-along,along-(access.length-3.1)));
        value=Math.max(value,1-smoothFrontage(1.7,2.2,d));
      }
    }else if(p.role==='building'&&access&&Math.abs(dx)<access.bx&&Math.abs(dz)<access.bz){
      const across=(dx*access.dz-dz*access.dx)/access.length,along=(dx*access.dx+dz*access.dz)/access.length;
      const d=Math.hypot(across,Math.max(0,p.depth/2-.2-along,along-(access.length-3.1)));
      value=Math.max(value,1-smoothFrontage(.7,1.15,d));
    }
  }
  if(pads.some(p=>p.group==='askrigg'))value=Math.max(value,askriggFrontageAt(x,z)?.weight??0);
  if(pads.some(p=>p.group==='reeth'))value=Math.max(value,reethFrontageAt(x,z)?.weight??0);
  if(pads.some(p=>p.group==='buttertubs-community'))value=Math.max(value,communityFrontageAt(x,z)?.weight??0);
  // Narrow individual Askrigg door approaches: stop outside the existing
  // asphalt edge, and do not invent a connected pedestrian or riding road.
  for(const p of pads){if(!['askrigg','reeth','buttertubs-community'].includes(p.group))continue;
    if(p.group==='reeth'&&p.role==='decor')continue;
    if(p.role==='decor'||p.role==='parking'){const {c,s}=frameFor(p),dx=x-p.x,dz=z-p.z,u=c*dx-s*dz,v=s*dx+c*dz,d=Math.hypot(Math.max(0,Math.abs(u)-p.width/2),Math.max(0,Math.abs(v)-p.depth/2));value=Math.max(value,1-smoothFrontage(0,.7,d));if(p.role==='decor')continue;}
    if(!p.access)continue;const a=frameFor(p).access;if(!a||Math.abs(x-p.x)>a.bx||Math.abs(z-p.z)>a.bz)continue;
    const u=((x-p.x)*a.dz-(z-p.z)*a.dx)/a.length,v=((x-p.x)*a.dx+(z-p.z)*a.dz)/a.length;
    const d=Math.hypot(u,Math.max(0,p.depth/2-.2-v,v-(a.length-(p.role==='parking'?2.0:1.2))));value=Math.max(value,1-smoothFrontage(p.role==='parking'?1.5:.7,p.role==='parking'?1.9:1.15,d));
  }

  // Private visual estate approach. Never route or paint the real carriageway.
  for(const p of pads){if(!['upper-manor','market-farmyard'].includes(p.group)||!p.access)continue;const a=frameFor(p).access;if(!a||Math.abs(x-p.x)>a.bx||Math.abs(z-p.z)>a.bz)continue;
    const u=((x-p.x)*a.dz-(z-p.z)*a.dx)/a.length,v=((x-p.x)*a.dx+(z-p.z)*a.dz)/a.length;
    const edgeDistance=Math.hypot(u,Math.max(0,p.depth/2-.2-v,v-(a.length-2.4)));
    value=Math.max(value,1-smoothFrontage(1.35,1.7,edgeDistance));
  }
  if(!list){list=pads.filter(p=>p.role==='paving');pavingGroups.set(pads,list);}
  for(const p of list){
    const dx=x-p.x,dz=z-p.z;if(Math.abs(dx)>10||Math.abs(dz)>10)continue;
    const {c,s}=frameFor(p),u=c*dx-s*dz,v=s*dx+c*dz;
    const w=p.asset==='setts'?3.15:2.15;
    const towardRoad=p.anchor.endsWith('mouth')?6.6:3.65;
    const d=Math.hypot(Math.max(0,Math.abs(u)-w),Math.max(0,v-towardRoad,-v-3.65));
    const t=Math.max(0,Math.min(1,d/1.4));
    value=Math.max(value,1-t*t*(3-2*t));
  }
  return value;
}
