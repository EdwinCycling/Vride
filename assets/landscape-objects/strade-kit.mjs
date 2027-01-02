import {T,random,workshop,iron,wood,pi} from './herriot/workshop.mjs';
import {stradeFacadeDetail} from './strade-facade-details.mjs';
import {localPoint,measurePlacement,stableHash} from './placement-engine.mjs';

const stone=0xd4bf9e,brick=0xa8583c,tile=0xb65a36,shade=0x594638;
const finite=(...values)=>values.every(Number.isFinite);
function solid(b,points,z,depth,color){
  const g=new T.ExtrudeGeometry(new T.Shape(points.map(([x,y])=>new T.Vector2(x,y))),
    {depth,bevelEnabled:false});
  b.put(g,color,[0,0,z],[1,1,1],null,'stone');
  g.dispose();
}

// Local origin on the road under the arch, +Z towards approaching riders.
// Segmental intrados and second relieving arch, without a solid road collider.
function porta(b,s){
  const {width:w,depth:d,height:h,opening,spring,rise}=s,r=opening/2;
  if(!finite(w,h,d,r,spring,rise)||w<opening+1.6||d<=0||r<=0||rise<=0||
    spring<=0||h<spring+rise*1.52+.8)throw Error('Invalid gate survey');
  const radius=(r*r+rise*rise)/(2*rise);
  if(rise>r)throw Error('Invalid rise');
  const top=x=>spring+rise-radius+Math.sqrt(Math.max(0,radius**2-x*x));
  const n=32,curve=Array.from({length:n+1},(_,i)=>{
    const x=r*(2*i/n-1);return [x,top(x)];
  });
  const collisions=[];
  for(const a of [-1,1]){
    const width=w/2-r,x=a*(r+width/2);
    b.box(brick,x,h/2-.15,0,width,h+.3,d,'stone');
    collisions.push({x,y:h/2-.15,z:0,width,height:h+.3,depth:d});
    for(const z of [-1,1]){
      b.box(shade,x,.28,z*d/2,width,.88,.18,'stone');
      if(!b.far)for(let y=.8;y<spring;y+=.34)
        b.box(stone,a*(r+.18),y,z*d/2,.36,.326,.15,'stone');
    }
  }
  solid(b,[...curve,[r,h],[-r,h]],-d/2,d,brick);
  for(let i=1;i<=n;i++){
    const [x,y]=curve[i-1],[u,v]=curve[i],floor=Math.min(y,v);
    collisions.push({x:(x+u)/2,y:(floor+h)/2,z:0,width:u-x,height:h-floor,depth:d});
  }
  for(const z of [-1,1]){
    b.box(stone,0,h-.14,z*d/2,w,.25,.23,'stone');
    for(const upper of [0,1]){
      const arc=(t,outer)=>[r*t+outer*t*.25,top(r*t)+upper*(.39+rise*.48*(1-t*t))+outer*.29];
      const count=b.far?12:33;
      for(let j=0;j<count;j++){
        const a=2*j/count-1,c=a+1.96/count;
        solid(b,[arc(a,0),arc(c,0),arc(c,1),arc(a,1)],z*d/2-.065,.13,
          j===16?stone:upper?0x773b2d:0xc07d53);
      }
    }
  }
  return collisions;
}

