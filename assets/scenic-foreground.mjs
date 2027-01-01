import {floraLibrary,treeNames,matureRoadsideConifer} from './flora-library.mjs?v=2';
import {cardBounds,habitatTexture} from './landscape-habitats.js?v=4';
import {buildNearTreeGeometry} from './near-tree-lod.mjs?v=11';
import {pointOnStreetFan} from './world-junctions.js?v=19';

const TAU=Math.PI*2;
function random(n){
 let v=Math.imul(n^0x9e3779b9,0x85ebca6b);v=Math.imul(v^(v>>>13),0xc2b2ae35);
 return ((v^(v>>>16))>>>0)/4294967296;
}
function canvas(sizeX,sizeY){
 const c=document.createElement('canvas');c.width=sizeX;c.height=sizeY;return [c,c.getContext('2d')];
}
function blossomMap(THREE){
 const [c,g]=canvas(512,512);let n=700;const r=()=>random(n++);
 function twig(x,y,tx,ty,w){
  g.strokeStyle='#694b40';g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x,y);
  g.quadraticCurveTo(x+(tx-x)*.35+(r()-.5)*16,y+(ty-y)*.57,tx,ty);g.stroke();
 }
 function flower(x,y,s){
  const turn=r()*TAU;
  for(let k=0;k<5;k++){
   const a=turn+k*TAU/5,px=x+Math.cos(a)*s*.54,py=y+Math.sin(a)*s*.54;
   g.save();g.translate(px,py);g.rotate(a);
   const p=g.createRadialGradient(-s*.23,0,0,0,0,s*.77);
   p.addColorStop(0,'#fff1f4');p.addColorStop(.58,'#f3bed0');p.addColorStop(1,'#c47998');
   g.fillStyle=p;g.beginPath();g.ellipse(0,0,s*.68,s*.46,0,0,TAU);g.fill();g.restore();
  }
  g.fillStyle='#e6ac64';g.beginPath();g.arc(x,y,s*.18,0,TAU);g.fill();
 }
 twig(256,510,245,102,7);
 for(let i=0;i<13;i++){
  const t=i/12,side=i%2?1:-1,x=250+(r()-.5)*18,y=435-t*325;
  const ex=256+side*(64+r()*121)*(1-t*.37),ey=y-45-r()*61;
  twig(x,y,ex,ey,2.1+(1-t)*2.1);
  for(let j=0;j<6;j++){
   const a=r()*TAU,d=8+r()*24,fx=ex+Math.cos(a)*d,fy=ey+Math.sin(a)*d;
   twig(ex,ey,fx,fy,1.3);flower(fx,fy,8+r()*6);
  }
  if(i%3===0){
   g.save();g.translate(x+side*22,y-11);g.rotate(side*.55);
   g.fillStyle='#89964e';g.beginPath();g.ellipse(0,0,12,4,0,0,TAU);g.fill();g.restore();
  }
 }
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function barkMap(THREE){
 const [c,g]=canvas(128,256);let n=12000;const r=()=>random(n++);
 g.fillStyle='#77604c';g.fillRect(0,0,128,256);
 for(let i=0;i<310;i++){
  const x=r()*128,y=r()*290-34,w=.4+r()*2.2,len=8+r()*115,v=47+Math.floor(r()*63);
  g.strokeStyle='rgb('+(v+20)+','+(v+8)+','+v+')';g.lineWidth=w;g.beginPath();g.moveTo(x,y);
  g.bezierCurveTo(x-3+r()*6,y+len*.3,x-3+r()*6,y+len*.7,x-2+r()*4,y+len);g.stroke();
 }
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
}
function shadowMap(THREE){
 const [c,g]=canvas(128,128),im=g.createImageData(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const d=Math.hypot((x-63.5)/62,(y-63.5)/62),i=(y*128+x)*4;
  const a=Math.max(0,1-d*d);im.data[i]=28;im.data[i+1]=29;im.data[i+2]=20;
  im.data[i+3]=Math.round(255*a*a*(.72+.28*random(x+y*128)));
 }
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
// Small bent leaves, petals and stems are real geometry in the foreground.
export function plantGeometry(THREE,kind){
 const pos=[],col=[],idx=[];let n=kind==='flower'?390:kind==='agave'?970:120;
 const r=()=>random(n++);
 const vert=(x,y,z,c)=>{pos.push(x,y,z);col.push(...c);return pos.length/3-1;};
 function blade(x,z,a,h,w,lean,c){
  const dx=Math.cos(a),dz=Math.sin(a),sx=-dz*w,sz=dx*w;
  const b=vert(x-sx*.46,0,z-sz*.46,c.map(v=>v*.60));
  vert(x+sx*.46,0,z+sz*.46,c.map(v=>v*.64));
  vert(x+dx*lean*.30-sx,h*.58,z+dz*lean*.30-sz,c);
  vert(x+dx*lean*.30+sx,h*.58,z+dz*lean*.30+sz,c.map(v=>v*1.07));
  vert(x+dx*lean,h,z+dz*lean,c.map(v=>v*.86));
  idx.push(b,b+1,b+2,b+1,b+3,b+2,b+2,b+3,b+4);
 }
 if(kind==='agave'){
  for(let i=0;i<17;i++){
   const a=i*2.39996,h=.35+r()*.45,le=.24+r()*.52;
   blade(0,0,a,h,.055+r()*.045,le,[.18+r()*.05,.32+r()*.07,.22+r()*.06]);
  }
 }else{
  for(let i=0;i<(kind==='flower'?13:23);i++){
   const a=r()*TAU,d=r()*.21;
   blade(Math.cos(a)*d,Math.sin(a)*d,a,.16+r()*.34,.009+r()*.016,.07+r()*.20,
    kind==='drygrass'?[.31+r()*.10,.24+r()*.08,.09+r()*.06]:
    [.12+r()*.08,.22+r()*.14,.045+r()*.07]);
  }
  if(kind==='flower')for(let j=0;j<4;j++){
   const a=r()*TAU,x=Math.cos(a)*r()*.22,z=Math.sin(a)*r()*.22,h=.34+r()*.27;
   blade(x,z,a,h,.012,.05,[.15,.28,.08]);
   const cx=x+Math.cos(a)*.05,cz=z+Math.sin(a)*.05;
   const base=kind==='flower'?[.68,.37,.48]:[.6,.38,.1];
   for(let k=0;k<5;k++){
    const t=k*TAU/5+a,dx=Math.cos(t)*.052,dz=Math.sin(t)*.052,sx=-Math.sin(t)*.025,sz=Math.cos(t)*.025;
    const b=vert(cx,h,cz,[.65,.43,.12]);
    vert(cx+dx*.7+sx,h+.018,cz+dz*.7+sz,base);
    vert(cx+dx*1.3,h+.027,cz+dz*1.3,base.map(v=>v*1.14));
    vert(cx+dx*.7-sx,h+.018,cz+dz*.7-sz,base);idx.push(b,b+1,b+2,b,b+2,b+3);
   }
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export const SCENIC_TREE_SPECIES={
  snowridge:{pine:[0,1,2,3,4],leaf:[7,10,11,13]},mirage:{leaf:[4,5]},
  redstone:{leaf:[6,7,9,12]},neon:{leaf:[15,14,11]},crown:{leaf:[9,15,6,12,8,5,14]},
  sakura:{leaf:[7,11,15]},azure:{leaf:[4,9,12,15]},arches:{leaf:[4,5]}
 };
export function scenicTreeSpecies(kind,area,x,z,roadsideDistance=Infinity){
 if(kind==='cherry')return 6;
 const pool=SCENIC_TREE_SPECIES[area]?.[kind]??(kind==='pine'?[0,1,2,3]:[6,7,10,12]);
 const seed=Math.round(x*11+z*31),species=pool[Math.floor(random(seed)*pool.length)];
 return area==='snowridge'&&kind==='pine'?matureRoadsideConifer(species,seed,roadsideDistance):species;
}
// These crossed botanical cards have deliberately upright, dome-like normals,
// not physical plane-face normals. Keep them up-facing from both sides, exactly
// as the shared landscape habitat cards do; do not alter real plant geometry.
export function patchScenicAtlasShader(THREE,s){
 s.vertexShader='attribute vec4 aHabitatCrop;\n'+s.vertexShader.replace('#include <uv_vertex>',
  '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv=aHabitatCrop.xy+vMapUv*aHabitatCrop.zw;\n#endif');
 s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
  THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/,'1.0'));
}
// A root can be outside the road centerline guard while leaves still overlap
// a junction's widened pavement. Use the actual shared fan polygons and the
// horizontal footprint of the selected model, not an arbitrary road radius.
export function scenicPlantFootprintRadius(...geometries){
 let r2=0;
 for(const g of geometries){const a=g?.getAttribute('position');if(!a)continue;
  for(let i=0;i<a.count;i++)r2=Math.max(r2,a.getX(i)**2+a.getZ(i)**2);
 }
 return Math.sqrt(r2);
}
// The anchored root disc is distinct from the full canopy footprint. The latter
// still uses the exact fan guard before these short plants can be mounted.
export function scenicPlantRootRadius(...geometries){
 const attrs=geometries.map(g=>g?.getAttribute('position')).filter(Boolean);let minY=Infinity,r2=0;
 for(const a of attrs)for(let i=0;i<a.count;i++)minY=Math.min(minY,a.getY(i));
 for(const a of attrs)for(let i=0;i<a.count;i++)if(a.getY(i)<=minY+.03)r2=Math.max(r2,a.getX(i)**2+a.getZ(i)**2);
 return Math.sqrt(r2);
}
export function resolveScenicPlantGround(contact,p,rootRadius,offset,fallbackY=p.y){
 const h=contact?.(p.x,p.z,rootRadius);return h===undefined?fallbackY:h===null||!Number.isFinite(h.y)?null:h.y-offset;
}
export function createScenicFanClearance(fans){
 const footprints=[...(fans?.values()??[])].filter(h=>h.patch?.length>=3).map(h=>({h,minX:Math.min(...h.patch.map(p=>p[0])),maxX:Math.max(...h.patch.map(p=>p[0])),minZ:Math.min(...h.patch.map(p=>p[2])),maxZ:Math.max(...h.patch.map(p=>p[2]))}));
 return (x,z,radius)=>{
  const r=Math.max(0,radius)+.02,r2=r*r;
  for(const {h,minX,maxX,minZ,maxZ} of footprints){
   if(x<minX-r||x>maxX+r||z<minZ-r||z>maxZ+r)continue;
   if(pointOnStreetFan(h,x,z))return false;
   for(let i=0;i<h.patch.length;i++){
    const a=h.patch[i],b=h.patch[(i+1)%h.patch.length],dx=b[0]-a[0],dz=b[2]-a[2];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
    if((x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2<r2)return false;
   }
  }
  return true;
 };
}
export function createScenicForeground({THREE,scene,ground,near,graph,surface,junctionFans,bankPlantContact,waterAreas=[],invalidate=()=>{}}){
 const fanClear=createScenicFanClearance(junctionFans);
 const group=new THREE.Group();group.name='Scenic foreground detail';scene.add(group);
 const trees=new Map(),plants=new Map(),underBatches=new Map(),dummy=new THREE.Object3D(),color=new THREE.Color();
 const tex=new Map(),owned=[],chunks=[];let disposed=false,plantMat,shadow,packState='idle',library,foliageMats,atlas,atlasLoading=false,underState='idle',underLibrary;
 const own=o=>(owned.push(o),o);
 const seedText=s=>{let h=7;for(let i=0;i<s.length;i++)h=Math.imul(h,31)+s.charCodeAt(i)|0;return h;};
 if(surface)for(const e of graph.segments.filter(e=>e.scenicArea&&!e.scenicBridge&&!e.scenicOverpass)){
  const count=Math.ceil(e.lengthMeters/180);
  for(let i=0;i<count;i++){
   const from=e.lengthMeters*i/count,to=e.lengthMeters*(i+1)/count;
   const p=surface({id:e.id,ratio:(from+to)/2/e.lengthMeters,direction:1},0,{});
   if(p)chunks.push({e,from,to,x:p.x,z:p.z,seed:seedText(e.id)+i*877});
  }
 }
 function loadMap(name,path){
  if(tex.has(name))return tex.get(name);
  const rec={ready:false,map:null};
  rec.map=own(new THREE.TextureLoader().load(new URL(path,import.meta.url).href,()=>{
   if(!disposed){rec.ready=true;invalidate();}
  },undefined,()=>{rec.failed=true;invalidate();}));
  rec.map.colorSpace=THREE.SRGBColorSpace;rec.map.anisotropy=4;tex.set(name,rec);return rec;
 }
 function batch(geo,mat,capacity,shadowCast=false){
  const m=new THREE.InstancedMesh(geo,mat,capacity);m.count=0;m.visible=false;
  m.castShadow=shadowCast;m.receiveShadow=true;m.frustumCulled=false;group.add(m);return m;
 }
 function loadPack(){
  if(packState!=='idle')return;
  packState='loading';
  fetch(new URL('./flora-trees.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error('Flora pack unavailable');return r.arrayBuffer();})
   .then(bytes=>{if(disposed)return;library=floraLibrary(THREE,bytes);packState='ready';invalidate();})
   .catch(()=>{packState='failed';invalidate();});
 }
 function materials(){
  if(foliageMats)return foliageMats;
  const bark=own(new THREE.MeshStandardMaterial({map:own(barkMap(THREE)),color:0xb8a28a,vertexColors:true,roughness:.96}));
  const leaf=loadMap('leaf','./near-tree-broadleaf-spray.png'),pine=loadMap('pine','./near-tree-pine-spray.png');
  const bloom={ready:true,map:own(blossomMap(THREE))};
  const foliage=(t)=>own(new THREE.MeshStandardMaterial({map:t.map,alphaTest:.40,side:THREE.DoubleSide,vertexColors:true,roughness:.93}));
  foliageMats={bark,leaf,pine,cherry:bloom,leafMat:foliage(leaf),pineMat:foliage(pine),cherryMat:foliage(bloom)};
  return foliageMats;
 }
 function treeBatch(kind,species){
  const key=kind+':'+species;if(trees.has(key))return trees.get(key);
  const mats=materials(),type=kind==='pine'?'pine':'broadleaf';
  const geometry=library?library(species):buildNearTreeGeometry(THREE,type,species);
  own(geometry.trunk);own(geometry.crown);
  if(kind==='cherry'){
   const a=geometry.crown.getAttribute('color');
   for(let i=0;i<a.count;i++){const l=Math.min(1.35,Math.max(.35,a.getY(i)*1.8));a.setXYZ(i,l,l*.97,l*.98);}
   a.needsUpdate=true;
  }
  const trunk=batch(geometry.trunk,mats.bark,24,true),crown=batch(geometry.crown,mats[kind==='cherry'?'cherryMat':species<6?'pineMat':'leafMat'],24,true);
  trunk.name='Scenic '+(treeNames[species]??'plane')+' trunk';crown.name='Scenic '+(treeNames[species]??'plane')+' crown';
  const ready=kind==='cherry'?true:tex.get(kind)?.ready||tex.get(kind)?.failed;
  const b={trunk,crown,width:geometry.width??8,height:geometry.height??10,ready};trees.set(key,b);return b;
 }
 const underPools={
  snowridge:{shrub:[1,7,8],grass:[0,3,4]},mirage:{shrub:[1,4,8],grass:[2,0]},
  redstone:{shrub:[1,2,4,5],grass:[0,2]},sakura:{shrub:[0,5,6,7],grass:[0,1,3]},
  azure:{shrub:[1,3,5],grass:[2,3]},arches:{shrub:[1,4,8],grass:[2,0]}
 };
 function loadUnder(){
  if(underState!=='idle')return;
  underState='loading';
  fetch(new URL('./flora-understory.bin?v=1',import.meta.url)).then(r=>{if(!r.ok)throw Error('Understory unavailable');return r.arrayBuffer();})
   .then(bytes=>{if(disposed)return;underLibrary=floraLibrary(THREE,bytes,14);underState='ready';invalidate();})
   .catch(()=>{underState='failed';invalidate();});
 }
 function underBatch(index){
  if(underBatches.has(index))return underBatches.get(index);
  const model=underLibrary(index),mats=materials(),grass=index>=9;
  own(model.trunk);own(model.crown);
  const grassMat=grass?(underBatch.grassMat??=own(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1}))):null;
  const leafMat=index===1||index===8?mats.pineMat:mats.leafMat;
  const trunk=model.trunk.getAttribute('position').count?batch(model.trunk,mats.bark,180):null;
  const crown=batch(model.crown,grass?grassMat:leafMat,180);
  const b={trunk,crown,radius:scenicPlantFootprintRadius(model.trunk,model.crown),rootRadius:scenicPlantRootRadius(model.trunk,model.crown)};underBatches.set(index,b);return b;
 }
 function atlasBatch(){
  if(atlas)return atlas;
  if(atlasLoading)return null;
  atlasLoading=true;
  habitatTexture(THREE).then(t=>{
   if(disposed){t?.dispose();return;}
   if(!t){invalidate();return;}
   own(t);
   const p=[],uv=[],n=[],ix=[];
   for(let j=0;j<2;j++){
    const a=j*Math.PI/2,c=Math.cos(a),s=Math.sin(a),k=p.length/3;
    for(const [side,v] of [[-.5,0],[.5,0],[.5,1],[-.5,1]]){
     p.push(c*side,v,s*side);uv.push(side+.5,v);n.push(c*side*.58,.90,s*side*.58);
    }
    ix.push(k,k+1,k+2,k,k+2,k+3);
   }
   const g=own(new THREE.BufferGeometry());
   g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
   g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
   g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);
   const crop=new THREE.InstancedBufferAttribute(new Float32Array(400*4),4);g.setAttribute('aHabitatCrop',crop);
   const mat=own(new THREE.MeshLambertMaterial({map:t,alphaTest:.39,side:THREE.DoubleSide}));
   mat.onBeforeCompile=s=>patchScenicAtlasShader(THREE,s);
   mat.customProgramCacheKey=()=> 'scenic-habitat-upright-card-v1';
   atlas=batch(g,mat,400);atlas.name='Scenic understory atlas';atlas.crop=crop;invalidate();
  });
  return null;
 }
 function plantBatch(kind){
  if(plants.has(kind))return plants.get(kind);
  plantMat??=own(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1}));
  const g=own(plantGeometry(THREE,kind)),m=batch(g,plantMat,1200);m.userData.plantRadius=scenicPlantFootprintRadius(g);m.userData.rootRadius=scenicPlantRootRadius(g);plants.set(kind,m);return m;
 }
 function put(mesh,i,x,y,z,yaw,sx,sy,sz,tint=1){
  dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
  mesh.setMatrixAt(i,dummy.matrix);
  if(tint!==1){color.setRGB(tint,tint,tint);mesh.setColorAt(i,color);}
  else {color.setRGB(1,1,1);mesh.setColorAt(i,color);}
 }
 function finish(m,count){m.count=count;m.visible=count>0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 function ensureShadow(){
  if(shadow)return shadow;
  const g=own(new THREE.PlaneGeometry(1,1));g.rotateX(-Math.PI/2);
  const m=own(new THREE.MeshBasicMaterial({map:own(shadowMap(THREE)),transparent:true,opacity:.43,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  shadow=batch(g,m,24);shadow.renderOrder=2;return shadow;
 }
 function update(visible,x,z,detail){
  if(disposed)return new Set();
  for(const b of trees.values()){finish(b.trunk,0);finish(b.crown,0);}
  if(shadow)finish(shadow,0);
  const selected=new Set();
  if(detail<35){for(const m of plants.values())finish(m,0);for(const b of underBatches.values()){if(b.trunk)finish(b.trunk,0);finish(b.crown,0);}if(atlas)finish(atlas,0);return selected;}
  const max=detail>=90?20:detail>=70?10:4,range=detail>=90?175:95;
  const candidates=[];
  for(const kind of ['pine','leaf','cherry'])for(const p of visible.get(kind)??[]){
   const d=Math.hypot(p.x-x,p.z-z);if(d<range)candidates.push({kind,p,d});
  }
  candidates.sort((a,b)=>a.d-b.d);const counts=new Map();let shadows=0;
  if(candidates.length){loadPack();materials();}
  for(const {kind,p} of candidates.slice(0,max)){
   if(packState==='loading')continue;
   const mats=materials();
   const species=scenicTreeSpecies(kind,p.area,p.x,p.z,p.roadsideDistance),mapKind=species<6?'pine':'leaf';
   if(kind!=='cherry'&&!tex.get(mapKind)?.ready)continue;
   const key=kind+':'+species,b=treeBatch(kind,species);
   const i=counts.get(key)??0,shade=.87+random(Math.round(p.x*19+p.z*23))*.23;
   const sy=p.scale*(kind==='pine'?11:9.5)/b.height;
   const sx=sy*(.93+random(Math.round(p.x*7+p.z*13))*.14);
   put(b.trunk,i,p.x,p.y,p.z,p.yaw,sx,sy,sx,shade);
   put(b.crown,i,p.x,p.y,p.z,p.yaw,sx,sy,sx,shade);counts.set(key,i+1);selected.add(p);
   const sh=ensureShadow(),d=b.width*sx*.94;
   put(sh,shadows++,p.x,ground(p.x,p.z)+.065,p.z,p.yaw,d*p.scale,1,d*p.scale);
  }
  for(const [key,b] of trees){finish(b.trunk,counts.get(key)??0);finish(b.crown,counts.get(key)??0);}
  if(shadow)finish(shadow,shadows);
  const points=[],radius=detail>=90?95:detail>=70?65:35,limit=detail>=90?1000:detail>=70?480:140;
  if(surface)for(const c of chunks){
   if(Math.hypot(c.x-x,c.z-z)>radius+100)continue;
   const urban=c.e.scenicArea==='neon'||c.e.scenicArea==='crown';
   if(urban)continue;
   const desert=c.e.scenicArea==='mirage'||c.e.scenicArea==='arches'||c.e.scenicArea==='redstone';
   const step=desert?5.8:3.8;
   for(let m=Math.ceil(c.from/step)*step;m<c.to;m+=step)for(const side of [-1,1]){
    const h=c.seed+Math.floor(m*71)+side*97;
    const p=surface({id:c.e.id,ratio:Math.min(1,m/c.e.lengthMeters),direction:1},0,{});
    if(!p)continue;
    for(let j=0;j<3;j++){
     if(desert&&random(h+j*311+9)>(c.e.scenicArea==='redstone'?.27:.14))continue;
     const off=side*(5.1+Math.pow(random(h+j*311),1.75)*14);
     const along=(random(h+j*311+1)-.5)*3.1;
     const px=p.x-p.tz*off+p.tx*along,pz=p.z+p.tx*off+p.tz*along,d=Math.hypot(px-x,pz-z);
     if(d>radius||near?.(px,pz,4.7))continue;
     const y=ground(px,pz);
     if(!Number.isFinite(y)||Math.abs(y-p.y)>2.0)continue;
     if(waterAreas.some(w=>((px-w.x)/w.rx)**2+((pz-w.z)/w.rz)**2<1.05&&y<w.level+.2))continue;
     const t=random(h+j*311+2),kind=desert?(t<.22?'agave':'drygrass'):(t<.22?'flower':'grass');
     points.push({kind,area:c.e.scenicArea,x:px,z:pz,y:y-.035,d,yaw:random(h+j*311+3)*TAU,
      s:(desert?.8:.66)+random(h+j*311+4)*.69});
    }
   }
  }
  points.sort((a,b)=>a.d-b.d);const pc={},uc=new Map();let detailedPlants=0;
  if(points.length&&detail>=80)loadUnder();
  for(const p of points.slice(0,limit)){
   // The original Vride botanical models are used closest to the rider.
   const chance=random(Math.round(p.x*7+p.z*19)),pool=underPools[p.area];
   const arid=['mirage','redstone','arches'].includes(p.area),shrubLimit=arid?.025:.06;
   if(detail>=80&&underState==='ready'&&pool&&p.d<52&&detailedPlants<160&&chance<(arid?shrubLimit:.34)){
    const choices=chance<shrubLimit?pool.shrub:pool.grass;
    const species=choices[Math.floor(random(Math.round(p.x*11+p.z*13))*choices.length)];
    const b=underBatch(species),i=uc.get(species)??0;
    const scale=p.s*(arid?.55:chance<shrubLimit?.76:1);
    const py=fanClear(p.x,p.z,b.radius*scale)?resolveScenicPlantGround(bankPlantContact,p,b.rootRadius*scale,.05,p.y-.015):null;
    if(py!==null){
     if(b.trunk)put(b.trunk,i,p.x,py,p.z,p.yaw,scale,scale,scale);
     put(b.crown,i,p.x,py,p.z,p.yaw,scale,scale,scale);
     uc.set(species,i+1);detailedPlants++;continue;
    }
   }
   const m=plantBatch(p.kind),i=pc[p.kind]??0;
   if(!fanClear(p.x,p.z,m.userData.plantRadius*p.s))continue;
   const py=resolveScenicPlantGround(bankPlantContact,p,m.userData.rootRadius*p.s,.035);if(py===null)continue;
   put(m,i,p.x,py,p.z,p.yaw,p.s,p.s,p.s);pc[p.kind]=i+1;
  }
  for(const [kind,m] of plants)finish(m,pc[kind]??0);
  for(const [index,b] of underBatches){const n=uc.get(index)??0;if(b.trunk)finish(b.trunk,n);finish(b.crown,n);}
  // Reuse the project's botanical atlas for low shrubs and wildflower patches.
  // Place them behind the narrow, fully modelled grass verge.
  const am=points.length?atlasBatch():atlas;let ac=0;
  if(am)for(const p of points){
   if(['mirage','redstone','arches'].includes(p.area)||ac>=Math.min(400,detail>=90?90:40)||random(Math.round(p.x*3+p.z*7))>.08)continue;
   const kind=p.kind==='agave'?'marram':p.kind==='flower'?'umbels':'hedge';
   const w=kind==='hedge'?1.5:kind==='marram'?1.2:1.15,h=kind==='hedge'?1.0:kind==='marram'?.65:.82;
   if(!fanClear(p.x,p.z,w*p.s*.5))continue;
   const py=resolveScenicPlantGround(bankPlantContact,p,w*p.s*.5,.075,p.y-.04);if(py===null)continue;
   put(am,ac,p.x,py,p.z,p.yaw,w*p.s,h*p.s,w*p.s);
   am.crop.setXYZW(ac,...cardBounds(kind));ac++;
  }
  if(am){am.crop.needsUpdate=true;finish(am,ac);}
  return selected;
 }
 function dispose(){
  disposed=true;scene.remove(group);
  group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});for(const o of owned)o.dispose();trees.clear();plants.clear();
 }
 return {update,dispose};
}