// Artist-built Siena study in metres, Y up. Layout is interpreted until matched
// to surveyed building footprints and the actual road. Never use as LiDAR.
export const SIENA_CAMPO_STUDY={status:'HOLD',heightSource:'Comune di Siena',
  towerShaftWidth:7,towerRoofHeight:87,towerLightningHeight:102,
  references:['https://www.comune.siena.it/luogo/torre-del-mangia',
    'https://www.visittuscany.com/en/attractions/piazza-del-campo-siena/']};

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s);};
export function campoFloor(theta,r){
  const x=Math.sin(theta)*84*r,z=-Math.cos(theta)*99*r;
  return [x,3.0*Math.max(0,-z/99)**2,z];
}
export function campoRim(theta){return campoFloor(clamp(theta,-1.08,1.08),1);}

// Instancing keeps the many repeated windows, cornices and roof tiles cheap.
// The caller owns the returned group and must call dispose when unloaded.
export function createSienaCampoStudy(T){
  const group=new T.Group();group.name='Siena · Piazza del Campo study';
  const resources=new Set(),bins=new Map(),V=(x,y,z)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const geometry=g=>(resources.add(g),g),mat=m=>(resources.add(m),m);
  const box=geometry(new T.BoxGeometry()),cylinder=geometry(new T.CylinderGeometry(1,1,1,12));
  const sphere=geometry(new T.SphereGeometry(1,10,7));
  const archShape=new T.Shape();archShape.moveTo(-.5,0);archShape.lineTo(.5,0);
  archShape.lineTo(.5,.70);archShape.quadraticCurveTo(.47,.87,0,1);
  archShape.quadraticCurveTo(-.47,.87,-.5,.70);archShape.closePath();
  const arch=geometry(new T.ExtrudeGeometry(archShape,{depth:.04,bevelEnabled:false,curveSegments:5}));
  const flat=mat(new T.MeshStandardMaterial({roughness:.89,side:T.DoubleSide}));
  const dark=mat(new T.MeshStandardMaterial({roughness:.65,side:T.DoubleSide}));
  const grain=new Uint8Array(128*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const row=Math.floor(y/8),xx=(x+(row%2)*8)%16,yy=y%8;
    const mortar=xx===0||yy===0,noise=hash(x+y*128);
    const v=mortar?177+noise*13:205+hash(Math.floor((x+(row%2)*8)/16)+row*17)*27+noise*15;
    grain.set([v,v,v,255],(y*128+x)*4);
  }
  const brickMap=geometry(new T.DataTexture(grain,128,128));
  brickMap.wrapS=brickMap.wrapT=T.RepeatWrapping;brickMap.magFilter=T.LinearFilter;
  brickMap.minFilter=T.LinearMipMapLinearFilter;brickMap.generateMipmaps=true;brickMap.needsUpdate=true;
  const brick=mat(new T.MeshStandardMaterial({map:brickMap,roughness:.94}));
  // UVs scale in metres on each instance, preserving brick size on tall walls.
  brick.customProgramCacheKey=()=> 'siena-brick-metric-v1';
  brick.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec3 an=abs(normal);
        vec2 faceSize=an.y>.5?dims.xz:(an.x>.5?dims.zy:dims.xy);
        #ifdef USE_MAP
          vMapUv=uv*faceSize/vec2(3.2,2.4);
        #endif
      #endif`);
  };
  const roof=geometry((()=>{
    const p=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.32,1,0],[.32,1,0]];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));
    g.setIndex([0,1,5,0,5,4,1,2,5,2,3,4,2,4,5,3,0,4]);g.computeVertexNormals();return g;
  })());
  const ident=new T.Matrix4();
  function matrix(x,y,z,sx,sy,sz,yaw=0){return new T.Matrix4().compose(V(x,y,z),Q().setFromAxisAngle(V(0,1,0),yaw),V(sx,sy,sz));}
  function put(g,m,color,x,y,z,sx,sy,sz,yaw=0,parent=ident){
    const key=g.uuid+'|'+m.uuid;if(!bins.has(key))bins.set(key,{g,m,transforms:[],colors:[]});
    const b=bins.get(key);b.transforms.push(parent.clone().multiply(matrix(x,y,z,sx,sy,sz,yaw)));b.colors.push(new T.Color(color));
  }
  const stone=0xd4c5a5,shade=0x93816a,red=0xa65c43,roofRed=0x9c5037,glass=0x302a25;
  function block(x,y,z,w,h,d,color,parent=ident,material=flat){put(box,material,color,x,y+h/2,z,w,h,d,0,parent);}
  function windowAt(x,y,z,w,h,parent,pointed=true){
    put(arch,flat,stone,x,y,z,w+.20,h+.13,1,0,parent);
    put(arch,dark,glass,x,y+.05,z+.045,w,h,1,0,parent);
    if(pointed)block(x,y+.06,z+.095,.055,h*.76,.05,stone,parent);
    block(x,y-.07,z+.07,w+.28,.11,.21,stone,parent);
  }
  // Palazzo Pubblico, its crenellations and Gothic windows face the Campo.
  const palace=matrix(0,0,11,1,1,1,Math.PI);
  block(0,0,0,67,23,22,red,palace,brick);
  block(0,0,0,68,1.0,22.5,shade,palace);
  for(const y of [6.8,14.4,22.1])block(0,y,0,67.8,.22,22.4,stone,palace);
  for(let i=0;i<18;i++){
    const x=-30.6+i*3.6;
    for(const y of [8.2,15.7])windowAt(x,y,11.02,1.72,3.4,palace);
    if(i%2===0)windowAt(x,1.05,11.02,2.05,4.2,palace,false);
  }
  put(roof,flat,roofRed,0,23,0,67.5,3.1,22.4,0,palace);
  for(let x=-32;x<=32;x+=1.8)block(x,23,10.8,.85,1.05,.65,red,palace,brick);
  // Tower is a separate square brick shaft, open travertine belfry and crown.
  const tower=matrix(-25,0,8,1,1,1);
  block(0,0,0,7,68,7,red,tower,brick);
  block(0,0,0,8.1,4,8.1,shade,tower);
  for(const y of [30,43,56])for(let side=0;side<4;side++){
    const face=tower.clone().multiply(matrix(0,0,0,1,1,1,side*Math.PI/2));
    windowAt(0,y,3.51,.64,1.45,face,false);
  }
  block(0,66.8,0,8.5,1.0,8.5,stone,tower);
  block(0,68,0,9.3,.75,9.3,stone,tower);
  for(const x of [-3.6,3.6])for(const z of [-3.6,3.6])block(x,68.7,z,1.2,9.1,1.2,stone,tower);
  for(let side=0;side<4;side++){
    const face=tower.clone().multiply(matrix(0,0,0,1,1,1,side*Math.PI/2));
    block(0,68.8,3.6,.68,7.1,1.0,stone,face);
    block(0,75.2,3.6,7.3,2.8,1.2,stone,face);
  }
  block(0,77.7,0,9.5,1.1,9.5,stone,tower);
  for(const x of [-4,0,4])for(const z of [-4,4])block(x,78.8,z,1.2,1.8,1.2,stone,tower);
  for(const z of [0])for(const x of [-4,4])block(x,78.8,z,1.2,1.8,1.2,stone,tower);
  put(roof,flat,roofRed,0,80,0,8.2,7,8.2,0,tower);
  put(cylinder,dark,0x51483c,0,94.5,0,.085,15,.085,0,tower);
  put(sphere,flat,stone,0,101.9,0,.18,.18,.18,0,tower);

  // The nine radial brick fields and pale stone divisions follow the bowl.
  function surface(points,indices,color){
    const g=geometry(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    g.setIndex(indices);g.computeVertexNormals();
    const m=mat(new T.MeshStandardMaterial({color,roughness:.95,side:T.DoubleSide}));
    group.add(new T.Mesh(g,m));
  }
  function wedge(a,b,r0,r1,color){
    const p=[],ix=[],steps=12,across=4;
    for(let i=0;i<=steps;i++)for(let j=0;j<=across;j++)p.push(campoFloor(a+(b-a)*j/across,r0+(r1-r0)*i/steps));
    for(let i=0;i<steps;i++)for(let j=0;j<across;j++){
      const k=i*(across+1)+j;ix.push(k,k+1,k+across+1,k+1,k+across+2,k+across+1);
    }surface(p,ix,color);
  }
  const start=-1.08,span=2.16;
  for(let i=0;i<9;i++)wedge(start+i*span/9,start+(i+1)*span/9,0,1,i%3===0?0xa66046:0xad674a);
  for(let i=1;i<9;i++){
    const a=start+i*span/9;wedge(a-.008,a+.008,.08,1,stone);
  }
  wedge(start,1.08,1,1.10,shade);
  // Surrounding palazzi. Their positions remain illustrative until footprint review.
  for(let i=0;i<16;i++){
    const theta=start+(i+.5)*span/16,p=campoFloor(theta,1.18),yaw=Math.atan2(-p[0],-p[2]);
    const base=matrix(p[0],p[1]-.6,p[2],1,1,1,yaw),w=10.4+hash(i+8)*2.7,d=8.5+hash(i+13)*2;
    const h=12+hash(i+33)*7,colors=[0xb97954,0xc99668,0xa96a49,0xc0875f,0xb87e59];
    block(0,0,0,w,h,d,colors[i%colors.length],base,brick);
    block(0,h-.3,0,w+.55,.35,d+.55,stone,base);
    put(roof,flat,roofRed,0,h,0,w+.7,2.7,d+.7,0,base);
    block(w*.29,h+1.5,0,.65,1.5,.72,red,base,brick);
    for(let x=-w/2+1.5;x<w/2-.6;x+=2.45){
      windowAt(x,.2,d/2+.01,1.35,2.8,base,false);
      for(let y=4.2;y<h-2;y+=3.5){
        windowAt(x,y,d/2+.01,1.05,1.9,base,false);
        for(const s of [-1,1])block(x+s*.70,y,d/2+.05,.29,1.9,.09,0x59644b,base);
      }
    }
  }
  // Fonte Gaia, opposite the Palazzo, with a stone basin and relief panels.
  const fountain=matrix(0,2.65,-89,1,1,1);
  block(0,0,0,15,.32,4.5,stone,fountain);block(0,.32,0,13,.22,3.7,shade,fountain);
  block(0,.54,-1.55,14,1.85,.5,stone,fountain);
  for(const x of [-6.6,6.6])block(x,.35,0,.55,2.2,3.6,stone,fountain);
  for(let x=-5.4;x<=5.4;x+=1.8){
    block(x,.85,-1.25,1.35,1.18,.16,shade,fountain);
    put(sphere,flat,stone,x,1.47,-1.12,.29,.45,.12,0,fountain);
  }
  block(0,2.33,-1.55,14.5,.17,.7,stone,fountain);
  for(const {g,m,transforms,colors} of bins.values()){
    const mesh=new T.InstancedMesh(g,m,transforms.length);
    transforms.forEach((v,i)=>{mesh.setMatrixAt(i,v);mesh.setColorAt(i,colors[i]);});
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  group.traverse(o=>{if(o.isMesh)o.receiveShadow=true;});
  return {group,dispose(){group.removeFromParent();for(const o of group.children)if(o.isInstancedMesh)o.dispose();
    for(const r of resources)r.dispose();group.clear();}};
}
