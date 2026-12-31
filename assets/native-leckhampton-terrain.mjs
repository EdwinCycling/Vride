import {LECK_NATIVE,LECK_RIDE_EDGES,LECK_FRAME,LECK_SIZE,LECK_CONNECTOR_IDS,LECK_EDGE_IDS} from './native-leckhampton-world.mjs';
import {createLeckhamptonTerrain} from './native-loop-region.mjs';
import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
import {fitNativeJunctionRoadbeds} from './native-junction-roadbed.mjs';
import {makeRoadIndex} from './world-roadbed.js?v=11';
const HALF=LECK_SIZE/2,GRID=620,STEP=10,W=GRID+1;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export const nativeLeckContains=(x,z,margin=0)=>Math.abs(x-LECK_FRAME.x)<=HALF+margin&&Math.abs(z-LECK_FRAME.z)<=HALF+margin;
export const leckRegionBase=(x,z,survey,original)=>{if(!survey||!nativeLeckContains(x,z))return original;const p=LECK_FRAME.toLocal({x,z}),f=1-smooth(2570,HALF,Math.max(Math.abs(p.x),Math.abs(p.z)));return original+(survey.heightAtLocal(p.x,p.z)-original)*f;};
export function leckWoodland(data){const bits=Uint8Array.from(atob(data.osm?.woods||''),c=>c.charCodeAt(0));return (x,z)=>{let ix=Math.round((x+HALF)/STEP),iz=Math.round((z+HALF)/STEP);if(ix<0||iz<0||ix>GRID||iz>GRID)return false;const i=iz*W+ix;return ((bits[i>>3]>>(i&7))&1)===1;};}
export function buildNativeLeckTerrain({THREE,data,survey=createLeckhamptonTerrain(data,LECK_FRAME),noise,coarseHeightAt,coarseGrid,worldSamples}){
 const {x0,z0,step,nx,nz}=coarseGrid,minX=Math.floor((LECK_FRAME.x-HALF-x0)/step),maxX=Math.ceil((LECK_FRAME.x+HALF-x0)/step),minZ=Math.floor((LECK_FRAME.z-HALF-z0)/step),maxZ=Math.ceil((LECK_FRAME.z+HALF-z0)/step);
 if(minX<0||minZ<0||maxX>nx||maxZ>nz)throw Error('Survey region outside world terrain');
 const hole={minX,maxX,minZ,maxZ,x0:x0+minX*step,x1:x0+maxX*step,z0:z0+minZ*step,z1:z0+maxZ*step,contains:(ix,iz)=>ix>=minX&&ix<maxX&&iz>=minZ&&iz<maxZ};
 const heights=new Float32Array(survey.heights),P=LECK_RIDE_EDGES.flatMap(e=>e.stationSamples.slice(0,-1).map(([m,x,y,z])=>{let p=LECK_FRAME.toLocal({x,y,z});return new THREE.Vector3(p.x,p.y,p.z);})),T=P.map((_,i)=>P[(i+1)%P.length].clone().sub(P[(i-1+P.length)%P.length]).normalize()),R=T.map(t=>new THREE.Vector3(-t.z,0,t.x).normalize());
 const native=worldSamples.filter(p=>LECK_EDGE_IDS.includes(p.segmentId)),connectors=worldSamples.filter(p=>LECK_CONNECTOR_IDS.includes(p.segmentId)),ni=makeRoadIndex(native),ci=makeRoadIndex(connectors),roadMask=new Set(),linkMask=new Set(),key=(x,z)=>`${Math.floor(x/80)},${Math.floor(z/80)}`;
 for(const [list,set,r] of [[native,roadMask,1],[connectors,linkMask,3]])for(let q=0;q<list.length;q+=6){let p=list[q];for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)set.add(key(p.x+dx*80,p.z+dz*80));}
 let untouched=0,changed=0,maxChange=0;
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const x=i*STEP-HALF,z=j*STEP-HALF,p=LECK_FRAME.toWorld({x,z}),d=Math.max(Math.abs(x),Math.abs(z)),k=j*W+i,old=heights[k];let h=old;
  const n=roadMask.has(key(p.x,p.z))?ni.nearest(p.x,p.z,45):null;
  const nd=n?.d??Infinity;
  if(n){const blend=smooth(6,34,nd);h=(n.y-.6)*(1-blend)+old*blend;}
  const cn=linkMask.has(key(p.x,p.z))?ci.nearest(p.x,p.z,235):null;
  if(cn){const influence=(1-smooth(12,205,cn.d))*smooth(10,32,nd);h+=(cn.y-.6-h)*influence;}
  if(d>2570){const blend=smooth(2570,HALF,d),outside=coarseHeightAt(p.x,p.z);h+=(outside-h)*blend;}
  if(Math.abs(h-old)<.00001)untouched++;else {changed++;maxChange=Math.max(maxChange,Math.abs(h-old));}
  heights[k]=h;
 }
 const fit=fitStandaloneRoadbed(heights,GRID,LECK_SIZE,P,R,{loop:true});
 fitNativeJunctionRoadbeds(heights,GRID,LECK_SIZE,worldSamples,LECK_EDGE_IDS,LECK_FRAME);
 for(const id of LECK_CONNECTOR_IDS){let points=connectors.filter(p=>p.segmentId===id).map(p=>LECK_FRAME.toLocal(p)).filter(p=>Math.max(Math.abs(p.x),Math.abs(p.z))<=HALF+30);if(points.length>1)fitStandaloneRoadbed(heights,GRID,LECK_SIZE,points,points.map(p=>({x:-p.tz,z:p.tx})),{loop:false,clearance:.075});}
 const localHeight=(x,z)=>{if(Math.max(Math.abs(x),Math.abs(z))>HALF+1e-6)return null;const fx=Math.max(0,Math.min(GRID,(x+HALF)/STEP)),fz=Math.max(0,Math.min(GRID,(z+HALF)/STEP)),i=Math.min(GRID-1,Math.floor(fx)),j=Math.min(GRID-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,a=heights[k],b=heights[k+W],c=heights[k+W+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const heightAt=(x,z)=>{const p=LECK_FRAME.toLocal({x,z});return localHeight(p.x,p.z);};
 const wood=leckWoodland(data),n=heights.length,pos=new Float32Array(n*3),uv=new Float32Array(n*2),colors=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n).fill(1),normal=new Float32Array(n*3),dry=new Float32Array(n);
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){const x=i*STEP-HALF,z=j*STEP-HALF,p=LECK_FRAME.toWorld({x,z}),k=j*W+i,h=heights[k],dx=(heights[j*W+Math.min(i+1,GRID)]-heights[j*W+Math.max(i-1,0)])/((i===0||i===GRID)?STEP:2*STEP),dz=(heights[Math.min(j+1,GRID)*W+i]-heights[Math.max(j-1,0)*W+i])/((j===0||j===GRID)?STEP:2*STEP),q=Math.hypot(dx,1,dz);
  pos.set([p.x,h,p.z],k*3);uv.set([x/4,z/4],k*2);normal.set([dz/q,1/q,-dx/q],k*3);const rock=smooth(.82,.55,1/q),f=smooth(.25,.78,noise.fbm(x/85,z/85,3)),forest=wood(x,z);dry[k]=forest?.25:f;const green=forest?[.64,.82,.59]:[.86+.25*f,1.02+.04*f,.64+.13*f];colors.set(green.map(v=>v+(1-v)*rock),k*3);mix.set([rock,0],k*2);
 }
 const geometry=new THREE.BufferGeometry();for(const [key,a,num] of [['position',pos,3],['uv',uv,2],['normal',normal,3],['color',colors,3],['aMix',mix,2],['aShade',shade,1]])geometry.setAttribute(key,new THREE.BufferAttribute(a,num));
 // Source axes are rotated exactly 90°, so the coarse outer ring can share the
 // same world-rectangular edges and source rows, with no interpolation cracks.
 const inner=[[-HALF+LECK_FRAME.x,-HALF+LECK_FRAME.z],[HALF+LECK_FRAME.x,-HALF+LECK_FRAME.z],[HALF+LECK_FRAME.x,HALF+LECK_FRAME.z],[-HALF+LECK_FRAME.x,HALF+LECK_FRAME.z]],outer=[[hole.x0,hole.z0],[hole.x1,hole.z0],[hole.x1,hole.z1],[hole.x0,hole.z1]],ringPos=[],ringUv=[],ringCol=[],ringMix=[],ringShade=[],ringIdx=[],ringFaces=[];
 for(let side=0;side<4;side++){const a=inner[side],b=inner[(side+1)%4],c=outer[side],d=outer[(side+1)%4],coarseN=side%2?hole.maxZ-hole.minZ:hole.maxX-hole.minX,ts=[...new Set([...Array.from({length:GRID+1},(_,i)=>i/GRID),...Array.from({length:coarseN+1},(_,i)=>i/coarseN)])].sort((a,b)=>a-b),off=ringPos.length/3;
  for(const t of ts)for(const [v,w,local] of [[a,b,true],[c,d,false]]){const x=v[0]+(w[0]-v[0])*t,z=v[1]+(w[1]-v[1])*t,y=local?heightAt(x,z):coarseHeightAt(x,z);ringPos.push(x,y??coarseHeightAt(x,z),z);ringUv.push(x/4,z/4);ringCol.push(.88,1,.75);ringMix.push(0,0);ringShade.push(1);}
  for(let i=0;i<ts.length-1;i++){const k=off+2*i,tri=[k,k+2,k+1,k+1,k+2,k+3];ringIdx.push(...tri);for(let n=0;n<6;n+=3)ringFaces.push(tri.slice(n,n+3).map(v=>ringPos.slice(v*3,v*3+3)));}
 }
 const ring=new THREE.BufferGeometry();for(const [k,a,n] of [['position',ringPos,3],['uv',ringUv,2],['color',ringCol,3],['aMix',ringMix,2],['aShade',ringShade,1]])ring.setAttribute(k,new THREE.Float32BufferAttribute(a,n));ring.setIndex(ringIdx);ring.computeVertexNormals();
 const ringHeight=(x,z)=>{if(x<hole.x0||x>hole.x1||z<hole.z0||z>hole.z1)return null;for(const [a,b,c] of ringFaces){const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],t=c[2]-a[2],det=u*t-v*w;if(Math.abs(det)<1e-9)continue;const px=x-a[0],pz=z-a[2],f=(px*t-pz*w)/det,g=(u*pz-v*px)/det;if(f>=-1e-7&&g>=-1e-7&&f+g<=1+1e-7)return a[1]+f*(b[1]-a[1])+g*(c[1]-a[1]);}return null;};
 const chunks=[];for(let z0=0;z0<GRID;z0+=64)for(let x0=0;x0<GRID;x0+=64){const x1=Math.min(GRID,x0+64),z1=Math.min(GRID,z0+64),idx=[];for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){let k=j*W+i;idx.push(k,k+W,k+1,k+W,k+W+1,k+1);}const g=new THREE.BufferGeometry();for(const k of Object.keys(geometry.attributes))g.setAttribute(k,geometry.getAttribute(k));g.setIndex(idx);const mid=LECK_FRAME.toWorld({x:(x0+x1)*STEP/2-HALF,z:(z0+z1)*STEP/2-HALF});let min=Infinity,max=-Infinity;for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){let h=heights[j*W+i];min=Math.min(min,h);max=Math.max(max,h);}g.boundingSphere=new THREE.Sphere(new THREE.Vector3(mid.x,(min+max)/2,mid.z),Math.hypot((x1-x0)*STEP/2,(z1-z0)*STEP/2,(max-min)/2)+2);chunks.push(g);}
 return {hole,heights,dry,wood,localHeight,heightAt:(x,z)=>heightAt(x,z)??ringHeight(x,z),chunks,ring,geometry,audit:{sourceGrid:GRID,vertices:n,surveyUntouchedBeforeFit:untouched,surveyBlendedBeforeFit:changed,maxLocalBlendMeters:maxChange,nativeOriginalLengthM:LECK_NATIVE.lengthM,nativeRidingLengthM:LECK_RIDE_EDGES.reduce((a,e)=>a+e.lengthM,0),fit,chunkCount:chunks.length},mount(scene,material){const group=new THREE.Group();group.name='Leckhampton measured LiDAR terrain – 10m source tiles';for(const g of [...chunks,ring]){const mesh=new THREE.Mesh(g,material);mesh.castShadow=false;mesh.receiveShadow=true;group.add(mesh);}scene.add(group);return group;}};
}