// Surveyed front edge runs left to right, rest of the footprint behind z=0.
// Negative z is the interior. Door positions are offsets from centre in metres.
function house(b,s){
  const {ring,door,kind}=s;let h=s.height;
  if(!Array.isArray(ring)||ring.length<3||!ring.every(([x,z])=>finite(x,z)&&z<=0)||
    !finite(h,door)||h<3)throw Error('Missing local contour, entrance or height');
  const w=2*ring[1][0],farm=kind==='casale'||kind==='barn';
  if(ring[0][0]!==-w/2||ring[0][1]!==0||ring[1][1]!==0||Math.abs(door)+1>w/2)
    throw Error('Invalid frontage');
  const outline=ring.map(([x,z])=>[x,-z]);
  const face=[0xc49163,0xad6c50,0xc79970,0xb37951][stableHash(s.id)%4];
  function slab(y,depth,c,k){
    const g=new T.ExtrudeGeometry(new T.Shape(outline.map(p=>new T.Vector2(...p))),{depth,bevelEnabled:false});
    b.put(g,c,[0,y,0],[1,1,1],b.rot(-pi/2,0,0),k);g.dispose();
  }
  const foundation=Math.min(...ring.map(([x])=>s.grade?s.grade(x):0))-.35;
  if(!Number.isFinite(foundation))throw Error("Missing foundation height");
  const depth=-Math.min(...ring.map(p=>p[1]));
  const pitched=farm&&ring.length===4&&ring[2][0]===w/2&&ring[3][0]===-w/2&&ring[2][1]===ring[3][1];
  if(pitched){
    const rise=Math.min(1.6,depth*.23,h*.19);
    h-=rise;
    slab(foundation,h-foundation,face,'stone');
    for(const a of [-1,1]){
      const angle=Math.atan2(rise,depth/2);
      b.box(tile,0,h+rise/2,-depth/2+a*depth/4,w,.12,Math.hypot(depth/2,rise),'slate',a*angle);
      if(!b.far)for(let x=-w/2+.1;x<w/2;x+=.19)
        b.rod(tile,[x,h+rise+.06,-depth/2],[x,h+.06,(a-1)*depth/2],.053,'slate',7);
      const shape=new T.Shape([new T.Vector2(-depth/2,0),new T.Vector2(depth/2,0),new T.Vector2(0,rise)]);
      const g=new T.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:false});
      b.put(g,face,[a*(w/2-.06),h,-depth/2],[1,1,1],b.rot(0,pi/2,0),'stone');g.dispose();
    }
  }else{
    slab(foundation,h-foundation-.14,face,'stone');slab(h-.14,.14,tile,'slate');
  }
  const base=x=>s.grade?s.grade(x):0;
  if(!finite(base(door),base(-w/2),base(w/2))||Math.max(base(door),base(-w/2),base(w/2))>h-2.6)throw Error('Missing doorstep heights');
  const cols=Math.max(1,Math.floor(w/2.5)),green=farm?0x425134:0x374636;
  const {box,rod}=b;
  for(let i=0;i<cols;i++){
    const x=w*((i+.5)/cols-.5);
    for(let y=base(door)+1;y<h-1.95;y+=3.14){
      if(y<base(x)+.4||y<base(door)+3&&Math.abs(x-door)<1.86)continue;
      box(stone,x,y+.74,.035,1.15,1.64,.09,'stone');
      box(0x293133,x,y+.74,.092,.97,1.49,.045,'glass');
      if(!b.far){
        box(wood,x,y+.74,.13,.048,1.49,.05,'grain');
        box(stone,x,y-.06,.1,1.28,.13,.24,'stone');
        for(const a of [-1,1]){
          const u=x+a*.79;
          for(const p of stradeFacadeDetail('shutter',{x:u,y:y+.74,z:.1,width:.45,height:1.5}))box(p.role==='shutter'?green:0x516047,p.x,p.y,p.z,p.w,p.h,p.d,'grain',p.tilt);
        }
      }
    }
  }
  const y=base(door);
  box(stone,door,y+1.24,.07,1.84,2.52,.17,'stone');
  box(0x503225,door,y+1.16,.17,1.48,2.32,.08,'grain');
  if(!b.far){
    for(const p of stradeFacadeDetail('door',{x:door,y:y+1.15,z:.17,width:1.48,height:2.24}).filter(p=>p.role!=='door'))box(p.role==='iron'?iron:wood,p.x,p.y,p.z,p.w,p.h,p.d,'grain',p.tilt);
    for(const a of [-1,1])b.ball(0xc69c52,door+a*.13,y+1,.27,.055);
    for(let x=-w/2+.1;x<w/2;x+=.2){
      rod(tile,[x,h-.1,.22],[x,h-.08,0],.091,'slate',8);
      if(Math.abs(x-door)>1)box(0x917d68,x,base(x)+.09,.035,.198,.56,.11,'stone');
    }
    const u=(door>0?-1:1)*(w/2-.14);
    for(const p of stradeFacadeDetail('gutter',{x:0,y:h-.2,z:.2,width:w,height:h-.2-base(u),downspoutSign:Math.sign(u)})){if(p.role==='gutter')rod(iron,[p.x-p.w/2,p.y,p.z],[p.x+p.w/2,p.y,p.z],.085);else rod(iron,[p.x,p.y-p.h/2,p.z],[p.x,p.y+p.h/2,p.z],.067);}
  }
  // A mapped rectangular rural building has visible returns, not a single
  // decorated front and three blank walls. This opt-in modeled typology adds
  // shallow panels within the existing facade allowance and footprint.
  if(s.allSides&&ring.length===4&&depth>3.1){
    const sidePanels=(width,originX,originZ,yaw)=>{const count=Math.max(1,Math.floor(width/3.2));
      const p=(u,v)=>[originX+Math.cos(yaw)*u+Math.sin(yaw)*v,originZ-Math.sin(yaw)*u+Math.cos(yaw)*v];
      const panel=(c,u,y,v,w,h,d,k)=>{const [x,z]=p(u,v);box(c,x,y,z,w,h,d,k,0,yaw);};
      for(let i=0;i<count;i++){const u=width*((i+.5)/count-.5);for(let y=1.6;y<h-1.6;y+=3.1){
        if(farm&&i%3===0&&y<2)continue;
        panel(stone,u,y,.035,.94,1.37,.08,'stone');panel(0x293133,u,y,.09,.78,1.21,.04,'glass');
        if(!b.far){panel(wood,u,y,.13,.048,1.17,.045,'grain');panel(stone,u,y-.65,.10,1.04,.10,.19,'stone');for(const sign of [-1,1])panel(green,u+sign*.66,y,.08,.28,1.24,.06,'grain');}
      }}
      panel(stone,0,h-.23,.035,width,.14,.12,'stone');
    };
    sidePanels(depth,-w/2,-depth/2,-pi/2);sidePanels(depth,w/2,-depth/2,pi/2);sidePanels(w,0,-depth,pi);
  }
  return [{ring,minY:foundation,maxY:s.height+.12,facadeAllowance:.32}];
}

