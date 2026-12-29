import {SCENIC_LOOPS,scenicLoopPoint} from './scenic-loop-world.mjs?v=6';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,y){
 let h=Math.imul(x,374761393)+Math.imul(y,668265263);
 h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;
}
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
 return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b;
}
function fbm(x,y){
 let a=.52,f=0;
 for(let i=0;i<5;i++){f+=a*noise(x,y);const xx=x*1.72-y*1.13+11.7;y=x*1.13+y*1.72-7.3;x=xx;a*=.49;}
 return f;
}
const configs={
 snowridge:{type:'alpine',height:335,across:490,along:510},
 mirage:{type:'mesa',height:145,across:440,along:410},
 redstone:{type:'canyon',height:195,across:430,along:390},
 azure:{type:'volcano',height:365,across:690,along:590},
 arches:{type:'mesa',height:130,across:420,along:400},
 sakura:{type:'alpine',height:205,across:470,along:460}
};
function sites(){
 const out=[];
 for(const s of SCENIC_LOOPS){
  const cfg=configs[s.id];if(!cfg)continue;
  for(let k=0;k<2;k++){
   const a=Math.PI*.31+k*Math.PI,p=scenicLoopPoint(s,a),q=scenicLoopPoint(s,a+.001);
   const len=Math.hypot(q[0]-p[0],q[1]-p[1]),tx=(q[0]-p[0])/len,tz=(q[1]-p[1])/len;
   const il=Math.hypot(s.x-p[0],s.z-p[1]),ix=(s.x-p[0])/il,iz=(s.z-p[1])/il;
   out.push({id:s.id+':'+k,kind:cfg.type,cfg,x:p[0]+tx*1020+ix*480,z:p[1]+tz*1020+iz*480,tx,tz,ix,iz,seed:out.length*17+3});
  }
 }
 return out;
}
function relief(kind,u,v,seed){
 const x=u+seed*.19,z=v-seed*.13;
 const n=fbm(x*3.1,z*3.1),fine=fbm(x*10.4+4,z*10.4-9);
 const r=Math.hypot(u,v),edge=1-smooth(.72,1,r);
 if(!edge)return 0;
 if(kind==='volcano'){
  const ang=Math.atan2(v,u),flutes=Math.sin(ang*23+4*n)*.042+Math.sin(ang*37+5*n)*.024;
  const rr=Math.max(0,r+(n-.49)*.095);
  const cone=Math.pow(Math.max(0,1-rr),1.13);
  const crater=.19*(1-smooth(.045,.15,rr));
  return Math.max(0,cone-crater+flutes*smooth(.06,.3,r)*(1-r)+(fine-.5)*.045)*edge;
 }
 if(kind==='mesa'||kind==='canyon'){
  const wobble=(n-.50)*.34,rr=r+wobble;
  const table=1-smooth(kind==='canyon'?.33:.38,.86,rr);
  const terraces=Math.sin(table*38+n*7)*.024*smooth(.04,.3,table);
  return Math.max(0,table*(.82+.24*n)+terraces+(fine-.49)*.10)*edge;
 }
 const wu=u+(n-.49)*.15,wv=v+(fbm(x*4.2-7,z*4.2+3)-.49)*.14;
 const peak=(cx,cz,rx,rz)=>Math.max(0,1-Math.hypot((wu-cx)/rx,(wv-cz)/rz));
 const mass=Math.max(peak(-.18,-.08,.88,.92),.83*peak(.39,.15,.61,.77),
  .70*peak(-.53,.20,.53,.70),.62*peak(.02,-.52,.46,.53));
 const ridge=1-Math.abs(2*fbm(x*6,z*6)-1);
 const az=Math.atan2(wv+.08,wu+.18);
 const spur=(Math.sin(az*13+n*7)+.45*Math.sin(az*23+n*9))*.026*smooth(.08,.38,mass);
 return Math.max(0,mass*(.67+.40*ridge)+(fine-.49)*.19*smooth(.02,.35,mass)+spur)*edge;
}
function grainTexture(THREE){
 const N=256,data=new Uint8Array(N*N*4);
 // Periodic lattice noise keeps triplanar detail continuous across texture seams.
 const periodic=(x,y,n)=>{
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
  const h=(dx,dy)=>hash((i+dx)%n,(j+dy)%n);
  return (h(0,0)*(1-a)+h(1,0)*a)*(1-b)+(h(0,1)*(1-a)+h(1,1)*a)*b;
 };
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  let n=0,a=.53;for(const f of [4,8,16,32,64,128]){n+=a*periodic(x/N*f,y/N*f,f);a*=.5;}
  const j=(y*N+x)*4;data[j]=Math.min(255,n*255);data[j+1]=Math.min(255,noise(x*.37,y*.37)*255);data[j+2]=Math.min(255,hash(x,y)*255);data[j+3]=255;
 }
 const t=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}
