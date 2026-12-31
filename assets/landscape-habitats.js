/** Authored ecological groups. The texture atlas contains original botanical cut-outs;
 * proportions below are physical metres, not billboard aspect ratios. */
import {createPolylineSampler,worldSceneryProfile} from './world-scenery.js?v=7';
import {createHerriotImpostorBatch} from './herriot-tree-impostor-runtime.mjs';
const FAMILIES={
 flanders:[['willow','oak','pollard'],['umbels','hedge','grass'],1.15],
 borderlands:[['oak','oak','spruce','larch','pollard'],['hedge','umbels','grass','stone'],1.13],
 tuscan:[['cypress','cypress','oak'],['grass','stone','umbels'],1.04],
 coastal:[['willow','oak'],['marram','marram','grass'],.80],
 sand:[[],['marram','stone'],.44],
 canyon:[[],['stone','grass','marram'],.64],
 alpine:[['spruce','spruce','larch'],['stone','grass','umbels'],.90],
 forest:[['spruce','larch','oak'],['grass','stone','umbels'],1.04],
 foothills:[['oak','willow','spruce'],['umbels','grass','hedge'],.98],
 urban:[['oak','pollard'],['hedge','grass'],.58],
 track:[['oak','spruce'],['grass','umbels'],.61],
 countryside:[['oak','spruce','willow'],['grass','umbels','hedge'],.92]
};
const FORM={
 cypress:[0,1.9,10.6], spruce:[1,6.1,10.8], willow:[2,6.9,7.1], umbels:[3,1.43,1.03],marram:[4,1.48,.93],stone:[5,2.25,1.23],
 oak:[6,6.9,7.4],pollard:[7,4.7,4.65],larch:[1,4.4,9.5],grass:[4,1.15,.62],hedge:[9,3.8,1.8]
};
const sat=x=>Math.max(0,Math.min(1,x));
function rand(a,b,c=0){
 let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);
 n=Math.imul(n^(n>>>16),0x21f0aaad); n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
}
const hash=s=>[...s].reduce((a,c)=>Math.imul(a^c.charCodeAt(0),16777619)>>>0,2166136261);
export function habitatProfile(seg,y=100){
 const name=worldSceneryProfile(seg).biome, [tall,short,density]=FAMILIES[name]??FAMILIES.countryside;
 if(name==='alpine'&&y>1090)return{name,tall:[],short:['stone'],density:.55};
 return{name,tall,short,density};
}
// Texture atlas: 4x3, 384px cells with 8px bleed-safe padding; full card ends inside the cell.
export function cardBounds(kind){
 const k=FORM[kind][0],g=8,w=384, W=w*4,H=w*3;
 return [(k%4*w+g)/W,((2-Math.floor(k/4))*w+g)/H,(w-2*g)/W,(w-2*g)/H];
}
export function habitatDrawRange(items,d){
 const limit=.15+.85*sat(d/100); let a=0,b=items.length;
 while(a<b){const m=(a+b)>>>1;if(items[m].rank<=limit)a=m+1;else b=m;}return a;
}
export function habitatView(d,kind){
 const t=sat(d/100);
 return kind==='short'?68+166*t:390+940*t;
}
export function planHabitatStations({segments,nearRoad,groundHeight,water=()=>false,maxCount=18000}){
 const all=[],cells=new Map();
 function put(type,x,z,scale,rotation,edge,biome,rank){
  const [,w,h]=FORM[type], width=w*scale,height=h*scale,radius=width*.51;
  const nr=nearRoad(x,z,38);
  if(nr&&nr.d<5.2+radius)return;
  const y=groundHeight(x,z);if(!Number.isFinite(y)||y<.7||water(x,z))return;
  const reach=Math.max(.35,radius*.7);
  const relief=Math.max(...[[reach,0],[-reach,0],[0,reach],[0,-reach]].map(([u,v])=>Math.abs(groundHeight(x+u,z+v)-y)));
  if(!Number.isFinite(relief)||relief>reach*(type==='stone'?.85:.66))return;
  const gx=Math.floor(x/9),gz=Math.floor(z/9),key=gx+','+gz;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
   for(const p of cells.get((gx+dx)+','+(gz+dz))||[]){
    if(Math.hypot(x-p.x,z-p.z)<(p.radius+radius)*.58)return;
   }
  }
  const p={type,x,y:y-Math.min(.17,.04+relief*.09),z,width,height,radius,rotation,rank,edge,biome,range:height>3?'tall':'short'};
  (cells.get(key)||cells.set(key,[]).get(key)).push(p);all.push(p);
 }
 for(const s of segments){
  if(s.logicalOnly||s.mapPoints?.length<2||!(s.lengthMeters>26))continue;
  const mid=s.mapPoints[s.mapPoints.length>>>1],profile=habitatProfile(s,groundHeight(...mid)),salt=hash(s.id);
  const n=Math.max(2,Math.min(590,Math.round(s.lengthMeters/(73/profile.density))));
  const sampler=createPolylineSampler(s.mapPoints);
  for(let i=0;i<n;i++){
   const r=(j,k=0)=>rand(salt+i,j,k), t=(i+.18+.59*r(3))/n;
   const a=sampler(Math.max(0,t-6/s.lengthMeters)),b=sampler(Math.min(1,t+6/s.lengthMeters)),p=sampler(t);
   const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.01)continue;
   const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length, side=r(4)<.5?-1:1;
   const spec=habitatProfile(s,groundHeight(...p)), pick=(arr,v)=>arr[Math.min(arr.length-1,Math.floor(v*arr.length))];
   const patch=(kind,j,space,off,scale,rank,sign=side)=>{
    if(!kind)return;put(kind,p[0]+tx*space-tz*off*sign,p[1]+tz*space+tx*off*sign,scale,r(9,j)*6.283,s.id,spec.name,rank);
   };
   // Scattered plant communities leave natural gaps; not a regimented line down every road.
   const bank=pick(spec.short,r(11));const extent=(5+r(14)*19);
   const bloomCount=2+Math.floor(r(16)*7);
   for(let j=0;j<bloomCount;j++){
    const m=extent*(r(24,j)-.5), off=7.1+r(25,j)*9.4+Math.abs(m)*.08;
    patch(r(27,j)<.75?bank:pick(spec.short,r(22,j)),j,m,off,.67+r(26,j)*.91,r(34,j)*.9+.05);
   }
   if(spec.tall.length && r(41)<.53){
    const type=pick(spec.tall,r(43)), count=1+Math.floor(r(44)*5), distance=17+r(42)*61;
    for(let j=0;j<count;j++){
      const m=(j-count*.5)*(5+r(36,j)*4)+(r(45,j)-.5)*7;
      patch(j===count-1&&r(48)<.31?pick(spec.tall,r(49)):type,j,m,distance+(r(50,j)-.5)*19,.70+r(51,j)*.84,r(52,j)*.82, -side);
    }
   }
   if(spec.tall.length && r(59)<.24) {
    // Groups of trees on the next field separate the middle and far planes.
    const d=95+r(54)*155,type=pick(spec.tall,r(66));const count=4+Math.floor(r(65)*8);
    for(let j=0;j<count;j++)patch(type,j,(r(68,j)-.5)*74,d+(r(69,j)-.5)*39,.95+r(72,j)*.57,r(73,j)*.79+.02);
   }
  }
 }
 // Hard global cap without privileging early segments or cutting routes off at an arbitrary station.
 return all.length<=maxCount?all:all.sort((a,b)=>a.rank-b.rank).slice(0,maxCount);
}
export function mountHabitatLayer(THREE,scene,texture,spots,{registerTree=null,shortPlantFinish=null,herriotImpostors=null}={}){
 if(!texture||!spots.length)return{setDetail(){},update(){},dispose(){},chunks:0,spots:0};
 const groups=new Map();
 for(const p of spots){
   const cell=p.range==='short'?125:310,gx=Math.floor(p.x/cell),gz=Math.floor(p.z/cell),key=p.range+':'+gx+','+gz;
   if(!groups.has(key))groups.set(key,{gx,gz,cell,range:p.range,items:[]});
   groups.get(key).items.push(p);
 }
 // One alpha-tested (non-blended) atlas pass per visible clump, never a texture/material per plant.
 const mat=new THREE.MeshLambertMaterial({map:texture,alphaTest:.39,side:THREE.DoubleSide});
 mat.onBeforeCompile=s=>{
   s.vertexShader='attribute vec4 aHabitatCrop;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv=aHabitatCrop.xy+vMapUv*aHabitatCrop.zw;\n#endif');
   s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/,'1.0'));
 };
 const shortMat=shortPlantFinish?mat.clone():mat;
 if(shortPlantFinish){shortMat.onBeforeCompile=mat.onBeforeCompile;shortPlantFinish(shortMat);}
 const geo=new THREE.BufferGeometry(),pos=[],uv=[],norm=[],ix=[];
 for(let j=0;j<2;j++){
  const a=j*Math.PI*.5,c=Math.cos(a),s=Math.sin(a),start=pos.length/3;
  for(const [side,v] of [[-.5,0],[.5,0],[.5,1],[-.5,1]]){
    pos.push(c*side,v,s*side);uv.push(side+.5,v);norm.push(c*side*.58,.90,s*side*.58);
  }ix.push(start,start+1,start+2,start,start+2,start+3);
 }
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ix);
 const batches=[],m=new THREE.Matrix4(),v=new THREE.Vector3(),sc=new THREE.Vector3(),q=new THREE.Quaternion(),axis=new THREE.Vector3(0,1,0),tint=new THREE.Color();
 for(const g of groups.values()){
  const items=g.items.sort((a,b)=>a.rank-b.rank),n=items.length,geometry=geo.clone(),crop=new Float32Array(n*4);
  const mesh=new THREE.InstancedMesh(geometry,g.range==='short'?shortMat:mat,n);
  const cx=(g.gx+.5)*g.cell,cz=(g.gz+.5)*g.cell;
  for(let i=0;i<n;i++){const p=items[i], t=.86+.19*rand(p.x*3,p.z*5,32), cooler=p.type==='larch'?.95:1;
    q.setFromAxisAngle(axis,p.rotation); mesh.setMatrixAt(i,m.compose(v.set(p.x,p.y,p.z),q,sc.set(p.width,p.height,p.width)));
    const dry=p.biome==='sand'||p.biome==='canyon',sand=p.biome==='sand';
    mesh.setColorAt(i,tint.setRGB(t*cooler*(sand?1.14:dry?1.06:1),t*(.98+.07*rand(i,9,38))*(sand?.92:1),t*(.86+.11*rand(i,9,46))*(sand?.67:dry?.90:1)));
    crop.set(cardBounds(p.type),i*4);

  }
  geometry.setAttribute('aHabitatCrop',new THREE.InstancedBufferAttribute(crop,4));
  mesh.name='Habitat '+g.range;mesh.receiveShadow=true;mesh.castShadow=false;mesh.visible=false;
  mesh.computeBoundingSphere();scene.add(mesh);
  const impostor=g.range==='tall'&&herriotImpostors?createHerriotImpostorBatch(THREE,scene,mesh,items,herriotImpostors):null;
  if(registerTree)for(let i=0;i<items.length;i++)if(items[i].range==='tall'){mesh.getMatrixAt(i,m);registerTree(mesh,i,items[i],m,impostor?.presentation(i)??null);}
  batches.push({...g,cx,cz,items,mesh,impostor});
 }
 let level=55,lastX=Infinity,lastZ=Infinity;
 function setDetail(d){level=d;lastX=Infinity;for(const b of batches){b.mesh.count=habitatDrawRange(b.items,d);b.impostor?.setCount(b.mesh.count);}}
 function update(x,z){
  if(Math.abs(x-lastX)+Math.abs(z-lastZ)<6)return;
  lastX=x;lastZ=z;
  for(const b of batches){if(!b.mesh.count){b.mesh.visible=false;b.impostor?.updateVisible(false);continue;}
   const range=habitatView(level,b.range);
   const dx=Math.max(0,Math.abs(b.cx-x)-b.cell/2), dz=Math.max(0,Math.abs(b.cz-z)-b.cell/2);
   b.mesh.visible=dx*dx+dz*dz<range*range;b.impostor?.updateVisible(b.mesh.visible);
  }
 }
 let disposed=false;
 function dispose(){
  if(disposed)return;disposed=true;
  for(const b of batches){
    scene.remove(b.mesh);b.mesh.geometry.dispose();b.mesh.dispose?.();
    if(b.mesh.material!==mat&&b.mesh.material!==shortMat)b.mesh.material.dispose();
    if(b.impostor){scene.remove(b.impostor.mesh);b.impostor.mesh.geometry.dispose();
      b.impostor.mesh.material.dispose();b.impostor.mesh.dispose?.();}
  }
  geo.dispose();mat.dispose();if(shortMat!==mat)shortMat.dispose();
 }
 return{setDetail,update,dispose,chunks:batches.length,spots:spots.length};
}
export async function habitatTexture(THREE){
 try{const t=await new THREE.TextureLoader().loadAsync(new URL('./vride-regional-habitats.webp?v=1',import.meta.url).href);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}catch{return null;}
}
