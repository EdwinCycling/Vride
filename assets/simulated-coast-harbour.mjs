import {SIMULATED_COAST_HARBOUR_SOURCE as source} from './simulated-coast-harbour-source.mjs?v=1';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const extent=positions=>{let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity;for(let i=0;i<positions.length;i+=3){minX=Math.min(minX,positions[i]);maxX=Math.max(maxX,positions[i]);minY=Math.min(minY,positions[i+1]);minZ=Math.min(minZ,positions[i+2]);maxZ=Math.max(maxZ,positions[i+2]);}return {minX,maxX,minZ,maxZ,minY};};

// Approximate position fit from the public RD route axis and the held visual
// harbour preview. Keep source XY and building form, ground their *visual*
// foundation on this virtual course; no measured road, water or bridge copied.
export function planSimulatedCoastHarbour({origin,road,stations,nearest,ground,clearance}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!road?.length||!stations||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const center=[source.originRD[0]-origin[0],origin[1]-source.originRD[1]],near=nearest(...center,30);
 if(!near||near.d>10||!Number.isFinite(near.segmentProgressMeters))return null;
 const anchorM=near.segmentProgressMeters,buildingPlans=[];
 for(const b of source.buildings){
  const positions=b.triangles.map((v,i)=>i%3===0?v+center[0]:i%3===2?v+center[1]:v),bounds=extent(positions),samples=[];
  // Conservative bounding rectangle: even a concave building could contain a
  // road through the polygon. Do not mount if any sampled footprint is unsafe.
  const nx=Math.max(1,Math.ceil((bounds.maxX-bounds.minX)/1.5)),nz=Math.max(1,Math.ceil((bounds.maxZ-bounds.minZ)/1.5));
  let valid=true;
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
   const x=bounds.minX+(bounds.maxX-bounds.minX)*i/nx,z=bounds.minZ+(bounds.maxZ-bounds.minZ)*j/nz,y=ground(x,z);
   const q=nearest(x,z,8);if(!Number.isFinite(y)||(q?.d??Infinity)<7||!clearance(x,z,1.2))valid=false;
   samples.push(y);
  }
  if(!valid||Math.max(...samples)-Math.min(...samples)>3.5)continue;
  const liftY=Math.max(...samples)-bounds.minY+.03;
  for(let i=1;i<positions.length;i+=3)positions[i]+=liftY;
  const foundation=[];let maxFoundationM=0;
  for(const [a,c] of b.foundationEdges){
   const ax=a[0]+center[0],az=a[2]+center[1],bx=c[0]+center[0],bz=c[2]+center[1],ay=a[1]+liftY,by=c[1]+liftY,ag=ground(ax,az),bg=ground(bx,bz);
   if(![ay,by,ag,bg].every(Number.isFinite)||ay<ag||by<bg){valid=false;break;}
   maxFoundationM=Math.max(maxFoundationM,ay-ag,by-bg);
   foundation.push(ax,ag-.04,az,bx,bg-.04,bz,ax,ay,az,bx,bg-.04,bz,bx,by,bz,ax,ay,az);
  }
  if(!valid||!foundation.length||maxFoundationM>4.5)continue;
  buildingPlans.push({id:b.id,positions,colors:b.colors,foundation,bounds,maxFoundationM,liftY});
 }
 const at=s=>{const r=stations.rowAtStation(s),i=Math.floor(r),j=Math.min(road.length-1,i+1),t=r-i;return road[i].map((v,k)=>v+(road[j][k]-v)*t);};
 let sign=null;
 // One authored identification sign before the mapped harbour approach in
 // each ride direction. Its exact position is NOT a mapped Dutch road sign.
 for(const before of [32,45,20,60]){
  const s=Math.max(2,Math.min(stations.lengthM-2,anchorM-before)),p=at(s),a=at(s-2),b=at(s+2),run=Math.hypot(b[0]-a[0],b[2]-a[2]);if(run<.01)continue;
  const tx=(b[0]-a[0])/run,tz=(b[2]-a[2])/run,nx=-tz,nz=tx;
  signSearch:for(const side of [1,-1])for(const offset of [7.6,9,11,13,16]){
   const x=p[0]+nx*offset*side,z=p[2]+nz*offset*side,y=ground(x,z),supports=[-1.1,1.1].map(k=>[x+nx*k,z+nz*k]);
   const edges=[-1.7,0,1.7].map(k=>[x+nx*k,z+nz*k]);
   if(!Number.isFinite(y)||Math.abs(y-p[1])>2.5||edges.some(q=>!clearance(...q,.7)||(nearest(...q,8)?.d??Infinity)<5.5)||buildingPlans.some(b=>x>b.bounds.minX-5&&x<b.bounds.maxX+5&&z>b.bounds.minZ-5&&z<b.bounds.maxZ+5))continue;
   const ys=supports.map(q=>ground(...q));if(!ys.every(Number.isFinite)||Math.max(...ys)-Math.min(...ys)>.6)continue;
   sign={x,z,y,yaw:Math.atan2(-tx,-tz),supports:supports.map((q,i)=>[q[0],ys[i],q[1]]),stationM:s,authored:true};break signSearch;
  }
  if(sign)break;
 }
 const excludes=(x,z)=>dist([x,z],center)<150&&(buildingPlans.some(b=>x>=b.bounds.minX-6&&x<=b.bounds.maxX+6&&z>=b.bounds.minZ-6&&z<=b.bounds.maxZ+6)||!!sign&&Math.hypot(x-sign.x,z-sign.z)<5);
 return {center,anchorM,buildings:buildingPlans,sign,excludes,stats:{sourceBuildings:source.buildings.length,mountedBuildings:buildingPlans.length,authoredSign:!!sign,alignmentResidualM:source.maxAlignmentResidualM,visualOnly:true,sourceRoadSupport:false,sourceWaterRetained:false,sourceKind:'public-preview-building-geometry-grounded-on-virtual-harbour'}};
}

