import {expeditionGroundOffset} from './expedition-floor.mjs?v=2';
import {installCanopyLight} from './expedition-surface.mjs?v=1';
import {createJungleFauna} from './jungle-fauna.mjs?v=2';
import {expeditionForest} from './expedition-forest.mjs?v=2';
// Deterministic tropical roadside scenery. All distances are in world metres.
export function createJungle(T,group,sample,renderer,accessSample=()=>null,groundAt) {
  const length=10000, tileSize=25, root=new T.Group();
  root.name='Tropical forest';group.add(root);
  const wrap=s=>((s%length)+length)%length;
  const rng=seed=>()=>{seed=(seed+0x6D2B79F5)|0;let n=Math.imul(seed^seed>>>15,1|seed);n^=n+Math.imul(n^n>>>7,61|n);return ((n^n>>>14)>>>0)/4294967296;};
  const V=(x,y,z)=>new T.Vector3(x,y,z), up=V(0,1,0);
  const color=c=>new T.Color(c);
  const obj=new T.Object3D();
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});

  // Assemble small reusable meshes with baked colours. No alpha textures.
  function builder() {
    const positions=[],colors=[];
    function tri(a,b,c,col) {
      const k=color(col);
      for(const p of [a,b,c]){positions.push(p.x,p.y,p.z);colors.push(k.r,k.g,k.b);}
    }
    function tube(a,b,r0,r1,col,sides=7) {
      const axis=b.clone().sub(a).normalize(), u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.9?V(1,0,0):up).normalize(),v=new T.Vector3().crossVectors(axis,u);
      const at=(p,r,i)=>p.clone().addScaledVector(u,r*Math.cos(i*2*Math.PI/sides)).addScaledVector(v,r*Math.sin(i*2*Math.PI/sides));
      for(let i=0;i<sides;i++){const p=at(a,r0,i),q=at(a,r0,i+1),r=at(b,r1,i),s=at(b,r1,i+1);tri(p,q,r,col);tri(q,s,r,col);}
    }
    function blob(p,s,col,seed,detail=1) {
      const g=new T.IcosahedronGeometry(1,detail),a=g.getAttribute('position'),r=rng(seed);
      // Consistent vertex displacement keeps the canopy closed at triangle seams.
      const deform=(x,y,z)=>1+.12*Math.sin(x*11+y*7+z*13+seed);
      for(let i=0;i<a.count;i+=3){
        const points=[];
        for(let j=0;j<3;j++){const x=a.getX(i+j),y=a.getY(i+j),z=a.getZ(i+j),f=deform(x,y,z);points.push(V(p.x+x*s.x*f,p.y+y*s.y*f,p.z+z*s.z*f));}
        const c=color(col).multiplyScalar(.82+r()*.28);tri(...points,c);
      }
      g.dispose();
    }
    function leaf(a,b,w,col) {
      const d=b.clone().sub(a),cross=new T.Vector3().crossVectors(d,up).normalize().multiplyScalar(w);
      const mid=a.clone().lerp(b,.48),ridge=mid.clone().add(V(0,w*.35,0)),l=mid.clone().add(cross),r=mid.clone().sub(cross);
      tri(a,l,ridge,col);tri(l,b,ridge,col);tri(b,r,ridge,col);tri(r,a,ridge,col);
    }
    function finish(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingSphere();return g;
    }
    return {tri,tube,blob,leaf,finish};
  }
  const trees=[];
  for(let variant=0;variant<3;variant++){
    const b=builder(),r=rng(870+variant),h=10+variant*2.7,bark=[0x67513a,0x765d43,0x574936][variant];
    const greens=[0x397833,0x4c8838,0x296b35],green=greens[variant];
    const trunk=[V(0,-.55,0),V(.2,h*.33,-.15),V(-.3,h*.62,.3),V(.45,h*.83,0)];
    for(let i=0;i<3;i++)b.tube(trunk[i],trunk[i+1],[.48,.33,.24][i],[.33,.24,.14][i],bark,8);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a);
      b.tri(V(dx*1.25,-.4,dz*1.25),V(dx*.2,1.65,dz*.2),V(dx*.5-dz*.22,-.4,dz*.5+dx*.22),bark);
    }
    for(let k=0;k<7;k++){
      const a=k*2.399+variant,rad=1.6+r()*2.2,tip=V(Math.cos(a)*rad,h*(.78+r()*.22),Math.sin(a)*rad);
      b.tube(trunk[2],tip,.14,.045,bark,6);
      b.blob(tip,V(2.1+r(),1.15+r()*.8,2.1+r()),green,100+k+variant*19);
      for(let j=0;j<6;j++){
        const q=j*1.047+a,base=tip.clone().add(V(Math.cos(q)*1.6,-.4+r()*.7,Math.sin(q)*1.6));
        b.leaf(base,base.clone().add(V(Math.cos(q)*.8,-.25,Math.sin(q)*.8)),.19,0x568f39);
      }
      if(k%2===0){
        const end=tip.clone().add(V(.2,-2.8-r()*2,.15));
        b.tube(tip,end,.026,.014,0x52703a,4);
        for(let j=1;j<5;j++){const p=tip.clone().lerp(end,j/5);b.leaf(p,p.clone().add(V((j%2?1:-1)*.38,-.16,.22)),.13,0x46833c);}
      }
    }
    trees.push(b.finish());
  }
  for(let variant=0;variant<2;variant++){
    const b=builder(),r=rng(130+variant),h=6+variant*2.7;
    let prev=V(0,-.4,0);
    for(let i=1;i<=12;i++){
      const t=i/12,p=V(Math.sin(t*1.6)*1.05,h*t,0);
      b.tube(prev,p,.24*(1-t*.38),.22*(1-t*.38),i%2?0x88714e:0x715b40,7);prev=p;
    }
    for(let k=0;k<11;k++){
      const a=k*Math.PI*2/11+variant,dx=Math.cos(a),dz=Math.sin(a),len=2.2+r()*.9;
      const point=t=>prev.clone().add(V(dx*len*t,Math.sin(t*Math.PI)*.72-t*t*.9,dz*len*t));
      for(let i=0;i<5;i++){
        const t=i/5,p=point(t),q=point((i+1)/5);
        b.tube(p,q,.035*(1-t),.025*(1-t),0x6c8735,4);
        if(i>0)for(const side of [-1,1]){
          const w=(1-t)*.78+.12;
          b.leaf(p,q.clone().add(V(-dz*side*w,-.24,dx*side*w)),.15*(1-t)+.05,k%2?0x4a923a:0x347e37);
        }
      }
      b.leaf(point(.8),point(1.12),.12,0x55943c);
    }
    trees.push(b.finish());
  }
  const grasses=[];
  for(let variant=0;variant<3;variant++){
    const b=builder(),r=rng(440+variant);
    for(let j=0;j<17;j++){
      const a=r()*Math.PI*2,rad=r()*.43,p=V(Math.cos(a)*rad,-.15,Math.sin(a)*rad);
      b.leaf(p,p.clone().add(V(Math.cos(a)*.35,.35+r()*(variant===2?1.35:.65),Math.sin(a)*.35)),.025+r()*.065,[0x54852e,0x739c39,0x3e782d][j%3]);
    }
    grasses.push(b.finish());
  }
  // Broad, divided ferns break up the grass at the road margin.
  {
    const b=builder(),r=rng(621);
    for(let i=0;i<9;i++){
      const a=i*2.399,dx=Math.cos(a),dz=Math.sin(a),len=.65+r()*.65;
      const point=t=>V(dx*len*t,Math.sin(t*Math.PI*.72)*.75-.13,dz*len*t);
      for(let j=0;j<5;j++){
        const t=j/5,p=point(t),q=point((j+1)/5);
        b.tube(p,q,.012,.008,0x718c36,3);
        if(j>0)for(const side of [-1,1]){
          const w=(1-t)*.35;
          b.leaf(p,q.clone().add(V(-dz*side*w,-.08,dx*side*w)),.075,0x4c8838);
        }
      }
    }
    grasses[2]=b.finish();
  }
  const distant=[];
  for(let variant=0;variant<5;variant++){
    const b=builder(),r=rng(870+variant);
    if(variant<3){
      const h=10+variant*2.7;
      b.tube(V(0,-.55,0),V(.3,h*.88,0),.48,.13,0x67513a,6);
      for(let k=0;k<6;k++){
        const a=k*2.399+variant,p=V(Math.cos(a)*2.1,h*(.8+r()*.2),Math.sin(a)*2.1);
        b.blob(p,V(2.6,1.6,2.6),[0x397833,0x4c8838,0x296b35][variant],k+variant*13,0);
      }
    }else{
      const h=6+(variant-3)*2.7,p=V(1,h,0);
      b.tube(V(0,-.4,0),p,.24,.14,0x88714e,6);
      for(let k=0;k<11;k++){
        const a=k*6.283/11,dx=Math.cos(a),dz=Math.sin(a),mid=p.clone().add(V(dx*1.3,.55,dz*1.3));
        b.leaf(p,mid,.28,0x4a923a);
        b.leaf(mid,p.clone().add(V(dx*2.8,-.9,dz*2.8)),.25,0x347e37);
      }
    }
    distant.push(b.finish());
  }
  // Photo-derived tufts replace the broad triangular blades along the verge.
  const grassMap=new T.TextureLoader().load(new URL('./verge-grass.webp',import.meta.url).href);
  grassMap.colorSpace=T.SRGBColorSpace;grassMap.anisotropy=4;
  const grassMat=new T.MeshStandardMaterial({map:grassMap,color:0xffffff,alphaTest:.32,alphaToCoverage:true,side:T.DoubleSide,roughness:.98});
  grassMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>'+String.fromCharCode(10)+'diffuseColor.rgb=diffuseColor.rgb*vec3(2.15,2.85,1.65)+vec3(.012,.024,.004);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+String.fromCharCode(10)+
      'normal=normalize(mix(normal,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)),.68));');
  };
  installCanopyLight(grassMat);
  function tuftGeometry(variant){
    const p=[],uv=[],ix=[];
    for(let k=0;k<3;k++){
      const a=k*Math.PI/3+variant*.36,dx=Math.cos(a),dz=Math.sin(a),base=p.length/3;
      for(let j=0;j<=3;j++)for(const side of [-1,1]){
        const t=j/3,w=.55*side,bend=t*t*(variant?.07:-.07);
        p.push(dx*w-dz*bend,.64*t,dz*w+dx*bend);
        uv.push(side<0?.012:.988,.035+t*.56);
      }
      for(let j=0;j<3;j++){const i=base+j*2;ix.push(i,i+1,i+2,i+1,i+3,i+2);}
    }
    const g=new T.BufferGeometry();g.setIndex(ix);
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();return g;
  }
  grasses[0]=tuftGeometry(0);grasses[1]=tuftGeometry(1);
  // Soft contact shadows anchor trunks to the irregular ground without a large shadow map.
  const shadowPixels=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const i=4*(y*64+x),r=Math.hypot((x-31.5)/31.5,(y-31.5)/31.5);
    shadowPixels[i]=shadowPixels[i+1]=shadowPixels[i+2]=255;
    shadowPixels[i+3]=255*Math.max(0,1-r*r)**2;
  }
  const shadowMap=new T.DataTexture(shadowPixels,64,64,T.RGBAFormat);shadowMap.needsUpdate=true;
  const shadowGeo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const contacts=new T.InstancedMesh(shadowGeo,new T.MeshBasicMaterial({map:shadowMap,color:0x1d2413,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),2600);
  contacts.name='Trunk contact shadows';contacts.count=0;contacts.frustumCulled=false;root.add(contacts);
  function contact(x,y,z,scale){
    if(contacts.count>=contacts.instanceMatrix.count)return;
    obj.position.set(x,y,z);obj.rotation.set(0,0,0);obj.scale.set(scale,1,scale);obj.updateMatrix();
    contacts.setMatrixAt(contacts.count++,obj.matrix);
  }
  const pools=[...trees,...grasses].map((geometry,i)=>{
    const mesh=new T.InstancedMesh(geometry,i===5||i===6?grassMat:mat,i<5?2400:12000);
    mesh.name=i<5?'Forest canopy '+i:'Jungle grass '+i;mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.receiveShadow=true;root.add(mesh);return mesh;
  });
  const farPools=distant.map((geometry,i)=>{
    const mesh=new T.InstancedMesh(geometry,mat,2400);
    mesh.name='Distant jungle '+i;mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);return mesh;
  });

  // Guard every placement against all nearby parts of the loop, including hairpins.
  const grid=new Map(),cell=16,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  for(let s=0;s<length;s+=5){
    const p=sample(s);if(!p)continue;
    const k=key(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
  }
  const fork=sample(0);
  for(let i=0;i<=200;i++){
    const p=accessSample(i/200);if(!p)continue;
    const k=key(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
  }
  function clear(x,z,radius) {
    if(fork&&Math.hypot(x-fork.x,z-fork.z)<22)return false;
    const n=Math.ceil(radius/cell)+1,cx=Math.floor(x/cell),cz=Math.floor(z/cell);
    for(let a=-n;a<=n;a++)for(let b=-n;b<=n;b++)for(const p of grid.get((cx+a)+','+(cz+b))||[]){
      if((p.x-x)**2+(p.z-z)**2<radius*radius)return false;
    }
    return true;
  }
  let lastTile=-1,lastDetail=-1;
  function place(mesh,x,y,z,rotation,scale) {
    if(mesh.count>=mesh.instanceMatrix.count)return;
    obj.position.set(x,y,z);obj.rotation.set(0,rotation,0);obj.scale.setScalar(scale);obj.updateMatrix();
    mesh.setMatrixAt(mesh.count++,obj.matrix);
  }
  const forest=expeditionForest(T,root,renderer,false);
  let rich=false;
  function rebuild(s,detail){
    rich=forest.begin(detail);
    for(const mesh of [...pools,...farPools,contacts])mesh.count=0;
    const tile=Math.floor(wrap(s)/tileSize),ahead=detail<30?200:detail<65?350:550,behind=80;
    for(let j=-Math.ceil(behind/tileSize);j<=Math.ceil(ahead/tileSize);j++){
      const index=(tile+j+length/tileSize)%(length/tileSize),r=rng(index*9137+516);
      // Jittered bands produce continuous layers of tall forest and palms.
      for(const side of [-1,1]) {
        for(let band=0;band<7;band++)for(let slot=0;slot<3;slot++){
          const station=wrap(index*tileSize+(slot+.15+r()*.7)*tileSize/3),p=sample(station);if(!p)continue;
          const off=side*(8+band*6.8+r()*4.8),x=p.x-p.tz*off,z=p.z+p.tx*off;
          if(!clear(x,z,band===0?6.8:7.8))continue;
          if(detail<25&&band>3||detail<55&&band>5)continue;
          const type=r()<.27?3+Math.floor(r()*2):Math.floor(r()*3);
          const separation=Math.abs(((station-wrap(s)+length*1.5)%length)-length/2);
          // The matrix stores Float32 X/Z. Sample that exact position on the
          // rendered owner, including its steep outer falloff. Never mount a
          // tree beyond the ribbon or alter the following deterministic RNG.
          const yaw=r()*(rich&&type<3?6.28:Math.PI*2),size=rich&&type<3?10+r()*6:.77+r()*.50;
          const y=groundAt?.(Math.fround(x),Math.fround(z));if(!Number.isFinite(y))continue;
          if(separation<110)contact(x,y+.035,z,2.4+band*.12);
          if(rich&&type<3){
            forest.place(type,x,y-.04,z,yaw,size,separation<42&&band<3);
            continue;
          }
          place(separation>115||band>4?farPools[type]:pools[type],x,y-.04,z,yaw,size);
        }
        // Flexible blades can overhang the lane without narrowing its collision strip.
        if(Math.abs(j)<=4){
          const blades=detail<35?22:detail<80?65:120;
          for(let k=0;k<blades;k++){
            const st=wrap(index*tileSize+r()*tileSize),p=sample(st);
            const d=side*(k%8===0 ? .12*r():2.14+r()*2.75);
            place(pools[5+k%2],p.x-p.tz*d,p.y-(Math.abs(d)>3.5?.14:.025),p.z+p.tx*d,r()*6.28,Math.abs(d)<1 ? .09+.18*r():.24+r()*.61);
          }
        }
        const count=detail<25?16:detail<65?32:52;
        for(let k=0;k<count;k++){
          const p=sample(wrap(index*tileSize+r()*tileSize));if(!p)continue;
          const off=side*(4.8+r()*(detail<30?12:25)),x=p.x-p.tz*off,z=p.z+p.tx*off;
          if(!clear(x,z,4.35))continue;
          place(pools[5+Math.floor(r()*3)],x,p.y-.1,z,r()*Math.PI*2,.65+r()*.75);
        }
      }
    }
    for(const mesh of [...pools,...farPools,contacts])mesh.instanceMatrix.needsUpdate=true;
    forest.end();lastTile=tile;lastDetail=detail;
  }

  // Shared instanced primitives for animated mammals and snakes.
  const animalMaterial=new T.MeshStandardMaterial({roughness:.88});
  const sphere=new T.SphereGeometry(1,10,7),cylinder=new T.CylinderGeometry(1,1,1,7);
  const animalPools=[sphere,cylinder].map((g,i)=>{
    const m=new T.InstancedMesh(g,animalMaterial,1200);m.name=i?'Animal limbs':'Animal bodies';m.count=0;m.frustumCulled=false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(m);return m;
  });
  const q=new T.Quaternion(),m4=new T.Matrix4(),scale=V(1,1,1);
  function primitive(pool,p,s,c,rotation=null) {
    const m=animalPools[pool];if(m.count>=m.instanceMatrix.count)return;
    m4.compose(p,rotation||new T.Quaternion(),scale.set(...s));m.setMatrixAt(m.count,m4);m.setColorAt(m.count++,color(c));
  }
  function rod(a,b,r,c){
    const d=b.clone().sub(a),n=d.length();if(!n)return;
    q.setFromUnitVectors(up,d.normalize());primitive(1,a.clone().lerp(b,.5),[r,n,r],c,q);
  }
  function animalPose(p,kind,t,seed) {
    const r=rng(seed),yaw=r()*6.28,cs=Math.cos(yaw),sn=Math.sin(yaw);
    const local=(x,y,z)=>V(p.x+x*cs+z*sn,p.y+y,p.z-x*sn+z*cs);
    const rot=new T.Quaternion().setFromAxisAngle(up,yaw);
    const ball=(x,y,z,a,b,c,col)=>primitive(0,local(x,y,z),[a,b,c],col,rot);
    const limb=(a,b,rad,col)=>rod(local(...a),local(...b),rad,col);
    if(kind===0){
      const fur=0x59402b,face=0xa77850,sw=Math.sin(t*3)*.17;
      ball(0,.61,0,.24,.40,.22,fur);ball(0,1.02,.04,.22,.23,.21,fur);
      ball(0,1.02,.20,.16,.16,.10,face);
      for(const s of [-1,1]){
        ball(s*.21,1.03,.04,.075,.09,.06,face);
        ball(s*.08,1.06,.277,.033,.03,.025,0x211c16);
        limb([s*.18,.82,0],[s*.38,.48+sw*s,.18],.078,fur);
        limb([s*.38,.48+sw*s,.18],[s*.35,.27+sw*s,.36],.059,fur);
        ball(s*.35,.27+sw*s,.36,.065,.09,.06,face);
        limb([s*.12,.34,0],[s*.18,.06,.22*s],.09,fur);
        ball(s*.18,.06,.22*s+.06,.08,.065,.14,face);
      }
      let a=local(0,.46,-.13);
      for(let i=1;i<=7;i++){const b=local(Math.sin(t*2-i*.4)*i*.052,.45-i*.043,-.13-i*.084);rod(a,b,.055-i*.004,fur);a=b;}
    }else if(kind===1){
      let a=local(0,.10,-1);
      for(let i=1;i<=12;i++){
        const b=local(Math.sin(t*2-i*.53)*.25,.10,-1+i*.15);
        rod(a,b,.038+Math.sin(i/13*Math.PI)*.046,i%3?0x647338:0x9a8b48);a=b;
      }
      primitive(0,a,[.12,.10,.18],0x75823b,rot);
    }else if(kind===3){
      const f=0x9a6d43,shade=0x69492d,graze=.5+.5*Math.sin(t*.85+seed);
      ball(0,.52,-.03,.31,.32,.56,f);
      ball(0,.59-.16*graze,.49,.24,.25,.32,f);
      ball(0,.53-.16*graze,.69,.205,.157,.21,f);
      ball(0,.57-.16*graze,.846,.137,.07,.075,shade);
      for(const side of [-1,1]){
        ball(side*.17,.80-.16*graze,.38,.064,.10,.053,shade);
        ball(side*.20,.67-.16*graze,.59,.04,.034,.028,0x382919);
        for(const z of [-.35,.27]){
          limb([side*.19,.45,z],[side*.21,.10,z],.085,f);
          ball(side*.21,.09,z+.035,.083,.086,.14,shade);
        }
      }
    }else{
      const fur=0xc28b46,mane=0x704526,step=Math.sin(t*2.7)*.15;
      ball(0,.79,0,.32,.38,.76,fur);ball(0,.95,.60,.44,.47,.38,mane);
      ball(0,1,.81,.29,.30,.29,fur);ball(0,.91,1.02,.20,.15,.17,0xd3a76a);
      for(const side of [-1,1]){
        ball(side*.22,1.21,.78,.105,.12,.08,fur);
        ball(side*.12,1.06,1.035,.035,.035,.025,0x382919);
        for(const z of [-.47,.45]){
          const dx=step*side*(z>0?1:-1);
          limb([side*.20,.72,z],[side*.21,.13,z+dx],.115,fur);
          ball(side*.21,.095,z+dx+.05,.13,.10,.20,fur);
        }
      }
      let a=local(0,.78,-.63);
      for(let i=1;i<=5;i++){const b=local(Math.sin(t*1.6-i*.4)*i*.045,.78-i*.075,-.63-i*.15);rod(a,b,.061-i*.005,fur);a=b;}
      primitive(0,a,[.095,.095,.13],mane,rot);
    }
  }
  let sculpted;
  function update(s,time,detail=70){
    if(detail>=80)sculpted??=createJungleFauna(T,root);
    sculpted?.begin();
    const poseAnimal=detail>=80?sculpted.place:animalPose;
    if(!Number.isFinite(s))return;
    detail=Math.max(0,Math.min(100,Number(detail)||0));
    if(Math.floor(wrap(s)/tileSize)!==lastTile||detail!==lastDetail||rich!==(forest.ready()&&detail>=35))rebuild(s,detail);
    for(const m of animalPools)m.count=0;
    const cellIndex=Math.floor(wrap(s)/100);
    for(let j=-1;j<=3;j++){
      const idx=(cellIndex+j+100)%100,r=rng(idx*721+97);
      for(let k=0;k<3;k++){
        const station=wrap(idx*100+10+r()*80),p=sample(station);if(!p)continue;
        const kind=k===0?0:k===1?1:(idx%3===0?3:2),side=r()<.5?-1:1,off=side*(kind===0?10+r()*12:kind===1?6+r()*7:12+r()*12);
        const x=p.x-p.tz*off,z=p.z+p.tx*off;
        if(!clear(x,z,kind===2||kind===3?8:5.4)||detail<25&&kind!==0)continue;
        const y=p.y-.12;
        poseAnimal({x,y,z},kind,time+idx*.7,idx*31+k);
      }
    }
    sculpted?.end();
    for(const m of animalPools){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  }
  return {update,root};
}
