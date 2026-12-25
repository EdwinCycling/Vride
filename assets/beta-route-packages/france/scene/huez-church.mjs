import {buildMappedRoofFacets} from '../sella/sella-roof-facets.mjs';
import {monumentStoneTexture} from '../croix/summit-monument.mjs';
export const HUEZ_CHURCH_ID='BATIMENT0000000301376433';
// Official source footprint and minimum roof elevation (IGN BD TOPO). Architectural
// cues: https://www.alpedhuez.com/fr/eglise-saint-ferreol/ — Romanesque square bell tower,
// stone spire, four pinnacles, arched openings. Tower proportions are representative,
// not surveyed dimensions. No source pixels or invented road/collision geometry.
const inside=([x,z],p)=>{let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;};
function edgeAxis(p){let best=0,u=[1,0];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],x=b[0]-a[0],z=b[1]-a[1],d=Math.hypot(x,z);if(d>best){best=d;u=[x/d,z/d];}}return u;}
export function planHuezChurch({route,landmark,source,terrainAt,roadClearance}){
 if(source?.id!==HUEZ_CHURCH_ID||landmark?.id!=='eglise-saint-ferreol-virage-7'||!source.footprintL93?.[0]?.[0]||typeof terrainAt!=='function'||typeof roadClearance!=='function')return null;
 const [oe,on]=route.originL93,ring=source.footprintL93[0][0].map(([e,n])=>[e-oe,on-n]);if(ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1])ring.pop();
 const grounds=ring.map(([x,z])=>terrainAt(x,z));if(grounds.some(y=>!Number.isFinite(y))||Math.max(...grounds)-Math.min(...grounds)>3||Math.abs(Math.min(...grounds)-source.sourceGroundM)>5)return null;
 const center=ring.reduce((a,p)=>[a[0]+p[0]/ring.length,a[1]+p[1]/ring.length],[0,0]);if(roadClearance(center[0],center[1])<7||ring.some(([x,z])=>roadClearance(x,z)<7))return null;
 const u=edgeAxis(ring),v=[-u[1],u[0]],half=1.35;
 const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
 let tower=null;
 for(let x=minX+1;x<maxX-1;x+=.25)for(let z=minZ+1;z<maxZ-1;z+=.25){const corners=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([i,j])=>[x+half*(i*u[0]+j*v[0]),z+half*(i*u[1]+j*v[1])]);if(corners.every(p=>inside(p,ring))&&corners.every(([xx,zz])=>Number.isFinite(terrainAt(xx,zz)))&&(!tower||z<tower[1]))tower=[x,z];}
 if(!tower)return null;
 const roofMin=Number(source.roofMinM);if(!Number.isFinite(roofMin)||roofMin-Math.max(...grounds)<3)return null;
 return {ring,grounds,center,tower,u,v,half,roofMin,eave:roofMin-2.1,towerTop:roofMin+.8,spireTop:roofMin+4.4,anchorM:route.direction==='reverse'?route.length-landmark.forwardStationM:landmark.forwardStationM,visualOnly:true,collision:false,authoredTower:true,sourceId:source.id};
}
function geometry(THREE,positions,uv,idx){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(idx)g.setIndex(idx);g.computeVertexNormals();return g;}
export function mountHuezChurch(THREE,scene,plan,document=null){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Église Saint-Ferréol, Virage 7';scene.add(group);group.userData={visualOnly:true,collision:false,sourceId:plan.sourceId,authoredDimensions:true};
 const map=document?monumentStoneTexture(THREE,'light',document):null;if(map){map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(2,2);}
 const stone=new THREE.MeshStandardMaterial({color:0xc9c0a9,roughness:.92,...(map?{map}:{})}),roof=new THREE.MeshStandardMaterial({color:0x5c5b53,roughness:.93}),dark=new THREE.MeshStandardMaterial({color:0x302b25,roughness:1});
 const add=(g,mat)=>{const o=new THREE.Mesh(g,mat);o.castShadow=true;o.receiveShadow=true;group.add(o);return o;};
 const {ring,grounds,center,u,v,half,tower,eave,roofMin,towerTop,spireTop}=plan;
 let pos=[],uv=[],idx=[],meters=0;
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length,a=ring[i],b=ring[j],d=Math.hypot(b[0]-a[0],b[1]-a[1]),k=pos.length/3;pos.push(a[0],grounds[i]-.10,a[1],b[0],grounds[j]-.10,b[1],a[0],eave,a[1],b[0],eave,b[1]);uv.push(meters/3,0,(meters+d)/3,0,meters/3,(eave-grounds[i])/3,(meters+d)/3,(eave-grounds[j])/3);idx.push(k,k+1,k+2,k+2,k+1,k+3);meters+=d;}
 const wall=add(geometry(THREE,pos,uv,idx),stone);wall.material.side=THREE.DoubleSide;
 pos=[];idx=[];const across=ring.map(p=>(p[0]-center[0])*v[0]+(p[1]-center[1])*v[1]),span=Math.max(1,...across.map(Math.abs));
 for(const facet of buildMappedRoofFacets(ring,center,u,'gable')){const k=pos.length/3;for(const p of facet){const t=Math.abs((p[0]-center[0])*v[0]+(p[1]-center[1])*v[1])/span;pos.push(p[0],eave+(roofMin-eave)*(1-Math.min(1,t)),p[1]);}for(let i=1;i<facet.length-1;i++)idx.push(k,k+i,k+i+1);}
 const roofMesh=add(geometry(THREE,pos,null,idx),roof);roofMesh.material.side=THREE.DoubleSide;
 const base=Math.min(...grounds)-.08,yaw=-Math.atan2(u[1],u[0]);const baseTower=add(new THREE.BoxGeometry(half*2,towerTop-base,half*2),stone);baseTower.position.set(tower[0],(towerTop+base)/2,tower[1]);baseTower.rotation.y=yaw;
 const spire=add(new THREE.ConeGeometry(half*Math.SQRT2,spireTop-towerTop,4),stone);spire.rotation.y=yaw+Math.PI/4;spire.position.set(tower[0],(spireTop+towerTop)/2,tower[1]);
 for(const a of [-1,1])for(const b of [-1,1]){const finial=add(new THREE.ConeGeometry(.19,.85,4),stone);finial.rotation.y=yaw+Math.PI/4;finial.position.set(tower[0]+(u[0]*a+v[0]*b)*(half-.18),towerTop+.4,tower[1]+(u[1]*a+v[1]*b)*(half-.18));}
 // Four arched apertures are visible at the documented bell-tower crown.
 const arch=new THREE.Shape();arch.moveTo(-.26,-.46);arch.lineTo(.26,-.46);arch.lineTo(.26,.18);arch.absarc(0,.18,.26,0,Math.PI,false);arch.lineTo(-.26,-.46);
 for(const [dx,dz] of [u,v,u.map(n=>-n),v.map(n=>-n)]){const opening=add(new THREE.ShapeGeometry(arch,16),dark);opening.rotation.y=Math.atan2(dx,dz);opening.position.set(tower[0]+dx*(half+.014),towerTop-.85,tower[1]+dz*(half+.014));}
 return {group,stats:{sourceId:plan.sourceId,anchorM:plan.anchorM,visualOnly:true,collision:false,authoredTower:true,roofElevationReferenceM:roofMin},dispose(){scene.remove(group);group.traverse(o=>o.geometry?.dispose());stone.dispose();roof.dispose();dark.dispose();map?.dispose();}};
}
