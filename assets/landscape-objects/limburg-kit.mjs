import {T,random,workshop,iron,ivory,brass,wood,pi} from './herriot/workshop.mjs';
import {building} from './herriot/buildings.mjs';
import {createCafeFurnitureLibrary} from '../landscape-cafe-furniture.mjs';
import {createVillageKit} from './village-kit.mjs';
import {placeMeasured} from './placement-engine.mjs';

// Conservative reservation boxes, metres. Centre at grade, front +Z.
const site=(width,depth,height)=>Object.freeze({width,depth,height});
export const limburgSites=Object.freeze({
  cafe:site(8,4.6,3.8), brickChapel:site(3,4,5), marlChapel:site(3,4,5),
  kiln:site(9.6,3.6,4), courtyard:site(25,22,9)
});

export function reserveLimburg(kind,frame,env,proof){
  if(!frame||!Object.hasOwn(limburgSites,kind)||!proof?.source?.trim?.()||
     !['finalRoute','fits','front','access'].every(k=>proof[k]===true)||
     !Array.isArray(proof.sight)||proof.sight.length<2||proof.sight.some(p=>!p)||
     !Number.isFinite(env?.walkMargin??1.5)||(env?.walkMargin??1.5)<1.5||!env?.index||typeof env.water!=='function')
    return {ok:false,reason:'unverified site'};
  return placeMeasured(kind,frame,limburgSites[kind],env,{
    sight:proof.sight,relief:kind==='cafe' ? .02 : .12,meta:{source:proof.source}
  });
}

const brick=0x994e36,marl=0xdec89c,base=0x736962,green=0x244737;
function relief(b,points,z,d,c){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
  b.put(g,c,[0,0,z],[1,1,1],null,'stone');
  g.dispose();
}

// Continuous load-bearing wall around a through arch. The reveal has real depth.
function arch(b,x,z,w,h,d,r,spring,c,trim){
  const arc=(a,R)=>[x+R*Math.cos(a),spring+R*Math.sin(a)];
  const n=b.far?8:18;
  relief(b,[[x-w/2,-.16],[x-r,-.16],...Array.from({length:n+1},(_,i)=>arc(pi-i*pi/n,r)),
    [x+r,-.16],[x+w/2,-.16],[x+w/2,h],[x-w/2,h]],z-d,d,c);
  if(b.far)return;
  for(let i=0;i<15;i++){
    const a=pi*i/15+.006,f=pi*(i+1)/15-.006,R=r+(i===7 ? .27 : .18);
    relief(b,[arc(a,r),arc(a,R),arc(f,R),arc(f,r)],z-.01,.09,i===7?ivory:trim);
  }
  for(const s of [-1,1])for(let i=0;i<6;i++)
    b.box(trim,x+s*(r+.09),spring*(i+.5)/6,z,.18,spring/6-.009,.14,'stone');
}

function courses(b,x,z,width,h,c,step,skip=()=>false){
  if(b.far)return;
  const length=step*2.35;
  for(let j=0;(j+1)*step<=h;j++){
    for(let i=-width/2-(j%2)*length/2;i<width/2;i+=length){
      const l=Math.max(-width/2,i),r=Math.min(width/2,i+length),y=(j+.5)*step;
      if(r-l<.035||skip(l,r,y))continue;
      b.box(new T.Color(c).multiplyScalar(.73+b.r()*.46),x+(l+r)/2,y,z,r-l-.012,step-.012,.04,'stone');
    }
  }
}

function roof(b,x,z,w,d,y,rise,c){
  const a=Math.atan2(rise,w/2),len=Math.hypot(w/2,rise);
  for(const s of [-1,1]){
    b.box(c,x+s*w/4,y+rise/2,z,len,.14,d,'slate',0,0,-s*a);
    if(!b.far){
      for(let i=0;i<len;i+=.22)
        b.box(c,x+s*(i*Math.cos(a)+.045),y+rise-i*Math.sin(a)+.07,z,.084,.075,d,'slate',0,0,-s*a);
      for(let k=-d/2+.1;k<d/2;k+=.2)
        b.rod(c,[x,y+rise+.08,z+k],[x+s*w/2,y+.08,z+k],.034,'slate',6);
    }
  }
  b.rod(c,[x,y+rise+.1,z-d/2],[x,y+rise+.1,z+d/2],.105,'slate');
}