export function mountSimulatedCoastHarbour(THREE,scene,plan,document){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Scheveningen harbour – virtual source context';group.userData={visualOnly:true,collision:false};scene.add(group);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,side:THREE.DoubleSide}),foundationMat=new THREE.MeshStandardMaterial({color:0x77746b,roughness:.98,side:THREE.DoubleSide});
 // Representative brick and sash windows on *vertical* source faces only.
 // No change to source geometry or assertion of the actual mapped facade.
 let facadeMap=null,facadeMat=null;
 if(document){
  const c=document.createElement('canvas');c.width=512;c.height=384;const ctx=c.getContext('2d');
  ctx.fillStyle='#a18b79';ctx.fillRect(0,0,512,384);
  for(let row=0;row<24;row++)for(let col=-1;col<16;col++){
   const shade=(row*53+col*37+911)%31,x=col*36+(row%2)*18,y=row*16;
   ctx.fillStyle=`rgb(${147+shade},${99+Math.floor(shade*.65)},${77+Math.floor(shade*.48)})`;ctx.fillRect(x+1,y+1,34,14);
   ctx.fillStyle='rgba(255,235,215,.12)';ctx.fillRect(x+2,y+2,32,1);
  }
  for(const x of [70,326]){
   ctx.fillStyle='#4b4339';ctx.fillRect(x-9,76,134,193);ctx.fillStyle='#d5ccba';ctx.fillRect(x-5,80,126,185);
   ctx.fillStyle='#263a42';ctx.fillRect(x+4,89,108,167);const g=ctx.createLinearGradient(x,90,x+110,250);g.addColorStop(0,'#91a7ad');g.addColorStop(.55,'#566e79');g.addColorStop(1,'#344e5b');ctx.fillStyle=g;ctx.fillRect(x+7,93,102,159);
   ctx.fillStyle='#d7cfbf';ctx.fillRect(x+56,90,4,164);ctx.fillRect(x+5,158,106,4);ctx.fillStyle='#c2b9a7';ctx.fillRect(x-10,263,136,9);
  }
  facadeMap=new THREE.CanvasTexture(c);facadeMap.colorSpace=THREE.SRGBColorSpace;facadeMap.wrapS=facadeMap.wrapT=THREE.RepeatWrapping;facadeMap.anisotropy=4;
  facadeMat=new THREE.MeshStandardMaterial({map:facadeMap,roughness:.88,side:THREE.DoubleSide});
 }
 for(const p of plan.buildings){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p.positions,3));geometry.setAttribute('color',new THREE.Uint8BufferAttribute(p.colors,3,true));geometry.computeVertexNormals();
  if(facadeMat){
   const pos=geometry.attributes.position,normal=geometry.attributes.normal,uv=new Float32Array(pos.count*2),base=p.bounds.minY+p.liftY;let start=0,previous=-1;
   for(let i=0;i<pos.count;i+=3){
    const wall=Math.abs(normal.getY(i))<.28,kind=wall?1:0;let ux=normal.getZ(i),uz=-normal.getX(i);if(ux<0){ux=-ux;uz=-uz;}
    for(let j=i;j<i+3;j++){uv[j*2]=((pos.getX(j)-p.bounds.minX)*ux+(pos.getZ(j)-p.bounds.minZ)*uz)/5;uv[j*2+1]=(pos.getY(j)-base)/3.2;}
    if(kind!==previous){if(previous>=0)geometry.addGroup(start,i-start,previous);start=i;previous=kind;}
   }
   geometry.addGroup(start,pos.count-start,previous);geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  }
  const mesh=new THREE.Mesh(geometry,facadeMat?[material,facadeMat]:material);mesh.name=p.id;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p.foundation,3));g.computeVertexNormals();const base=new THREE.Mesh(g,foundationMat);base.receiveShadow=true;group.add(base);
 }
 let map=null,signMat=null,signPoleMat=null;
 if(plan.sign&&document){
  const p=plan.sign,canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#135287';ctx.fillRect(0,0,768,256);ctx.strokeStyle='#ffffff';ctx.lineWidth=10;ctx.strokeRect(10,10,748,236);ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 64px Arial, sans-serif';ctx.fillText('SCHEVENINGEN',384,93);ctx.font='bold 66px Arial, sans-serif';ctx.fillText('HAVEN',384,180);
  map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;signMat=new THREE.MeshStandardMaterial({map,roughness:.65,side:THREE.DoubleSide});signPoleMat=new THREE.MeshStandardMaterial({color:0x90979b,roughness:.8});
  const board=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1.07),signMat);board.name='Authored harbour identification sign';board.position.set(p.x,Math.max(...p.supports.map(q=>q[1]))+2.35,p.z);board.rotation.y=p.yaw;group.add(board);
  for(const [x,y,z] of p.supports){const top=board.position.y-.3,height=top-y,mesh=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,height,8),signPoleMat);mesh.position.set(x,y+height/2,z);mesh.castShadow=true;group.add(mesh);}
 }
 return {group,stats:{...plan.stats,representativeFacades:!!facadeMat},update(x,z){group.visible=dist([x,z],plan.center)<1000;},dispose(){scene.remove(group);group.traverse(o=>o.geometry?.dispose());material.dispose();foundationMat.dispose();facadeMat?.dispose();facadeMap?.dispose();map?.dispose();signMat?.dispose();signPoleMat?.dispose();}};
}
