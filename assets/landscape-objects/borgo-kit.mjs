import {T,workshop,random,iron,pi} from './herriot/workshop.mjs';

const grit='grit',metal='metal',lime=0xe1cba5,umber=0x775548;
const palettes={
  travertino:[0xe6d6ba,0xd1bb9d,0xc3ac91,0xdbc6a6],
  cotto:[0xb46141,0xcc7650,0x984932,0xb35434],
  pietra:[0xa9977f,0xb7aa96,0x998874,0xc3b29c]
};
const tint=(b,p)=>p[Math.floor(b.r()*p.length)];

// Extrude a polygon in XY or in the horizontal XZ plane.
function prism(b,points,start,depth,color,horizontal=false){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
  b.put(g,color,horizontal?[0,start+depth,0]:[0,0,start],[1,1,1],
    horizontal?b.rot(pi/2):null,grit);
  g.dispose();
}

function volta(b,s,l){
  const {opening,depth,spring,finish}=s,r=opening/2,D=depth/2-.147,body=2*D;
  const wall=palettes[finish],trim=finish==='travertino'?palettes.cotto:palettes.travertino;
  const rise=Math.min(r*.7,1.58),R=(r*r+rise*rise)/(2*rise);
  const cy=spring+rise-R,angle=Math.asin(r/R),H=spring+rise+.68;
  const n=[9,17,27][l],step=2*angle/n;
  const point=(i,offset=0)=>[Math.sin(i*step-angle)*(R+offset),cy+Math.cos(i*step-angle)*(R+offset)];
  const arc=Array.from({length:n+1},(_,i)=>point(i));
  // Keep the entire rectangular clearance free, including the transverse ribs.
  prism(b,[...arc,[r,H],[-r,H]],-D,body,umber);
  for(const a of [-1,1]){
    b.box(umber,a*(r+.2),H/2,0,.36,H,body,grit);
    if(!l){
      b.box(wall[0],a*(r+.2),H/2,0,.4,H,body-.008,grit);
      continue;
    }
    const rows=Math.ceil(H/(l===1?.46:finish==='cotto'?.205:.34)),h=H/rows;
    for(let j=0;j<rows;j++){
      const m=Math.ceil(body/(l===1?1.12:finish==='cotto'?.43:.64)),pitch=body/m;
      for(let i=0;i<m+(j%2);i++){
        const z0=Math.max(0,i-j%2*.5)*pitch,z1=Math.min(m,i+1-j%2*.5)*pitch;
        b.box(tint(b,wall),a*(r+.2),h*(j+.5),(z0+z1)/2-D,
          .38+b.r()*.018,h-.011,z1-z0-.01,grit);
      }
    }
  }
  for(const a of [-1,1]){
    const face=(d)=>a>0?D-d*.16:-D-d*.84;
    for(const side of [-1,1]){
      const rows=l?Math.ceil(spring/.32):1;
      for(let j=0;j<rows;j++){
        const d=.082+b.r()*.02;
        b.box(tint(b,trim),side*(r+.2),(j+.5)*spring/rows,a*(D+.34*d),
          .4,spring/rows-.009,d,grit);
      }
      for(const y of [.12,spring-.08]){
        b.box(lime,side*(r+.2),y,a*(D+.052),.4,.155,.14,grit);
      }
    }
    // A continuous stone spandrel behind the raised radial dressings.
    prism(b,[...arc,[r+.4,spring],[r+.4,H],[-r-.4,H],[-r-.4,spring]],face(.042),.042,wall[1]);
    if(l){
      // Stagger the joints above the arch, cutting each bed against the outer ring.
      const rows=l===1?5:finish==='cotto'?12:7,h=(H-spring)/rows;
      const edge=y=>Math.sqrt(Math.max(0,(R+.265)**2-(y-cy)**2));
      for(let j=0;j<rows;j++){
        const y=spring+j*h+.006,t=y+h-.012;
        for(const side of [-1,1]){
          const end=r+.395,start=edge(y),upper=edge(t);
          let x=end;
          while(x>upper+.036){
            const next=Math.max(upper,x-.38-b.r()*.28);
            const bed=u=>Math.max(y,cy+Math.sqrt(Math.max(0,(R+.265)**2-u*u)));
            const points=[[side*x,t],[side*next,t]];
            if(next>upper||upper===0)points.push([side*next,bed(next)]);
            if(next<start&&start<x)points.push([side*start,y]);
            points.push([side*x,bed(x)]);
            const d=.053+.011*b.r();
            prism(b,points,face(d),d,tint(b,wall));
            x=next-.011;
          }
        }
      }
    }
    for(let i=0;i<n;i++){
      const key=i===(n-1)/2,d=key?.175:.112;
      prism(b,[point(i+.014),point(i+1-.014),point(i+1-.014,key?.39:.301),point(i+.014,key?.39:.301)],
        face(d),d,key?lime:tint(b,trim));
    }
    b.box(lime,0,H-.09,a*(D+.05),opening+.8,.14,.132,grit);
    if(l===2){
      const tiles=Math.ceil((opening+.8)/.19),pitch=(opening+.8)/tiles;
      for(let i=0;i<tiles;i++){
        const x=(i+.5-tiles/2)*pitch;
        b.rod(tint(b,palettes.cotto),[x,H+.061,a*(D-.23)],[x,H+.013,a*(D+.131)],.063,grit,8,.078);
      }
      for(const side of [-1,1]){
        const x=side*r*.8,y=H-.54,z=a*(D+.058);
        for(const t of [0,pi/3,-pi/3])b.box(iron,x,y,z,.32,.034,.033,metal,0,0,t);
        b.ball(iron,x,y,z,.05,.05,.032,metal);
      }
    }
  }
  b.box(0x9b543b,0,H+.024,0,opening+.8,.06,body,grit);
  if(l){
    // Separate radial courses on the soffit. Lift the core away visually by
    // drawing the liners on the opening side of each chord above spring.
    const bays=Math.ceil(body/3.6),span=body/bays;
    for(let j=0;j<bays;j++)for(let i=0;i<n;i++){
      const u=point(i),v=point(i+1);
      const inner=(p,t)=>[p[0],Math.max(spring,p[1]-t)];
      const strip=(z,d,h,c)=>prism(b,[inner(u,h),inner(v,h),[v[0],v[1]+.01],[u[0],u[1]+.01]],z,d,c);
      const z=-D+j*span;
      strip(z+.012,span-.024,.036,tint(b,wall));
      if(j)strip(z-.104,.208,.113,tint(b,trim));
      if(l===2)for(let k=1;k<5;k++)strip(z+k*span/5-.008,.016,.041,umber);
    }
  }
  return {opening,spring,rise,depth,finish};
}