export function applyScenicSurface(m,texture,rockMap=null){
 const rock=/rock|stone|basalt/i.test(m.name||'')||m.userData.scenicRock;
 m.onBeforeCompile=s=>{
  s.uniforms.uScenicGrain={value:texture};
  if(rock&&rockMap)s.uniforms.uScenicRock={value:rockMap};
  s.vertexShader='varying vec3 vScenicWorld;\n'+s.vertexShader.replace('#include <project_vertex>',
   'vec4 scenicP=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n scenicP=instanceMatrix*scenicP;\n#endif\n vScenicWorld=(modelMatrix*scenicP).xyz;\n#include <project_vertex>');
  s.fragmentShader='uniform sampler2D uScenicGrain; varying vec3 vScenicWorld;\n'+(rock&&rockMap?'uniform sampler2D uScenicRock;\n':'')+s.fragmentShader
   .replace('#include <map_fragment>',
    '#include <map_fragment>\n vec2 stp=vScenicWorld.xz+vScenicWorld.y*vec2(.73,.41);\n'+
    'vec3 stx=texture2D(uScenicGrain,stp*.018).rgb;\n'+
    'float grit=texture2D(uScenicGrain,stp*.19).r;\n'+
    'float fineGrain=texture2D(uScenicGrain,stp*.83).g;\n'+
    (rock?'float strata=sin(vScenicWorld.y*2.7+stx.r*11.+vScenicWorld.x*.013);\n':'float strata=0.;\n')+
    (rock&&rockMap?
     'vec3 snw=pow(abs(normalize(cross(dFdx(vScenicWorld),dFdy(vScenicWorld)))),vec3(3.));snw/=max(.001,snw.x+snw.y+snw.z);\n'+
     'vec3 photo=texture2D(uScenicRock,vScenicWorld.zy*.043).rgb*snw.x+texture2D(uScenicRock,vScenicWorld.xz*.043).rgb*snw.y+texture2D(uScenicRock,vScenicWorld.xy*.043).rgb*snw.z;\n'+
     'float photoL=dot(photo,vec3(.30,.58,.12));diffuseColor.rgb*=mix(.72,1.26,smoothstep(.08,.40,photoL));\n':
     'float photoL=0.;\n')+
    'diffuseColor.rgb*=mix(.72,1.23,stx.r)*mix(.87,1.12,grit)*mix(.94,1.06,fineGrain)*(1.+.045*strata-.045*smoothstep(.88,1.,strata));')
   .replace('#include <normal_fragment_maps>',
    '#include <normal_fragment_maps>\n float scenicBump=(grit*.65+fineGrain*.35); normal=normalize(normal+vec3(dFdx(scenicBump),dFdy(scenicBump),0.)*'+(rock?'1.15':'.45')+');');
 };
 m.customProgramCacheKey=()=> 'vride-scenic-surface-3-'+(rock?'rock':'surface')+(rockMap?'-photo':'');m.needsUpdate=true;
}
export function scenicSurfaceMaterial(THREE,texture,options={}){
 const m=new THREE.MeshStandardMaterial({roughness:.91,vertexColors:!!options.vertexColors,...options});
 applyScenicSurface(m,texture);return m;
}
function build(THREE,site,ground,near,texture,rockMap){
 const {cfg,tx,tz,ix,iz}=site,N=152,M=144,positions=[],colors=[],indices=[];
 const col=new THREE.Color(),low=new THREE.Color(),high=new THREE.Color();
 const palettes={
  alpine:[0x566047,0x646960,0xb6b8ad,0xe2e8e7],
  volcano:[0x3e5040,0x514f47,0x77746b,0xdce5e7],
  mesa:[0x94613c,0xa96a3d,0xc28b58,0xd2a574],
  canyon:[0x76513b,0x9c5636,0xb9754e,0xd09868]
 };
 const pal=palettes[site.kind].map(c=>new THREE.Color(c));
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
  const u=2*i/N-1,v=2*j/M-1;
  const x=site.x+ix*u*cfg.across+tx*v*cfg.along,z=site.z+iz*u*cfg.across+tz*v*cfg.along;
  const h=ground(x,z),road=near(x,z,75),protect=road?smooth(10,65,road.d):1;
  const f=relief(site.kind,u,v,site.seed)*protect,base=Number.isFinite(h)?h:0;
  positions.push(x,base-1.4+cfg.height*f,z);
  const n=fbm(u*13+site.seed,v*13-site.seed),snow=site.kind==='alpine'||site.kind==='volcano';
  if(snow){
   col.copy(pal[0]).lerp(pal[1],smooth(.10,.39,f)).lerp(pal[2],smooth(.32,.68,f));
   col.lerp(pal[3],smooth(.62,.79,f+(n-.5)*.23));
  }else{
   const bands=.5+.5*Math.sin((base+cfg.height*f)*.20+n*4);
   col.copy(pal[0]).lerp(pal[1],smooth(.02,.27,f)).lerp(pal[2],.24+.42*bands).lerp(pal[3],smooth(.72,.93,bands)*.35);
  }
  col.multiplyScalar(.83+.31*n);colors.push(col.r,col.g,col.b);
 }
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;indices.push(a,c,b,b,c,d);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
 // The local basis may be mirrored. Orient all faces upward.
 if(g.attributes.normal.getY(Math.floor((M/2)*(N+1)+N/2))<0){const ixbuf=g.index.array;for(let i=0;i<ixbuf.length;i+=3){const t=ixbuf[i];ixbuf[i]=ixbuf[i+1];ixbuf[i+1]=t;}g.computeVertexNormals();}
 const material=new THREE.MeshStandardMaterial({roughness:.91,vertexColors:true});
 material.userData.scenicRock=true;applyScenicSurface(material,texture,rockMap);
 return new THREE.Mesh(g,material);
}
export function mountScenicLandforms({THREE,scene,ground,near,rockMap=null}){
 const all=sites(),active=new Map(),texture=grainTexture(THREE);
 function update(x,z){
  for(const s of all){
   const d=Math.hypot(x-s.x,z-s.z);
   if(d<2550&&!active.has(s.id)){
    const o=build(THREE,s,ground,near,texture,rockMap);o.receiveShadow=true;o.name='Scenic landform '+s.id;scene.add(o);active.set(s.id,o);
   }else if(d>3300&&active.has(s.id)){
    const o=active.get(s.id);scene.remove(o);o.geometry.dispose();o.material.dispose();active.delete(s.id);
   }
  }
 }
 return {update,texture,dispose(){for(const o of active.values()){scene.remove(o);o.geometry.dispose();o.material.dispose();}active.clear();texture.dispose();}};
}
