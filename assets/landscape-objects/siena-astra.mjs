import {T,workshop,random,iron,wood,pi} from './herriot/workshop.mjs';

// Independent object studies. All workshop UVs here use its 3.2 m projection.
const marble=0xefe9db, stone=0xd4bf9e, brick=0xa8583c, dark=0x293133;
const surfaces={
  carrara:[.52,.0016], terra:[.94,.009], lime:[.87,.002],
  ashlar:[.85,.006], oak:[.68,.003], pool:[.19,.004]
};

function finishSurface(m,key){
  const [rough,depth]=surfaces[key], n=256, rand=random(key);
  const color=new Uint8Array(n*n*4), data=new Uint8Array(color.length);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x), u=2*pi*x/n,v=2*pi*y/n;
    const wave=Math.sin(u+2*v)+.55*Math.cos(4*u-v)+.23*Math.sin(7*u+6*v);
    const grit=rand()-.5;
    let c=225+10*wave+34*grit,h=.5+.3*grit+.08*wave;
    if(key==='terra'||key==='ashlar'){
      const clay=key==='terra',w=clay?64:128,l=clay?16:64;
      const row=Math.floor(y/l),a=x+w*(row%2)/2;
      const joint=Math.max(0,1-Math.min(a%w,w-a%w,y%l,l-y%l)/(clay?2:1.6));
      c+=17*Math.cos(13*row+5*(Math.floor(a/w)%(n/w)));
      h=.83+.19*grit-.71*joint;
      color[i]=Math.min(255,c-35*joint);
      color[i+1]=Math.min(255,c+10*joint);
      color[i+2]=Math.min(255,c+23*joint);
    }else{
      if(key==='carrara'){
        const vein=Math.exp(-24*Math.abs(Math.sin(u+v+.65*wave)));
        c=239+6*wave+13*grit-47*vein;h=.55+.13*grit-.18*vein;
      }
      if(key==='oak'){h=.47+.27*Math.sin(37*u+wave)+.23*grit;c+=62*(h-.5)}
      if(key==='pool'){h=.5+.21*Math.sin(13*v+wave)+.18*Math.cos(9*u+17*v);c=208+46*h}
      color.fill(Math.min(255,c),i,i+3);
    }
    color[i+3]=data[i+3]=255;
    data[i]=255*h;data[i+1]=Math.min(255,255*(rough+.09*grit+.06*(1-h)));
  }
  function map(bytes,space){
    const t=new T.DataTexture(bytes,n,n);
    t.colorSpace=space;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(2.5);
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.needsUpdate=true;return t;
  }
  m.map=map(color,T.SRGBColorSpace);
  m.bumpMap=m.roughnessMap=map(data,T.NoColorSpace);
  m.bumpScale=depth;m.roughness=1;m.metalness=0;
}

function slab(b,points,z,d,c,k){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
  b.put(g,c,[0,0,z],[1,1,1],null,k);g.dispose();
}
function border(b,path,z,d,w,c,k){
  const outer=path.map(([x,y],i)=>{
    const a=path[Math.max(0,i-1)],f=path[Math.min(path.length-1,i+1)];
    const dx=f[0]-a[0],dy=f[1]-a[1],s=w/Math.hypot(dx,dy);
    return [x-dy*s,y+dx*s];
  });
  slab(b,[...path,...outer.reverse()],z,d,c,k);
}
function arch(x,y,r,n,pointed=false){
  return Array.from({length:2*n+1},(_,i)=>{
    const a=Math.abs(i-n)/n*(pointed?pi/3:pi/2);
    return [x+Math.sign(i-n)*r*(pointed?2*Math.cos(pi/3-a)-1:Math.sin(a)),
      y+r*(pointed?2*Math.sin(pi/3-a):Math.cos(a))];
  });
}

