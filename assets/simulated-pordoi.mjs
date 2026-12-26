import {SIMULATED_PORDOI_SOURCE as source} from './simulated-pordoi-source.mjs?v=1';
import {mountCablewayLandmark} from './beta-route-packages/sellaronda/pordoi-scenery.mjs';
const finite=Number.isFinite;
export function planSimulatedPordoi({origin,road,stations,nearest,ground,clearance}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(finite)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const mesh=source.station.authoredRoofModel,P=mesh.pointsENZMaxNeighbourDistM;
 const toXZ=(e,n)=>[e-origin[0],origin[1]-n];
 const coords=P.map(p=>toXZ(p[0],p[1]));
 const bounds={minX:Math.min(...coords.map(p=>p[0])),maxX:Math.max(...coords.map(p=>p[0])),minZ:Math.min(...coords.map(p=>p[1])),maxZ:Math.max(...coords.map(p=>p[1]))};
 const center=[(bounds.minX+bounds.maxX)/2,(bounds.minZ+bounds.maxZ)/2],anchor=nearest(...center,90);
 if(!anchor||anchor.d>75||!finite(anchor.segmentProgressMeters))return null;
 // Road index reuses its nearest-result object; capture the scalar before later queries.
 const anchorM=anchor.segmentProgressMeters;
 const terrain=coords.map(p=>ground(...p)),distances=coords.map(p=>nearest(...p,30)?.d??Infinity);
 const minGap=Math.min(...P.map((p,i)=>p[2]-terrain[i]));
 // Keep the relative historical roof shape and source EN footprint. Shift
 // only visual roof vertically to fit this simulated terrain, never road Z.
 const shift=Math.max(0,2.6-minGap),maxHeight=Math.max(...P.map((p,i)=>p[2]+shift-terrain[i]));
 let station=null;
 if(terrain.every(finite)&&coords.every(p=>clearance(...p,1.3))&&Math.min(...distances)>=6.5&&shift<=15&&maxHeight<=25&&Math.max(...terrain)-Math.min(...terrain)<=9){
  station={...source.station,authoredRoofModel:{...mesh,pointsENZMaxNeighbourDistM:P.map(p=>[p[0],p[1],p[2]+shift,p[3]])}};
 }
 const inStation=(x,z,pad=3)=>!!station&&x>=bounds.minX-pad&&x<=bounds.maxX+pad&&z>=bounds.minZ-pad&&z<=bounds.maxZ+pad;
 let sign=null;
 if(road?.length&&stations){
  const at=s=>{const r=stations.rowAtStation(s),i=Math.floor(r),j=Math.min(road.length-1,i+1),t=r-i;return road[i].map((v,k)=>v+(road[j][k]-v)*t);};
  for(const before of [40,55,25,70,95]){
   const s=Math.max(2,Math.min(stations.lengthM-2,anchorM-before)),p=at(s),a=at(s-2),b=at(s+2),run=Math.hypot(b[0]-a[0],b[2]-a[2]);if(run<.01)continue;
   const tx=(b[0]-a[0])/run,tz=(b[2]-a[2])/run,nx=-tz,nz=tx;
   signSearch:for(const side of [1,-1])for(const offset of [7,8.5,10,12,16]){
    const x=p[0]+nx*offset*side,z=p[2]+nz*offset*side,y=ground(x,z),supports=[-1.05,1.05].map(k=>[x+nx*k,z+nz*k]);
    const edges=[-1.7,0,1.7].map(k=>[x+nx*k,z+nz*k]);
    if(!finite(y)||Math.abs(y-p[1])>2.3||inStation(x,z,5)||edges.some(q=>!clearance(...q,.7)||(nearest(...q,8)?.d??Infinity)<5.5))continue;
    const ys=supports.map(q=>ground(...q));if(!ys.every(finite)||Math.max(...ys)-Math.min(...ys)>.7)continue;
    sign={x,z,y,yaw:Math.atan2(-tx,-tz),supports:supports.map((q,i)=>[q[0],ys[i],q[1]]),stationM:s,authored:true};break signSearch;
   }
   if(sign)break;
  }
 }
 const rocks=[];
 for(const r of source.landcover.points){
  const [x,z]=toXZ(source.originEN[0]+r.x,source.originEN[1]-r.z),y=ground(x,z),q=nearest(x,z,105),height=Math.max(.35,Math.min(3.2,r.heightAuthoredM)),radius=height*.73,roadDistance=q?.d;
  if(!finite(roadDistance)||roadDistance<Math.max(7,5+radius)||roadDistance>100||!finite(y)||!clearance(x,z,radius+1.5)||inStation(x,z,radius+2)||(sign&&Math.hypot(x-sign.x,z-sign.z)<radius+3))continue;
  const samples=[[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]].map(([dx,dz])=>ground(x+dx,z+dz));
  if(!samples.every(finite)||Math.max(...samples)-Math.min(...samples)>height*.7)continue;
  // Embed the lowest rock face slightly across varying terrain: no floating base.
  rocks.push({x,y,z,baseY:Math.min(...samples)-.04,height,radius,rotation:r.rotation,sourcePolygonId:r.sourcePolygonId,photoRgb:r.photoRgb,minClearance:roadDistance-radius});
 }
 return {center,bounds,anchorM,station,rocks,sign,origin,ground,stationShiftM:shift,stationMinRoadM:Math.min(...distances),stationMaxHeightM:maxHeight,stationMinRoofGroundM:minGap+shift,excludes:(x,z)=>inStation(x,z,5)||!!sign&&Math.hypot(x-sign.x,z-sign.z)<5||rocks.some(r=>Math.hypot(x-r.x,z-r.z)<r.radius+2),stats:{footprintFeatureId:source.station.featureId,mountedStation:!!station,authoredSign:!!sign,sourceRockCandidates:source.landcover.points.length,mountedRocks:rocks.length,visualOnly:true,sourceRoadSupport:false,representativeRoof:true}};
}
export function mountSimulatedPordoi(THREE,scene,plan){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Sass Pordoi - source aligned virtual scenery';scene.add(group);let architecture=null;
 if(plan.station){architecture=mountCablewayLandmark(THREE,group,plan.station,{originE:plan.origin[0],originN:plan.origin[1]},plan.ground);}
 if(plan.sign){
  const p=plan.sign,canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#153e64';ctx.fillRect(0,0,768,256);ctx.strokeStyle='#fff';ctx.lineWidth=9;ctx.strokeRect(9,9,750,238);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 80px Arial';ctx.fillText('PASSO PORDOI',384,91);ctx.font='bold 48px Arial';ctx.fillText('FUNIVIA SASS PORDOI',384,185);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const mat=new THREE.MeshStandardMaterial({map:texture,roughness:.7,side:THREE.DoubleSide}),poleMat=new THREE.MeshStandardMaterial({color:0x858d90,roughness:.8});
  const board=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1.07),mat);board.name='Authored Pordoi identification sign';board.position.set(p.x,Math.max(...p.supports.map(q=>q[1]))+2.35,p.z);board.rotation.y=p.yaw;group.add(board);
  for(const [x,y,z] of p.supports){const top=board.position.y-.3,height=top-y,m=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,height,8),poleMat);m.position.set(x,y+height/2,z);m.castShadow=true;group.add(m);}
 }
 if(plan.rocks.length){
  const geometry=new THREE.IcosahedronGeometry(1,1),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+.09*Math.sin(x*11+y*7+z*13);p.setXYZ(i,x*f,y*f,z*f);}geometry.computeVertexNormals();geometry.computeBoundingBox();const min=geometry.boundingBox.min.y,max=geometry.boundingBox.max.y;
  const material=new THREE.MeshStandardMaterial({color:0xc2bdb2,roughness:.99,flatShading:true}),mesh=new THREE.InstancedMesh(geometry,material,plan.rocks.length),obj=new THREE.Object3D(),color=new THREE.Color();
  plan.rocks.forEach((r,i)=>{const sy=r.height/(max-min);obj.position.set(r.x,r.baseY-min*sy,r.z);obj.scale.set(r.radius*.93,sy,r.radius*.78);obj.rotation.set(0,r.rotation,0);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);const k=(i*17%13)/100;color.setRGB(.82+k,.8+k,.76+k);mesh.setColorAt(i,color);});mesh.name='Representative source-class Dolomite rocks';mesh.receiveShadow=true;mesh.castShadow=true;mesh.computeBoundingSphere();group.add(mesh);
 }
 return {group,stats:{...plan.stats,architecture:architecture?{...architecture,sourcePositionsChanged:plan.stationShiftM!==0,sourceFootprintRetained:true,virtualRoofShiftM:plan.stationShiftM}:null},update(x,z){group.visible=Math.hypot(x-plan.center[0],z-plan.center[1])<1550;}};
}
