// Sculpted tropical fauna. Shared geometry and instancing keep the high-detail layer bounded.
export function createJungleFauna(T,root){
 const group=new T.Group();group.name='Sculpted jungle fauna';root.add(group);
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),up=V(0,1,0),m=new T.Matrix4(),q=new T.Quaternion(),q2=new T.Quaternion(),sc=V(),wp=V(),col=new T.Color(),e=new T.Euler();
 function noise(x,y){let n=Math.imul(x+971,374761393)^Math.imul(y+319,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
 function texture(type){
  const n=256,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const k=(y*n+x)*4;
   let a;
   if(type==='scale'){
    const u=x/16,v=y/12,xx=(u+(Math.floor(v)%2)*.5)%1,yy=v%1;
    const edge=Math.min(xx,1-xx,yy,1-yy);
    const diamond=Math.abs(((x/48+y/48)%1)-.5)+Math.abs(((x/48-y/48+20)%1)-.5);
    a=170+36*Math.min(1,edge*12)+25*(diamond>.42?1:0)+noise(x,y)*15;
   }else{
    const strand=noise(Math.floor((x+3*Math.sin(y*.08))/2),Math.floor(y/9));
    a=187+35*strand+24*noise(x,y)+8*Math.sin(x*2+y*.5);
   }
   data[k]=data[k+1]=data[k+2]=Math.max(0,Math.min(255,a));data[k+3]=255;
  }
  const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
 }
 const fur=texture('fur'),scaleMap=texture('scale');
 const furMat=new T.MeshStandardMaterial({color:0xffffff,map:fur,bumpMap:fur,bumpScale:.018,roughness:.92});
 const skinMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.78});
 const eyeMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.22});
 const snakeMat=new T.MeshStandardMaterial({color:0x829046,map:scaleMap,bumpMap:scaleMap,bumpScale:.022,roughness:.58,side:T.DoubleSide});
 const tailMats=[new T.MeshStandardMaterial({color:0x76513a,map:fur,bumpMap:fur,bumpScale:.012,roughness:.92}),snakeMat,new T.MeshStandardMaterial({color:0xb99155,map:fur,bumpMap:fur,bumpScale:.012,roughness:.9})];
 // Smooth sculpted ellipsoids with localized changes to the shoulder and face.
 function sculpt(shape){
  const g=new T.SphereGeometry(1,22,16),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(shape==='body'){const f=1+.14*Math.exp(-12*(z-.48)**2)-.08*Math.exp(-14*(z+.28)**2);x*=f;y*=f;y+=.08*(1-z*z);}
   if(shape==='head'){x*=1-.15*Math.max(0,z);y*=1-.13*Math.max(0,z);y+=.07*z*z;}
   if(shape==='paw'){x*=1+.14*z;y*=1-.14*z;}
   if(shape==='lock'){const f=.72+.28*y;x*=f;z*=f;z+=.18*(1-y)*(1-y);}
   p.setXYZ(i,x,y,z);
  }
  p.needsUpdate=true;g.computeVertexNormals();return g;
 }
 // Rounded, narrowing segment, with the wider end at local -Y.
 function taper(){
  const g=new T.SphereGeometry(1,14,12),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const y=p.getY(i),f=1-.32*y;p.setXYZ(i,p.getX(i)*f,y,p.getZ(i)*f);}
  g.computeVertexNormals();return g;
 }
 const ball=sculpt('plain'),body=sculpt('body'),head=sculpt('head'),paw=sculpt('paw'),lock=sculpt('lock'),limb=taper();
 const pools=new Map();
 function pool(name,geo,mat,max=700){
  const o=new T.InstancedMesh(geo,mat,max);o.name=name;o.count=0;o.frustumCulled=false;o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.castShadow=true;o.receiveShadow=true;group.add(o);pools.set(name,o);return o;
 }
 for(const [name,geo,mat] of [['body',body,furMat],['head',head,furMat],['fur',ball,furMat],['paw',paw,furMat],['limb',limb,furMat],['lock',lock,furMat],['skin',ball,skinMat],['eye',ball,eyeMat]])pool(name,geo,mat,1300);
 const tubePools=[[],[],[]],N=22,R=9;
 function tube(kind){
  const geo=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array((N+1)*R*3),3),uv=[],idx=[];
  for(let i=0;i<=N;i++)for(let j=0;j<R;j++){uv.push(j/R,i/N);if(i<N){const a=i*R+j,b=i*R+(j+1)%R;idx.push(a,b,a+R,b,b+R,a+R);}}
  geo.setIndex(idx);geo.setAttribute('position',p);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geo,tailMats[kind]);mesh.frustumCulled=false;mesh.castShadow=true;group.add(mesh);
  const pts=Array.from({length:N+1},()=>V()),dir=V(),u=V(),v=V(),axis=V(0,1,0);
  return {mesh,pts,write(radius){
   for(let i=0;i<=N;i++){
    dir.subVectors(pts[Math.min(N,i+1)],pts[Math.max(0,i-1)]).normalize();
    u.crossVectors(dir,Math.abs(dir.y)>.92?V(1,0,0):axis).normalize();v.crossVectors(dir,u).normalize();
    const r=radius(i/N),c=pts[i];
    for(let j=0;j<R;j++){const a=j/R*Math.PI*2,cs=Math.cos(a)*r,sn=Math.sin(a)*r;p.setXYZ(i*R+j,c.x+u.x*cs+v.x*sn,c.y+u.y*cs+v.y*sn,c.z+u.z*cs+v.z*sn);}
   }
   p.needsUpdate=true;geo.computeVertexNormals();geo.attributes.normal.needsUpdate=true;
  }};
  function pDummy(){}
 }
 // Tube geometries are allocated only for the small number of nearby animals.
 const used=[0,0,0];
 function getTube(k){const i=used[k]++;if(!tubePools[k][i])tubePools[k][i]=tube(k);const t=tubePools[k][i];t.mesh.visible=true;return t;}
 let base=V(),yaw=0,cs=1,sn=0;
 function world(x,y,z,out=V()){return out.set(base.x+x*cs+z*sn,base.y+y,base.z-x*sn+z*cs);}
 function part(name,x,y,z,sx,sy,sz,c,rx=0,ry=0,rz=0){
  const o=pools.get(name);if(o.count>=o.instanceMatrix.count)return;
  world(x,y,z,wp);e.set(rx,yaw+ry,rz,'YXZ');q.setFromEuler(e);sc.set(sx,sy,sz);m.compose(wp,q,sc);o.setMatrixAt(o.count,m);o.setColorAt(o.count++,col.set(c));
 }
 function segment(name,a,b,r,c,ratio=1){
  const o=pools.get(name);if(o.count>=o.instanceMatrix.count)return;
  const aa=world(...a),bb=world(...b),d=bb.clone().sub(aa),len=d.length();if(!len)return;
  wp.copy(aa).lerp(bb,.5);q.setFromUnitVectors(up,d.normalize());sc.set(r,len*.61,r*ratio);m.compose(wp,q,sc);o.setMatrixAt(o.count,m);o.setColorAt(o.count++,col.set(c));
 }
 function tail(k,fn,rad){
  const tube=getTube(k);
  for(let i=0;i<=N;i++){const a=fn(i/N);world(...a,tube.pts[i]);}
  tube.write(rad);
 }
 function begin(){
  for(const p of pools.values())p.count=0;
  used.fill(0);for(const list of tubePools)for(const t of list)t.mesh.visible=false;
 }
 function place(p,kind,t,seed){
  let n=(seed+0x6D2B79F5)|0;n=Math.imul(n^n>>>15,1|n);n^=n+Math.imul(n^n>>>7,61|n);
  const phase=t+(seed%97)*.173;
  yaw=(((n^n>>>14)>>>0)/4294967296)*6.28;cs=Math.cos(yaw);sn=Math.sin(yaw);base.set(p.x,p.y,p.z);
  if(kind===0){
   const f=0x67452e,light=0xa77851,dark=0x493024,face=0xa47a58;
   part('body',0,.62,0,.235,.35,.21,f,-.10);
   part('head',0,1.015,.035,.205,.215,.19,f);
   part('skin',0,1.01,.175,.149,.143,.081,face);
   part('skin',0,.976,.223,.090,.061,.071,light);
   part('skin',0,1.024,.251,.052,.044,.040,face);
   for(const s of [-1,1]){
    part('fur',s*.20,1.02,.02,.072,.089,.056,f);
    part('skin',s*.225,1.02,.047,.039,.058,.025,light);
    part('eye',s*.076,1.061,.234,.035,.025,.023,0x23180e);
    part('eye',s*.080,1.068,.252,.008,.008,.007,0xd7b89a);
    const sw=Math.sin(phase*3)*.10*s;
    segment('limb',[s*.17,.83,0],[s*.36,.50+sw,.13],.075,f);
    segment('limb',[s*.36,.50+sw,.13],[s*.33,.30+sw,.32],.057,f);
    part('skin',s*.33,.29+sw,.33,.063,.071,.047,face);
    for(let j=0;j<4;j++)part('skin',s*(.298+j*.019),.26+sw,.37,.012,.040,.014,light);
    segment('limb',[s*.105,.38,0],[s*.17,.20,s*.11],.087,f);
    segment('limb',[s*.17,.20,s*.11],[s*.17,.07,s*.19],.06,f);
    part('paw',s*.17,.06,s*.19+.043,.074,.054,.126,light);
   }
   tail(0,u=>[Math.sin(phase*1.9-u*3)*u*.36,.45-u*.30,-.13-u*.63],u=>.051*(1-u*.77));
  }else if(kind===1){
   tail(1,u=>[Math.sin(phase*1.5-u*6)*(.11+u*.16),.105+Math.sin(u*Math.PI)*.035,-1+u*1.93],u=>.025+.075*Math.sin(Math.PI*u)**.65);
   part('head',Math.sin(phase*1.5-6)*.27,.105,.94,.13,.084,.20,0x788343);
   for(const s of [-1,1]){
    part('eye',s*.103+Math.sin(phase*1.5-6)*.27,.143,.998,.022,.021,.027,0x39290d);
    part('eye',s*.116+Math.sin(phase*1.5-6)*.27,.144,1.00,.008,.015,.008,0x070b06);
   }
  }else if(kind===3){
   // Capybara with a broad, blunt muzzle, short legs and a grazing head.
   const f=0x9a6d43,coat=0xa77b4c,shade=0x69492d,nose=0x433227;
   const graze=.5+.5*Math.sin(phase*.85);
   part('body',0,.52,-.03,.31,.32,.56,f);
   part('fur',0,.60,.29,.26,.29,.29,coat);
   const hy=.59-.16*graze;
   part('head',0,hy,.49,.24,.25,.32,coat,.12+graze*.18);
   part('fur',0,hy-.054,.69,.205,.157,.21,f);
   part('skin',0,hy-.02,.846,.137,.070,.075,nose);
   for(const side of [-1,1]){
    part('fur',side*.17,hy+.21,.38,.064,.10,.053,f,.18);
    part('skin',side*.172,hy+.22,.421,.042,.063,.024,shade);
    part('eye',side*.205,hy+.080,.59,.040,.034,.028,nose);
    part('eye',side*.220,hy+.089,.606,.009,.009,.009,0xdac39d);
    part('skin',side*.092,hy+.002,.897,.022,.018,.018,0x30271e);
    for(const z of [-.35,.27]){
     const step=.045*Math.sin(phase*1.6+side*(z>0?1:-1)*1.57);
     segment('limb',[side*.19,.45,z],[side*.21,.19,z+step],.087,f);
     part('paw',side*.21,.090,z+step+.035,.083,.086,.14,shade);
     for(let j=-1;j<=1;j++)part('paw',side*.21+j*.036,.062,z+step+.138,.026,.041,.065,shade);
    }
   }
  }else{
   const f=0xc99c5f,light=0xd8b37c,dark=0x74502b,mane=0x91663b,black=0x30251b,step=Math.sin(phase*2.7)*.14;
   part('body',0,.80,0,.315,.35,.72,f);
   part('fur',0,.86,.43,.32,.38,.31,f);
   part('fur',0,1.00,.66,.40,.45,.34,mane);
   // Overlapping tapered mane locks follow the neck instead of a solid collar.
   for(let i=0;i<44;i++){
    const a=i*2.399963,layer=i%2,x=Math.cos(a)*(.29+layer*.045),y=1.00+Math.sin(a)*(.34+layer*.045);
    const length=.13+.055*(.5+.5*Math.sin(i*3.1));
    part('lock',x,y,.59-layer*.06,.047,length,.072,i%5===0?dark:i%3===0?0xaa7b44:mane,-.40,0,Math.cos(a)*.45);
   }
   part('head',0,1.02,.83,.26,.28,.27,f);
   part('fur',0,.94,1.01,.19,.15,.17,light);
   part('skin',0,1.006,1.139,.10,.055,.065,black);
   part('skin',0,.884,1.058,.105,.034,.099,dark);
   part('fur',0,.865,1.048,.107,.041,.10,light);
   for(const s of [-1,1]){
    part('fur',s*.21,1.23,.77,.095,.105,.067,f);
    part('skin',s*.22,1.24,.818,.060,.062,.025,dark);
    part('skin',s*.099,.93,1.115,.092,.075,.09,light);
    part('fur',s*.143,1.127,1.007,.085,.038,.071,dark);
    part('eye',s*.137,1.074,1.026,.061,.039,.039,0x7d5429);
    part('eye',s*.144,1.078,1.052,.035,.027,.023,0x261d11);
    part('eye',s*.149,1.089,1.066,.009,.009,.008,0xf2d6a4);
    for(let j=0;j<3;j++)part('skin',s*(.08+j*.038),.955-(j%2)*.025,1.17-j*.015,.012,.009,.008,dark);
    for(const z of [-.46,.42]){
     const d=step*s*(z>0?1:-1);
     part('fur',s*.19,.68,z,.145,.25,.19,f);
     segment('limb',[s*.19,.67,z],[s*.20,.35,z+d],.102,f);
     segment('limb',[s*.20,.35,z+d],[s*.21,.13,z+d+.018],.078,f);
     part('paw',s*.21,.095,z+d+.06,.117,.090,.175,light);
     for(let j=-1;j<=1;j++)part('paw',s*.21+j*.056,.071,z+d+.18,.042,.054,.069,light);
    }
   }
   tail(2,u=>[Math.sin(phase*1.6-u*2.0)*u*.23,.78-u*.38,-.62-u*.78],u=>.052*(1-u*.48));
   part('fur',Math.sin(phase*1.6-2)*.23,.40,-1.40,.091,.087,.15,dark);
  }
 }
 function end(){
  for(const o of pools.values()){o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;}
 }
 return {begin,place,end};
}
