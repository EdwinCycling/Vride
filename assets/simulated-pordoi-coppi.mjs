import {sellaWoodlandOutsideCut} from './simulated-sella-woodland.mjs';
// OSM node 796380013, v5, retrieved 2026-12-24: OpenStreetMap contributors / ODbL.
export const PORDOI_COPPI=Object.freeze({osmId:'796380013',osmVersion:5,name:'Fausto Coppi',latitude:46.4881476,longitude:11.8114128,epsg25832:Object.freeze([715767.4864898312,5152127.022279053]),osmSource:'https://www.openstreetmap.org/node/796380013',sourceLicence:'https://www.openstreetmap.org/copyright',tourismSource:'https://www.visitdolomitibellunesi.com/en/what-to-do/cycle-touring/climbs-giro-italia/pordoi-pass-giro-italia'});
const ORIGIN=[716527.4756763623,5155429.7860590685],finite=Number.isFinite;
// Authored interpretive footprint and facing, not a survey of the sculpture.
const nx=.8196043477125547,nz=.5729299374362258,ux=nz,uz=-nx,halfW=1.4,halfD=.6,radius=Math.hypot(halfW,halfD);
export function planPordoiCoppi({id,origin,nearest,ground,clearance,grid,cut,excluded=()=>false}){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!finite(v)||Math.abs(v-ORIGIN[i])>.001)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function'||!grid||!cut?.cells)return null;
 const [e,n]=PORDOI_COPPI.epsg25832,x=e-origin[0],z=origin[1]-n,q=nearest(x,z,60);if(!q||!finite(q.d)||q.d<10||q.d>35||!finite(q.segmentProgressMeters))return null;
 const stationM=q.segmentProgressMeters,centerRoadM=q.d,samples=[];
 if(!sellaWoodlandOutsideCut(x,z,radius+1,grid,cut))return null;
 for(const a of [-halfW,0,halfW])for(const b of [-halfD,0,halfD]){const xx=x+a*ux+b*nx,zz=z+a*uz+b*nz,y=ground(xx,zz),roadM=nearest(xx,zz,40)?.d;if(!finite(y)||!finite(roadM)||roadM<10||!clearance(xx,zz,1)||excluded(xx,zz,1))return null;samples.push({x:xx,y,z:zz,roadM});}
 const ys=samples.map(p=>p.y),lo=Math.min(...ys),hi=Math.max(...ys);if(hi-lo>.9)return null;
 return {...PORDOI_COPPI,x,z,y:hi,groundMinM:lo,groundMaxM:hi,groundReliefM:hi-lo,nx,nz,ux,uz,samples,stationM,centerRoadM,minRoadM:Math.min(...samples.map(s=>s.roadM)),visualOnly:true,physicalDimensionsAsserted:false,artworkReproduced:false,excludes:(xx,zz,pad=2)=>Math.hypot(xx-x,zz-z)<radius+pad};
}
// Original vRide interpretation: no downloaded images, textures or copied relief.
// A two-sided route-facing tablet is readable from either approach, not a replica.
export function mountPordoiCoppi(THREE,scene,plan,document){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Pordoi Fausto Coppi interpretive landmark';group.position.set(plan.x,plan.y,plan.z);group.rotation.y=Math.atan2(plan.nx,plan.nz);group.userData={osmId:plan.osmId,visualOnly:true,artworkReproduced:false};scene.add(group);
 const stone=new THREE.MeshStandardMaterial({color:0xb1aba0,roughness:.98}),bronze=new THREE.MeshStandardMaterial({color:0x485a51,metalness:.48,roughness:.74}),materials=[stone,bronze],geometries=[],textures=[];
 const add=(geometry,material,x,y,z)=>{geometries.push(geometry);const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.receiveShadow=true;group.add(m);return m;};
 const d=plan.groundReliefM+.07;add(new THREE.BoxGeometry(2.8,.12+d,1.2),stone,0,.06-d/2,0);add(new THREE.BoxGeometry(2.4,.74,.72),stone,0,.49,0);
 const shape=new THREE.Shape();shape.moveTo(-.87,0);shape.lineTo(-.9,1.1);shape.quadraticCurveTo(-.82,1.67,-.10,1.78);shape.quadraticCurveTo(.59,1.71,.85,1.45);shape.lineTo(.9,0);shape.closePath();add(new THREE.ExtrudeGeometry(shape,{depth:.20,bevelEnabled:true,bevelSegments:1,bevelSize:.035,bevelThickness:.025,steps:1,curveSegments:5}),bronze,0,.86,-.10);
 const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');ctx.clearRect(0,0,512,512);ctx.strokeStyle='#abc0a9';ctx.lineWidth=15;ctx.lineCap='round';ctx.lineJoin='round';for(const x of [125,387]){ctx.beginPath();ctx.arc(x,338,82,0,Math.PI*2);ctx.stroke();}ctx.beginPath();ctx.moveTo(125,338);ctx.lineTo(201,218);ctx.lineTo(283,338);ctx.lineTo(125,338);ctx.lineTo(283,338);ctx.lineTo(339,205);ctx.lineTo(387,338);ctx.moveTo(201,218);ctx.lineTo(328,218);ctx.moveTo(171,209);ctx.lineTo(228,209);ctx.moveTo(339,205);ctx.lineTo(362,166);ctx.lineTo(391,166);ctx.stroke();ctx.fillStyle='#ced5c5';ctx.textAlign='center';ctx.font='bold 47px Arial';ctx.fillText('FAUSTO COPPI',256,100,475);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;textures.push(tex);const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,side:THREE.FrontSide});materials.push(mat);
 const faceGeometry=new THREE.PlaneGeometry(1.48,1.48),front=add(faceGeometry,mat,0,1.66,.135),back=add(faceGeometry,mat,0,1.66,-.135);back.rotation.y=Math.PI;
 let enabled=true;return {group,stats:{osmId:plan.osmId,visualOnly:true,artworkReproduced:false,meshCount:5,groundReliefM:plan.groundReliefM,representativeDesign:'original two-faced bronze tablet and stone plinth'},update(x,z){group.visible=enabled&&Math.hypot(x-plan.x,z-plan.z)<650;},setEnabled(value){enabled=!!value;group.visible=enabled;},dispose(){group.removeFromParent();for(const g of new Set(geometries))g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}};
}