function chapel(b,pale){
  const c=pale?marl:brick,t=pale?0xad744d:marl;
  arch(b,0,1.66,2.52,2.62,.31,.74,1.54,c,t);
  courses(b,0,1.67,2.52,2.62,c,pale ? .22 : .115,(l,r,y)=>l<.92&&r>-.92&&y<2.5);
  for(const s of [-1,1]){
    b.box(c,s*1.12,1.23,0,.28,2.78,3.32,'stone');
    b.box(base,s*1.12,.08,0,.35,.48,3.42,'stone');
    b.box(base,s*1.01,.08,1.69,.55,.48,.12,'stone');
  }
  b.box(base,0,-.08,0,2.5,.18,3.65,'stone');
  b.box(c,0,1.23,-1.54,2.52,2.78,.24,'stone');
  for(const z of [-1.66,1.46])relief(b,[[-1.26,2.6],[1.26,2.6],[0,3.72]],z,.2,c);
  roof(b,0,0,2.8,3.72,2.52,1.2,pale?0xb25b39:0x565459);
  b.box(iron,0,4.08,1.56,.075,.76,.08);
  b.box(iron,0,4.21,1.56,.44,.07,.08);
  // Recessed devotional alcove, altar and small carved figure.
  arch(b,0,-.88,1.88,2.42,.24,.46,1.56,ivory,base);
  b.box(0x384759,0,1.35,-1.32,1.22,1.95,.1);
  b.box(marl,0,.37,-.86,1.22,.74,.85,'stone');
  b.box(ivory,0,.76,-.85,1.38,.09,.96,'stone');
  b.rod(0x567fa1,[0,.8,-.81],[0,1.54,-.81],.24,'plain',12,.1);
  b.ball(ivory,0,1.65,-.81,.15,.19,.15);
  if(!b.far){
    for(let i=-5;i<=5;i++){
      const x=i*.132;
      b.rod(iron,[x,.04,1.5],[x,pale ? .9 : 1.5+Math.sqrt(.74**2-x*x),1.5],.014);
    }
    for(const y of [.15,.81])b.box(iron,0,y,1.5,1.5,.036,.04);
    for(const s of [-1,1])b.rod(brass,[s*.35,.8,-.5],[s*.35,1.03,-.5],.04);
  }
}

function kiln(b){
  for(const x of [-3,0,3]){
    arch(b,x,1.36,3,3.16,2.6,.84,1.12,0x806454,0xaf7756);
    courses(b,x,1.369,3,3.16,0x9a7359,.177,(l,r,y)=>l<1.04&&r>-1.04&&y<2.21);
    b.box(0x211d19,x,1.26,-1.33,2.98,2.84,.22,'grit');
    b.box(0x483e36,x,-.07,0,2.94,.18,2.64,'grit');
    b.box(base,x,3.2,0,3,.14,2.94,'stone');
    for(let i=0;i<(b.far?4:24);i++){
      const u=x+b.r()*2.56-1.28;
      b.ball(i%2?0x637333:0x455b2b,u,3.31+b.r()*.13,b.r()*2.46-1.22,.37,.24,.34);
      if(!b.far&&i%3===0)for(let k=0;k<4+i%7;k++){
        const v=3.33-k*.091;
        b.ball(k%2?0x52632d:0x698534,u+b.r()*.16,v,1.47,.084,.114,.045,'plain',0,0,k%2 ? .62 : -.62);
      }
    }
  }
}

function facade(b,id,x,y,z,yaw=0){
  // Bake shared joinery into the same material batches.
  const transform=([u,v,w])=>[x+Math.cos(yaw)*u+Math.sin(yaw)*w,y+v,z-Math.sin(yaw)*u+Math.cos(yaw)*w];
  building({...b,
    put:(g,c,p,scale,q,k)=>b.put(g,c,transform(p),scale,b.rot(0,yaw,0).multiply(q||new T.Quaternion()),k),
    box:(c,u,v,w,a,h,d,k,rx,ry=0,rz)=>b.box(c,...transform([u,v,w]),a,h,d,k,rx,yaw+ry,rz),
    ball:(c,u,v,w,...args)=>b.ball(c,...transform([u,v,w]),...args),
    rod:(c,a,d,...args)=>b.rod(c,transform(a),transform(d),...args)
  },id,0);
}

