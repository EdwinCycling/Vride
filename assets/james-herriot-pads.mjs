import {DARROWBY_PILOT} from './james-herriot-darrowby-plan.mjs';
// Authored earthworks for the historical sites. Heights and orientations are
// fixed in world metres so the terrain and placement planner share the same lots.
export const HERRIOT_PADS=Object.freeze([
 ...DARROWBY_PILOT.filter(p=>p.role!=='wall').sort((a,b)=>(a.role==='building'?2:a.role==='paving'?1:0)-(b.role==='building'?2:b.role==='paving'?1:0)),
 {anchor:'drovers',x:-15123.7256,z:-13175.7464,y:227.144127,yaw:.325255, width:17,depth:17,feather:5,group:'darrowby'},
 {anchor:'darrowby-square',x:-15270.900462,z:-13132.509988,y:235.361231,yaw:.227708,width:34,depth:23,feather:5,group:'darrowby'},
 {anchor:'skeldale',x:-15319.046194,z:-13121.083363,y:236.297974,yaw:.193340,width:24,depth:20,feather:5,group:'darrowby'},
 {anchor:'darrowby-seven',x:-15178.165156,z:-13133.211248,y:231.478617,yaw:-1.268246,width:4,depth:6,feather:2.5,group:'darrowby',station:190},
 {anchor:'darrowby-eight',x:-15329.421780,z:-13096.104655,y:236.601673,yaw:-1.375161,width:4,depth:6,feather:2.5,group:'darrowby',station:345},
 {anchor:'swale-farm',x:-16645.54405,z:-13196.63883,y:273.19921,yaw:2.779987,width:30,depth:28,feather:30,roundBlend:true,walkMeters:60,access:{x:-16626.793899,z:-13246.211321,y:281.057826},station:135,group:'swale-farm'},
 {anchor:'wensley-farm',x:-16127.155988,z:-15730.669845,y:259.543,yaw:-.176920,width:30,depth:28,feather:25,roundBlend:true,walkMeters:60,access:{x:-16136.459943,z:-15678.492867,y:257.692988},station:165,group:'wensley-farm'},
 {anchor:'tan-inn',x:-17511.13112,z:-14935.03936,y:289.23623,yaw:-2.037,width:22,depth:20,feather:30,roundBlend:true,access:{x:-17526.316900,z:-14942.680836,y:290.105716},station:1140,group:'tan-inn'}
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
export function shapeHerriotPadHeight(x,z,base,pads=HERRIOT_PADS){
 let y=base;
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
  let value=0,list=pavingGroups.get(pads);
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
