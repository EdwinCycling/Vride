import {attachSourceHighTreeFade} from './source-high-tree-presentation.mjs?v=1';
import {coastPilotOwns,coastalTreeCandidates,genericTreeStyle} from './simulated-generic-habitat.mjs?v=1';
// Representative vegetation and rock for virtual courses. All positions are
// grounded on the rendered terrain and kept outside the road footprint.
const rand=(a,b,c=0)=>{
 let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);
 n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
};
export function mountSimulatedScenery(THREE,mergeGeometries,scene,{points,nearest,ground,region,detail=75,pineGeometry=null,clearance=()=>true,nearTreeLOD=null,roadsideDetail=null,registerDensity=null,sourceForestExcludes=null,sourceTreeCoverage=null,terrainOrigin=null,coastHabitat=null,coastLowPlants=[],coastSourceTrees=[],coastSourceTreeClass=null}){
 const group=new THREE.Group();group.name='Virtual roadside landscape';scene.add(group);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
 const colorize=(geometry,color)=>{
  const g=geometry.index?geometry.toNonIndexed():geometry;
  for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key);
  const col=new THREE.Color(color),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)colors.set([col.r,col.g,col.b],i);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));return g;
 };
 const beam=(a,b,r1,r2,color)=>{
  const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),v=q.clone().sub(p);
  const g=new THREE.CylinderGeometry(r2,r1,v.length(),6,1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
  g.translate(...p.add(q).multiplyScalar(.5).toArray());return colorize(g,color);
 };
 const crown=(x,y,z,sx,sy,sz,color,seed)=>{
  const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x0=p.getX(i),y0=p.getY(i),z0=p.getZ(i);
   const f=.88+.22*rand(Math.round(x0*901),Math.round(z0*907),seed+Math.round(y0*701));
   p.setXYZ(i,x+x0*sx*f,y+y0*sy*f,z+z0*sz*f);
  }
  g.computeVertexNormals();
  const result=colorize(g,color),tint=result.attributes.color;
  for(let i=0;i<tint.count;i++){
   const h=(p.getY(i)-y)/sy,light=.91+.36*h;
   tint.setXYZ(i,tint.getX(i)*light,tint.getY(i)*light,tint.getZ(i)*(.95+.16*h));
  }
  return result;
 };
 const broad=[beam([0,-.25,0],[.13,5.8,0],.28,.10,0x66513b)];
 for(let i=0;i<7;i++){
  const a=i*2.39996,x=Math.cos(a)*(1.3+rand(i,3)*1.1),z=Math.sin(a)*(1.3+rand(i,4)*1.1),y=5.1+rand(i,5)*2.1;
  broad.push(beam([0,2.7+i*.22,0],[x,y,z],.12,.035,0x70583d));
  broad.push(crown(x,y,z,1.55,1.65,1.55,[0x658442,0x52753b,0x758b43][i%3],i));
 }
 broad.push(crown(0,7.1,0,1.9,1.75,1.9,0x708d48,77));
 const sellaPine=region==='sellaronda'&&typeof pineGeometry==='function'?pineGeometry:null;
 const pine=sellaPine?null:[beam([0,-.25,0],[0,9.3,0],.22,.05,0x705239)];
 if(pine)for(let i=0;i<6;i++){
  const radius=2.35-i*.31,g=new THREE.ConeGeometry(radius,2.6-i*.12,9,2);
  // Break the uniform cone skirt without adding triangles or splitting its seam.
  const pos=g.attributes.position;
  for(let j=0;j<pos.count;j++){
   const a=Math.round(pos.getX(j)*50),drop=.36*rand(a,Math.round(pos.getZ(j)*50),i);
   if(pos.getY(j)<0)pos.setY(j,pos.getY(j)-drop);
  }
  g.computeVertexNormals();
  g.rotateY(i*.61);g.translate(Math.sin(i*2)*.12,3.0+i*1.14,Math.cos(i*2)*.12);
  pine.push(colorize(g,[0x42633a,0x4d7041,0x3f6038][i%3]));
 }
 const rock=colorize(new THREE.DodecahedronGeometry(1,0),0x827b6b);
 const shrub=[crown(-.35,.55,0,.8,.65,.78,0x697b3e,91),crown(.4,.65,.15,.78,.72,.72,0x768347,92)];
 const box=(x,y,z,sx,sy,sz,color,rx=0)=>{
  const g=new THREE.BoxGeometry(sx,sy,sz);g.rotateX(rx);g.translate(x,y,z);return colorize(g,color);
 };
 // Small representative dwellings with foundations, pitched roofs and windows.
 const house=[box(0,-.8,0,7.2,2,5.2,0x746e60),box(0,1.9,0,7,3.5,5,0xb7a58b),
  box(0,3.95,-1.27,7.7,.22,3.35,0x62584e,-.57),box(0,3.95,1.27,7.7,.22,3.35,0x62584e,.57),
  box(2.2,4.7,0,.6,1.5,.65,0x82745f),box(0,1.05,2.53,.85,2.0,.10,0x65523b)];
 for(const x of [-2.3,2.3])for(const z of [-2.53,2.53]){
  house.push(box(x,2.0,z,1.12,1.20,.12,0x675441));
  house.push(box(x,2.0,z+Math.sign(z)*.07,.88,.94,.06,0x65818a));
 }
 for(const x of [-3.5,3.5]){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([x,3.56,-2.5,x,3.56,2.5,x,5.25,0],3));
  g.computeVertexNormals();house.push(colorize(g,0xb7a58b));
 }
 const geometries={broad:mergeGeometries(broad),pine:sellaPine?sellaPine(THREE,detail):mergeGeometries(pine),rock,shrub:mergeGeometries(shrub),house:mergeGeometries(house)};
 if(Object.values(geometries).some(g=>!g))throw Error('Virtuele landschapsgeometrie ontbreekt');
 const treeBounds=Object.fromEntries(['pine','broad'].map(type=>{const g=geometries[type],p=g.attributes.position;g.computeBoundingBox();let radius=0;for(let i=0;i<p.count;i++)radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));const b=g.boundingBox;return [type,{radius,width:Math.max(b.max.x-b.min.x,b.max.z-b.min.z),height:b.max.y}];}));
 // The custom Sella proxy already changes topology with detail. Use the same
 // conservative envelope at both tiers without replacing its source-like trees.
 if(sellaPine){for(const d of [30,100]){const g=sellaPine(THREE,d),p=g.attributes.position;let radius=0;for(let i=0;i<p.count;i++)radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));g.computeBoundingBox();const b=g.boundingBox,w=Math.max(b.max.x-b.min.x,b.max.z-b.min.z);treeBounds.pine.clearanceRadius=Math.max(treeBounds.pine.clearanceRadius??0,radius,w*Math.SQRT1_2);g.dispose();}}
 const treeLine=region==='coast'?300:2150,treeRoots=new Map();
 const tiles=new Map(),occupied=new Map(),cell=420,limit=points.length;
 const habitatStats={placed:0,types:{},ages:{},coastStable:0,coastRejected:0,lowPlantOverlapSuppressed:0}; const lowShrubs=new Map();for(const p of coastLowPlants??[])if(p.kind==='shrub'){const k=`${Math.floor(p.x/4)}:${Math.floor(p.z/4)}`;if(!lowShrubs.has(k))lowShrubs.set(k,[]);lowShrubs.get(k).push(p);}
 const sourceForestSuppressed={trees:0,houses:0};let sourceCoverageTrees=0;
 const occupancyKey=(x,z)=>Math.floor(x/20)+':'+Math.floor(z/20);
 function reserveHouse(x,z,radius){
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const k=occupancyKey(x+a*20,z+b*20);if(!occupied.has(k))occupied.set(k,[]);
   occupied.get(k).push({x,z,radius});
  }
 }
 function place(type,x,z,scale,seed,stable=false,sourceTree=null){
  if(nearest(x,z,type==='house'?20:7)||!clearance(x,z))return;
  const bounds=treeBounds[type],habitat=region==='coast'?(coastHabitat?.at(x,z)??0):0;
  if(region==='coast'&&type==='shrub'){if([1,7,8,9,10].includes(habitat))return false;const gx=Math.floor(x/4),gz=Math.floor(z/4);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if((lowShrubs.get(`${gx+a}:${gz+b}`)??[]).some(p=>Math.hypot(p.x-x,p.z-z)<p.width*.55+1.6*scale)){habitatStats.lowPlantOverlapSuppressed++;return false;}}
  if(bounds&&region==='coast'&&!sourceTree&&((!stable&&(coastHabitat?[4,5,6].includes(habitat):coastPilotOwns(x,z,terrainOrigin)))||[1,2,3,7,8,9,10].includes(habitat)))return false;
  const y=ground(x,z);if(!Number.isFinite(y))return false;
  let style=null,radius=0,widthScale=scale,heightScale=scale;
  if(bounds){style=region==='coast'?genericTreeStyle({x,z,origin:terrainOrigin,kind:type,region,y,habitat}):{type:null,height:bounds.height*scale,width:bounds.width*scale,age:'legacy',angle:rand(seed,17)*Math.PI*2,tint:.82+.28*rand(seed,21)};
   if(sourceTree){style={...style,height:sourceTree.height,width:sourceTree.width};}
   widthScale=style.width/bounds.width;heightScale=style.height/bounds.height;radius=bounds.clearanceRadius!=null?bounds.clearanceRadius*scale:Math.max(bounds.radius*widthScale,style.width*Math.SQRT1_2);
   if(y>treeLine||nearest(x,z,3.5+radius))return false;
   for(let j=0;j<12;j++){const a=j*Math.PI/6,px=x+radius*Math.cos(a),pz=z+radius*Math.sin(a),h=region==='coast'?(coastHabitat?.at(px,pz)??0):0;if(!clearance(px,pz)||(sourceTree?[0,6,12,13,14].includes(coastSourceTreeClass?.(px,pz)??0):[1,2,7,8,9,10].includes(h)))return false;}
   const gx=Math.floor(x/4),gz=Math.floor(z/4);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if((treeRoots.get(`${gx+a}:${gz+b}`)??[]).some(p=>Math.hypot(p.x-x,p.z-z)<2))return false;
  }
  // New forest owns only its actual placed crown neighbourhood; preserve
  // all unsupported old trees/buildings elsewhere, no global clearing.
  if(sourceTreeCoverage&&['pine','broad'].includes(type)&&sourceTreeCoverage(x,z)){sourceCoverageTrees++;return;}
  if(sourceForestExcludes&&['pine','broad','house'].includes(type)&&sourceForestExcludes(x,z,bounds?radius:(type==='house'?5.4:type==='broad'?4.2:2.5)*scale)){sourceForestSuppressed[type==='house'?'houses':'trees']++;return;}
  if((occupied.get(occupancyKey(x,z))??[]).some(p=>Math.hypot(p.x-x,p.z-z)<(type==='house'?14:bounds?Math.max(8,p.radius+radius+2):8)))return false;

  const slope=Math.hypot(ground(x+4,z)-ground(x-4,z),ground(x,z+4)-ground(x,z-4))/8;
  if(slope>(type==='house'?.17:type==='rock'?2:.68))return;
  if(region==='coast'&&y<.7&&type!=='rock')return;
  if(type==='house'){if(y>1700)return;reserveHouse(x,z,5.4*scale);}
  const tx=Math.floor(x/cell),tz=Math.floor(z/cell),key=tx+':'+tz;
  if(!tiles.has(key))tiles.set(key,{x:(tx+.5)*cell,z:(tz+.5)*cell,types:{}});
  const types=tiles.get(key).types;
    if(bounds){const key=`${Math.floor(x/4)}:${Math.floor(z/4)}`;if(!treeRoots.has(key))treeRoots.set(key,[]);treeRoots.get(key).push({x,z});habitatStats.placed++;const species=style.type??type;habitatStats.types[species]=(habitatStats.types[species]??0)+1;habitatStats.ages[style.age]=(habitatStats.ages[style.age]??0)+1;}
  (types[type]??=[]).push({x,y,z,scale,widthScale,heightScale,style,stable,sourceId:sourceTree?.id??null,angle:style?.angle??rand(seed,17)*Math.PI*2,tint:style?.tint??(.82+.28*rand(seed,21))});return true;
 }
 // Scattered small settlements provide scale without claiming mapped buildings.
 for(let i=20;i<limit;i+=65+Math.floor(rand(i,41)*75)){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(limit-1,i+1)];
  const len=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=-(b.z-a.z)/len,nz=(b.x-a.x)/len,side=rand(i,42)<.5?-1:1;
  const off=side*(30+rand(i,43)*60),cx=p.x+nx*off,cz=p.z+nz*off;
  for(let k=0;k<1+Math.floor(rand(i,44)*3);k++){
   const a=rand(i,k,45)*Math.PI*2,r=k*17;
   place('house',cx+Math.cos(a)*r,cz+Math.sin(a)*r,.78+rand(i,k,46)*.30,i*29+k);
  }
 }
 // Dedicated exact BGT anchors already pass the fine-source root, ground and
 // envelope planner; use the shared broadleaf proxy/LOD without changing any
 // generic forest gate. Only the exact source-owned 2 m root can suppress a duplicate.
 if(region==='coast'&&coastSourceTreeClass)for(const p of coastSourceTrees){if(place('broad',p.x,p.z,1,Math.round(p.x*19+p.z*31),true,p))habitatStats.coastSourceTrees=(habitatStats.coastSourceTrees??0)+1;}
 // Stable mapped coast pilot owns only generic trees. Preserve original houses,
 // source forests, shrub/rock positions and their deterministic random draws.
 if(region==='coast'&&terrainOrigin)for(const p of coastalTreeCandidates(terrainOrigin,points,coastHabitat)){if(!nearest(p.x,p.z,175))continue;if(place('broad',p.x,p.z,1,p.seed,true))habitatStats.coastStable++;else habitatStats.coastRejected++;}
 // Cluster spacing and side vary with the station to avoid a regular avenue.
 for(let i=0;i<limit;i+=7+Math.floor(rand(i,34)*7)){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(limit-1,i+1)];
  const d=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=-(b.z-a.z)/d,nz=(b.x-a.x)/d;
  const side=rand(i,1)<.5?-1:1,off=side*(15+rand(i,2)*150);
  const cx=p.x+nx*off,cz=p.z+nz*off,alt=ground(cx,cz);
  const forest=alt<treeLine&&rand(i,3)<(region==='coast'?.62:.78);
  const count=forest?3+Math.floor(rand(i,4)*7):2+Math.floor(rand(i,4)*4);
  for(let k=0;k<count;k++){
   const angle=rand(i,k,5)*Math.PI*2,r=Math.sqrt(rand(i,k,6))*(forest?22:14);
   const x=cx+Math.cos(angle)*r,z=cz+Math.sin(angle)*r;
   const kind=forest?(region==='coast'||alt<850&&rand(i,k,7)<.3?'broad':'pine'):(alt>1800?'rock':'shrub');
   place(kind,x,z,kind==='rock'?.55+rand(i,k,8)*2.1: .63+rand(i,k,8)*.70,i*17+k);
  }
  const near=side*(12+rand(i,9)*22);
  place(alt>1800?'rock':'shrub',p.x+nx*near,p.z+nz*near,.35+rand(i,10)*.65,i*19);
 }
 const dummy=new THREE.Object3D(),tint=new THREE.Color(),chunks=[],sourceBundles=[],sourceProxyRows=[];
 for(const tile of tiles.values()){
  const chunk=new THREE.Group();chunk.position.set(tile.x,0,tile.z);
  for(const [type,items] of Object.entries(tile.types)){
   // Each tile keeps a stable, spatially mixed subset at lower settings.
   if(registerDensity&&type!=='house')items.sort((a,b)=>rand(a.x*10,a.z*10)-rand(b.x*10,b.z*10));
   const mesh=new THREE.InstancedMesh(geometries[type],material,items.length);mesh.userData.sceneryType=type;const sourceIndices=items.flatMap((p,i)=>p.sourceId?[i]:[]),sourceFade=sourceIndices.length?attachSourceHighTreeFade(THREE,mesh,sourceIndices):null;if(sourceFade)sourceBundles.push(sourceFade);
   items.forEach((p,i)=>{
    dummy.position.set(p.x-tile.x,p.y-.10,p.z-tile.z);dummy.rotation.set(0,p.angle,0);
    if(type==='rock')dummy.scale.set(p.scale*1.5,p.scale*.85,p.scale);
    else if(p.style)dummy.scale.set(p.widthScale,p.heightScale,p.widthScale);
    else dummy.scale.setScalar(p.scale);
    // The fallback matrix is tile-local. Nearby replacements use world coordinates.
    if(type==='broad'||(type==='pine'&&!sellaPine)){
     const pine=type==='pine';
     nearTreeLOD?.addEntry({mesh,index:i,worldPosition:[p.x,p.y-.10,p.z],
       rotation:dummy.quaternion,width:region==='coast'?p.style.width:(pine?4.7:7.3)*p.scale,height:region==='coast'?p.style.height:(pine?9.6:8.9)*p.scale,...(region==='coast'?{region,type:p.style.type,biome:'coastal'}:{}),
       sourceKind:pine?'exact-pine':'exact-broadleaf',tint:[p.tint,p.tint,p.tint],...(p.sourceId?{owner:p.sourceId,minDetail:80,presentation:sourceFade.presentation(i)}:{})});
    }
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(p.sourceId){const original=new THREE.Matrix4();mesh.getMatrixAt(i,original);sourceProxyRows.push({id:p.sourceId,mesh,index:i,original:original.elements.slice(),fade:sourceFade});}tint.setRGB(p.tint,p.tint,p.tint);mesh.setColorAt(i,tint);
   });
   mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=detail>=55&&type!=='shrub';
   if(type==='rock'||type==='shrub')roadsideDetail?.add(mesh,type==='rock'?'stone':'scrub');
   mesh.computeBoundingSphere();chunk.add(mesh);
   if(type!=='house')registerDensity?.(mesh,type==='broad'||type==='pine'?'tree':'scenery');
  }
  group.add(chunk);chunks.push({chunk,x:tile.x,z:tile.z});
 }
 let lastX=Infinity,lastZ=Infinity;
 function update(x,z){
  if(Math.hypot(x-lastX,z-lastZ)<80)return;
  lastX=x;lastZ=z;
  const radius=detail>=65?1900:1200;
  for(const item of chunks)item.chunk.visible=Math.hypot(item.x-x,item.z-z)<radius+cell;
 }
 function auditSourceHighTrees(){return sourceProxyRows.map(p=>{const matrix=new THREE.Matrix4();p.mesh.getMatrixAt(p.index,matrix);return {id:p.id,fade:p.fade.fadeAt(p.index),matrix:matrix.elements.slice(),original:p.original.slice()};});}
 function disposeSourceHighTrees(){for(const p of sourceProxyRows)nearTreeLOD?.removeOwner?.(p.id);for(const b of sourceBundles)b.dispose();sourceBundles.length=0;sourceProxyRows.length=0;}
 return {group,update,auditSourceHighTrees,disposeSourceHighTrees,auditHabitats:()=>[...tiles.values()].flatMap(t=>Object.values(t.types).flatMap(rows=>rows.filter(p=>p.style).map(p=>({x:p.x,y:p.y,z:p.z,type:p.style.type,width:p.style.width,height:p.style.height,stable:p.stable,sourceId:p.sourceId})))),stats:{chunks:chunks.length,representative:true,habitat:habitatStats,...(sourceForestExcludes?{sourceForestSuppressed}:{}),...(sourceTreeCoverage?{sourceCoverageTrees}:{})}};
}
