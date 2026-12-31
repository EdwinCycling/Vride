import {VALLEY_NATIVE,VALLEY_NATIVE_EDGES,VALLEY_FRAME,VALLEY_SIZE,VALLEY_CONNECTOR_IDS} from './native-valley-world.mjs';
import {LECK_CONNECTOR_IDS} from './native-leckhampton-world.mjs';
import {nativeValleyBaseHeight} from './native-loop-region.mjs';
import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
import {fitNativeJunctionRoadbeds} from './native-junction-roadbed.mjs';
import {makeRoadIndex} from './world-roadbed.js?v=11';
const HALF=VALLEY_SIZE/2,GRID=192,STEP=VALLEY_SIZE/GRID,W=GRID+1;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export const nativeValleyContains=(x,z,margin=0)=>Math.abs(x-VALLEY_FRAME.x)<=HALF+margin&&Math.abs(z-VALLEY_FRAME.z)<=HALF+margin;
export const valleyRegionBase=(x,z,noise,original)=>{if(!nativeValleyContains(x,z))return original;const p=VALLEY_FRAME.toLocal({x,z}),f=1-smooth(1200,HALF,Math.max(Math.abs(p.x),Math.abs(p.z)));return original+(nativeValleyBaseHeight(p.x,p.z,noise)-original)*f;};
export function nativeValleyCoarseHole({x0,z0,step,nx,nz}){const minX=Math.floor((VALLEY_FRAME.x-HALF-x0)/step),maxX=Math.ceil((VALLEY_FRAME.x+HALF-x0)/step),minZ=Math.floor((VALLEY_FRAME.z-HALF-z0)/step),maxZ=Math.ceil((VALLEY_FRAME.z+HALF-z0)/step);if(minX<0||minZ<0||maxX>nx||maxZ>nz)throw Error('Native Valley region outside world terrain');return {minX,maxX,minZ,maxZ,x0:x0+minX*step,x1:x0+maxX*step,z0:z0+minZ*step,z1:z0+maxZ*step,contains:(ix,iz)=>ix>=minX&&ix<maxX&&iz>=minZ&&iz<maxZ};}
export function buildNativeValleyTerrain({THREE,noise,sunDir,coarseHeightAt,coarseGrid,worldSamples}){
 const hole=nativeValleyCoarseHole(coarseGrid),heights=new Float32Array(W*W),P=VALLEY_NATIVE.samples,T=P.map((_,i)=>P[(i+1)%P.length].clone().sub(P[(i-1+P.length)%P.length]).normalize()),R=T.map(t=>new THREE.Vector3(-t.z,0,t.x).normalize());
 const nativeGrid=new Map(),cell=64,key=(i,j)=>`${i},${j}`;
 for(let i=0;i<P.length;i++){const p=P[i],k=key(Math.floor(p.x/cell),Math.floor(p.z/cell));if(!nativeGrid.has(k))nativeGrid.set(k,[]);nativeGrid.get(k).push(i);}
 const nearestNative=(x,z)=>{let ix=Math.floor(x/cell),iz=Math.floor(z/cell),best=Infinity,idx=-1;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const i of nativeGrid.get(key(ix+dx,iz+dz))||[]){const d=(x-P[i].x)**2+(z-P[i].z)**2;if(d<best){best=d;idx=i;}}if(idx<0)return null;const p=P[idx],t=T[idx];return {d:Math.sqrt(best),y:p.y+t.y*((x-p.x)*t.x+(z-p.z)*t.z)};};
 const connectorIds=[...VALLEY_CONNECTOR_IDS,...LECK_CONNECTOR_IDS];
 const connectors=worldSamples.filter(p=>connectorIds.includes(p.segmentId)),connectIndex=makeRoadIndex(connectors);
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const x=i*STEP-HALF,z=j*STEP-HALF,p=VALLEY_FRAME.toWorld({x,z}),d=Math.max(Math.abs(x),Math.abs(z));
  const n=nearestNative(x,z),k=n?smooth(9,62,n.d):1,b=nativeValleyBaseHeight(x,z,noise);
  let h=n?(n.y-.6)*(1-k)+b*k:b;
  const cn=connectIndex.nearest(p.x,p.z,300);
  if(cn){const influence=(1-smooth(18,230,cn.d))*(n?smooth(11,30,n.d):1);h+=(cn.y-.6-h)*influence;}
  // Match the exact coarse mesh at the outer edge only. The original source
  // loop and terrain within 1200m local coordinates are retained.
  const blend=smooth(1200,HALF,d),outside=coarseHeightAt(p.x,p.z);h+=(outside-h)*blend;
  if(cn){const influence=(1-smooth(18,190,cn.d))*(n?smooth(11,30,n.d):1)*(1-smooth(1490,HALF,d));h+=(cn.y-.6-h)*influence;}
  heights[j*W+i]=h;
 }
 // Same original closed ribbon support, with separate physical connector strips.
 const fit=fitStandaloneRoadbed(heights,GRID,VALLEY_SIZE,P,R,{loop:true});
 fitNativeJunctionRoadbeds(heights,GRID,VALLEY_SIZE,worldSamples,VALLEY_NATIVE_EDGES.map(e=>e.id),VALLEY_FRAME);
 for(const id of connectorIds){let local=connectors.filter(p=>p.segmentId===id).map(p=>VALLEY_FRAME.toLocal(p));let points=local.filter(p=>Math.abs(p.x)<HALF+40&&Math.abs(p.z)<HALF+40);if(points.length>1){let rights=points.map(p=>({x:-p.tz,z:p.tx}));fitStandaloneRoadbed(heights,GRID,VALLEY_SIZE,points,rights,{loop:false,clearance:.075});}}
 const localHeight=(x,z)=>{if(Math.abs(x)>HALF+1e-6||Math.abs(z)>HALF+1e-6)return null;const fx=Math.max(0,Math.min(GRID,(x+HALF)/STEP)),fz=Math.max(0,Math.min(GRID,(z+HALF)/STEP)),i=Math.min(GRID-1,Math.floor(fx)),j=Math.min(GRID-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,a=heights[k],b=heights[k+W],c=heights[k+W+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const heightAt=(x,z)=>{const p=VALLEY_FRAME.toLocal({x,z});return localHeight(p.x,p.z);};
 // Native mesh equal to the original 192×192 detail-100 lattice. Chunk indices
 // refer to the same shared vertices, normals, textures and baked lighting.
 const n=W*W,pos=new Float32Array(n*3),uv=new Float32Array(n*2),colors=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),indices=new Uint32Array(GRID*GRID*6);
 for(let j=0,q=0;j<W;j++)for(let i=0;i<W;i++){const x=i*STEP-HALF,z=j*STEP-HALF,k=j*W+i,p=VALLEY_FRAME.toWorld({x,z});pos.set([p.x,heights[k],p.z],k*3);uv.set([x/4,z/4],k*2);if(i<GRID&&j<GRID){indices.set([k,k+W,k+1,k+W,k+W+1,k+1],q);q+=6;}}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();
 const normals=geometry.attributes.normal.array,ga=new THREE.Color(.8,.95,.7),gb=new THREE.Color(1.3,1.15,.75),white=new THREE.Color(1,1,1),col=new THREE.Color();const localSun=VALLEY_FRAME.toLocal({x:VALLEY_FRAME.x+sunDir.x,z:VALLEY_FRAME.z+sunDir.z});
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){const k=j*W+i,x=i*STEP-HALF,z=j*STEP-HALF,h=heights[k],ny=normals[k*3+1],rock=smooth(.86,.66,ny),snow=smooth(330,430,h)*smooth(.5,.75,ny);col.copy(ga).lerp(gb,smooth(.3,.7,noise.fbm(x/45,z/45,3))).lerp(white,rock);const around=heights[j*W+Math.max(i-1,0)]+heights[j*W+Math.min(i+1,GRID)]+heights[Math.max(j-1,0)*W+i]+heights[Math.min(j+1,GRID)*W+i],reliefFade=smooth(720,1100,Math.hypot(x,z)),cav=Math.min(1.2-.08*reliefFade,Math.max(.6+.17*reliefFade,1-(around-4*h)*(.06-.027*reliefFade)));colors.set([col.r*cav,col.g*cav,col.b*cav],k*3);mix.set([rock,snow],k*2);let lit=1,far=smooth(450,650,Math.hypot(x,z));if(far>0)for(let t=28;t<1400;t+=28){const y=localHeight(x+localSun.x*t,z+localSun.z*t);if(y===null)break;lit=Math.min(lit,(h+3+sunDir.y*t-y)/t*10);if(lit<=0){lit=0;break;}}shade[k]=1-far*.58*(1-lit);}
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.setAttribute('aMix',new THREE.BufferAttribute(mix,2));geometry.setAttribute('aShade',new THREE.BufferAttribute(shade,1));
 // Mesh transition ring: four trapezoids, include both source grid and coarse
 // boundary fractions so it cannot leave a crack at a coarse vertex.
 const inner=[[-HALF+VALLEY_FRAME.x,-HALF+VALLEY_FRAME.z],[HALF+VALLEY_FRAME.x,-HALF+VALLEY_FRAME.z],[HALF+VALLEY_FRAME.x,HALF+VALLEY_FRAME.z],[-HALF+VALLEY_FRAME.x,HALF+VALLEY_FRAME.z]],outer=[[hole.x0,hole.z0],[hole.x1,hole.z0],[hole.x1,hole.z1],[hole.x0,hole.z1]];const ringPos=[],ringUv=[],ringCol=[],ringMix=[],ringShade=[],ringIdx=[],ringFaces=[];
 for(let side=0;side<4;side++){const a=inner[side],b=inner[(side+1)%4],c=outer[side],d=outer[(side+1)%4],coarseN=side%2?hole.maxZ-hole.minZ:hole.maxX-hole.minX,ts=[...new Set([...Array.from({length:GRID+1},(_,i)=>i/GRID),...Array.from({length:coarseN+1},(_,i)=>i/coarseN)])].sort((a,b)=>a-b),off=ringPos.length/3;
  for(const t of ts){for(const [v,w,local] of [[a,b,true],[c,d,false]]){const x=v[0]+(w[0]-v[0])*t,z=v[1]+(w[1]-v[1])*t,y=local?heightAt(x,z):coarseHeightAt(x,z);ringPos.push(x,y??coarseHeightAt(x,z),z);ringUv.push(x/4,z/4);ringCol.push(.9,1,.72);ringMix.push(0,0);ringShade.push(1);}}
  for(let i=0;i<ts.length-1;i++){const k=off+2*i,tri=[k,k+2,k+1,k+1,k+2,k+3];ringIdx.push(...tri);for(let n=0;n<6;n+=3)ringFaces.push(tri.slice(n,n+3).map(v=>ringPos.slice(v*3,v*3+3)));}
 }
 const ring=new THREE.BufferGeometry();ring.setAttribute('position',new THREE.Float32BufferAttribute(ringPos,3));ring.setAttribute('uv',new THREE.Float32BufferAttribute(ringUv,2));ring.setAttribute('color',new THREE.Float32BufferAttribute(ringCol,3));ring.setAttribute('aMix',new THREE.Float32BufferAttribute(ringMix,2));ring.setAttribute('aShade',new THREE.Float32BufferAttribute(ringShade,1));ring.setIndex(ringIdx);ring.computeVertexNormals();
 const ringHeight=(x,z)=>{if(x<hole.x0||x>hole.x1||z<hole.z0||z>hole.z1)return null;for(const [a,b,c] of ringFaces){const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],t=c[2]-a[2],det=u*t-v*w;if(Math.abs(det)<1e-9)continue;const px=x-a[0],pz=z-a[2],f=(px*t-pz*w)/det,g=(u*pz-v*px)/det;if(f>=-1e-7&&g>=-1e-7&&f+g<=1+1e-7)return a[1]+f*(b[1]-a[1])+g*(c[1]-a[1]);}return null;};
 const chunks=[];for(let z0=0;z0<GRID;z0+=48)for(let x0=0;x0<GRID;x0+=48){const x1=Math.min(GRID,x0+48),z1=Math.min(GRID,z0+48),idx=[];for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){let k=j*W+i;idx.push(k,k+W,k+1,k+W,k+W+1,k+1);}const g=new THREE.BufferGeometry();for(const key of ['position','uv','normal','color','aMix','aShade'])g.setAttribute(key,geometry.getAttribute(key));g.setIndex(idx);const mid=VALLEY_FRAME.toWorld({x:(x0+x1)*STEP/2-HALF,z:(z0+z1)*STEP/2-HALF});let min=Infinity,max=-Infinity;for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){let h=heights[j*W+i];min=Math.min(min,h);max=Math.max(max,h);}g.boundingSphere=new THREE.Sphere(new THREE.Vector3(mid.x,(min+max)/2,mid.z),Math.hypot((x1-x0)*STEP/2,(z1-z0)*STEP/2,(max-min)/2)+2);chunks.push(g);}
 return {hole,heights,localHeight,heightAt:(x,z)=>heightAt(x,z)??ringHeight(x,z),chunks,ring,geometry,audit:{sourceGrid:GRID,vertices:n,nativeLoopLengthM:VALLEY_NATIVE.lengthM,fit,chunkCount:chunks.length},mount(scene,material){const group=new THREE.Group();group.name='Native Alpine Valley terrain · 192 source tiles';for(const g of [...chunks,ring]){const mesh=new THREE.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}scene.add(group);return group;}};
}