function crop(b,s){
  const {rod,ball,r,far}=b;
  if(s.kind==='olive'){
    rod(0x61513d,[0,-.16,0],[.21,1.1,.08],.31,'grain',9,.19);
    for(let i=0;i<6;i++){
      const a=i*2.4,x=Math.cos(a)*1.06,z=Math.sin(a)*1.06,y=2.2+random(s.id+i)()*.85;
      rod(wood,[.21,.93,.08],[x*.74,y-.32,z*.74],.13,'grain',7,.05);
      ball(0x758260,x,y,z,1.06,.81,1,'leaf');
      if(!far)for(let j=0;j<14;j++)
        ball(j%2?0xa4a983:0x82926c,x+r()*1.5-.75,y+r()-.42,z+r()*1.5-.75,.39,.33,.41,'leaf');
    }
  }else{
    const half=s.width/2-.08;
    for(const x of [-half,half])rod(wood,[x,-.15,0],[x,1.76,0],.047,'grain');
    for(const y of [.7,1.32,1.66])rod(iron,[-half,y,0],[half,y,0],.009);
    for(let x=-half+.5;x<half-.28;x+=1.02){
      rod(wood,[x,-.15,0],[x+.11,.72,0],.045,'grain');
      rod(wood,[x+.11,.72,0],[x-.34,.89,0],.027,'grain');
      for(const a of [-1,1])rod(wood,[x,.74,0],[x+.33*a,1.36,0],.012);
      if(s.season!=='dormant'){
        ball(s.season==='autumn'?0x9e792d:0x537333,x,1.27,0,.46,.53,.27,'leaf');
        if(!far&&s.season==='autumn')for(let j=0;j<6;j++)
          ball(0x4c3655,x+r()*.2,.96+r()*.15,.22,.05);
      }
    }
  }
  return [{width:s.width,depth:s.depth,height:s.height,x:0,z:0,y:s.height/2}];
}

