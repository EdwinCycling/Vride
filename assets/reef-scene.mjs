// A moving, world-space section of the reef. All geometry is shared and bounded.
const START=850,END=9100,STEP=6,ROWS=76;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Only the distant synthetic shell softens for an immersed observer. The real
// sea level and dry/portal waterline remain unchanged; no new geometry.
export function reefHorizonCoverage(depth,observerDepth,distance){
 const native=smooth(-.2,.8,depth),wide=clamp(observerDepth*.55+distance*.025,3,14),immersed=smooth(.6,3,observerDepth);
 return native+(smooth(-wide,wide,depth)-native)*immersed;
}

// The synthetic end disc is water, not a physical wall. Its radial profile
// is retained in deep water, but cannot cover dry sky or land at real portals.
export function reefCapCoverage(depth,station,radius){
 return (1-smooth(.72,1,radius))*smooth(740,900,station)*(1-smooth(9080,9210,station))*smooth(-.2,.8,depth);
}
// A water plane cannot pass through the sealed glass tube or concrete portal
// opening. Dimensions are the existing rendered tube and portalRoof interiors.
export function reefBoreWaterOutside(station,lateral,heightFromCenter){
 const ellipse=(rx,ry)=>smooth(.96,1.04,(lateral/rx)**2+(heightFromCenter/ry)**2);
 let outside=station>=850&&station<=9100?ellipse(6.35,5.55):1;
 if((station>=830&&station<=875)||(station>=9075&&station<=9120)){
  const t=station<=875?(station-830)/45:(9120-station)/45,e=t*t*(3-2*t),rx=8.27+(6.43-8.27)*e,ry=6.75+(5.65-6.75)*e;
  if(heightFromCenter>=ry*Math.sin(-.59))outside=Math.min(outside,ellipse(rx,ry));
 }
 return outside;
}
function random(seed){let n=seed|0;return ()=>((n=(Math.imul(n,1664525)+1013904223)|0)>>>0)/4294967296;}
function hash(n){n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0;}
export function createReef(T,group,sample,renderer,accessSample,otherGround,bathymetry=null){
 const root=new T.Group();root.name='Reef tunnel';group.add(root);
 const surfaceLevel=sample(0).y-1.6;
 const clock={value:0},v3=(x,y,z)=>new T.Vector3(x,y,z),matrix=new T.Matrix4(),quat=new T.Quaternion(),scale=new T.Vector3(),pos=new T.Vector3(),up=v3(0,1,0),color=new T.Color(),rotation=new T.Euler(0,0,0,'YXZ');
 const vertex='attribute float aStation; varying float station; varying vec3 wp; varying vec2 st; void main(){station=aStation;st=uv;vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
 const water=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,uniforms:{uTime:clock,uSurface:{value:surfaceLevel}},vertexShader:vertex,fragmentShader:
  'uniform float uTime; uniform float uSurface; varying float station; varying vec3 wp; varying vec2 st; void main(){'+
  'float d=length(wp-cameraPosition);float top=.5+.5*cos(st.y*6.28318);'+
  'float bands=.5+.5*sin(wp.x*.15+wp.z*.11+sin(wp.y*.28+uTime*.23)*2.);'+
  'vec3 c=mix(vec3(.006,.045,.080),vec3(.012,.19,.25),top*.68+bands*.12);'+
  'float rays=pow(max(0.,sin(wp.x*.19+wp.z*.12+sin(wp.z*.06)*2.+uTime*.08)),12.);'+
  'c+=vec3(.008,.045,.055)*rays*top; c=mix(c,vec3(.008,.072,.105),smoothstep(70.,240.,d));'+
  'float entry=smoothstep(740.,900.,station)*(1.-smoothstep(9080.,9210.,station)); float depth=uSurface-wp.y,observerDepth=uSurface-cameraPosition.y; float native=smoothstep(-.2,.8,depth),wide=clamp(observerDepth*.55+d*.025,3.,14.); float submerged=mix(native,smoothstep(-wide,wide,depth),smoothstep(.6,3.,observerDepth)); gl_FragColor=vec4(c,.98*entry*submerged);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 const waterNoise=`
  float waterHash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
  }
  float waterN(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(waterHash(i),waterHash(i+vec2(1,0)),f.x),
              mix(waterHash(i+vec2(0,1)),waterHash(i+vec2(1,1)),f.x),f.y);
  }
 `;
 const sandMap=new T.TextureLoader().load(new URL('./gravel_ground_01_diff_1k.jpg',import.meta.url).href);
 sandMap.wrapS=sandMap.wrapT=T.RepeatWrapping;sandMap.colorSpace=T.SRGBColorSpace;sandMap.anisotropy=4;
 const sand=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uTime:clock,uSand:{value:sandMap},uSurface:{value:surfaceLevel}},vertexShader:`
  varying vec3 wp; varying vec3 norm;
  void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;norm=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}
 `,fragmentShader:`
  ${waterNoise}
  uniform float uTime; uniform float uSurface; uniform sampler2D uSand; varying vec3 wp; varying vec3 norm;
  void main(){
   vec2 q=wp.xz*1.25;
   q+=vec2(waterN(q*.63+uTime*.04),waterN(q*.71-uTime*.035))*2.8;
   float a=sin(q.x*1.3+q.y*.5+uTime*.21)+sin(q.y*1.5-q.x*.4-uTime*.17);
   float ca=pow(max(0.,1.-abs(a)*.49),10.);
   float d=length(wp-cameraPosition),grain=1.-smoothstep(12.,65.,d);
   vec3 tex=texture2D(uSand,wp.xz*.19).rgb;
   float ripple=.5+.5*sin(wp.x*3.1+wp.z*.48+sin(wp.z*.73)*1.6);
   float sediment=.68*waterN(wp.xz*.055)+.32*waterN(wp.xz*.17);
   vec3 c=mix(vec3(.16,.15,.115),vec3(.33,.29,.20),sediment);
   c*=.77+.20*abs(norm.y)+.08*ripple*grain;
   c*=mix(vec3(1.),clamp(tex*2.7+vec3(.3),vec3(.6),vec3(1.6)),grain*.8);
   c+=vec3(.035,.105,.095)*ca*exp(-max(0.,uSurface-wp.y)*.020);
   c=mix(c,vec3(.008,.072,.105),smoothstep(55.,220.,d));
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }
 `});
 const surfaceMat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
  uniforms:{uTime:clock},vertexShader:vertex.replace('attribute float aStation;','attribute float aRoadY; varying float roadY; attribute float aStation;').replace('station=aStation;','roadY=aRoadY;station=aStation;'),fragmentShader:`
   ${waterNoise}
   uniform float uTime; varying float station; varying vec3 wp; varying vec2 st; varying float roadY;
   float boreEllipse(vec2 p,vec2 radii){vec2 q=p/radii;return smoothstep(.96,1.04,dot(q,q));}
   float boreOutside(float station,vec2 p){
    float outside=station>=850.&&station<=9100.?boreEllipse(p,vec2(6.35,5.55)):1.;
    if((station>=830.&&station<=875.)||(station>=9075.&&station<=9120.)){
     float t=station<=875.?(station-830.)/45.:(9120.-station)/45.;
     float e=t*t*(3.-2.*t);vec2 radii=mix(vec2(8.27,6.75),vec2(6.43,5.65),e);
     if(p.y>=radii.y*sin(-.59))outside=min(outside,boreEllipse(p,radii));
    }
    return outside;
   }
   void main(){
    vec2 p=wp.xz*.19;
    float wave=.58*waterN(p+vec2(uTime*.03,0.))+.29*waterN(p*2.7-vec2(0.,uTime*.04))
               +.13*waterN(p*5.1+vec2(uTime*.06));
    float glint=smoothstep(.62,.85,wave);
    float edge=1.-smoothstep(.72,1.,abs(st.y*2.-1.));
    float entry=smoothstep(740.,920.,station)*(1.-smoothstep(9070.,9210.,station));
    float grazing=1.-abs(normalize(cameraPosition-wp).y);
    vec3 c=mix(vec3(.025,.13,.16),vec3(.10,.30,.32),grazing)+vec3(.045,.065,.060)*glint;
    // st.y is the actual lateral coordinate of this moving water grid.
    float aperture=boreOutside(station,vec2((st.y*2.-1.)*140.,wp.y-roadY-2.85));
    if(aperture<=.001)discard;
    gl_FragColor=vec4(c,edge*entry*(.34+.32*grazing)*aperture);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `});
 function grid(cols,material,name){
  const g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(ROWS*(cols+1)*3),3),uv=new Float32Array(ROWS*(cols+1)*2),idx=[];
  for(let i=0;i<ROWS;i++)for(let j=0;j<=cols;j++){const k=i*(cols+1)+j;uv[k*2]=i/(ROWS-1);uv[k*2+1]=j/cols;
   if(i<ROWS-1&&j<cols){const a=k,b=k+cols+1;idx.push(a,b,a+1,b,b+1,a+1);}}
  g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('uv',new T.BufferAttribute(uv,2));
  const m=new T.Mesh(g,material);m.name=name;m.frustumCulled=false;root.add(m);return {g,p,cols};
 }
 const ocean=grid(32,water,'Ocean horizon'),floor=bathymetry?null:grid(32,sand,'Reef floor');
 ocean.g.setAttribute('aStation',new T.BufferAttribute(new Float32Array(ROWS*(ocean.cols+1)),1));
 root.getObjectByName('Ocean horizon').renderOrder=1;
 const surface=grid(32,surfaceMat,'Sea surface');
 surface.g.setAttribute('aStation',new T.BufferAttribute(new Float32Array(ROWS*(surface.cols+1)),1));
 surface.g.setAttribute('aRoadY',new T.BufferAttribute(new Float32Array(ROWS*(surface.cols+1)),1));
 const glassMat=new T.MeshPhongMaterial({color:0x7ed7de,emissive:0x07191b,transparent:true,opacity:.105,side:T.DoubleSide,depthWrite:false,shininess:85,specular:0x98e7ec});
 const glass=grid(28,glassMat,'Curved glass');root.children.at(-1).renderOrder=3;
 const railMat=new T.MeshBasicMaterial({color:0x78c3c4,side:T.DoubleSide});
 const rails=[0,Math.PI/3,-Math.PI/3,Math.PI*.73,-Math.PI*.73].map(()=>grid(1,railMat,'Longitudinal glazing mullion'));
 // The distant end faces match water haze. Clip to the actual physical sea
 // level and the shell's station extent, never tint the dry portal landscape.
 const caps=[0,1].map(i=>{
  const material=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
   uniforms:{uSurface:{value:surfaceLevel},uStation:{value:0}},
   vertexShader:`varying vec2 v;varying vec3 wp;void main(){v=uv;vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform float uSurface;uniform float uStation;varying vec2 v;varying vec3 wp;
    float capCoverage(float depth,float station,float radius){
     return (1.-smoothstep(.72,1.,radius))*smoothstep(740.,900.,station)*(1.-smoothstep(9080.,9210.,station))*smoothstep(-.2,.8,depth);
    }
    void main(){
     float a=capCoverage(uSurface-wp.y,uStation,length(v*2.-1.));gl_FragColor=vec4(.008,.072,.105,a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
  const m=new T.Mesh(new T.CircleGeometry(1,32),material);m.name='Ocean closure '+i;root.add(m);return m;
 });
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
 // Curved body sections and thin swept fins share the same swimming deformation.
 function finPolygon(points){
  const g=new T.BufferGeometry(),p=points.flat(),idx=[];
  for(let i=1;i<points.length-1;i++)idx.push(0,i,i+1);
  g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;
 }
 function addFin(b,points,tint){b.add(finPolygon(points),0,0,0,1,1,1,tint);}
 const fb=builder();
 addFin(fb,[[0,0,-.40],[0,.24,-.67],[0,.035,-.56],[0,-.23,-.67]],0xb3d4d1);
 addFin(fb,[[0,.13,.16],[0,.30,-.04],[0,.18,-.34]],0xb8cebc);
 addFin(fb,[[0,-.13,.02],[0,-.25,-.16],[0,-.14,-.27]],0xb4c9a9);
 for(const side of [-1,1]){
  addFin(fb,[[side*.10,.0,.20],[side*.31,-.11,-.04],[side*.12,-.06,-.12]],0xb8d3c7);
  fb.add(small,side*.124,.035,.28,.036,.036,.035,0x21353b);
  fb.add(small,side*.146,.047,.29,.010,.010,.010,0xc3e6e9);
 }
 const fishMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.15,emissive:0x07191b,side:T.DoubleSide});
 const swimMat=fishMat.clone();
 swimMat.onBeforeCompile=shader=>{
  shader.uniforms.uSwim=clock;
  shader.vertexShader='uniform float uSwim;'+String.fromCharCode(10)+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.x+=.105*sin(uSwim*5.2+position.z*5.)*smoothstep(.04,.67,-position.z);
  `);
 };
 const fish=inst(bodyGeo([[-.48,.018,.025,0],[-.34,.062,.105,0],[-.12,.14,.19,0],[.12,.15,.205,.01],[.32,.11,.15,0],[.43,.04,.06,-.02]],16),swimMat,480,'Schools of reef fish');
 const fishFins=inst(fb.finish(),swimMat,480,'Reef fish fins');
 const shBody=bodyGeo([[-2.25,.04,.08,0],[-1.65,.18,.24,0],[-1.28,.29,.34,.02],[-.7,.45,.54,0],[0,.52,.61,.01],[.45,.53,.60,0],[.96,.49,.52,-.02],[1.45,.39,.39,-.04],[1.78,.24,.21,-.055],[1.95,.05,.08,-.09]],24);
 // bodyGeo has its own ventral colour gradient.

 const finb=builder();
 addFin(finb,[[0,.49,.18],[0,1.22,-.46],[0,.54,-.74]],0x718c98);
 addFin(finb,[[0,.29,-1.14],[0,.65,-1.57],[0,.21,-1.70]],0x718c98);
 addFin(finb,[[0,0,-2.03],[0,1.02,-2.67],[0,.23,-2.43],[0,-.65,-2.57]],0x718c98);
 for(const side of [-1,1]){
  addFin(finb,[[side*.39,-.19,.47],[side*1.24,-.42,-.22],[side*.43,-.29,-.39]],0x728d99);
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
 const turtleMat=fishMat.clone();
 turtleMat.onBeforeCompile=shader=>{
  shader.uniforms.uSwim=clock;
  shader.vertexShader='uniform float uSwim;'+String.fromCharCode(10)+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.y+=.17*sin(uSwim*1.8-abs(position.x)*1.3)*smoothstep(.39,1.03,abs(position.x));
  `);
 };
 const turtles=inst(tb.finish(),turtleMat,12,'Sea turtles');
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
 // Distinct original colony silhouettes: branching, rounded encrusting heads,
 // and planar sea fans. They share the original total placement budget.
 const moundB=builder();
 moundB.add(sphere,0,.24,0,.68,.37,.62,0xa9a477);
 for(let i=0;i<9;i++){
  const a=i*2.39996,r=.16+.045*i,y=.38+.19*Math.cos(i*1.6);
  moundB.add(sphere,Math.cos(a)*r,y,Math.sin(a)*r,.28+.03*(i%3),.25+.04*(i%2),.27, i%3===0?0xc6b68b:i%3===1?0x928e69:0xa9a075);
 }
 const fanB=builder();branch(fanB,[0,0,0],[0,.66,0],.07,0x985e57);
 for(let i=-3;i<=3;i++){
  const x=i*.22,y=.90+.46*(1-Math.abs(i)/4),z=.045*Math.sin(i);
  branch(fanB,[0,.36,0],[x,y,z],.037,0xbe7970);
  for(let j=1;j<=3;j++){
   const f=.28+j*.18,xx=x*f,yy=.36+(y-.36)*f;
   branch(fanB,[xx,yy,z*f],[xx-.12,yy+.27,z*f],.022,0xd39883);
   branch(fanB,[xx,yy,z*f],[xx+.12,yy+.24,z*f],.022,0xd39883);
  }
 }
 const corals=[inst(coralB.finish(),fishMat,128,'Branching corals'),inst(moundB.finish(),fishMat,128,'Mound corals'),inst(fanB.finish(),fishMat,128,'Sea fans')];
 const rockMat=new T.MeshStandardMaterial({color:0x8c8975,map:sandMap,roughness:1});
 const rockGeo=new T.SphereGeometry(1,13,9),rp=rockGeo.attributes.position;
 for(let i=0;i<rp.count;i++){
  const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i);
  const f=1+.13*Math.sin(x*9+y*6+z*13)+.09*Math.cos(x*17-z*7);
  rp.setXYZ(i,x*f,y*f,z*f);
 }
 rockGeo.computeVertexNormals();
 const rocks=inst(rockGeo,rockMat,240,'Reef outcrops');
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
 // Solid, flared concrete portals and inset lighting at both ends of the tube.
 function arch(outerX,outerY,innerX,innerY,depth){
  const shape=new T.Shape(),segments=36,start=-.59,span=Math.PI+1.18;
  for(let i=0;i<=segments;i++){
   const a=start+span*i/segments,x=Math.cos(a)*outerX,y=Math.sin(a)*outerY;
   if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
  }
  for(let i=segments;i>=0;i--){
   const a=start+span*i/segments;shape.lineTo(Math.cos(a)*innerX,Math.sin(a)*innerY);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:.045,bevelSize:.045,bevelSegments:2,steps:1}).translate(0,0,-depth/2);
 }
 const concrete=inst(arch(6.75,5.98,6.26,5.48,.65),new T.MeshStandardMaterial({color:0x798788,roughness:.82,metalness:.08}),6,'Portal concrete');
 const inset=inst(arch(6.34,5.56,6.27,5.49,.12),new T.MeshBasicMaterial({color:0x94d8d8}),6,'Portal inset lighting');
 const foot=inst(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0x657376,roughness:.91}),12,'Portal footings');
 let pi=0,fi=0;
 for(const [station,scaleX,scaleY,reverse] of [[830,1.32,1.23,false],[848,1.16,1.11,false],[870,1.03,1.02,false],[9120,1.32,1.23,true],[9102,1.16,1.11,true],[9080,1.03,1.02,true]]){
  const a=section(station),yaw=Math.atan2(a.tx,a.tz)+(reverse?Math.PI:0),p=point(a,0,2.85);
  put(concrete,pi,...p,yaw,scaleX,scaleY,1);
  put(inset,pi,...p,yaw,scaleX,scaleY,1);pi++;
  for(const side of [-1,1]){
   const q=point(a,side*6.55*scaleX,-.12);
   put(foot,fi++,...q,yaw,1.02*scaleX,.78,1.7);
  }
 }
 for(const mesh of [concrete,inset,foot]){mesh.count=mesh.instanceMatrix.count;mesh.instanceMatrix.needsUpdate=true;}
 // The canopy meets a short concrete approach at each portal.
 function portalRoof(from,to){
  const pos=[],uv=[],ix=[],N=40,M=10;
  for(let shell=0;shell<2;shell++)for(let i=0;i<=M;i++){
   const f=i/M,station=from+(to-from)*f,a=section(station),ease=f*f*(3-2*f);
   const rx=8.27+(6.43-8.27)*ease+shell*.48,ry=6.75+(5.65-6.75)*ease+shell*.48;
   for(let j=0;j<=N;j++){
    const angle=-.59+(Math.PI+1.18)*j/N,p=point(a,Math.cos(angle)*rx,2.85+Math.sin(angle)*ry);
    pos.push(...p);uv.push(j/N*7,f*Math.abs(to-from)/3);
   }
  }
  const layer=(M+1)*(N+1);
  for(let shell=0;shell<2;shell++)for(let i=0;i<M;i++)for(let j=0;j<N;j++){
   const a=shell*layer+i*(N+1)+j,b=a+N+1;
   if(shell)ix.push(a,b,a+1,a+1,b,b+1);else ix.push(a,a+1,b,a+1,b+1,b);
  }
  for(const i of [0,M])for(let j=0;j<N;j++){
   const a=i*(N+1)+j,b=a+layer;ix.push(a,b,a+1,a+1,b,b+1);
  }
  for(const j of [0,N])for(let i=0;i<M;i++){
   const a=i*(N+1)+j,b=a+N+1;ix.push(a,b,a+layer,b,b+layer,a+layer);
  }
  const g=new T.BufferGeometry();g.setIndex(ix);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const concreteMat=new T.MeshStandardMaterial({color:0xc2c9c8,map:sandMap,roughness:.89,side:T.DoubleSide});
  concreteMat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float grey=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(vec3(grey),diffuseColor.rgb,.10)*1.25;
   `);
  };
  const mesh=new T.Mesh(g,concreteMat);
  mesh.name='Flared portal canopy';mesh.receiveShadow=true;root.add(mesh);
 }
 portalRoof(830,875);portalRoof(9120,9075);
 const floorY=(s,x)=>-4.1+Math.min(3.2,Math.max(0,Math.abs(x)-9)*.075)+.50*Math.sin(s*.11+x*.38)+.27*Math.cos(s*.23-x*.57);
 function section(s){const a=sample(clamp(s,0,10000));return {x:a.x,y:a.y,z:a.z,tx:a.tx,tz:a.tz};}
 function point(a,off,y){return [a.x-a.tz*off,a.y+y,a.z+a.tx*off];}
 function rebuild(key){
  const first=key-(ROWS-1)*STEP*.34;frames=[];
  for(let i=0;i<ROWS;i++){
   const s=clamp(first+i*STEP,740,9210),a=section(s);frames.push({s,a});
   for(let j=0;j<=ocean.cols;j++)ocean.g.attributes.aStation.setX(i*(ocean.cols+1)+j,s);
   for(let j=0;j<=surface.cols;j++){
    const off=(j/surface.cols*2-1)*140,xyz=point(a,off,0),n=i*(surface.cols+1)+j;
    xyz[1]=surfaceLevel+.06*Math.sin(s*.42+off*.57);
    surface.p.setXYZ(n,...xyz);surface.g.attributes.aStation.setX(n,s);surface.g.attributes.aRoadY.setX(n,a.y);
   }
   for(const [gridObj,width,height,center,partial] of [[ocean,62,43,8,false],[glass,6.35,5.55,2.85,true]]){
    const {p,cols}=gridObj;
    const b=partial&&(s<START||s>END)?section(clamp(s,START,END)):a;
    for(let j=0;j<=cols;j++){
     const angle=j/cols*Math.PI*2,off=Math.sin(angle)*width,yy=center+Math.cos(angle)*height;
     const xyz=point(b,off,yy);p.setXYZ(i*(cols+1)+j,...xyz);
    }
   }
   if(floor)for(let j=0;j<=floor.cols;j++){
    const off=(j/floor.cols*2-1)*56,xyz=point(a,off,floorY(s,off));
    floor.p.setXYZ(i*(floor.cols+1)+j,...xyz);
   }
   const angles=[0,Math.PI/3,-Math.PI/3,Math.PI*.73,-Math.PI*.73],b=s<START||s>END?section(clamp(s,START,END)):a;
   for(let k=0;k<rails.length;k++)for(let j=0;j<2;j++){
    const ang=angles[k]+(j?1:-1)*.008;
    rails[k].p.setXYZ(i*2+j,...point(b,Math.sin(ang)*6.32,2.85+Math.cos(ang)*5.52));
   }
  }
  ocean.g.attributes.aStation.needsUpdate=true;surface.g.attributes.aStation.needsUpdate=true;surface.g.attributes.aRoadY.needsUpdate=true;surface.p.needsUpdate=true;
  for(const g of [ocean,glass,floor,...rails].filter(Boolean)){g.p.needsUpdate=true;if(!rails.includes(g))g.g.computeVertexNormals();}
  for(let i=0;i<2;i++){
   const f=frames[i?frames.length-1:0],a=f.a,m=caps[i];
   m.visible=i?key<END-280:key>START+145;
   m.material.uniforms.uStation.value=f.s;
   m.position.set(a.x,a.y+8,a.z);m.rotation.y=Math.atan2(a.tx,a.tz);m.scale.set(62,43,1);
  }
 }
 function setCount(mesh,n){mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 // Exact triangle contact for the moving floor, rather than evaluating the
 // analytic profile between its coarse 6 m rows. Search only neighbouring cells.
 function groundAt(st,off,x,z,expected){
  if(bathymetry)return bathymetry.heightAt(x,z);
  const cols=floor.cols,a=floor.p,near=frames.reduce((best,f,i)=>Math.abs(f.s-st)<Math.abs(frames[best].s-st)?i:best,0),col=Math.floor((off/56+1)*cols/2);
  let best=null,delta=Infinity;
  function tri(i,j,k){
   const ax=a.getX(i),az=a.getZ(i),bx=a.getX(j),bz=a.getZ(j),cx=a.getX(k),cz=a.getZ(k),det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
   if(Math.abs(det)<1e-8)return;
   const b=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det,c=((bx-ax)*(z-az)-(bz-az)*(x-ax))/det;
   if(b<-.00001||c<-.00001||b+c>1.00001)return;
   const y=a.getY(i)+(a.getY(j)-a.getY(i))*b+(a.getY(k)-a.getY(i))*c;
   if(Math.abs(y-expected)<delta){delta=Math.abs(y-expected);best=y;}
  }
  for(let i=Math.max(0,near-2);i<Math.min(ROWS-1,near+3);i++)for(let j=Math.max(0,col-2);j<Math.min(cols,col+3);j++){
   const u=i*(cols+1)+j,v=u+cols+1;tri(u,v,u+1);tri(v,v+1,u+1);
  }
  return best;
 }
 function structures(s,detail){
  let nr=0,nk=0,nrock=0;const nc=[0,0,0];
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
   const ground=groundAt(st,off,p[0],p[2],p[1]);if(ground===null||bathymetry&&ground>=surfaceLevel-.15)continue;p[1]=ground;
   if(nrock<240){put(rocks,nrock++,...p,yaw,1+r()*2.2,.35+r()*1.25,1+r()*2.2);}
   const form=hash(cell+1938)%3;
   if(nc[form]<128&&nc[0]+nc[1]+nc[2]<240&&r()<.72&&(!bathymetry||surfaceLevel-ground>1.6)){const q=[p[0],p[1]-.02,p[2]];put(corals[form],nc[form]++,...q,yaw,.65+r()*1.1,.7+r()*1.25,.65+r(),0,0,[0xffffff,0xf4c6a9,0xc7d7a1][Math.floor(r()*3)]);}
   if(nk<180&&r()<.68&&(!bathymetry||surfaceLevel-ground>2.2)){put(kelp,nk++,...p,yaw,.75+r()*.65,.8+r()*1.0,.75+r()*.65);}
  }
  setCount(ribs,nr);setCount(strips,nr);setCount(rocks,nrock);corals.forEach((m,i)=>setCount(m,nc[i]));setCount(kelp,nk);
 }
 function marineContact(p,clearance,topClearance){if(!bathymetry)return true;const y=bathymetry.heightAt(p[0],p[2]);if(y===null||surfaceLevel-y<clearance+topClearance)return false;p[1]=clamp(p[1],y+clearance,surfaceLevel-topClearance);return true;}
 function life(s,t,detail){
  let nf=0,ns=0,nt=0,nb=0;
  const palette=[0x72d7df,0xe6b55e,0x65aeda,0xef8753,0xb3d9a1];
  for(let cell=Math.floor((s-145)/32);cell<=Math.ceil((s+220)/32);cell++){
   const st=cell*32;if(st<START-20||st>END+20)continue;
   const r=random(hash(cell+551)),a=section(st),side=r()<.5?-1:1;
   const off=side*(10+r()*28),anchor=point(a,off,floorY(st,off)),owner=bathymetry?bathymetry.heightAt(anchor[0],anchor[2]):null;
   if(bathymetry&&owner===null)continue;
   const bottom=bathymetry?owner-a.y:floorY(st,off),top=surfaceLevel-a.y,depth=top-bottom;
   const height=bottom+.35+r()*Math.max(0,depth-.80),phase=r()*6.28,dir=r()<.5?1:-1;
   if(depth<.85)continue;
   const count=detail<25?8:detail<65?20:38, tint=palette[Math.floor(r()*palette.length)];
   for(let j=0;j<count&&nf<480;j++){
    const ang=j*2.39996,rad=Math.sqrt(j/count),along=Math.cos(ang)*rad*5+Math.sin(t*.21+phase)*2;
    const lateral=off+Math.sin(ang)*rad*2+Math.sin(t*.34+phase)*.7;
    const y=clamp(height+Math.sin(ang*1.7)*rad*.65+Math.sin(t*.6+j)*.11,bottom+.20,top-.24);
    const p=point(a,lateral,y);p[0]+=a.tx*along;p[2]+=a.tz*along;
    const yaw=Math.atan2(a.tx*dir,a.tz*dir)+Math.sin(t*.5+j*.7)*.14;
    const size=.40+r()*.40;const roll=Math.sin(t*2+j)*.045;
    if(!marineContact(p,.28,.24))continue;
    put(fish,nf,...p,yaw,size,size,size,0,roll,tint);
    put(fishFins,nf++,...p,yaw,size,size,size,0,roll,tint);
   }
   if(depth>5&&ns<8&&((cell%3+3)%3===0)){
    const p=point(a,side*(11+Math.sin(t*.13+phase)*2),Math.min(top-1.25,bottom+4.4+Math.sin(t*.23+phase)*1.6));
    const glide=Math.sin(t*.19+phase)*8;
    p[0]+=a.tx*glide;p[2]+=a.tz*glide;
    const yaw=Math.atan2(a.tx*dir,a.tz*dir)+.38*Math.sin(t*.16+phase);
    if(marineContact(p,.7,1.25)){put(shark,ns,...p,yaw);put(sharkFins,ns,...p,yaw);ns++;}
   }
   if(depth>2.2&&nt<12&&((cell%3+3)%3===1)){
    const p=point(a,side*(9+Math.sin(t*.18+phase)*1.2),Math.min(top-.45,bottom+2.6+Math.sin(t*.3+phase)*.5));
    if(marineContact(p,.4,.45))put(turtles,nt++,...p,Math.atan2(a.tx*dir,a.tz*dir)+Math.sin(t*.3)*.10,.85,.85,.85,0,Math.sin(t*.55+phase)*.12);
   }
   const bc=detail<35?3:detail<65?7:14;
   for(let j=0;j<bc&&nb<240;j++){
    const f=(t*(.09+r()*.05)+r())%1,offb=side*(9+r()*12)+Math.sin(t*.8+j)*.25;
    const p=point(a,offb,bottom+f*Math.max(.1,depth-.18));p[0]+=a.tx*(r()-.5)*8;p[2]+=a.tz*(r()-.5)*8;
    const size=(.025+r()*.075)*Math.sin(f*Math.PI);if(!marineContact(p,.08,.08))continue;put(bubbles,nb++,...p,0,size,size*1.15,size);
   }
  }
  for(const [m,n] of [[fish,nf],[fishFins,nf],[shark,ns],[sharkFins,ns],[turtles,nt],[bubbles,nb]])setCount(m,n);
 }
 function update(s,time=0,detail=75){
  root.visible=Number.isFinite(s)&&s>=720&&s<=9230;if(!root.visible)return;
  clock.value=time;
  const ss=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
  const immersion=ss(720,1020,s)*(1-ss(8890,9230,s));
  hemi.intensity=1.15*immersion;sun.intensity=1.15*immersion;
  const key=Math.floor(s/12)*12;
  if(key!==lastKey){rebuild(key);lastKey=key;structures(s,detail);lastDetail=detail;}
  else if(detail!==lastDetail){structures(s,detail);lastDetail=detail;}
  caps[0].visible=frames[0].s<s-95;caps[1].visible=frames.at(-1).s>s+95;
  life(s,time,detail);
 }
 return {update};
}
