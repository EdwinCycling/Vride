// A moving, world-space section of the reef. All geometry is shared and bounded.
const START=850,END=9100,STEP=6,ROWS=76;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function random(seed){let n=seed|0;return ()=>((n=(Math.imul(n,1664525)+1013904223)|0)>>>0)/4294967296;}
function hash(n){n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0;}
export function createReef(T,group,sample){
 const root=new T.Group();root.name='Reef tunnel';group.add(root);
 const clock={value:0},v3=(x,y,z)=>new T.Vector3(x,y,z),matrix=new T.Matrix4(),quat=new T.Quaternion(),scale=new T.Vector3(),pos=new T.Vector3(),up=v3(0,1,0),color=new T.Color(),rotation=new T.Euler(0,0,0,'YXZ');
 const vertex='varying vec3 wp; varying vec2 st; void main(){st=uv;vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
 const water=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uTime:clock},vertexShader:vertex,fragmentShader:
  'uniform float uTime; varying vec3 wp; varying vec2 st; void main(){'+
  'float d=length(wp-cameraPosition);float top=.5+.5*cos(st.y*6.28318);'+
  'float bands=.5+.5*sin(wp.x*.15+wp.z*.11+sin(wp.y*.28+uTime*.23)*2.);'+
  'vec3 c=mix(vec3(.006,.045,.080),vec3(.012,.19,.25),top*.68+bands*.12);'+
  'float rays=pow(max(0.,sin(wp.x*.19+wp.z*.12+sin(wp.z*.06)*2.+uTime*.08)),12.);'+
  'c+=vec3(.008,.045,.055)*rays*top; c=mix(c,vec3(.008,.072,.105),smoothstep(70.,240.,d));'+
  'gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 const sand=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uTime:clock},vertexShader:
  'varying vec3 wp; varying vec3 norm; void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;norm=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader:'uniform float uTime; varying vec3 wp; varying vec3 norm; void main(){'+
  'float a=sin(wp.x*1.7+sin(wp.z*.83+uTime*.32)*1.6)+sin(wp.z*1.5+sin(wp.x*.91-uTime*.24)*1.8);'+
  'float ca=pow(max(0.,1.-abs(a)*.75),9.);float grain=.5+.5*sin(wp.x*6.1+wp.z*5.7);'+
  'vec3 c=mix(vec3(.09,.17,.13),vec3(.24,.26,.15),.5+.25*sin(wp.x*.48+wp.z*.29));'+
  'c*=.75+.22*abs(norm.y)+grain*.045;c+=vec3(.045,.15,.13)*ca;'+
  'c=mix(c,vec3(.008,.072,.105),smoothstep(55.,220.,length(wp-cameraPosition)));'+
  'gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 function grid(cols,material,name){
  const g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(ROWS*(cols+1)*3),3),uv=new Float32Array(ROWS*(cols+1)*2),idx=[];
  for(let i=0;i<ROWS;i++)for(let j=0;j<=cols;j++){const k=i*(cols+1)+j;uv[k*2]=i/(ROWS-1);uv[k*2+1]=j/cols;
   if(i<ROWS-1&&j<cols){const a=k,b=k+cols+1;idx.push(a,b,a+1,b,b+1,a+1);}}
  g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('uv',new T.BufferAttribute(uv,2));
  const m=new T.Mesh(g,material);m.name=name;m.frustumCulled=false;root.add(m);return {g,p,cols};
 }
 const ocean=grid(32,water,'Ocean horizon'),floor=grid(32,sand,'Reef floor');
 const glassMat=new T.MeshPhongMaterial({color:0x7ed7de,emissive:0x07191b,transparent:true,opacity:.105,side:T.DoubleSide,depthWrite:false,shininess:85,specular:0x98e7ec});
 const glass=grid(28,glassMat,'Curved glass');root.children.at(-1).renderOrder=3;
 const railMat=new T.MeshBasicMaterial({color:0x78c3c4,side:T.DoubleSide});
 const rails=[0,Math.PI/3,-Math.PI/3,Math.PI*.73,-Math.PI*.73].map(()=>grid(1,railMat,'Longitudinal glazing mullion'));
 // The distant end faces match the water haze and prevent a view of the sky
 // through an otherwise straight stretch of ocean.
 const capMat=new T.MeshBasicMaterial({color:0x193e51,side:T.DoubleSide});
 const caps=[0,1].map(()=>{const m=new T.Mesh(new T.CircleGeometry(1,32),capMat);root.add(m);return m;});
 function inst(geo,mat,max,name){const m=new T.InstancedMesh(geo,mat,max);m.name=name;m.frustumCulled=false;m.count=0;root.add(m);return m;}
 function put(mesh,i,x,y,z,yaw,sx=1,sy=sx,sz=sx,pitch=0,roll=0,c=null){
  pos.set(x,y,z);rotation.set(pitch,yaw,roll,'YXZ');quat.setFromEuler(rotation);scale.set(sx,sy,sz);matrix.compose(pos,quat,scale);mesh.setMatrixAt(i,matrix);
  if(c!==null)mesh.setColorAt(i,color.set(c));
 }
 const metal=new T.MeshStandardMaterial({color:0x38616a,metalness:.68,roughness:.29,emissive:0x071518});
 const glow=new T.MeshBasicMaterial({color:0x76dce2});
 const ribs=inst(new T.TorusGeometry(1,.018,6,40),metal,40,'Steel ribs');
 const strips=inst(new T.TorusGeometry(1,.0045,5,40),glow,40,'Rib lights');
 // Build small vertex-coloured solids into one geometry per animal or plant.
 function builder(){
  const p=[],n=[],c=[],ix=[];
  function add(g,x,y,z,sx,sy,sz,tint=0xffffff,rx=0,ry=0,rz=0){
   const h=g.clone();const m=new T.Matrix4().compose(v3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),v3(sx,sy,sz));h.applyMatrix4(m);
   const a=h.attributes.position,b=h.attributes.normal,co=new T.Color(tint),off=p.length/3;
   for(let j=0;j<a.count;j++){p.push(a.getX(j),a.getY(j),a.getZ(j));n.push(b.getX(j),b.getY(j),b.getZ(j));c.push(co.r,co.g,co.b);}
   if(h.index)for(let j=0;j<h.index.count;j++)ix.push(off+h.index.getX(j));else for(let j=0;j<a.count;j++)ix.push(off+j);h.dispose();
  }
  function finish(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);return g;}
  return {add,finish};
 }
 const sphere=new T.SphereGeometry(1,10,7),small=new T.SphereGeometry(1,6,4);
 // A tapered, elliptical body with a lighter ventral surface.
 function bodyGeo(rings,segments=12){
  const p=[],c=[],ix=[];
  for(let i=0;i<rings.length;i++)for(let j=0;j<=segments;j++){
   const [z,w,h,cy]=rings[i],a=j/segments*Math.PI*2,yy=Math.sin(a);
   p.push(Math.cos(a)*w,cy+yy*h,z);
   const col=new T.Color().setRGB(.60-.31*yy,.71-.30*yy,.74-.26*yy);c.push(col.r,col.g,col.b);
   if(i<rings.length-1&&j<segments){const k=i*(segments+1)+j;ix.push(k,k+1,k+segments+1,k+1,k+segments+2,k+segments+1);}
  }
  const g=new T.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();return g;
 }
 // Fins are thin ellipsoids angled into a natural swept profile.
 const fb=builder();
 fb.add(sphere,0,0,0,.15,.21,.43,0xe1e9d8);
 fb.add(small,0,0,-.43,.045,.045,.17,0xa9d2d3);
 fb.add(small,0,.11,-.57,.026,.17,.066,0x93bac0,-.45);
 fb.add(small,0,-.10,-.57,.026,.15,.065,0x93bac0,.45);
 fb.add(small,0,.20,-.06,.023,.13,.17,0xa0c7ca,-.35);
 for(const side of [-1,1])fb.add(small,side*.124,.035,.28,.036,.036,.035,0x21353b);
 const fishMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.15,emissive:0x07191b});
 const fish=inst(fb.finish(),fishMat,480,'Schools of reef fish');
 const shBody=bodyGeo([[-2.25,.04,.08,0],[-1.65,.18,.24,0],[-1.28,.29,.34,.02],[-.7,.45,.54,0],[0,.52,.61,.01],[.45,.53,.60,0],[.96,.49,.52,-.02],[1.45,.39,.39,-.04],[1.78,.24,.21,-.055],[1.95,.05,.08,-.09]],24);
 // bodyGeo has its own ventral colour gradient.

 const finb=builder();
 finb.add(small,0,.56,-.30,.075,.62,.39,0x718c98,-.38);
 finb.add(small,0,.35,-1.37,.05,.30,.23,0x718c98,-.4);
 finb.add(small,0,.34,-2.36,.07,.63,.24,0x718c98,-.45);
 finb.add(small,0,-.22,-2.31,.06,.36,.19,0x718c98,.5);
 for(const side of [-1,1]){
  finb.add(small,side*.64,-.25,.10,.55,.075,.28,0x728d99,0,side*.35,side*-.30);
  finb.add(small,side*.368,.06,1.44,.056,.052,.059,0x0b1620);
  finb.add(small,side*.405,.08,1.45,.012,.012,.012,0xd3f7ff);
  for(let k=0;k<5;k++)finb.add(small,side*(.511-k*.006),-.038,.55+.079*k,.011,.158,.016,0x344c56,.14);
  finb.add(small,side*.304,-.193,1.51,.026,.016,.223,0x304352,.28,-side*.54);
 }
 const sharkMat=fishMat.clone();
 sharkMat.onBeforeCompile=shader=>{
   shader.uniforms.uSwim=clock;
   shader.vertexShader='uniform float uSwim;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed.x+=.34*sin(uSwim*3.1+position.z*1.72)*smoothstep(.2,2.52,-position.z);
   `);
 };
 const shark=inst(shBody,sharkMat,8,'Sharks');
 const sharkFins=inst(finb.finish(),sharkMat,8,'Shark fins');
 const tb=builder();
 tb.add(sphere,0,.16,0,.55,.29,.72,0x678657);
 tb.add(sphere,0,.025,0,.53,.14,.67,0xb0a476);
 tb.add(sphere,0,.06,.73,.19,.18,.30,0x8caa75);
 for(const side of [-1,1]){
  tb.add(sphere,side*.155,.11,.86,.036,.04,.04,0x21342d);
  tb.add(sphere,side*.69,.03,.35,.46,.075,.18,0x769663,0,side*.48,side*-.12);
  tb.add(sphere,side*.47,.0,-.48,.22,.07,.15,0x769663,0,side*-.45);
 }
 // Raised scutes catch the light on the carapace.
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const x=i*.245,z=j*.30,y=.16+.27*Math.sqrt(Math.max(0,1-x*x/.31-z*z/.52));
  tb.add(new T.CylinderGeometry(1,1,1,6),x,y,z,.135,.026,.165,((i+j)&1)?0x82975e:0x738a55);
 }
 const turtles=inst(tb.finish(),fishMat,12,'Sea turtles');
 const coralB=builder(),cyl=new T.CylinderGeometry(.70,1,1,6);
 function branch(b,a,e,r,tint){
  const av=v3(...a),ev=v3(...e),dir=ev.clone().sub(av),mid=av.clone().add(ev).multiplyScalar(.5);
  const rot=new T.Quaternion().setFromUnitVectors(up,dir.clone().normalize()),eu=new T.Euler().setFromQuaternion(rot);
  b.add(cyl,mid.x,mid.y,mid.z,r,dir.length(),r,tint,eu.x,eu.y,eu.z);
 }
 branch(coralB,[0,0,0],[0,1.3,0],.18,0xb96443);
 for(let i=0;i<7;i++){
  const a=i*2.399,x=Math.cos(a)*(.42+i*.07),z=Math.sin(a)*(.42+i*.07),y=.80+i*.15;
  branch(coralB,[0,.35+i*.10,0],[x,y,z],.085,0xe48e62);
  branch(coralB,[x,y,z],[x*.88,y+.38,z*.88],.06,0xf5ae78);
  coralB.add(small,x*.88,y+.38,z*.88,.09,.11,.09,0xffcb8d);
 }
 const coral=inst(coralB.finish(),fishMat,240,'Branching corals');
 const rockMat=new T.MeshStandardMaterial({color:0x81907c,roughness:1,flatShading:true});
 const rocks=inst(new T.IcosahedronGeometry(1,1),rockMat,240,'Reef outcrops');
 const kelpB=builder();
 for(let i=0;i<5;i++){
  const a=i*1.2566,x=Math.cos(a)*.30,z=Math.sin(a)*.30;
  kelpB.add(sphere,x,1.0+i*.16,z,.115,.95+i*.09,.055,0x7a9b50,Math.sin(a)*.18,0,Math.cos(a)*-.22);
 }
 const kelp=inst(kelpB.finish(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.7,emissive:0x071408}),180,'Kelp');
 const bubbles=inst(new T.SphereGeometry(1,6,4),new T.MeshPhongMaterial({color:0x9fe5e6,emissive:0x113439,transparent:true,opacity:.45,depthWrite:false,shininess:90}),240,'Bubbles');
 bubbles.renderOrder=2;
 // Lights are local to the visible reef group.
 const hemi=new T.HemisphereLight(0xbdeff1,0x244b48,1.15);root.add(hemi);
 const sun=new T.DirectionalLight(0x9ce4ed,1.15);sun.position.set(15,35,8);root.add(sun);
 let lastKey=Infinity,lastDetail=-1,frames=[];
 const floorY=(s,x)=>-4.1+Math.min(3.2,Math.max(0,Math.abs(x)-9)*.075)+.50*Math.sin(s*.11+x*.38)+.27*Math.cos(s*.23-x*.57);
 function section(s){const a=sample(clamp(s,0,10000));return {x:a.x,y:a.y,z:a.z,tx:a.tx,tz:a.tz};}
 function point(a,off,y){return [a.x-a.tz*off,a.y+y,a.z+a.tx*off];}
 function rebuild(key){
  const first=key-(ROWS-1)*STEP*.34;frames=[];
  for(let i=0;i<ROWS;i++){
   const s=clamp(first+i*STEP,740,9210),a=section(s);frames.push({s,a});
   for(const [gridObj,width,height,center,partial] of [[ocean,62,43,8,false],[glass,6.35,5.55,2.85,true]]){
    const {p,cols}=gridObj;
    const b=partial&&(s<START||s>END)?section(clamp(s,START,END)):a;
    for(let j=0;j<=cols;j++){
     const angle=j/cols*Math.PI*2,off=Math.sin(angle)*width,yy=center+Math.cos(angle)*height;
     const xyz=point(b,off,yy);p.setXYZ(i*(cols+1)+j,...xyz);
    }
   }
   for(let j=0;j<=floor.cols;j++){
    const off=(j/floor.cols*2-1)*56,xyz=point(a,off,floorY(s,off));
    floor.p.setXYZ(i*(floor.cols+1)+j,...xyz);
   }
   const angles=[0,Math.PI/3,-Math.PI/3,Math.PI*.73,-Math.PI*.73],b=s<START||s>END?section(clamp(s,START,END)):a;
   for(let k=0;k<rails.length;k++)for(let j=0;j<2;j++){
    const ang=angles[k]+(j?1:-1)*.008;
    rails[k].p.setXYZ(i*2+j,...point(b,Math.sin(ang)*6.32,2.85+Math.cos(ang)*5.52));
   }
  }
  for(const g of [ocean,glass,floor,...rails]){g.p.needsUpdate=true;if(!rails.includes(g))g.g.computeVertexNormals();}
  for(let i=0;i<2;i++){
   const f=frames[i?frames.length-1:0],a=f.a,m=caps[i];
   m.visible=i?key<END-280:key>START+145;
   m.position.set(a.x,a.y+8,a.z);m.rotation.y=Math.atan2(a.tx,a.tz);m.scale.set(62,43,1);
  }
 }
 function setCount(mesh,n){mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 function structures(s,detail){
  let nr=0,nc=0,nk=0,nrock=0;
  const start=START+Math.max(0,Math.floor((s-155-START)/18))*18,end=Math.min(END,s+240);
  for(let st=start;st<=end&&nr<40;st+=18){
   const a=section(st),yaw=Math.atan2(a.tx,a.tz),p=point(a,0,2.85);
   put(ribs,nr,...p,yaw,6.37,5.57,6.37);
   const q=point(a,0,2.85);put(strips,nr,...q,yaw,6.22,5.42,6.22);nr++;
  }
  if(end===END&&nr<40){
   const a=section(END),p=point(a,0,2.85),yaw=Math.atan2(a.tx,a.tz);
   put(ribs,nr,...p,yaw,6.37,5.57,6.37);put(strips,nr,...p,yaw,6.22,5.42,6.22);nr++;
  }
  const stride=detail<35?11:detail<70?7:4;
  for(let cell=Math.floor((s-175)/stride);cell<=Math.ceil((s+240)/stride);cell++){
   const st=cell*stride;if(st<START-25||st>END+25)continue;
   const r=random(hash(cell+2879)),a=section(st),side=r()<.5?-1:1,off=side*(11+r()*37),y=floorY(st,off),p=point(a,off,y),yaw=r()*6.283;
   if(nrock<240){put(rocks,nrock++,...p,yaw,1+r()*2.2,.35+r()*1.25,1+r()*2.2);}
   if(nc<240&&r()<.72){const q=point(a,off,y+.12);put(coral,nc++,...q,yaw,.65+r()*1.1,.7+r()*1.25,.65+r(),0,0,[0xffffff,0xf4c6a9,0xc7d7a1][Math.floor(r()*3)]);}
   if(nk<180&&r()<.68){const q=point(a,off,y);put(kelp,nk++,...q,yaw,.75+r()*.65,.8+r()*1.0,.75+r()*.65);}
  }
  setCount(ribs,nr);setCount(strips,nr);setCount(rocks,nrock);setCount(coral,nc);setCount(kelp,nk);
 }
 function life(s,t,detail){
  let nf=0,ns=0,nt=0,nb=0;
  const palette=[0x72d7df,0xe6b55e,0x65aeda,0xef8753,0xb3d9a1];
  for(let cell=Math.floor((s-145)/32);cell<=Math.ceil((s+220)/32);cell++){
   const st=cell*32;if(st<START-20||st>END+20)continue;
   const r=random(hash(cell+551)),a=section(st),side=r()<.5?-1:1;
   const off=side*(10+r()*28),height=1+r()*15,phase=r()*6.28,dir=r()<.5?1:-1;
   const count=detail<25?8:detail<65?20:38, tint=palette[Math.floor(r()*palette.length)];
   for(let j=0;j<count&&nf<480;j++){
    const ang=j*2.39996,rad=Math.sqrt(j/count),along=Math.cos(ang)*rad*5+Math.sin(t*.21+phase)*2;
    const lateral=off+Math.sin(ang)*rad*2+Math.sin(t*.34+phase)*.7;
    const y=height+Math.sin(ang*1.7)*rad*1.5+Math.sin(t*.6+j)*.11;
    const p=point(a,lateral,y);p[0]+=a.tx*along;p[2]+=a.tz*along;
    const yaw=Math.atan2(a.tx*dir,a.tz*dir)+Math.sin(t*.5+j*.7)*.14;
    const size=.40+r()*.40;put(fish,nf++,...p,yaw,size,size,size,0,Math.sin(t*2+j)*.045,tint);
   }
   if(ns<8&&((cell%3+3)%3===0)){
    const p=point(a,side*(11+Math.sin(t*.13+phase)*2),4.4+Math.sin(t*.23+phase)*1.6);
    const glide=Math.sin(t*.19+phase)*8;
    p[0]+=a.tx*glide;p[2]+=a.tz*glide;
    const yaw=Math.atan2(a.tx*dir,a.tz*dir)+.38*Math.sin(t*.16+phase);
    put(shark,ns,...p,yaw);put(sharkFins,ns,...p,yaw);ns++;
   }
   if(nt<12&&((cell%3+3)%3===1)){
    const p=point(a,side*(9+Math.sin(t*.18+phase)*1.2),2.6+Math.sin(t*.3+phase)*.5);
    put(turtles,nt++,...p,Math.atan2(a.tx*dir,a.tz*dir)+Math.sin(t*.3)*.10,.85,.85,.85,0,Math.sin(t*.55+phase)*.12);
   }
   const bc=detail<35?3:detail<65?7:14;
   for(let j=0;j<bc&&nb<240;j++){
    const f=(t*(.09+r()*.05)+r())%1,offb=side*(9+r()*12)+Math.sin(t*.8+j)*.25;
    const p=point(a,offb,-3+f*22);p[0]+=a.tx*(r()-.5)*8;p[2]+=a.tz*(r()-.5)*8;
    const size=(.025+r()*.075)*Math.sin(f*Math.PI);put(bubbles,nb++,...p,0,size,size*1.15,size);
   }
  }
  for(const [m,n] of [[fish,nf],[shark,ns],[sharkFins,ns],[turtles,nt],[bubbles,nb]])setCount(m,n);
 }
 function update(s,time=0,detail=75){
  root.visible=Number.isFinite(s)&&s>=720&&s<=9230;if(!root.visible)return;
  clock.value=time;const key=Math.floor(s/12)*12;
  if(key!==lastKey){rebuild(key);lastKey=key;structures(s,detail);lastDetail=detail;}
  else if(detail!==lastDetail){structures(s,detail);lastDetail=detail;}
  caps[0].visible=frames[0].s<s-95;caps[1].visible=frames.at(-1).s>s+95;
  life(s,time,detail);
 }
 return {update};
}