// Distant volumetric silhouettes built from the same workshop. They are
// never used in the nearest 45m; preserve detailed shared flora there.
function vistaTree(b,s){const {kind}=s;const palette=[0x4d693c,0x597544,0x647b47,0x70834e];const c=i=>palette[(stableHash(s.id+i)%palette.length)];
 if(kind==='cypressVista'){b.rod(0x67503c,[0,0,0],[0,2,0],.17,'grain',6,.08);for(let i=0;i<6;i++){const y=1.6+i*1.35,r=1.08*(1-i*.11);b.ball(c(i),.13*Math.sin(i*2),y,.1*Math.cos(i),r,1.37,r*.86,'leaf');}}
 else {b.rod(0x6a563f,[0,0,0],[.12,3,0],.23,'grain',6,.11);for(let i=0;i<7;i++){const a=i*2.399,y=4.1+(i%3)*.65,r=1.6+((i%2)*.22),x=Math.cos(a)*1.24,z=Math.sin(a)*1.24;b.ball(c(i),x,y,z,r,1.58,r*.92,'leaf');}b.ball(c(8),0,5.7,0,1.69,1.6,1.54,'leaf');}
 return [{width:s.width,depth:s.depth,height:s.height,x:0,z:0,y:s.height/2}];}
function yardGate(b,s){
  if(!finite(s.opening)||s.opening<2)throw Error('Missing driveway');
  const posts=[];
  for(const a of [-1,1]){
    const x=a*(s.opening/2+.32);
    b.box(brick,x,.88,0,.54,2.1,.54,'stone');
    b.box(stone,x,1.98,0,.64,.15,.64,'stone');
    b.ball(stone,x,2.17,0,.16);
    posts.push({x,y:.98,z:0,width:.64,height:2.7,depth:.64});
  }
  return posts;
}

export function createStradeKit(){
  const shop=workshop();
  function make(s,lod='near'){
    if(!s?.id||!['near','far'].includes(lod))throw Error('Stable id and LOD required');
    const group=new T.Group(),b=shop.build(group,random(s.id),lod==='far');
    const draw={porta,yardGate,facade:house,casale:house,barn:house,olive:crop,vine:crop,cypressVista:vistaTree,broadleafVista:vistaTree}[s.kind];
    if(typeof draw!=='function')throw Error('Unknown Strade model');
    const collisions=draw(b,s);
    b.finish();group.name=s.id;
    group.userData={id:s.id,seed:stableHash(s.id),lod,source:s.source??'study',collisions};
    return group;
  }
  return {make,dispose:()=>shop.dispose()};
}

