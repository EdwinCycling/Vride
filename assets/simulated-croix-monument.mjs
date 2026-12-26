// Actual virtual ride audit. The original source-model anchor is *not* in
// the shared Lambert frame: use the mapped OSM node, not its local XZ.
import {makeCroixMonument,monumentStoneTexture,CROIX_MONUMENT_ORIGINAL,CROIX_MONUMENT_LICENSE} from './beta-route-packages/france/croix/summit-monument.mjs';
export const CROIX_SOURCE=Object.freeze({id:'2321104224',version:4,timestamp:'2026-02-10T12:14:02Z',latitude:45.2277116,longitude:6.2030793,lambert93:[951305.8338303133,6463806.765138797],osm:'https://www.openstreetmap.org/node/2321104224',sourceOffer:'https://api.openstreetmap.org/api/0.6/node/2321104224',osmLicense:'https://www.openstreetmap.org/copyright',heritage:'https://pop.culture.gouv.fr/notice/merimee/PA73000006',modelReference:CROIX_MONUMENT_ORIGINAL,modelLicense:CROIX_MONUMENT_LICENSE});
export function planSimulatedCroixMonument({origin,nearest,ground,clearance,road,stations}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const [e,n]=CROIX_SOURCE.lambert93,x=e-origin[0],z=origin[1]-n,near=nearest(x,z,75);if(!near||near.d>60||!Number.isFinite(near.segmentProgressMeters))return null;
 // Nearest index reuses its result; copy scalars before querying candidates.
 const anchorM=near.segmentProgressMeters,anchorDistanceM=near.d;
 const ring=Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return [x+.96*Math.cos(a),z+.96*Math.sin(a)];}),samples=[[x,z],...ring],ys=samples.map(p=>ground(...p));
 if(!ys.every(Number.isFinite)||Math.max(...ys)-Math.min(...ys)>.50||samples.some(p=>!clearance(...p,1.3)||(nearest(...p,8)?.d??Infinity)<6.5))return null;
 const baseY=Math.max(...ys)+.025;
 // A direction-facing identification board is authored scenery only, not a
 // surveyed roadside sign. Avoid the exact monument and the generated cut.
 let sign=null;
 if(road?.length&&stations&&anchorM>=24){
  const at=s=>{const r=stations.rowAtStation(s),i=Math.floor(r),j=Math.min(road.length-1,i+1),t=r-i;return road[i].map((v,k)=>v+(road[j][k]-v)*t);};
  search:for(const before of [40,55,28,75,90,22]){const station=anchorM-before;if(station<3||station>stations.lengthM-3)continue;const p=at(station),a=at(station-2),b=at(station+2),run=Math.hypot(b[0]-a[0],b[2]-a[2]);if(run<.1)continue;const tx=(b[0]-a[0])/run,tz=(b[2]-a[2])/run,nx=-tz,nz=tx;
   for(const side of [1,-1])for(const offset of [7,9,12,15,19]){const px=p[0]+nx*offset*side,pz=p[2]+nz*offset*side,y=ground(px,pz),foot=[-1.0,1.0].map(k=>[px+nx*k,pz+nz*k]),edge=[-1.45,0,1.45].map(k=>[px+nx*k,pz+nz*k]);if(!Number.isFinite(y)||Math.abs(y-p[1])>2.2||Math.hypot(px-x,pz-z)<10||edge.some(q=>!clearance(...q,.7)||(nearest(...q,8)?.d??Infinity)<5.5))continue;const heights=foot.map(q=>ground(...q));if(!heights.every(Number.isFinite)||Math.max(...heights)-Math.min(...heights)>.6)continue;sign={x:px,z:pz,stationM:station,yaw:Math.atan2(-tx,-tz),supports:foot.map((q,i)=>[q[0],heights[i],q[1]]),authored:true};break search;}
  }
 }
 return {x,z,anchorM,anchorDistanceM,baseY,groundY:ys[0],ring:ring.map(([x,z],i)=>({x,z,y:ys[i+1]})),maxFoundationM:baseY-Math.min(...ys)+.04,source:CROIX_SOURCE,sign,excludes:(x1,z1)=>Math.hypot(x1-x,z1-z)<9||!!sign&&Math.hypot(x1-sign.x,z1-sign.z)<5,visualOnly:true};
}
export function mountSimulatedCroixMonument(THREE,scene,plan,document){
 if(!plan)return null;
 // Keep the existing authored licensed geometry unchanged, translation only.
 // Its old local anchor/height belongs to another QA frame and must not be used.
 const marker=makeCroixMonument(THREE,{ground:()=>plan.baseY,makeStoneTexture:kind=>monumentStoneTexture(THREE,kind,document)});marker.position.set(plan.x,plan.baseY,plan.z);marker.userData={...marker.userData,sourceNode:CROIX_SOURCE.id,exactHorizontalMappedPoint:true,illustrativeForm:true};scene.add(marker);
 const verts=[],ix=[],N=plan.ring.length;for(const p of plan.ring)verts.push(p.x,p.y-.04,p.z,p.x,plan.baseY+.012,p.z);
 for(let i=0;i<N;i++){const a=i*2,b=((i+1)%N)*2;ix.push(a,b,a+1,b,b+1,a+1);}
 // The small visually merging foundation is authored only to the actual
 // rendered ground. Top is embedded inside the model's bottom plinth.
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geometry.setIndex(ix);geometry.computeVertexNormals();geometry.computeBoundingSphere();const foundation=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x797970,roughness:.96,side:THREE.DoubleSide}));foundation.name='Virtual Croix de Fer terrain-fitting plinth';foundation.receiveShadow=true;scene.add(foundation);
 let signGroup=null;
 if(plan.sign){const p=plan.sign,canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;const c=canvas.getContext('2d');c.fillStyle='#153650';c.fillRect(0,0,768,256);c.strokeStyle='#fff';c.lineWidth=9;c.strokeRect(9,9,750,238);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='bold 64px Arial';c.fillText('COL DE LA',384,77);c.font='bold 78px Arial';c.fillText('CROIX DE FER',384,175);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;signGroup=new THREE.Group();signGroup.name='Authored Croix de Fer pass identification board';signGroup.userData={visualOnly:true,authored:true,collision:false};scene.add(signGroup);const board=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.93),new THREE.MeshStandardMaterial({map:tex,roughness:.7,side:THREE.DoubleSide}));board.position.set(p.x,Math.max(...p.supports.map(q=>q[1]))+2.05,p.z);board.rotation.y=p.yaw;signGroup.add(board);const pole=new THREE.MeshStandardMaterial({color:0x858d90,roughness:.8});for(const [x,y,z] of p.supports){const top=board.position.y-.28,h=top-y+.025,m=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,h,8),pole);m.position.set(x,y-.025+h/2,z);m.castShadow=true;signGroup.add(m);}}
 return {marker,foundation,signGroup,stats:{grounded:true,markerMeshes:marker.children.length,markerTriangles:marker.children.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0),visibilityRadiusM:1400,foundationTriangles:ix.length/3,sourceNode:CROIX_SOURCE.id,authoredSign:!!signGroup,visualOnly:true,collision:false},update(x,z){marker.visible=foundation.visible=Math.hypot(x-plan.x,z-plan.z)<1400;if(signGroup)signGroup.visible=Math.hypot(x-plan.sign.x,z-plan.sign.z)<1400;}};
}
