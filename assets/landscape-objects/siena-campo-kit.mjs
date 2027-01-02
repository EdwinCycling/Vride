import {createSienaDetails} from './siena-astra.mjs';
import {stradeFacadeDetail,planStradeMappedFacadeEdge} from './strade-facade-details.mjs';
import {createSharedMasonryFacade} from './masonry-material.mjs';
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
export function createSienaCampoStudy(T,lod='near'){
  if(!['near','far'].includes(lod))throw Error('Unknown Campo LOD');
  const far=lod==='far';
  const group=new T.Group();group.name='Siena · Piazza del Campo study';
  group.userData={id:'siena-campo-study',lod,collisions:[],status:'HOLD'};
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
    if(far){block(x,y,z,w,h,.08,glass,parent);return;}
    put(arch,flat,stone,x,y,z,w+.20,h+.13,1,0,parent);
    put(arch,dark,glass,x,y+.05,z+.045,w,h,1,0,parent);
    if(pointed)for(const u of [-1,1])block(x+u*w/6,y+.06,z+.095,.061,h*.76,.05,stone,parent);
    if(pointed&&w>1.5)put(sphere,flat,shade,x,y+h*.81,z+.10,.19,.19,.05,0,parent);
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
  block(0,22.95,6.6,22,6.35,8.85,red,palace,brick);
  block(0,29.3,6.6,22.4,.33,9.12,stone,palace);
  for(let i=-6;i<=6;i++)block(i*1.72,29.63,10.8,.85,1.15,.66,red,palace,brick);
  for(const x of [-9,-6,-3,3,6,9])windowAt(x,24.3,11.06,1.64,3.22,palace);
  if(!far){
    put(sphere,flat,shade,0,26,11.12,1.54,1.54,.12,0,palace);
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      put(sphere,flat,stone,Math.cos(a)*1.46,26+Math.sin(a)*1.46,11.28,.105,.105,.085,0,palace);
    }
    block(0,26,11.3,.07,1.18,.09,shade,palace);
    block(0,25.96,11.3,.93,.08,.08,shade,palace);
  }
  // Tower is a separate square brick shaft, open travertine belfry and crown.
  const tower=matrix(-25,0,8,1,1,1);
  block(0,0,0,7,68,7,red,tower,brick);
  block(0,0,0,8.1,4,8.1,shade,tower);
  for(const y of [30,43,56])for(let side=0;side<4;side++){
    const face=tower.clone().multiply(matrix(0,0,0,1,1,1,side*Math.PI/2));
    windowAt(0,y,3.51,.64,1.45,face,false);
  }
  if(!far)for(let k=0;k<4;k++){
    const face=tower.clone().multiply(matrix(0,0,0,1,1,1,k*Math.PI/2));
    for(let i=-4;i<=4;i++)block(i*.85,65.6,3.8,.47,1.3,.73,stone,face);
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
    g.setAttribute('uv',new T.Float32BufferAttribute(points.flatMap(([x,,z])=>[x/3.2,z/2.4]),2));
    const m=mat(new T.MeshStandardMaterial({color,map:!far&&color!==stone&&color!==shade?brickMap:null,roughness:.95,side:T.DoubleSide,polygonOffset:color===stone,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    group.add(new T.Mesh(g,m));
  }
  function wedge(a,b,r0,r1,color){
    const p=[],ix=[],steps=far?6:20,across=far?2:6;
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
    group.userData.collisions.push({id:'rim-'+i,x:p[0],z:p[2],yaw,width:w,depth:d,height:h});
    block(0,0,0,w,h,d,colors[i%colors.length],base,brick);
    block(0,h-.3,0,w+.55,.35,d+.55,stone,base);
    put(roof,flat,roofRed,0,h,0,w+.7,2.7,d+.7,0,base);
    block(w*.29,h+1.5,0,.65,1.5,.72,red,base,brick);
    for(let x=-w/2+1.5;x<w/2-.6;x+=2.45){
      windowAt(x,.2,d/2+.01,1.35,2.8,base,false);
      for(let y=4.2;y<h-2;y+=3.5){
        windowAt(x,y,d/2+.01,1.05,1.9,base,false);
        if(!far)for(const s of [-1,1])block(x+s*.70,y,d/2+.05,.29,1.9,.09,0x59644b,base);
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
  group.userData.collisions.push({id:'palazzo',x:0,z:11,width:68,depth:22.5,height:30.78},
    {id:'torre',x:-25,z:8,width:9.3,depth:9.3,height:102},
    {id:'fonte',x:0,z:-89,width:15,depth:4.5,height:2.55});
  if(!far){
    block(0,.57,.34,12.6,.035,2.38,0x598d88,fountain);
    for(let i=-6;i<=6;i++)block(i,.65,-1.23,.11,1.66,.25,stone,fountain);
  }
  for(const {g,m,transforms,colors} of bins.values()){
    const mesh=new T.InstancedMesh(g,m,transforms.length);
    transforms.forEach((v,i)=>{mesh.setMatrixAt(i,v);mesh.setColorAt(i,colors[i]);});
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  group.traverse(o=>{if(o.isMesh)o.receiveShadow=true;});
  return {group,dispose(){group.removeFromParent();for(const o of group.children)if(o.isInstancedMesh)o.dispose();
    for(const r of resources)r.dispose();group.clear();}};
}

// Source-aligned urban massing proof. Uses the same central Siena owner;
// no extra renderer or physical trainer road is created by this study.
export function sienaStudyHeight(source,x,z){
  const g=source.terrain,u=(x-g.x0)/g.step,v=(z-g.z0)/g.step;
  if(u<0||v<0||u>g.width-1||v>g.height-1)return null;
  const i=Math.min(g.width-2,Math.floor(u)),j=Math.min(g.height-2,Math.floor(v)),a=u-i,b=v-j;
  const tl=g.values[j][i],tr=g.values[j][i+1],bl=g.values[j+1][i],br=g.values[j+1][i+1];
  return a+b<=1?tl+(tr-tl)*a+(bl-tl)*b:br+(bl-br)*(1-a)+(tr-br)*(1-b);
}
export function createSienaMappedStudy(T,source,lod='near',{masonryMaps=null,astraDetails=false}={}){
  if(source?.schema!=='vride.siena.city.study.v1'||source.status!=='HOLD'||!['near','far'].includes(lod))throw Error('Verified Siena study source required');
  const astro=astraDetails?createSienaDetails():null,astraCandidates=[];const group=new T.Group(),resources=new Set(),y0=sienaStudyHeight(source,0,0),far=lod==='far';
  group.name='Mapped Siena urban massing HOLD';group.userData={status:'HOLD',source:source.source,conflicts:[]};
  const own=x=>(resources.add(x),x),mat=(color)=>own(new T.MeshStandardMaterial({color,roughness:.92,side:T.DoubleSide}));
  const terrainMat=mat(0xaaa19a),brick=mat(0xa5654a),stone=mat(0xc0ad92),roofMat=mat(0x794737),glass=mat(0x3c3530),warning=mat(0xb78d64);
  const cityMats=[0xaa7252,0xbb906a,0x9c5e45,0xc0a17c,0xa77b5e].map(mat);
  const y=(x,z)=>{const h=sienaStudyHeight(source,x,z);return h===null?null:h-y0;};
  function mesh(p,ix,m,name){
    const g=own(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));g.setIndex(ix);g.computeVertexNormals();
    const o=new T.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;group.add(o);return o;
  }
  const g=source.terrain,ground=[],gi=[];
  for(let j=0;j<g.height;j++)for(let i=0;i<g.width;i++)ground.push([g.x0+i*g.step,g.values[j][i]-y0,g.z0+j*g.step]);
  for(let j=0;j<g.height-1;j++)for(let i=0;i<g.width-1;i++){const k=j*g.width+i;gi.push(k,k+g.width,k+1,k+1,k+g.width,k+g.width+1);}
  const groundMesh=mesh(ground,gi,terrainMat,'10m measured bare-earth terrain');groundMesh.castShadow=false;groundMesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(ground.flatMap(([x,,z])=>[x/2.4,z/1.6]),2));
  const clean=r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x,z));
  // Clip actual map polygon triangles to source grid triangles so the
  // paving shares exactly the same piecewise-linear native 10m ground.
  const square=clean(source.square.ring),holes=(source.square.holes??[]).map(clean),vertices=[...square,...holes.flat()],tri=T.ShapeUtils.triangulateShape(square,holes);
  const sp=[],si=[];
  function clip(poly,a,b){
    const cross=p=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x),out=[];
    for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],u=cross(p),v=cross(q);
      if(u>=-1e-8)out.push(p);
      if((u>=0)!==(v>=0))out.push(p.clone().lerp(q,u/(u-v)));
    }return out;
  }
  function emit(poly,cell){for(let i=0;i<3&&poly.length;i++)poly=clip(poly,cell[i],cell[(i+1)%3]);
    if(poly.length<3)return;const k=sp.length;for(const p of poly)sp.push([p.x,(y(p.x,p.y)??0)+.04,p.y]);for(let i=1;i<poly.length-1;i++)si.push(k,k+i,k+i+1);}
  for(const [a,b,c] of tri){const polygon=[vertices[a],vertices[b],vertices[c]],xs=polygon.map(p=>p.x),zs=polygon.map(p=>p.y);
    const i0=Math.max(0,Math.floor((Math.min(...xs)-g.x0)/g.step)),i1=Math.min(g.width-2,Math.floor((Math.max(...xs)-g.x0)/g.step));
    const j0=Math.max(0,Math.floor((Math.min(...zs)-g.z0)/g.step)),j1=Math.min(g.height-2,Math.floor((Math.max(...zs)-g.z0)/g.step));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=g.x0+i*g.step,z=g.z0+j*g.step,A=new T.Vector2(x,z),B=new T.Vector2(x+g.step,z),C=new T.Vector2(x,z+g.step),D=new T.Vector2(x+g.step,z+g.step);emit(polygon,[A,B,C]);emit(polygon,[B,D,C]);}}
  mesh(sp,si,brick,'Piazza del Campo mapped shell').castShadow=false;
  // The nine historic paving fields are a visual interpretation: their
  // radial fan is anchored near Palazzo Pubblico, clipped to mapped square.
  const centre=r=>r.reduce((s,p)=>s.add(p),new T.Vector2()).multiplyScalar(1/r.length);
  const inside=(p,r)=>{let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;};
  const pc=centre(clean(source.landmarks.find(l=>l.kind==='palazzo').ring)),sc=centre(square);
  const nearest=square.reduce((best,p)=>p.distanceTo(pc)<best.distanceTo(pc)?p:best,square[0]);
  const focus=nearest.clone().lerp(sc,.055),dir=sc.clone().sub(focus),angle=Math.atan2(dir.y,dir.x),strips=[],stripIx=[];
  function addStrip(a,b){const mid=a.clone().lerp(b,.5);if(!inside(mid,square)||holes.some(h=>inside(mid,h)))return;
    const d=b.clone().sub(a).normalize(),n=new T.Vector2(-d.y,d.x).multiplyScalar(.07),i=strips.length;
    for(const p of[a.clone().add(n),a.clone().sub(n),b.clone().add(n),b.clone().sub(n)])strips.push([p.x,(y(p.x,p.y)??0)+.065,p.y]);stripIx.push(i,i+1,i+2,i+1,i+3,i+2);}
  for(let i=1;i<9;i++){const a=angle-.98+i*1.96/9,ray=new T.Vector2(Math.cos(a),Math.sin(a));let last=focus.clone();
    for(let d=far&&astro?2:1;d<180;d+=far&&astro?2:1){const next=focus.clone().addScaledVector(ray,d);if(!inside(next,square))break;addStrip(last,next);last=next;}}
  if(strips.length)mesh(strips,stripIx,stone,'Nine Campo fields interpreted division lines').castShadow=false;
  // Real mapped building rings; inferred height and facade decoration remain
  // separate metadata. Never convert unresolved road overlap to a solid wall.
  const boxGeo=own(new T.BoxGeometry()),detailBins=new Map(),contextBins=new Map(),dummy=new T.Object3D();
  const cream=mat(0xc5b79e),darkRecess=mat(0x282925),shutterMats=[0x5c6551,0x64645d,0x554f43].map(mat);
  const sharedLouvre=mat(0x596052),sharedDoor=mat(0x5e4430);const detailReceipts=[],groundedFacadeReceipts=[],windowFitReceipts=[];
  const reliefMat=mat(0xb7aa96),marble=mat(0xe4ddca),paleStone=mat(0xc9beaa),shopWood=mat(0x604330),iron=mat(0x3f3c35),waterMat=own(new T.MeshStandardMaterial({color:0x527c76,roughness:.19,metalness:.12,side:T.DoubleSide}));
  const roofRed=[0x884a37,0x95513b,0x754533].map(mat),features={windows:0,gothic:0,shutters:0,doors:0,roofPlanes:0,chapelArches:0,loggiaArches:0,sansedoniWindows:0,stoneSills:0,shopfronts:0,contextBuildings:0,trifora:0,crownCorbels:0,bellSupports:0,loggiaPilasters:0,fountainReliefs:0,streetDetails:0,mappedFacadeDetails:0,mappedFacadeRejects:0};
  const ashlar=own(new T.CylinderGeometry(.065,.065,1,6)),archShape=new T.Shape();
  archShape.moveTo(-.5,0);archShape.lineTo(.5,0);archShape.lineTo(.5,.62);archShape.quadraticCurveTo(.39,.84,0,1);archShape.quadraticCurveTo(-.39,.84,-.5,.62);archShape.closePath();
  const archGeo=own(new T.ShapeGeometry(archShape,far?2:4)); // flush facade recess: no invented solid opening
  // Low-poly solid moulding: front/back plus reveal sides, NOT a cut through the mapped wall.
  const frameGeo=own((()=>{const outline=[[-.5,0],[.5,0],[.5,.62],[.32,.82],[0,1],[-.32,.82],[-.5,.62]],inner=outline.map(([x,y])=>[x*.79,.04+y*.90]);const p=[],ix=[];for(const z of [0,.10])for(const ring of [outline,inner])for(const [x,y] of ring)p.push(x,y,z);const n=outline.length;for(let i=0;i<n;i++){const j=(i+1)%n;for(const [a,b,c,d] of [[2*n+i,3*n+i,2*n+j,3*n+j],[i,2*n+i,j,2*n+j],[n+i,n+j,3*n+i,3*n+j]])ix.push(a,b,c,b,d,c);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g;})());
  const corbelGeo=own((()=>{const p=[[-.5,0,0],[.5,0,0],[-.5,1,0],[.5,1,0],[-.5,1,1],[.5,1,1]];const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));g.setIndex([0,2,1,1,2,3,2,4,3,3,4,5,0,1,4,1,5,4,0,4,2,1,3,5]);g.computeVertexNormals();return g;})());
  function part(geo,x,h,z,w,t,d,m,yaw=0){const key=geo.uuid+'|'+m.uuid;let bin=detailBins.get(key);if(!bin){bin={geo,m,matrices:[]};detailBins.set(key,bin);}
    dummy.position.set(x,h,z);dummy.scale.set(w,t,d);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();bin.matrices.push(dummy.matrix.clone());}
  const box=(x,h,z,w,t,d,m,yaw=0)=>part(boxGeo,x,h,z,w,t,d,m,yaw);
  const pts=source.route.map(p=>new T.Vector2(...p.xz));
  function nearestSegment(p,points,closed=false){let best=Infinity;for(let i=1;i<points.length+(closed?1:0);i++){const a=points[i-1],b=points[i%points.length],d=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(d)/(d.lengthSq()||1),0,1);best=Math.min(best,p.distanceTo(a.clone().addScaledVector(d,t)));}return best;}
  function nearestAxisPoint(p){let best=null;for(let i=1;i<pts.length;i++){const a=pts[i-1],d=pts[i].clone().sub(a),x=a.clone().addScaledVector(d,clamp(p.clone().sub(a).dot(d)/(d.lengthSq()||1),0,1)),v=x.distanceTo(p);if(!best||v<best.d)best={x,d:v};}return best;}
  const signed=r=>r.reduce((n,p,i)=>n+p[0]*r[(i+1)%r.length][1]-r[(i+1)%r.length][0]*p[1],0);
  // Original metric PBR material study, no photographs or external textures.
  // Albedo, tangent-space normal and roughness share one generated height field.
  function materialTexture(kind){
    const n=256,albedo=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),rough=new Uint8Array(n*n*4),heights=new Float32Array(n*n);
    const fract=x=>x-Math.floor(x),clamp01=x=>Math.max(0,Math.min(1,x)),smooth=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);};
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const u=x/n,v=z/n,row=Math.floor(v*(kind==='stone'?12:kind==='tile'?20:24)),brickX=fract(u*(kind==='stone'?7:kind==='tile'?14:14)+(kind==='tile'?row%2*.25:row%2*.5)),brickZ=fract(v*(kind==='stone'?12:kind==='tile'?20:24));
      const edge=Math.min(brickX,1-brickX,brickZ,1-brickZ),joint=kind==='plaster'?1:smooth(.015,.095,edge),seed=Math.floor(u*14+row%2*.5)+row*53;
      const grain=hash(x+z*n),large=.5+.24*Math.sin(u*19.7+Math.sin(v*13)*2)+.18*Math.sin(v*31+u*7.2);
      let h=joint*(kind==='tile'?.52+.34*Math.sin(Math.PI*brickX):.75+.065*large)+.035*grain;
      if(kind==='plaster')h=.55+.05*grain+.07*large;
      heights[z*n+x]=h;
      const shade=kind==='plaster'?216+large*20+grain*7:(joint<.65?166+grain*17:204+hash(seed)*28+large*10+grain*10);
      const q=(z*n+x)*4;albedo.set([shade,shade,shade,255],q);rough.set([210+grain*32,210+grain*32,210+grain*32,255],q);
    }
    const at=(x,z)=>heights[((z+n)%n)*n+(x+n)%n];
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){const dx=at(x+1,z)-at(x-1,z),dz=at(x,z+1)-at(x,z-1),k=kind==='plaster'?.45:1.55,l=Math.hypot(dx*k,dz*k,1);normal.set([128-dx*k/l*127,128-dz*k/l*127,128+127/l,255],(z*n+x)*4);}
    const texture=(bytes,color=false)=>{const t=own(new T.DataTexture(bytes,n,n));t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;if(color)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;};
    return {map:texture(albedo,true),normalMap:texture(normal),roughnessMap:texture(rough)};
  }
  const brickPbr=materialTexture('brick'),plasterPbr=materialTexture('plaster'),stonePbr=materialTexture('stone'),tilePbr=materialTexture('tile');
  function assign(m,p,strength){Object.assign(m,p);m.normalScale.set(strength,strength);}
  assign(brick,brickPbr,.31);assign(terrainMat,stonePbr,.24);assign(stone,stonePbr,.19);assign(marble,plasterPbr,.11);assign(paleStone,stonePbr,.15);
  for(const [i,m] of cityMats.entries())assign(m,i===2?brickPbr:plasterPbr,i===2?.29:.13);
  for(const m of roofRed)assign(m,tilePbr,.27);
  // Same metric PBR channels, restrained representative warm-grey stone courses.
  const baseCourseMats=astro?[0x9a8b79,0xb1a18c,0x8e8477].map(c=>{const m=mat(c);assign(m,stonePbr,.18);return m;}):[];
  // Metric-instanced cuboids share UV scaling for each PBR channel.
  function metricMaterial(m){m.customProgramCacheKey=()=> 'siena-mapped-pbr-metric-v2';m.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   #ifdef USE_INSTANCING
   vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vec3 an=abs(normal);vec2 faceSize=an.y>.5?dims.xz:(an.x>.5?dims.zy:dims.xy);vec2 metricUv=uv*faceSize/vec2(3.2,2.4);
   #ifdef USE_MAP
   vMapUv=metricUv;
   #endif
   #ifdef USE_NORMALMAP
   vNormalMapUv=metricUv;
   #endif
   #ifdef USE_ROUGHNESSMAP
   vRoughnessMapUv=metricUv;
   #endif
   #endif`);};}
  for(const m of [brick,stone,marble,paleStone])metricMaterial(m);
  group.userData.materialProof={families:['brick','plaster','stone','terracotta'],original:true,textureResolution:256,sharedMasonry:masonryMaps?'Poly Haven old_stone_wall_03 CC0-1.0; representative lower Palazzo stone':null};
  const terrainSurface=group.children.find(o=>o.name==='Piazza del Campo mapped shell');
  if(terrainSurface){const p=terrainSurface.geometry.attributes.position.array,uv=[];const axis=sc.clone().sub(focus).normalize();
    for(let i=0;i<p.length;i+=3){const q=new T.Vector2(p[i]-focus.x,p[i+2]-focus.y);const radius=q.length(),theta=Math.atan2(q.x*-axis.y+q.y*axis.x,q.dot(axis));uv.push(radius/2.4,theta*radius/3.2);}
    terrainSurface.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}
  function building(s,m,height,kind='ordinary'){
    const r=s.ring.slice(0,-1),bottom=r.map(([x,z])=>y(x,z));
    if(bottom.some(v=>v===null))return;
    if(s.intersectsHistoricalAxis||s.roadClearanceM<1.1){group.userData.conflicts.push({id:s.id,clearance:s.roadClearanceM,reason:'historical axis/footprint overlap; verify passage and road width'});m=warning;}
    const base=Math.min(...bottom),top=Math.max(...bottom)+height,floor=base,points=[],indices=[],uv=[];
    const chigi=s.id===742479614,seed=s.id??0,sign=signed(r)>0?1:-1;
    const sansedoni=s.id===742479615,loggia=s.id===279710618;
    const style=kind==='palace'||sansedoni?'gothic':chigi?'baroque':loggia?'loggia':seed%4===0?'gothic':seed%4===1?'shuttered':seed%4===2?'stone':'plaster';
    function wallRing(ring,interior=false){
      const winding=signed(ring)>0?1:-1;
      for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],k=points.length,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.05)continue;
        const mid=new T.Vector2((a[0]+b[0])/2,(a[1]+b[1])/2),nx=winding*dz/len,nz=-winding*dx/len;
        const axisDistance=nearestSegment(mid,pts),squareDistance=nearestSegment(mid,square,true),facesCampo=nx*(sc.x-mid.x)+nz*(sc.y-mid.y)>0;
        const detailed=kind!=='context'&&!far&&!interior&&(kind==='palace'?((facesCampo&&squareDistance<25)||axisDistance<38):axisDistance<38||squareDistance<32);
        const road=nearestAxisPoint(mid),facesRoad=road&&nx*(road.x.x-mid.x)+nz*(road.x.y-mid.y)>0;
        const compactWall=!!astro&&kind==='ordinary'&&((!facesCampo&&!facesRoad)||(axisDistance>28&&squareDistance>22));
        // Split the EXISTING mapped wall face into a ground-following base course
        // and upper material without moving its plane or extending past its ring.
        // Every source raster triangle crossing is included, so the join is exact.
        const sourceBase=!!astro&&!far&&kind==='ordinary'&&!interior&&!chigi&&!s.intersectsHistoricalAxis&&!s.holes?.length&&s.roadClearanceM>2&&len>=2.1&&(facesRoad||facesCampo)&&(axisDistance<28||squareDistance<22);
        const wallQuad=(dest,ids,tex,p,q,loA,loB,hiA,hiB,u0,u1)=>{const j=dest.length;dest.push([p[0],loA,p[1]],[q[0],loB,q[1]],[p[0],hiA,p[1]],[q[0],hiB,q[1]]);ids.push(j,j+1,j+2,j+1,j+3,j+2);tex.push(u0,loA/2.4,u1,loB/2.4,u0,hiA/2.4,u1,hiB/2.4);};
        let grounded=false;
        if(sourceBase){const stops=[0,1],ax=(a[0]-g.x0)/g.step,az=(a[1]-g.z0)/g.step,bx=(b[0]-g.x0)/g.step,bz=(b[1]-g.z0)/g.step;
          for(const [u,v] of [[ax,bx],[az,bz],[ax+az,bx+bz]])if(Math.abs(v-u)>1e-10)for(let grid=Math.ceil(Math.min(u,v));grid<Math.max(u,v);grid++){const t=(grid-u)/(v-u);if(t>1e-8&&t<1-1e-8)stops.push(t);}
          const knots=[...new Set(stops.map(t=>Math.round(t*1e10)/1e10))].sort((a,b)=>a-b).map(t=>{const p=[a[0]+dx*t,a[1]+dz*t];return {t,p,ground:y(...p)};});
          if(knots.every(q=>Number.isFinite(q.ground)&&q.ground+.48<top)){const bp=[],bi=[],bu=[];
            for(let j=1;j<knots.length;j++){const A=knots[j-1],B=knots[j],hA=A.ground+.48,hB=B.ground+.48;
              // The lower strip starts on terrain (the buried original wall is retained beneath it).
              wallQuad(bp,bi,bu,A.p,B.p,Math.min(floor,A.ground-.04),Math.min(floor,B.ground-.04),hA,hB,A.t*len/3.2,B.t*len/3.2);
              wallQuad(points,indices,uv,A.p,B.p,hA,hB,top,top,A.t*len/3.2,B.t*len/3.2);}
            store(bp,bi,bu,baseCourseMats[seed%3],'mapped terrain-contact base course');grounded=true;groundedFacadeReceipts.push({sourceBuilding:s.id,sourceEdge:i,knots:knots.map(q=>[...q.p,q.ground]),heightM:.48,offsetM:0,representative:true});}
        }
        if(!grounded){points.push([a[0],floor,a[1]],[b[0],floor,b[1]],[a[0],top,a[1]],[b[0],top,b[1]]);indices.push(k,k+1,k+2,k+1,k+3,k+2);uv.push(0,0,len/3.2,0,0,(top-floor)/2.4,len/3.2,(top-floor)/2.4);}
        if(!detailed||len<2.1||kind==='tower')continue;
        const yaw=Math.atan2(-dz,dx),edgeRisk=Math.min(axisDistance,nearestSegment(new T.Vector2(...a),pts),nearestSegment(new T.Vector2(...b),pts))<2;
        const along=d=>[a[0]+dx*d/len,a[1]+dz*d/len],offset=(p,t)=>[p[0]+nx*t,p[1]+nz*t];
        const safe= edgeRisk?.018:.07,spacing=style==='gothic'?3.15:style==='baroque'?2.9:2.55+(seed%5)*.24;
        const groundY=Math.max(bottom[i%bottom.length],bottom[(i+1)%bottom.length]);
        const edgePlan=kind==='ordinary'&&!interior?planStradeMappedFacadeEdge(source,s.id,i,y):null;
        function mappedDetail(kind,detailId,spec){if(!edgePlan?.ok||!spec)return false;const parts=stradeFacadeDetail(kind,spec);if(!edgePlan.fits(parts)){features.mappedFacadeRejects++;detailReceipts.push({id:detailId,accepted:false,reason:'whole visual skin/clearance'});return false;}for(const p of parts){const [x,z]=edgePlan.world(p.x,p.z);box(x,p.y,z,p.w,p.h,p.d,p.role==='shutter'?shutterMats[seed%3]:p.role==='louvre'||p.role==='frame'?sharedLouvre:['iron','gutter','downspout'].includes(p.role)?iron:sharedDoor,edgePlan.yaw);}features.mappedFacadeDetails++;detailReceipts.push({id:detailId,accepted:true,kind,sourceBuilding:s.id,sourceEdge:i});return true;}
        const levels=kind==='palace'?2:sansedoni?3:Math.min(5,Math.max(1,Math.floor((top-groundY-1.6)/3.6))),count=Math.max(1,Math.floor((len-.6)/(kind==='palace'?4.8:spacing))),step=len/(count+1);
        for(let col=1;col<=count;col++){const d=col*step,p=along(d),q=offset(p,safe);
          for(let row=1;row<=levels;row++){const h=groundY+(kind==='palace'?5.4+row*5.2:sansedoni?3.7+row*4.9:row*3.6);if(h+1.5>top||edgeRisk&&h<groundY+3)continue;
            const nominalW=style==='gothic'?(kind==='palace'?2.45:sansedoni?1.95:1.5):.85+(seed%3)*.10,t=style==='gothic'?(kind==='palace'?3.15:2.25):1.55+(row%2)*.12;
            const fit=!!astro&&kind==='ordinary'&&!sansedoni&&!chigi&&!s.intersectsHistoricalAxis;
            const w=fit?Math.min(nominalW,step-(style==='shuttered'?.85:.30)):nominalW;
            if(w<.38||fit&&(h+(style==='gothic'?t-.53:t/2+.1)>top-.08))continue;
            if(fit&&!compactWall)windowFitReceipts.push({sourceBuilding:s.id,sourceEdge:i,col,row,widthM:w,stepM:step,style,centerOffsetM:d,edgeLengthM:len});
            features.windows++;
            if(astro&&style==='gothic'&&(kind==='palace'||sansedoni)&&facesCampo&&!edgeRisk&&astraCandidates.filter(a=>a.kind==='trifora'&&a.owner===(kind==='palace'?'palace':'sansedoni')).length<1&&row===1&&d>1.5&&len-d>1.5){
              const sw=(w+.13)/2.38,sh=(t+.08)/3.63885,sz=.33,baseH=h-.70,frontYaw=Math.atan2(nx,nz),origin=offset(p,.003),rect=Array.from({length:Math.ceil((w+.13)/.10)+1},(_,j)=>j/Math.ceil((w+.13)/.10)-.5).flatMap(a=>[0,.099].map(dd=>offset(along(d+a*(w+.13)),.003+dd)));
              const others=[...source.buildings,...source.landmarks].filter(b=>b.id!==s.id),safeFit=rect.every(([x,z])=>nearestSegment(new T.Vector2(x,z),pts)>=6.12&&Number.isFinite(y(x,z))&&!others.some(b=>inside(new T.Vector2(x,z),clean(b.ring))||nearestSegment(new T.Vector2(x,z),clean(b.ring),true)<.025))&&baseH>=groundY&&baseH+t+.08<top;
              if(safeFit){const m=new T.Matrix4().compose(new T.Vector3(origin[0],baseH,origin[1]),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),frontYaw),new T.Vector3(sw,sh,sz));astraCandidates.push({kind:'trifora',owner:kind==='palace'?'palace':'sansedoni',id:`${s.id}:${i}:${col}:${row}`,matrix:m,center:[origin[0],baseH+1.5,origin[1]],clearance:Math.min(...rect.map(q=>nearestSegment(new T.Vector2(...q),pts))),footprintSkinM:.102,representative:true});features.gothic++;if(sansedoni)features.sansedoniWindows++;features.trifora++;continue;}
            }
            if(compactWall){if(style==='gothic'){part(archGeo,q[0],h-.66,q[1],w,t,1,darkRecess,yaw);features.gothic++;}else box(q[0],h,q[1],w,t,.035,glass,yaw);continue;}
            if(!edgeRisk){const sillY=fit?h-(style==='gothic'?.765:t/2+.13):h-1.0;box(q[0],sillY,q[1],w+.20,.13,.14,paleStone,yaw);features.stoneSills++;}
            if(style==='gothic'){features.gothic++;if(sansedoni)features.sansedoniWindows++;part(archGeo,q[0],h-.7,q[1],w+.16,t+.13,1,cream,yaw);part(archGeo,q[0]+nx*.025,h-.66,q[1]+nz*.025,w,t,1,darkRecess,yaw);
              for(const d of [-w*.16,w*.16])box(q[0]+dx/len*d,h+.1,q[1]+dz/len*d,.055,t*.64,.075,cream,yaw);
              if((kind==='palace'||sansedoni)&&!edgeRisk){
                // Separate lancets, stone mullions and recessed-looking reveals. Solid wall retained.
                part(frameGeo,q[0]+nx*.048,h-.72,q[1]+nz*.048,w+.16,t+.13,1.15,cream,yaw);
                for(const shift of [-w/3,0,w/3]){const xx=q[0]+dx/len*shift+nx*.045,zz=q[1]+dz/len*shift+nz*.045;part(archGeo,xx,h-.65,zz,w*.31,t*.74,1,cream,yaw);part(archGeo,xx+nx*.027,h-.63,zz+nz*.027,w*.24,t*.68,1,glass,yaw);}
                for(const shift of [-w/6,w/6])box(q[0]+dx/len*shift+nx*.11,h+.03,q[1]+dz/len*shift+nz*.11,.10,t*.55,.16,cream,yaw);
                features.trifora++;
              }}
            else {box(q[0],h,q[1],w+.13,t+.14,.045,cream,yaw);box(q[0]+nx*.025,h,q[1]+nz*.025,w,t,.055,glass,yaw);
              if(style==='shuttered'&&!edgeRisk)for(const sg of [-1,1]){const shift=sg*(w*.5+.17),detailId=`${s.id}:${i}:${col}:${row}:shutter:${sg}`;if(!(row<=2&&col===1&&mappedDetail('shutter',detailId,{x:d-len/2+shift,y:h,z:.045,width:.29,height:t,depthScale:.65,compact:true})))box(q[0]+dx/len*shift,h,q[1]+dz/len*shift,.29,t,.065,shutterMats[seed%3],yaw);features.shutters++;}}
          }
          if(loggia&&!edgeRisk&&len>5){part(archGeo,q[0],groundY+.04,q[1],Math.min(2.6,step*.78),4.6,1,paleStone,yaw);part(archGeo,q[0]+nx*.03,groundY+.18,q[1]+nz*.03,Math.min(2.25,step*.68),4.25,1,darkRecess,yaw);features.loggiaArches++;}
          if(kind==='palace'&&!edgeRisk&&len>5){part(archGeo,q[0],groundY+.04,q[1],2.65,4.2,1,darkRecess,yaw);features.doors++;}
          if(!edgeRisk&&col===Math.ceil(count/2)&&kind!=='palace'&&!loggia&&len>4){const h=groundY+1.15;const shop=axisDistance<18&&seed%3===0;box(q[0],h,q[1],shop?1.9:1.2,2.2,.06,shopWood,yaw);if(!(col===1&&!shop&&mappedDetail('door',`${s.id}:${i}:represented-door`,{x:d-len/2,y:h,z:.055,width:1.0,height:1.9,depthScale:.65,compact:true})))box(q[0]+nx*.035,h,q[1]+nz*.035,shop?1.65:1.0,1.9,.035,darkRecess,yaw);if(shop){box(q[0],groundY+2.55,q[1],2.08,.22,.11,shopWood,yaw);features.shopfronts++;}features.doors++;}
        }
        if(!edgeRisk&&axisDistance<38&&len>5){
          // Base course and restrained drain/threshold detail, no unproved doors in conflict walls.
          if(!grounded){const wallPoint=offset(mid.toArray(),.085);box(wallPoint[0],groundY+.24,wallPoint[1],len,.48,.13,paleStone,yaw);}
          features.streetDetails++;
          if(style==='shuttered'&&edgePlan?.ok)mappedDetail('gutter',`${s.id}:${i}:representative-gutter`,{x:0,y:top-.22,z:.05,width:len-.50,height:Math.max(.5,top-groundY-.50),depthScale:.65,compact:true});
          if(loggia){for(const d of [step*.54,len-step*.54]){const p=offset(along(d),.11);box(p[0],groundY+2.42,p[1],.36,4.35,.20,marble,yaw);box(p[0],groundY+4.72,p[1],.54,.25,.25,marble,yaw);features.loggiaPilasters++;}const p=offset(mid.toArray(),.10);box(p[0],groundY+5.05,p[1],len,.3,.28,paleStone,yaw);}
        }
        if(!edgeRisk&&(style==='baroque'||kind==='palace'||style==='stone'))for(const h of [3.1,6.45,9.8,13.15])if(groundY+h<top-.25)box(mid.x,groundY+h,mid.y,len,.13,.12,cream,yaw);
      }
    }
    wallRing(r);for(const h of s.holes??[])wallRing(h.slice(0,-1),true);
    function store(p,ix,uv,m,name){if(kind==='context'||(astro&&kind==='ordinary')){let bin=contextBins.get(m);if(!bin){bin={p:[],ix:[],uv:[],m};contextBins.set(m,bin);}const k=bin.p.length;bin.p.push(...p);bin.ix.push(...ix.map(i=>i+k));bin.uv.push(...uv);}else{const o=mesh(p,ix,m,name);o.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}}
    store(points,indices,uv,m,'mapped footprint '+s.id);
    // Hipped roof stays inside map outline (including holes). Subdivide only
    // visual roof faces, with height derived from distance to footprint edge.
    const roof=clean(s.ring),roofHoles=(s.holes??[]).map(clean),rv=[...roof,...roofHoles.flat()],ri=T.ShapeUtils.triangulateShape(roof,roofHoles),roofPts=[],roofIx=[],roofUV=[];
    function roofHeight(p){return kind==='tower'||kind==='palace'?top:top+Math.min(2.6,.38*Math.min(nearestSegment(p,roof,true),...roofHoles.map(h=>nearestSegment(p,h,true))));}
    for(const [a,b,c] of ri){const A=rv[a],B=rv[b],C=rv[c],ab=A.clone().lerp(B,.5),bc=B.clone().lerp(C,.5),ca=C.clone().lerp(A,.5);
      const mid=A.clone().add(B).add(C).multiplyScalar(1/3);
      for(const tri of (kind==='context'||(astro&&far&&kind==='ordinary')||(far&&kind==='ordinary'&&nearestSegment(centre(roof),square,true)>18&&nearestSegment(centre(roof),pts)>15)?[[A,B,C]]:far?[[A,B,mid],[B,C,mid],[C,A,mid]]:[[A,ab,ca],[ab,B,bc],[ca,bc,C],[ab,bc,ca]])){const k=roofPts.length;for(const p of tri){roofPts.push([p.x,roofHeight(p),p.y]);roofUV.push(p.x/2.1,p.y/2.1);}roofIx.push(k,k+1,k+2);features.roofPlanes++;}}
    store(roofPts,roofIx,roofUV,roofRed[seed%3],'roof '+s.id);
    return {base,top,ring:r};
  }
  for(const s of source.buildings)if(s.id!==252463679)building(s,s.id===742479615?brick:s.id===279710618?paleStone:cityMats[s.id%cityMats.length],s.heightM??(12+(s.id%7)));
  for(const s of source.contextBuildings??[]){building(s,cityMats[s.id%cityMats.length],s.heightM??(11+(s.id%6)),'context');features.contextBuildings++;}
  for(const bin of contextBins.values()){const o=mesh(bin.p,bin.ix,bin.m,'bounded mapped outer city mass batch');o.geometry.setAttribute('uv',new T.Float32BufferAttribute(bin.uv,2));}
  const pal=source.landmarks.find(x=>x.kind==='palazzo'),tower=source.landmarks.find(x=>x.kind==='tower'),fountain=source.landmarks.find(x=>x.kind==='fountain');
  const palace=building(pal,brick,24,'palace');
  if(palace){
    // Stone lower order, elevated central block and crenellated top are
    // representative of the official façade reference, not a measured model.
    const r=palace.ring,pr=clean(pal.ring),ph=(pal.holes??[]).map(clean),front=r.map((a,i)=>{const b=r[(i+1)%r.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),mid=new T.Vector2((a[0]+b[0])/2,(a[1]+b[1])/2),out=new T.Vector2(dz,-dx).normalize().multiplyScalar(signed(r)>0?1:-1);return {a,b,l,mid,out};}).filter(e=>e.l>7&&e.out.dot(sc.clone().sub(e.mid))>0);
    const lower=[],li=[];for(const e of front){const k=lower.length;for(const p of [e.a,e.b]){const h=y(...p)??palace.base;lower.push([p[0]+e.out.x*.02,h,p[1]+e.out.y*.02],[p[0]+e.out.x*.02,h+4.8,p[1]+e.out.y*.02]);}li.push(k,k+1,k+2,k+1,k+3,k+2);}
    if(li.length){const lowerMaterial=masonryMaps?own(createSharedMasonryFacade(T,masonryMaps)):stone;const lowerMesh=mesh(lower,li,lowerMaterial,'Palazzo stone lower order'),uv=[];for(let i=0;i<lower.length;i+=4){const a=lower[i],b=lower[i+2],len=Math.hypot(a[0]-b[0],a[2]-b[2]);uv.push(0,0,0,masonryMaps?4.8:2,masonryMaps?len:len/3.2,0,masonryMaps?len:len/3.2,masonryMaps?4.8:2);}lowerMesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}
    const axis=front.sort((a,b)=>a.mid.distanceTo(sc)-b.mid.distanceTo(sc))[0];if(axis){const u=new T.Vector2(axis.b[0]-axis.a[0],axis.b[1]-axis.a[1]).normalize(),v=axis.out.clone().negate(),c=axis.mid.clone().addScaledVector(v,6),yaw=Math.atan2(-u.y,u.x);let width=Math.min(23,axis.l*1.1),depth=9;
      const fits=()=>[-1,0,1].every(a=>[-1,0,1].every(b=>{const p=c.clone().addScaledVector(u,a*width/2).addScaledVector(v,b*depth/2);return inside(p,pr)&&!ph.some(h=>inside(p,h));}));
      while(width>5&&!fits()){width*=.86;depth*=.86;}if(width>5&&fits()){box(c.x,palace.top+2.6,c.y,width,5.2,depth,brick,yaw);for(let d=-width/2+.6;d<width/2-.4;d+=1.8){const p=c.clone().addScaledVector(u,d).addScaledVector(v,-depth/2+.32);box(p.x,palace.top+5.7,p.y,.85,1,.6,brick,yaw);}const f=c.clone().addScaledVector(v,-depth/2+.03);part(own(new T.CircleGeometry(1.05,24)),f.x,palace.top+3.1,f.y,1,1,1,cream,yaw);group.userData.palaceCentralMass={width,depth,representative:true};}}
    for(let i=0;i<palace.ring.length;i++){const a=palace.ring[i],b=palace.ring[(i+1)%palace.ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);for(let d=.8;d<len-.6;d+=2.1)box(a[0]+dx*d/len,palace.top+.55,a[1]+dz*d/len,.95,1.1,.65,brick,Math.atan2(-dz,dx));}}
  // The mapped Cappella di Piazza is a real marble loggia documented by
  // Visit Tuscany/Siena, not a racetrack opening. Its source ring stays intact;
  // the representative arch bays/column layout fit a strictly internal box.
  const chapel=source.buildings.find(b=>b.id===252463679);
  if(chapel){const r=clean(chapel.ring),c=centre(r),bottom=r.map(p=>y(p.x,p.y)),h=Math.max(...bottom),low=Math.min(...bottom),longest=r.map((p,i)=>r[(i+1)%r.length].clone().sub(p)).sort((a,b)=>b.lengthSq()-a.lengthSq())[0].normalize(),u=longest,v=new T.Vector2(-u.y,u.x),yaw=Math.atan2(-u.y,u.x);
    const uv=r.map(p=>p.clone().sub(c)),width=Math.max(...uv.map(p=>Math.abs(p.dot(u))))*2,depth=Math.max(...uv.map(p=>Math.abs(p.dot(v))))*2;
    let w=width*.84,d=depth*.84;
    const point=(x,z)=>c.clone().addScaledVector(u,x).addScaledVector(v,z),fits=()=>[-1,0,1].every(a=>[-1,0,1].every(b=>inside(point(a*w/2,b*d/2),r)));
    while(w>2.5&&!fits()){w*=.9;d*=.9;}
    if(w>2.5&&fits()){
      const slab=mesh(r.map(p=>[p.x,h+.10,p.y]),T.ShapeUtils.triangulateShape(r,[]).flat(),marble,'Cappella di Piazza mapped plinth');slab.geometry.setAttribute('uv',new T.Float32BufferAttribute(r.flatMap(p=>[p.x/3.2,p.y/2.4]),2));
      const foundation=[],fi=[],fu=[];for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],k=foundation.length;foundation.push([a.x,low-.1,a.y],[b.x,low-.1,b.y],[a.x,h+.1,a.y],[b.x,h+.1,b.y]);fi.push(k,k+1,k+2,k+1,k+3,k+2);fu.push(0,0,a.distanceTo(b)/3.2,0,0,(h-low)/2.4,a.distanceTo(b)/3.2,(h-low)/2.4);}
      const fm=mesh(foundation,fi,marble,'Cappella source foundation');fm.geometry.setAttribute('uv',new T.Float32BufferAttribute(fu,2));
      const cap=own(new T.CylinderGeometry(.42,.42,1,far?8:12)),col=own(new T.CylinderGeometry(.28,.34,1,far?8:14)),ring=new T.Shape();
      for(let i=0;i<=12;i++){const a=i*Math.PI/12,x=Math.cos(a)*.5,z=Math.sin(a)*.56;if(i===0)ring.moveTo(x,z);else ring.lineTo(x,z);}
      for(let i=12;i>=0;i--){const a=i*Math.PI/12;ring.lineTo(Math.cos(a)*.36,Math.sin(a)*.42);}ring.closePath();
      const arcade=own(new T.ExtrudeGeometry(ring,{depth:.20,bevelEnabled:false,curveSegments:2}));
      const x=w/2-.42,z=d/2-.42;
      const corners=[[-x,-z],[x,-z],[x,z],[-x,z]].map(([a,b])=>point(a,b));
      for(const p of corners){box(p.x,h+.31,p.y,.87,.42,.87,marble,yaw);part(col,p.x,h+2.55,p.y,1,4.0,1,marble);part(cap,p.x,h+4.62,p.y,1,.42,1,marble);}
      for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],m=a.clone().lerp(b,.5),delta=b.clone().sub(a),len=delta.length();part(arcade,m.x,h+4.8,m.y,Math.max(.5,len+.35),4.0,1,marble,Math.atan2(-delta.y,delta.x));features.chapelArches++;}
      box(c.x,h+7.25,c.y,w, .4,d,marble,yaw);box(c.x,h+7.55,c.y,w,.22,d,paleStone,yaw);
      // Low solid top and carved parapet beneath the representative 12m cap.
      box(c.x,h+8.8,c.y,w*.89,2.1,d*.89,marble,yaw);
      box(c.x,h+10.0,c.y,w,.35,d,paleStone,yaw);
      for(const a of [-1,1])for(const b of [-1,1]){const p=point(a*(w/2-.25),b*(d/2-.25));box(p.x,h+10.6,p.y,.45,1.0,.45,marble,yaw);}
      group.userData.chapelReference={mappedId:chapel.id,mappedHeightM:chapel.heightM,insideBox:[w,d],representative:true,notRidePassage:true,archCount:features.chapelArches};
    }
  }
  // Comune di Siena confirms 7m square shaft, 87m to roof and 102m
  // lightning conductor. Mapped larger base ring is retained as context.
  const towerBase=building(tower,brick,3,'tower');
  if(towerBase){const c=centre(clean(tower.ring)),foot=y(c.x,c.y),top=foot+87;group.userData.towerReference={shaftWidthM:7,roofHeightM:87,lightningHeightM:102,centre:[c.x,c.y],ground:foot,source:'https://museocivico.comune.siena.it/la-torre-del-mangia'};
    const tr=clean(tower.ring),edge=tr.map((p,i)=>tr[(i+1)%tr.length].clone().sub(p)).sort((a,b)=>b.lengthSq()-a.lengthSq())[0].normalize(),u=edge,v=new T.Vector2(-u.y,u.x),yaw=Math.atan2(-u.y,u.x);
    const at=(a,b)=>c.clone().addScaledVector(u,a).addScaledVector(v,b),tb=(a,h,b,w,t,d,m,rot=0)=>{const p=at(a,b);box(p.x,foot+h,p.y,w,t,d,m,yaw+rot);};
    // Museo Civico: a double crenellated travertine rocca, not a tiled
    // pyramidal roof. Reference photographs confirm the external iron arch
    // and Campanone at the summit; proportions below are interpreted.
    tb(0,34,0,7,68,7,brick);
    for(const [h,w,t] of [[67.4,7.45,.42],[69.5,8.35,.52],[70.78,8.65,.48],[79.4,7.1,.5],[83.85,7.8,.60]])tb(0,h,0,w,t,w,stone);
    const belfryArch=new T.Shape();belfryArch.moveTo(-.5,0);belfryArch.lineTo(-.5,1);belfryArch.lineTo(.5,1);belfryArch.lineTo(.5,0);belfryArch.lineTo(.29,0);belfryArch.lineTo(.29,.55);belfryArch.absarc(0,.55,.29,0,Math.PI,false);belfryArch.lineTo(-.29,0);belfryArch.closePath();
    const archWall=own(new T.ExtrudeGeometry(belfryArch,{depth:.8,bevelEnabled:false,curveSegments:far?5:10}));
    for(let side=0;side<4;side++){const rot=side*Math.PI/2,cs=Math.cos(rot),sn=Math.sin(rot),sidePoint=(a,b)=>at(a*cs+b*sn,-a*sn+b*cs);
      // Four solid arch walls meet each other, supporting a continuous stone cap.
      const p=sidePoint(0,2.48);part(archWall,p.x,foot+71.0,p.y,5.75,8.15,1,marble,yaw+rot);
      for(const row of [{height:70.92,offset:3.87,span:3.2},{height:84.17,offset:3.47,span:2.9}]){
        const q=sidePoint(0,row.offset);box(q.x,foot+row.height+.42,q.y,row.span*2,.84,.67,stone,yaw+rot);
        for(const a of [-row.span,0,row.span]){const k=sidePoint(a,row.offset);box(k.x,foot+row.height+1.80,k.y,.94,1.92,.67,stone,yaw+rot);}
      }
      if(!far){
        for(let i=-3;i<=3;i++){const q=sidePoint(i*.98,3.54);part(corbelGeo,q.x,foot+67.5,q.y,.52,1.7,.74,stone,yaw+rot);features.crownCorbels++;}
        for(let i=-2;i<=2;i++){const q=sidePoint(i*.94,2.95);part(corbelGeo,q.x,foot+79.55,q.y,.45,1.3,.57,stone,yaw+rot);}
        // Black Siena stone line and restrained iron rail inside the arch.
        const q=sidePoint(0,3.05);box(q.x,foot+80.45,q.y,6.1,.18,.45,darkRecess,yaw+rot);
        for(let i=-4;i<=4;i++){const k=sidePoint(i*.34,2.70);box(k.x,foot+73.1,k.y,.045,1.05,.045,iron,yaw+rot);}
        const k=sidePoint(0,2.70);box(k.x,foot+73.64,k.y,3.1,.065,.065,iron,yaw+rot);
      }
    }
    tb(0,81.65,0,6.6,4.0,6.6,marble);
    // Bell hangs from the summit ironwork, not from an invented roof slab.
    const bronze=mat(0x46635a);bronze.roughness=.61;bronze.metalness=.56;
    const bell=own(new T.LatheGeometry([[0,2.45],[.42,2.42],[.83,2.26],[1.0,1.90],[1.08,1.30],[1.32,.42],[1.53,.15],[1.5,0],[1.34,.04]].map(([r,h])=>new T.Vector2(r,h)),far?12:24));
    part(bell,c.x,foot+87.75,c.y,1,1.3,1,bronze,yaw);
    for(const a of [-1,1]){
      const pts=[];for(let i=0;i<=12;i++){const t=i*Math.PI/12,k=at(2.85*Math.cos(t),a*.82);pts.push(new T.Vector3(k.x,foot+85.8+6.6*Math.sin(t),k.y));}
      const tube=own(new T.TubeGeometry(new T.CatmullRomCurve3(pts),far?8:16,.115,far?3:5,false));const support=new T.Mesh(tube,iron);support.name='Campanone curved iron support';support.castShadow=true;group.add(support);features.bellSupports++;
    }
    tb(0,91.0,0,.32,.5,1.95,iron);tb(0,91.8,0,.24,.8,.24,iron);
    part(ashlar,c.x,foot+97.2,c.y,1,9.6,1,darkRecess);
    group.userData.towerReference.crownStyle='double crenellated travertine rocca with open arch walls and externally supported bell';
    group.userData.towerReference.bellMassKg=6764;group.userData.towerReference.estimatedDetails=true;
  }
  // Fuente Gaia: actual polygon, representative recessed basin and raised
  // relief surround. No fabricated footprint expansion.
  const fr=clean(fountain.ring),fc=centre(fr),fh=y(fc.x,fc.y),reliefBody=own(new T.SphereGeometry(.5,far?6:10,far?4:6)),reliefHead=own(new T.SphereGeometry(.5,far?6:8,far?4:6)),reliefFold=own(new T.SphereGeometry(.5,6,4));
  let astraFountainFit=null;
  if(astro&&fh!==null){const longest=fr.map((a,i)=>fr[(i+1)%fr.length].clone().sub(a)).sort((a,b)=>b.lengthSq()-a.lengthSq())[0].normalize();let u=longest,v=new T.Vector2(-u.y,u.x);if(v.dot(sc.clone().sub(fc))<0){u=u.clone().negate();v=v.clone().negate();}
    let scale=.99;const local=(x,z)=>fc.clone().addScaledVector(u,x*scale).addScaledVector(v,z*scale),corners=()=>[[-4.87,-2.26],[4.87,-2.26],[4.87,2.26],[-4.87,2.26]].map(([x,z])=>local(x,z));
    while(scale>.90&&!corners().every(p=>inside(p,fr)))scale-=.005;
    const cs=corners(),base=cs.map(p=>y(p.x,p.y)),roof=Math.max(...base)+.015,relief=Math.max(...base)-Math.min(...base);
    if(scale>.90&&cs.every(p=>inside(p,fr))&&base.every(Number.isFinite)&&relief<=.8){const yaw=Math.atan2(v.x,v.y),matrix=new T.Matrix4().compose(new T.Vector3(fc.x,roof,fc.y),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),new T.Vector3(scale,1,scale));astraFountainFit={kind:'gaia',id:`gaia:${fountain.id}`,matrix,center:[fc.x,roof+1,fc.y],scale,sourceCorners:cs.map(p=>[p.x,p.y]),supportReliefM:relief,representative:true};astraCandidates.push(astraFountainFit);
      const p=[],ix=[],uv=[];for(let i=0;i<4;i++){const a=cs[i],b=cs[(i+1)%4],k=p.length,l=a.distanceTo(b);p.push([a.x,base[i],a.y],[b.x,base[(i+1)%4],b.y],[a.x,roof,a.y],[b.x,roof,b.y]);ix.push(k,k+1,k+2,k+1,k+3,k+2);uv.push(0,0,l/3.2,0,0,(roof-base[i])/2.4,l/3.2,(roof-base[(i+1)%4])/2.4);}const fm=mesh(p,ix,marble,'Astra Gaia aligned foundation');fm.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}
  }
  if(!astraFountainFit&&fh!==null){const inner=fr.map(p=>p.clone().lerp(fc,.11)),ri=T.ShapeUtils.triangulateShape(inner,[]);mesh(inner.map(p=>[p.x,fh+.53,p.y]),ri.flat(),waterMat,'Fonte Gaia basin within mapped ring');const edgeLengths=fr.map((a,i)=>a.distanceTo(fr[(i+1)%fr.length])),back=fr.map((a,i)=>({i,len:edgeLengths[i],mid:a.clone().lerp(fr[(i+1)%fr.length],.5)})).filter(e=>e.len>Math.max(...edgeLengths)*.75).sort((a,b)=>b.mid.distanceTo(sc)-a.mid.distanceTo(sc))[0]?.i;
    for(let i=0;i<fr.length;i++){const a=fr[i],b=fr[(i+1)%fr.length],d=b.clone().sub(a),len=d.length();if(len<.2)continue;const mid=a.clone().lerp(b,.5),yaw=Math.atan2(-d.y,d.x),isBack=i===back;mid.lerp(fc,.035);
      const h=isBack?1.9:.65;box(mid.x,fh+h/2,mid.y,Math.max(.15,len-.22),h,.30,marble,yaw);
      if(!far&&isBack)for(let t=1;t<len-.8;t+=1.55){const p=a.clone().lerp(b,t/len);const q=p.clone().lerp(fc,.065);const toward=fc.clone().sub(q).normalize(),n=q.clone().addScaledVector(toward,.16),along=d.clone().normalize(),frontYaw=Math.atan2(toward.x,toward.y);box(q.x,fh+1.1,q.y,1.12,1.38,.22,marble,yaw);
      part(frameGeo,n.x,fh+.60,n.y,1.08,1.34,.50,paleStone,frontYaw);
      const seat=n.clone().addScaledVector(toward,.075);box(seat.x,fh+.76,seat.y,.69,.19,.30,paleStone,yaw);
      part(reliefBody,seat.x,fh+1.02,seat.y,.64,.59,.22,marble,yaw);
      const torso=seat.clone().addScaledVector(along,.08*Math.sin(t));part(reliefBody,torso.x,fh+1.36,torso.y,.39,.61,.22,marble,yaw);part(reliefHead,torso.x,fh+1.70,torso.y,.23,.24,.18,marble,yaw);
      for(const sg of [-1,1]){const arm=torso.clone().addScaledVector(along,sg*.21);part(reliefBody,arm.x,fh+1.30,arm.y,.19,.40,.18,marble,yaw);}
      for(const shift of [-.21,0,.21]){const fold=seat.clone().addScaledVector(along,shift).addScaledVector(toward,.075);part(reliefFold,fold.x,fh+.97,fold.y,.10,.53,.075,reliefMat,yaw);}
      features.fountainReliefs++;}}
  }
  for(const {geo,m,matrices} of detailBins.values()){const o=new T.InstancedMesh(geo,m,matrices.length);matrices.forEach((v,i)=>o.setMatrixAt(i,v));o.castShadow=geo===boxGeo&&matrices.length<50;o.receiveShadow=true;o.computeBoundingSphere();group.add(o);}
  // Historical axis is a diagnostic trace, not a physical road or finish.
  const rp=source.route.map(({xz:[x,z]})=>new T.Vector3(x,(y(x,z)??0)+.18,z));
  const trace=new T.Line(own(new T.BufferGeometry().setFromPoints(rp)),own(new T.LineBasicMaterial({color:0xf7df89})));trace.name='Historic mapped axis diagnostic';group.add(trace);
  group.userData.mappedFacadeReceipts=detailReceipts;group.userData.groundedFacadeReceipts=groundedFacadeReceipts;group.userData.windowFitReceipts=windowFitReceipts;
  const countGeometry=o=>({draws:1,triangles:(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)});
  function sceneCounts(){let draws=0,triangles=0;group.traverseVisible(o=>{if(o.isMesh){const s=countGeometry(o);draws+=s.draws;triangles+=s.triangles;}});return {draws,triangles};}
  const baseCounts=sceneCounts(),variants=[],warming=performance.now();
  if(astro)for(const candidate of astraCandidates){const lods={};for(const level of (far?['low']:['low','mid','high'])){const batch=astro.batch(candidate.kind,level,[candidate.matrix]);batch.name=`astra:${candidate.id}:${level}`;let triangles=0,draws=0;batch.traverse(o=>{if(o.isMesh){const cost=countGeometry(o);triangles+=cost.triangles;draws+=cost.draws;}});batch.visible=false;group.add(batch);lods[level]={batch,triangles,draws};}variants.push({candidate,lods,active:null});}
  function setDetailCamera(position){if(!astro)return;const pos=position?.isVector3?position.toArray():position;if(!Array.isArray(pos)||pos.length!==3||!pos.every(Number.isFinite))return;
    let used=baseCounts.triangles,draws=baseCounts.draws;const budget=far?12000:150000,drawBudget=180;
    const ordered=variants.map(v=>({...v,distance:Math.hypot(...v.candidate.center.map((x,i)=>x-pos[i]))})).sort((a,b)=>a.distance-b.distance);
    // Reserve low for all accepted replacements before upgrading the nearest.
    for(const v of ordered){used+=v.lods.low.triangles;draws+=v.lods.low.draws;}if(used>budget||draws>=drawBudget)throw Error('Siena optional Astra budget exceeded before LOD upgrades');
    for(const v of ordered){const o=variants.find(a=>a.candidate.id===v.candidate.id);let level='low';const wanted=far?'low':v.distance<(o.active==='high'?22:18)?'high':v.distance<(o.active==='mid'||o.active==='high'?100:90)?'mid':'low';for(const tryLevel of (wanted==='high'?['high','mid']:wanted==='mid'?['mid']:[])){const extra=v.lods[tryLevel].triangles-v.lods.low.triangles,extraDraw=v.lods[tryLevel].draws-v.lods.low.draws;if(used+extra<=budget&&draws+extraDraw<drawBudget){used+=extra;draws+=extraDraw;level=tryLevel;break;}}
      if(o.active!==level){for(const [l,p] of Object.entries(o.lods))p.batch.visible=l===level;o.active=level;}}
    group.userData.astraDetails.active=variants.map(v=>({id:v.candidate.id,kind:v.candidate.kind,lod:v.active}));group.userData.astraDetails.activeBudget={draws,triangles:used};if(group.userData.sourceMetrics)Object.assign(group.userData.sourceMetrics,{meshDrawEstimate:draws,triangleEstimate:used});
  }
  if(astro){group.userData.astraDetails={status:'HOLD',sourceOwned:true,artistInterpretation:true,baseCounts,warmupMs:performance.now()-warming,candidates:astraCandidates.map(({matrix,...v})=>({...v,matrix:matrix.toArray()}))};setDetailCamera([120,110,-145]);}
  group.userData.sourceMetrics={buildings:source.buildings.length,squareAreaM2:source.square.areaM2,axisM:source.routeLengthM,windowInstances:features.windows,features,dtmResolution:10,meshDrawEstimate:sceneCounts().draws,triangleEstimate:sceneCounts().triangles};
  return {group,groundY:y,setDetailCamera,dispose(){group.removeFromParent();astro?.dispose();for(const o of group.children)if(o.isInstancedMesh)o.dispose();for(const r of resources)r.dispose();group.clear();}};
}