// Per-parcel local grid. Each full rectangular bay is checked, including
// the space between poles. Use a polygon intersection callback for sub-grid holes.
export function planStradeRows(parcel,land,env){
  const {id,kind,center,yaw,rows,bays,spacing,season='dormant'}=parcel;
  const olive=kind==='olive';
  if(!id||(!olive&&kind!=='vine')||!finite(center?.x,center?.z,yaw,spacing)||
    ![rows,bays].every(v=>Number.isInteger(v)&&v>0)||rows*bays>5000||
    spacing<(olive?5:1.6)||!env?.index||typeof env.water!=='function'||
    typeof parcel.containsBox!=='function'||typeof env.obstacleAt!=='function')throw Error('Missing parcel checks');
  const spec=olive?{width:4.6,depth:4.6,height:4}:{width:4,depth:.8,height:1.9};
  const items=[],rejections=[];
  for(let i=0;i<rows;i++)for(let j=0;j<bays;j++){
    const key='strade:'+id+':'+i+':'+j;
    const frame={...localPoint({...center,yaw},(j-(bays-1)/2)*(spec.width+.5),(i-(rows-1)/2)*spacing),yaw};
    const check=parcel.containsBox({...frame,...spec})===true?measurePlacement(frame,spec,{
      ...env,obstacleAt(x,z,...args){
        const p=land.at(x,z);
        return p?.id!==id||p.kind!==(olive?'orchard':'vineyard')||env.obstacleAt(x,z,...args)!==false;
      }
    },{relief:.12}):{ok:false,reason:'parcel boundary'};
    if(!check.ok){rejections.push({id:key,reason:check.reason});continue;}
    items.push(env.index.reserve({...spec,...frame,...check,kind,season,id:key,source:land.source}));
  }
  return {items,rejections};
}

// Stones follow the surveyed carriageway at each corner, including crossfall.
export function sienaSetts(sample,length,width){
  if(!finite(length,width)||length<=0||width<=0||length>100||width>20)throw Error('Invalid paving tile');
  const vertices=[],colors=[];
  const rows=Math.ceil(length/.32),cols=Math.ceil(width/.54);
  for(let j=0;j<rows;j++)for(let i=0;i<cols+j%2;i++){
    const p=(u,v)=>{
      const xyz=sample((j+v)*length/rows,(Math.max(0,Math.min(cols,i+u-j%2*.5))/cols-.5)*width);
      if(!Array.isArray(xyz)||xyz.length!==3||!finite(...xyz))throw Error('Missing road surface');
      return [xyz[0],xyz[1]+.006,xyz[2]];
    };
    const a=p(.012,.018),b=p(.988,.018),c=p(.988,.982),d=p(.012,.982);
    const color=new T.Color(0x95877d).multiplyScalar(.69+.45*random(i+'/'+j)());
    for(const v of [a,d,b,b,d,c]){vertices.push(...v);colors.push(...color.toArray())}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  return g;
}


// Keep the route open. Check both jambs before reserving either.
// corridor is the surveyed envelope over the full gate depth, including margins.
export function reserveStradeGate(spec,pose,env,corridor){
  const reject=reason=>({ok:false,reason});
  if(spec?.kind!=='porta'||!spec.id||!spec.source?.url||!spec.source?.license||
    !spec.source?.date||!spec.source?.verified||!corridor?.verified||
    !finite(corridor.left,corridor.right,corridor.top,corridor.depth)||
    corridor.depth<spec.depth||corridor.left>=corridor.right||corridor.top<=0||
    !env?.index||typeof env.water!=='function'||!Array.isArray(corridor.sight)||
    corridor.sight.length<2)return reject('missing gate measurements');
  if(corridor.left<=-spec.opening/2||corridor.right>=spec.opening/2||
    corridor.top>=spec.spring)return reject('gate clearance');
  const width=(spec.width-spec.opening)/2,items=[];
  if(!finite(width,spec.depth,spec.height,spec.rise,spec.spring,spec.opening)||
    width<.8||spec.depth<=0||spec.rise<=0||spec.rise>spec.opening/2||
    spec.height<spec.spring+1.52*spec.rise+.8)return reject('gate geometry');
  for(const a of [-1,1]){
    const f={...localPoint(pose,a*(spec.opening+width)/2,0),yaw:pose.yaw};
    const box={width,depth:spec.depth+.24,height:spec.height};
    const m=measurePlacement(f,box,env,{sight:corridor.sight});
    if(!m.ok)return m;
    items.push({...f,...box,...m,id:spec.id+':'+a,kind:'porta-wall'});
  }
  if(Math.abs(items[0].y-items[1].y)>.12)return reject('jamb elevation');
  return {ok:true,y:Math.max(...items.map(p=>p.y)),items:items.map(p=>env.index.reserve(p))};
}