// Fluted mantle rings move forward at the knees and taper back to the neck.
function figure(b,x,y,z,s,pose,high){
  const point=(u,v,w)=>[x+s*u,y+s*v,z+s*w];
  const vertices=[],idx=[],n=high?24:10;
  const rings=[[0,.25,.13,.15],[.07,.26,.14,.15],[.36,.205,.17,.19],
    [.46,.18,.16,.17],[.57,.14,.08,.105],[.75,.215,.08,.11],[.82,.095,.07,.07]];
  for(const [j,[v,r,t,d]] of rings.entries())for(let i=0;i<n;i++){
    const a=i*2*pi/n,f=1+.1*Math.cos(7*a+3*v+pose);
    vertices.push(...point(r*Math.cos(a)*f+pose*v*.033,v,t+d*f*Math.sin(a)));
    const p=j*n+i,q=j*n+(i+1)%n;
    if(j)idx.push(p-n,p,q,q,q-n,p-n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(idx);g.computeVertexNormals();
  b.put(g,marble,[0,0,0],[1,1,1],null,'carrara');g.dispose();
  const head=(u,v,w,r)=>b.ball(marble,...point(u,v,w),s*r,s*r*1.25,s*r,'carrara');
  head(.05*pose,.91,.107,.112);
  if(!high)return;
  head(.05*pose,.905,.205,.022);
  b.ball(0xdacfb9,...point(.046*pose,.941,.064),.143*s,.145*s,.129*s,'carrara');
  for(const a of [-1,1]){
    b.rod(0xe4ddce,point(.05*pose+a*.083,.976,.169),
      point(.05*pose+a*.157,.745,.151),.043*s,'carrara',7,.056*s);
  }
  for(let i=-2;i<=2;i++){
    b.rod(marble,point(i*.088,.025,.298-.018*i*i),
      point(i*.061,.365,.36-.017*i*i),.029*s,'carrara',5,.009*s);
  }
  b.box(0xdad1c2,...point(0,-.013,.16),.58*s,.058*s,.43*s,'carrara');
  for(const a of [-1,1]){
    const elbow=point(.21*a,.52+.07*a*pose,.22);
    b.rod(marble,point(.15*a,.74,.1),elbow,.074*s,'carrara',7,.056*s);
    b.rod(marble,elbow,point(.025*a,.55+.13*a*pose,.3),.052*s,'carrara',7,.035*s);
    head(.025*a,.55+.13*a*pose,.3,.042);
    head(.13*a,.046,.29,.052);
  }
}

function gaia(b,l){
  const k='carrara',high=l===2;
  b.box(0xbdb6a8,0,.105,0,9.74,.21,4.52,k);
  b.box(marble,0,.31,0,9.58,.22,4.36,k);
  b.box(0x458983,0,.47,.12,8.88,.12,3.8,'pool');
  b.box(marble,0,.51,2,9.54,.34,.36,k);
  b.box(marble,0,.692,2,9.6,.068,.43,k);
  if(high)for(let i=-8;i<=8;i++){
    const x=i*.535;
    b.box(0xc3bbaa,x,.535,2.184,.475,.151,.021,k);
    b.box(marble,x,.535,2.197,.427,.118,.023,k);
  }
  function wall(p,w,count,back,sign=1){
    const pitch=(w-.2)/count;
    p.box(marble,0,1.26,0,w,1.84,.32,k);
    for(const [y,h,d] of [[.67,.43,.48],[.92,.08,.55],[2.18,.13,.47],[2.29,.09,.57]])
      p.box(marble,0,y,0,w,h,d,k);
    for(const y of (high?[1,2.075,2.105,2.355]:[2.355]))p.box(0xe2daca,0,y,0,w,y===2.355?.08:.04,.5,k);
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*pitch,r=pitch*.405,center=back&&i===4;
      if(!back && i===1){
        // A broad narrative tablet between two smaller end niches.
        const u=x+pitch/2;
        p.box(0xb7ac9a,u,1.526,.17,1.78,1.11,.026,k);
        for(const a of [-1,1]){
          p.box(marble,u+a*.841,1.53,.215,.072,1.14,.12,k);
          p.box(marble,u,1.53+a*.515,.215,1.68,.068,.12,k);
        }
        if(l){

          figure(p,u-.39*sign,1.015,.187,.91,sign,high);
          figure(p,u+.36*sign,1.015,.187,.78,-sign,high);
          p.rod(marble,[u,1,.21],[u+.09*sign,1.78,.22],.062,k,7,.035);
          for(let j=-2;j<=2;j++)p.ball(marble,u+.115*j,1.85-.035*j*j,.225,.134,.109,.063,k);
        }
        i++;continue;
      }
      const path=arch(x,1.66,r,high?9:4);
      slab(p,[[x-r,.97],...path,[x+r,.97]],.158,.012,0x938e82,k);
      if(!l)continue;
      border(p,path,.17,.114,.048,marble,k);
      for(const a of [-1,1]){
        const u=x+a*(r+.023);
        p.box(marble,u,1.31,.215,.052,.7,.11,k);
        p.box(marble,u,1.64,.23,.105,.067,.16,k);
      }
      const pose=i%2?1:-1;
      figure(p,x,.976,.174,center?1.01:.91,pose,high);
      if(center&&high)p.ball(0xd5c3a1,x-.05,1.88,.187,.178,.178,.025,k);
      if(center)figure(p,x+.15,1.405,.382,.43,1,high);
      if(high){
        for(const y of [1.01,2.15])p.box(marble,x,y,.285,.64,.035,.16,k);
        if(!back){
          for(const a of [-1,1])p.ball(0xdcd2bf,x+.19*a,1.59,.216,.122,.27,.055,k,0,0,-a*.45);
        }
      }
    }
    if(high&&back)for(const x of [-3,-1,1,3].map(i=>i*pitch)){
      // Tapered muzzles, upright ears and short falling jets.
      p.ball(marble,x,.83,.33,.109,.114,.13,k);
      for(const a of [-1,1])p.rod(marble,[x+a*.072,.9,.34],[x+a*.102,1,.31],.046,k,5,.004);
      p.rod(marble,[x,.83,.38],[x,.79,.55],.085,k,8,.042);
      p.ball(dark,x,.785,.55,.033,.026,.015,k);
      for(let j=0;j<5;j++){
        const at=t=>[x,.78-.26*t*t,.55+.23*t];
        p.rod(0x9ecac0,at(j/5),at((j+1)/5),.012,'pool',5);
      }
    }
  }
  b.pivot('back',0,0,-1.96,p=>wall(p,9.54,9,true));
  for(const a of [-1,1]){
    b.pivot('wing',4.55*a,-.003,.15,p=>wall(p,3.9,4,false,a)).rotation.y=-a*pi/2;
  }
}

function trifora(b,l){
  const k='ashlar',n=[3,6,12][l],y=1.92;
  const path=arch(0,y,.9,n,true);
  b.box(stone,0,.06,.15,2.38,.12,.3,k);
  for(const a of [-1,1])b.box(brick,a*1.01,1.02,.108,.22,1.8,.216,'terra');
  slab(b,[[-.9,.12],...path,[.9,.12]],0,.065,0x964832,'terra');
  border(b,path,.02,.195,.114,brick,'terra');
  for(const x of [-.6,0,.6]){
    const crown=arch(x,y,.26,n,true);
    slab(b,[[x-.26,.12],...crown,[x+.26,.12]],.064,.018,dark,'glass');
    border(b,crown,.08,.102,.052,stone,k);
    if(l===2){
      for(const a of [-1,1]){
        const curve=Array.from({length:9},(_,i)=>{
          const t=i/8;
          return [x+a*(.265-.144*t+.031*Math.sin(pi*t)),y+.195*t];
        });
        if(a>0)curve.reverse();
        border(b,curve,.112,.046,.026,stone,k);
      }
      border(b,arch(x,y+.195,.121,6),.112,.046,.024,stone,k);
      for(const h of [.72,1.31,1.88])b.box(wood,x,h,.095,.51,.027,.035,'oak');
      b.box(wood,x,1.01,.094,.024,1.78,.036,'oak');
    }
  }
  for(const x of [-.9,-.3,.3,.9]){
    b.rod(stone,[x,.12,.147],[x,y,.147],.054,k,l?12:5,.044);
    if(l)for(const h of [.18,1.81,1.89])b.box(stone,x,h,.15,.152,.083,.162,k);
  }
  if(!l)return;
  border(b,path,.026,.16,.16,stone,k);
  for(const a of [-1,1])b.box(stone,a*1.054,1.02,.122,.048,1.8,.244,k);
  for(const x of [-.3,.3]){
    b.ball(stone,x,2.37,.085,.118,.118,.044,k);
    if(l===2)for(let i=0;i<6;i++){
      const t=i*pi/3;
      b.ball(0x875238,x+.066*Math.cos(t),2.37+.066*Math.sin(t),.122,.027,.027,.012,k);
    }
  }
  const shield=[[0,2.59],[-.17,2.71],[-.19,2.94],[.19,2.94],[.17,2.71]];
  slab(b,shield,.065,.08,marble,k);
  slab(b,[[0,2.59],[-.17,2.71],[-.18,2.8],[.18,2.8],[.17,2.71]],.145,.01,iron,k);
  if(l===2)for(const a of [-1,1])for(let i=0;i<20;i++){
    const t=(i+.5)*pi/60;
    b.box(stone,a*(1.934*Math.cos(t)-.9),y+1.934*Math.sin(t),.192,.048,.048,.062,k,0,0,a*t);
  }
}

function shutters(b,l){
  b.box(0xc79970,0,1.1,.035,2.68,2.2,.07,'lime');
  b.box(dark,0,1.1,.083,1.1,1.7,.026,'glass');
  for(const y of [.2,2])b.box(stone,0,y,.158,1.51,.112,.316,'ashlar');
  for(const a of [-1,1]){
    b.box(stone,a*.61,1.1,.126,.12,1.69,.122,'ashlar');
    const x=a*.957;
    b.box(0x374636,x,1.1,.121,.55,1.67,.074,'oak');
    if(!l)continue;
    for(const j of [-1,1]){
      b.box(0x516047,x+j*.236,1.1,.17,.078,1.66,.044,'oak');
      b.box(iron,x-a*.18,1.1+j*.68,.203,.22,.038,.023,'metal');
    }
    for(const y of [.32,1.1,1.88])b.box(0x516047,x,y,.169,.41,.098,.054,'oak');
    for(let i=0;i<(l===2?18:8);i++){
      const h=l===2?.077:.173;
      b.box(0x516047,x,.41+i*h+(i*h>.68?.1:0),.179,.398,h*.87,.034,'oak',-.43);
    }
  }
  b.box(wood,0,1.1,.13,.06,1.69,.072,'oak');
  if(l)for(const y of [.78,1.42])b.box(wood,0,y,.121,1.11,.042,.044,'oak');
}

function shop(b,l){
  const k='ashlar',y=2.24,n=l?12:5;
  const path=arch(0,y,1.24,n);
  slab(b,[[-1.24,0],...path,[1.24,0]],0,.055,dark,'glass');
  border(b,path,0,.22,.25,stone,k);
  for(const a of [-1,1]){
    b.box(stone,1.365*a,1.12,.11,.25,2.24,.22,k);
    b.box(wood,.48*a,1.12,.096,.088,2.24,.112,'oak');
    b.box(wood,.88*a,.235,.093,.72,.47,.12,'oak');
    if(!l)continue;
    for(const h of [.12,y])b.box(stone,1.365*a,h,.14,.338,.2,.28,k);
    b.box(0x513224,.88*a,.245,.164,.58,.28,.036,'oak');
    if(l===2){
      for(const h of [.91,1.32])b.rod(iron,[a*.37,h,.05],[a*.37,h,.118],.019,'metal');
      b.rod(iron,[a*.37,.91,.118],[a*.37,1.32,.118],.019,'metal');
      for(let j=1;j<=6;j++)b.box(0x988369,1.365*a,j*.32,.222,.25,.012,.008,k);
    }
  }
  b.box(wood,0,2.22,.107,2.48,.126,.166,'oak');
  if(l)for(let i=1;i<8;i++){
    const t=i*pi/8;
    b.rod(wood,[0,y,.104],[1.24*Math.cos(t),y+1.24*Math.sin(t),.104],.021,'oak',6);
  }
  if(l===2)for(let i=0;i<17;i++){
    const t=(i+.5)*pi/17;
    b.box(i%2?stone:0xc2aa89,1.36*Math.cos(t),y+1.36*Math.sin(t),.231,.246,.239,.038,k,0,0,t);
  }
}

const makers=new Map(Object.entries({gaia,trifora,shutters,shop}));
export function createSienaDetails(){
  const shop=workshop(),cache=new Map(),painted=new Set(),live=new Set();let disposed=false;
  function validMatrix(m){if(!m?.isMatrix4||!m.elements.every(Number.isFinite)||m.determinant()<=1e-9)return false;const e=m.elements;if(Math.abs(e[3])+Math.abs(e[7])+Math.abs(e[11])+Math.abs(e[15]-1)>1e-8)return false;const a=new T.Vector3(e[0],e[1],e[2]),b=new T.Vector3(e[4],e[5],e[6]),c=new T.Vector3(e[8],e[9],e[10]);if(Math.min(a.length(),b.length(),c.length())<1e-5)return false;a.normalize();b.normalize();c.normalize();return Math.max(Math.abs(a.dot(b)),Math.abs(a.dot(c)),Math.abs(b.dot(c)))<1e-5;}
  function batch(kind,lod='mid',matrices=[new T.Matrix4()]){
    const l=['low','mid','high'].indexOf(lod),key=kind+'/'+lod;
    if(disposed||!makers.has(kind)||l<0||!Array.isArray(matrices)||!matrices.length||!matrices.every(validMatrix))throw Error('Invalid Siena batch or transform');
    if(!cache.has(key)){
      const root=new T.Group(),b=shop.build(root,random(kind),false);
      makers.get(kind)(b,l);b.finish();root.updateMatrixWorld();
      const parts=new Map();
      root.traverse(o=>{
        if(!o.isMesh)return;
        if(surfaces[o.name]&&!painted.has(o.material)){
          finishSurface(o.material,o.name);painted.add(o.material);
        }
        // Bake local wing rotations once, leaving instance transforms independent.
        o.geometry.applyMatrix4(o.matrixWorld);
        if(!parts.has(o.name))parts.set(o.name,[]);
        parts.get(o.name).push(o);
      });
      cache.set(key,parts);
    }
    const group=new T.Group();group.name=key;
    for(const [name,parts] of cache.get(key))for(const p of parts){
      const mesh=new T.InstancedMesh(p.geometry,p.material,matrices.length);
      mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=l===2&&name!=='pool';
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      group.add(mesh);
    }
    live.add(group);return group;
  }
  function release(group){
    if(!live.delete(group))return;
    group.removeFromParent();for(const mesh of group.children)mesh.dispose();
  }
  return {batch,release,dispose(){
    if(disposed)return;disposed=true;for(const group of live)release(group);
    cache.clear();painted.clear();shop.dispose();
  }};
}