function pozzo(b,s,l){
  const stone=palettes[s.finish],n=l===2?16:8;
  function ring(y,h,r,t,count,colors){
    const p=(i,a)=>[a*Math.cos(i*2*pi/count),a*Math.sin(i*2*pi/count)];
    for(let i=0;i<count;i++){
      const j=i+.005,k=i+.995;
      prism(b,[p(j,r),p(k,r),p(k,t),p(j,t)],y,h,tint(b,colors),true);
    }
  }
  ring(0,.14,1.12,.48,8,stone);
  ring(.14,.11,.93,.48,8,stone);
  ring(.25,.68,.783,.53,8,stone);
  ring(.93,.155,.878,.47,8,palettes.travertino);
  b.rod(0x263e39,[0,.15,0],[0,.18,0],.58,grit,n);
  if(l)for(const y of [.27,.875,1.065])ring(y,.046,y>1?.89:.827,.51,8,palettes.travertino);
  if(l===2)for(let i=0;i<8;i++){
    const t=(i+.5)*pi/4;
    const at=(u,v,w)=>[w*Math.sin(t)+u*Math.cos(t),v,w*Math.cos(t)-u*Math.sin(t)];
    b.box(lime,...at(0,.595,.73),.252,.252,.035,grit,0,t,pi/4);
    b.ball(umber,...at(0,.595,.752),.043,.043,.043,grit);
    for(let j=0;j<6;j++){
      const a=pi*j/3;
      b.rod(0xc69d72,at(.081*Math.cos(a),.595+.081*Math.sin(a),.742),at(.081*Math.cos(a),.595+.081*Math.sin(a),.759),.034,grit,6);
    }
  }
  function bar(p,q,r=.022,c=iron){b.rod(c,p,q,r,metal,l?8:5)}
  for(const a of [-1,1]){
    const x=a*.704;
    bar([x,1,0],[x,2.52,0],.037);
    if(!l)continue;
    for(const y of [1.13,1.21,2.09,2.47])bar([x,y,0],[x,y+.055,0],.059);
    b.ball(iron,x,2.61,0,.056,.127,.056,metal);
    for(const sign of [-1,1]){
      const curve=t=>{
        const angle=t*2*pi*1.14,r=.248-.212*t;
        return [x+sign*r*Math.sin(angle),2.263-r*Math.cos(angle),0];
      };
      for(let i=0;i<n;i++)bar(curve(i/n),curve((i+1)/n),.015);
    }
  }
  bar([-.755,2.48,0],[.755,2.48,0],.031);
  bar([0,2.48,0],[0,2.286,0]);
  bar([0,2.29,-.048],[0,2.29,.048],.105,0x886441);
  bar([-.095,2.29,0],[-.095,.19,0],.012,0xb28b55);
  bar([.095,2.29,0],[.095,1.84,0],.012,0xb28b55);
  for(const a of [-1,1])bar([.095,1.84,0],[.095+a*.158,1.665,0],.01);
  b.rod(0x885631,[.095,1.385,0],[.095,1.678,0],.121,grit,n,.162);
  bar([.095,1.679,0],[.095,1.683,0],.139,0x302620);
  if(l)for(const y of [1.414,1.641])bar([.095,y,0],[.095,y+.024,0],y<1.5?.136:.166);
  return {finish:s.finish};
}

export function createBorgoKit(){
  const lib=workshop(),cache=new Map();
  function make({kind,finish='pietra',opening=3.7,depth=2,spring=3.575},lod='mid'){
    const l=['low','mid','high'].indexOf(lod);
    if(l<0||!Object.hasOwn(palettes,finish)||!['borgoVolta','cortePozzo'].includes(kind))
      throw Error('Unknown borgo object, finish or LOD');
    const gate=kind==='borgoVolta';
    if(gate&&(![opening,depth,spring].every(Number.isFinite)||opening<2.8||opening>6||
      depth<1.5||depth>20||spring<2.5||spring>5))throw Error('Unsupported vault dimensions');
    const spec=gate?{opening,depth,spring,finish}:{finish};
    const key=kind+'/'+lod+'/'+JSON.stringify(spec);
    if(!cache.has(key)){
      const root=new T.Group(),b=lib.build(root,random(key),false);
      root.name=kind;
      root.userData={kind,lod,...(gate?volta:pozzo)(b,spec,l)};
      b.finish();cache.set(key,root);
    }
    return cache.get(key).clone();
  }
  return {make,dispose(){cache.clear();lib.dispose()}};
}