function courtyard(b){
  arch(b,0,10,24,5.25,5,1.8,2.1,brick,marl);
  b.box(marl,0,2.55,-7.5,24,5.42,5,'stone');
  for(const s of [-1,1]){
    b.box(brick,s*9.5,2.55,0,5,5.42,10,'stone');
    roof(b,s*9.5,0,5.64,10,5.08,2,0x805046);
    for(const z of [-3,0,3]){
      facade(b,z===0?'door':'window',s*7,z===0?0:.8,z,-s*pi/2);
      facade(b,'window',s*12,.8,z,s*pi/2);
    }
    b.box(base,s*7,.16,10,10,.64,.21,'stone');
    for(const x of [3.7,6.6,9.5]){
      for(const y of [.78,3.18])facade(b,'window',s*x,y,10);
      facade(b,'window',s*x,.78,-5);
      if(!b.far)for(const a of [-1,1])b.box(green,s*x+a*.91,1.55,10.09,.42,1.55,.09,'grain');
    }
    b.box(brick,s*8,6.99,-7.5,.87,3.25,.84,'stone');
    b.box(base,s*8,8.65,-7.5,1,.2,1,'stone');
    // Long ridges and closed gables, rotated a quarter turn.
    const wing={...b,
      box:(c,x,y,z,w,h,d,k,rx,ry,rz)=>b.box(c,z,y,s*7.5-x,w,h,d,k,rx,pi/2,rz),
      rod:(c,a,d,...args)=>b.rod(c,[a[2],a[1],s*7.5-a[0]],[d[2],d[1],s*7.5-d[0]],...args)
    };
    roof(wing,0,0,5.64,24.56,5.08,2.32,0x534946);
    for(const side of [-1,1]){
      const shape=new T.Shape([new T.Vector2(-2.5,5.24),new T.Vector2(2.5,5.24),new T.Vector2(0,7.4)]);
      const g=new T.ExtrudeGeometry(shape,{depth:.2,bevelEnabled:false});
      b.put(g,s>0?brick:marl,[side*11.88,0,s*7.5],[1,1,1],b.rot(0,pi/2,0),'stone');
      g.dispose();
    }
  }
  facade(b,'door',0,0,-5);
  b.box(marl,0,4.7,10.06,1.32,.52,.2,'stone');
  b.box(0x958573,0,-.08,0,14,.18,10,'grit');
  b.box(0x958573,0,-.08,7.5,3.6,.18,5,'grit');
}

function cafe(b,root,furniture,village){
  // Flush paving supports all chair feet on the measured levelled terrace.
  b.box(0x9c9284,0,-.08,.14,7.92,.16,4.16,'grit');
  for(const s of [-1,1]){
    b.box(0xb37a60,s*2.32,1.74,-2.05,3.2,3.8,.31,'stone');
    b.box(base,s*2.32,.15,-1.89,3.2,.62,.17,'stone');
    facade(b,'window',s*2.26,.68,-1.86);
    const shade=village.make('shade',s<0?0:2);
    shade.position.set(s*2.25,0,.03);
    root.add(shade);
    b.box(wood,s*2.25,.19,1.81,2.32,.42,.49,'grain');
    for(let i=-4;i<=4;i++){
      const x=s*2.25+i*.24;
      b.ball(i%2?0x476237:0x71924a,x,.5+b.r()*.09,1.81,.22,.21,.21);
      if(!b.far)for(let j=0;j<8;j++){
        const u=x+b.r()*.24-.12,v=.52+b.r()*.2;
        b.ball(j%2?0x517131:0x71924a,u,v,1.94,.065,.114,.032,'plain',0,0,b.r()*2-1);
        if(j%2)b.ball(i%2?0xbf4049:ivory,u,v+.06,1.98,.038);
      }
    }
  }
  b.box(marl,0,3,-2.05,1.44,1.28,.31,'stone');
  facade(b,'door',0,0,-2.06);
  b.box(green,0,3,-1.82,7.92,.74,.24,'grain');
  b.box(marl,0,3.51,-1.95,7.96,.14,.56,'stone');
  b.label('CAF\u00c9',0,3,-1.69,2.4,.61,green,ivory);
  b.rod(iron,[3.64,3.34,-1.82],[3.64,3.34,-.66],.038);
  b.box(green,3.64,2.86,-1.13,.1,.76,.84);
  for(const s of [-1,1]){
    b.rod(iron,[3.64,3.34,-1.13+s*.29],[3.64,3.21,-1.13+s*.29],.018);
    b.label('CAF\u00c9',3.64+s*.055,2.86,-1.13,.78,.62,green,ivory,s*pi/2);
  }
  if(!b.far)furniture.add(root,[[-2.25,0,.03,.13],[2.25,0,.03,-.21]]);
  else for(const s of [-1,1])b.box(wood,s*2.25,.72,0,1,.1,.85);
}

export function createLimburgKit(){
  const w=workshop(),cache=new Map();
  let furniture,village;
  function make(kind,lod='near'){
    if(!Object.hasOwn(limburgSites,kind)||!['near','far'].includes(lod))throw RangeError('Unknown Limburg model or LOD');
    const key=kind+'-'+lod;
    if(!cache.has(key)){
      const root=new T.Group(),b=w.build(root,random(kind),lod==='far');
      root.name=key;
      if(kind==='cafe')cafe(b,root,furniture??=createCafeFurnitureLibrary(T),village??=createVillageKit(T));
      else if(kind==='kiln')kiln(b);
      else if(kind==='courtyard')courtyard(b);
      else chapel(b,kind==='marlChapel');
      b.finish();
      cache.set(key,root);
    }
    return cache.get(key).clone();
  }
  return {make,dispose(){cache.clear();w.dispose();village?.dispose();furniture?.dispose();}};
}

