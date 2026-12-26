import {GLANDON_RELATIVE_TERRAIN_SOURCE as source} from './simulated-glandon-relative-terrain-source.mjs?v=1';

// Source-relative visual shape only. Never transfer measured source altitude,
// route Z, access status, water, structures or native source activation.
const B=source.boundsEPSG2154,O=source.originEPSG2154,S=source.sampleStepM,W=source.width,H=source.height;
const X0=B[0]-O[0],Z0=O[1]-B[3],X1=B[2]-O[0],Z1=O[1]-B[1],EPS=1e-7;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
let decoded=null;
function data(){if(decoded)return decoded;const h=Uint8Array.from(atob(source.relativeHeights),c=>c.charCodeAt(0)),m=Uint8Array.from(atob(source.protectedMask),c=>c.charCodeAt(0));if(h.length!==W*H*2||m.length!==Math.ceil((W-1)*(H-1)/8))throw Error('Invalid public Glandon relative source packet');const dv=new DataView(h.buffer),values=new Float32Array(W*H);for(let i=0;i<values.length;i++)values[i]=dv.getInt16(i*2,true)*source.relativeScaleM;return decoded={values,mask:m};}
export function glandonRelativeSourceAt(x,z){if(x<X0-EPS||x>X1+EPS||z<Z0-EPS||z>Z1+EPS)return null;const fx=clamp((x-X0)/S,0,W-1),fz=clamp((z-Z0)/S,0,H-1),i=Math.min(W-2,Math.floor(fx)),j=Math.min(H-2,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,h=data().values;return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+W]*(1-u)+h[k+W+1]*u)*v;}
export function glandonRelativeProtectedRect(x,z,step){
 // Always reject out-of-source/partially covered whole cells. Include one
 // conservative extra tile at exact mask boundaries; never bridge over water.
 if(x<X0+S||z<Z0+S||x+step>X1-S||z+step>Z1-S)return true;
 const i0=Math.max(0,Math.floor((x-X0)/S)),i1=Math.min(W-2,Math.floor((x+step-X0)/S)),j0=Math.max(0,Math.floor((z-Z0)/S)),j1=Math.min(H-2,Math.floor((z+step-Z0)/S)),mask=data().mask;
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*(W-1)+i;if(mask[k>>3]&(1<<(k&7)))return true;}return false;
}
const pointSegment=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);};
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
function segmentIntersects(a,b,c,d){if(Math.max(a.x,b.x)+EPS<Math.min(c.x,d.x)||Math.max(c.x,d.x)+EPS<Math.min(a.x,b.x)||Math.max(a.z,b.z)+EPS<Math.min(c.z,d.z)||Math.max(c.z,d.z)+EPS<Math.min(a.z,b.z))return false;return cross(a,b,c)*cross(a,b,d)<=EPS&&cross(c,d,a)*cross(c,d,b)<=EPS;}
export function glandonSegmentRectDistance(a,b,x,z,step){const q=[{x,z},{x:x+step,z},{x:x+step,z:z+step},{x,z:z+step}],pointRect=p=>Math.hypot(Math.max(x-p.x,0,p.x-x-step),Math.max(z-p.z,0,p.z-z-step));if(pointRect(a)===0||pointRect(b)===0||q.some((c,i)=>segmentIntersects(a,b,c,q[(i+1)%4])))return 0;return Math.min(pointRect(a),pointRect(b),...q.map(p=>pointSegment(p,a,b)));}
const parentTriangle=(a,b,c,d,u,v)=>u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
function limitNonnegative(a,w,cap){for(let j=0;j<w;j++)for(let i=1;i<w;i++){const k=j*w+i;a[k]=Math.min(a[k],a[k-1]+cap);}for(let j=0;j<w;j++)for(let i=w-2;i>=0;i--){const k=j*w+i;a[k]=Math.min(a[k],a[k+1]+cap);}for(let i=0;i<w;i++)for(let j=1;j<w;j++){const k=j*w+i;a[k]=Math.min(a[k],a[k-w]+cap);}for(let i=0;i<w;i++)for(let j=w-2;j>=0;j--){const k=j*w+i;a[k]=Math.min(a[k],a[k+w]+cap);}}
export function glandonRelativeTerrainBudget(detail){const n=clamp(Number(detail)||0,0,100);return n<45?{fineTarget:10,maxCells:18,maxVertices:1800}:n<75?{fineTarget:7,maxCells:38,maxVertices:6000}:{fineTarget:5,maxCells:64,maxVertices:16000};}
export function planSimulatedGlandonRelativeTerrain({origin,points,ground,grid,cut,detail=75}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001)||!Array.isArray(points)||points.length<2||typeof ground!=='function'||!grid||!cut||cut.nx!==grid.nx||!(cut.cells instanceof Map))return null;
 const {x0,z0,step,nx,nz}=grid;if(x0!==-19800||z0!==-19800||!Number.isFinite(step)||step<=0||Math.abs(nx*step-39600)>.001||Math.abs(nz*step-39600)>.001)return null;
 const margin=350,segments=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(![a.x,a.z,b.x,b.z].every(Number.isFinite))return null;const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minZ=Math.min(a.z,b.z),maxZ=Math.max(a.z,b.z);if(maxX<X0-margin||minX>X1+margin||maxZ<Z0-margin||minZ>Z1+margin)continue;segments.push({a,b,minX,maxX,minZ,maxZ});}if(!segments.length)return null;
 const distance=(x,z)=>{let d=Infinity;for(const s of segments){if(s.maxX<x-margin||s.minX>x+step+margin||s.maxZ<z-margin||s.minZ>z+step+margin)continue;d=Math.min(d,glandonSegmentRectDistance(s.a,s.b,x,z,step));if(d<40)return d;}return d;};
 const budget=glandonRelativeTerrainBudget(detail),div=Math.max(2,Math.ceil(step/budget.fineTarget)),fine=step/div,width=div+1,maxCells=Math.min(budget.maxCells,Math.floor(budget.maxVertices/(width*width))),candidates=[];if(maxCells<1||div>100)return null;
 for(let j=Math.max(0,Math.ceil((Z0+S-z0)/step));j<Math.min(nz,Math.floor((Z1-S-z0)/step));j++)for(let i=Math.max(0,Math.ceil((X0+S-x0)/step));i<Math.min(nx,Math.floor((X1-S-x0)/step));i++){
  const key=j*nx+i,x=x0+i*step,z=z0+j*step;if(cut.cells.has(key)||glandonRelativeProtectedRect(x,z,step))continue;const d=distance(x,z);if(d<40||d>350)continue;
  const a=glandonRelativeSourceAt(x,z),b=glandonRelativeSourceAt(x,z+step),c=glandonRelativeSourceAt(x+step,z+step),e=glandonRelativeSourceAt(x+step,z);if([a,b,c,e].some(h=>h===null||!Number.isFinite(h)))continue;
  const delta=new Float32Array(width*width),pos=new Float32Array(delta.length),neg=new Float32Array(delta.length);let bad=false;
  for(let v=1;v<div;v++)for(let u=1;u<div;u++){
   const xx=x+u*fine,zz=z+v*fine,h=glandonRelativeSourceAt(xx,zz);if(h===null||!Number.isFinite(ground(xx,zz))){bad=true;continue;}const residual=h-parentTriangle(a,b,c,e,u/div,v/div),edge=Math.min(u,v,div-u,div-v)*fine,k=v*width+u;
   const weight=smooth(0,12,edge)*smooth(40,55,d)*(1-smooth(250,350,d)),amount=clamp(residual,-4,4)*weight;pos[k]=Math.max(0,amount);neg[k]=Math.max(0,-amount);
  }if(bad)continue;
  // Signed local gradient limit, only reduce amplitudes, preserve every zero
  // parent edge and prohibit sharp artificial ridges between fine samples.
  limitNonnegative(pos,width,.30*fine);limitNonnegative(neg,width,.30*fine);let peak=0;for(let k=0;k<delta.length;k++){delta[k]=pos[k]-neg[k];peak=Math.max(peak,Math.abs(delta[k]));}if(peak<.15)continue;
  candidates.push({i,j,x,z,distanceM:d,delta,peak,key});
 }
 // Nearest real riding corridor first, then strongest bounded detail.
 candidates.sort((a,b)=>a.distanceM-b.distanceM||b.peak-a.peak||a.key-b.key);const cells=new Map(candidates.slice(0,maxCells).map(c=>[c.key,c]));if(!cells.size)return null;
 let minRoad=Infinity,low=0,high=0,changed=0,maxDeltaGrade=0;for(const c of cells.values()){
  minRoad=Math.min(minRoad,c.distanceM);for(let v=0;v<width;v++)for(let u=0;u<width;u++){const k=v*width+u,d=c.delta[k];if(Math.abs(d)>.001)changed++;low=Math.min(low,d);high=Math.max(high,d);if(u)maxDeltaGrade=Math.max(maxDeltaGrade,Math.abs(d-c.delta[k-1])/fine);if(v)maxDeltaGrade=Math.max(maxDeltaGrade,Math.abs(d-c.delta[k-width])/fine);}
 }
 // This is the exact rendered base-triangle height plus the same fine-triangle
 // delta used for mesh vertices. Scenery can therefore root on the new ground.
 const heightAt=(x,z)=>{const i=Math.min(nx-1,Math.floor((x-x0)/step)),j=Math.min(nz-1,Math.floor((z-z0)/step)),c=cells.get(j*nx+i);if(!c||i<0||j<0||x<c.x-EPS||z<c.z-EPS||x>c.x+step+EPS||z>c.z+step+EPS)return null;const fx=clamp((x-c.x)/fine,0,div),fz=clamp((z-c.z)/fine,0,div),u0=Math.min(div-1,Math.floor(fx)),v0=Math.min(div-1,Math.floor(fz)),u=fx-u0,v=fz-v0,k=v0*width+u0,h=c.delta;return ground(x,z)+parentTriangle(h[k],h[k+width],h[k+width+1],h[k+1],u,v);};
 return {cells,grid,div,fine,width,ground,heightAt,contains:(i,j)=>cells.has(j*nx+i),stats:{safeCandidates:candidates.length,cells:cells.size,vertices:cells.size*width*width,triangles:cells.size*div*div*2,changed,minRoadM:minRoad,minDeltaM:low,maxDeltaM:high,maxDeltaGrade,sourceShapeOnly:true,visualOnly:true,sourceAbsoluteElevationImported:false,baseTerrainModified:false,budget}};
}
export function mountSimulatedGlandonRelativeTerrain(THREE,terrain,material,base,plan){
 if(!plan)return null;const {grid,div,fine,width}=plan,W0=grid.nx+1,n=plan.stats.vertices,position=new Float32Array(n*3),normals0=new Float32Array(n*3),idx=new Uint32Array(plan.stats.triangles*3),attrs=base.attributes;
 const values=Object.fromEntries(Object.entries(attrs).filter(([name])=>name!=='position'&&name!=='normal').map(([name,attr])=>[name,new Float32Array(n*attr.itemSize)]));const edges=new Float32Array(n);let offset=0,write=0;
 for(const c of plan.cells.values()){
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
   const local=j*width+i,k=offset+local,u=i/div,v=j/div,x=c.x+i*fine,z=c.z+j*fine,at=c.j*W0+c.i,ids=u+v<=1?[at,at+1,at+W0]:[at+W0+1,at+W0,at+1],weights=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v];
   const blendAttr=(attr,s)=>ids.reduce((sum,id,t)=>sum+attr.array[id*attr.itemSize+s]*weights[t],0);
   position.set([x,blendAttr(attrs.position,1)+c.delta[local],z],k*3);for(const [name,out] of Object.entries(values)){const src=attrs[name];for(let s=0;s<src.itemSize;s++)out[k*src.itemSize+s]=blendAttr(src,s);}
   for(let s=0;s<3;s++)normals0[k*3+s]=blendAttr(attrs.normal,s);edges[k]=smooth(0,8,Math.min(i,j,div-i,div-j)*fine);
   if(i<div&&j<div){idx.set([k,k+width,k+1,k+width,k+width+1,k+1],write);write+=6;}
  }offset+=width*width;
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(position,3));geo.setIndex(new THREE.BufferAttribute(idx,1));for(const [name,out] of Object.entries(values))geo.setAttribute(name,new THREE.BufferAttribute(out,attrs[name].itemSize,attrs[name].normalized));geo.computeVertexNormals();const normals=geo.attributes.normal.array;
 // Keep exact inherited parent normals at the cell edges, blend toward
 // detailed triangle normals only inside, preventing harsh square shading seams.
 for(let k=0;k<n;k++){const a=k*3,w=edges[k],len=Math.hypot(normals0[a],normals0[a+1],normals0[a+2])||1,x=normals0[a]/len*(1-w)+normals[a]*w,y=normals0[a+1]/len*(1-w)+normals[a+1]*w,z=normals0[a+2]/len*(1-w)+normals[a+2]*w,e=Math.hypot(x,y,z)||1;normals[a]=x/e;normals[a+1]=y/e;normals[a+2]=z/e;}
 geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,material);mesh.name='Source-relative Glandon forest terrain detail';mesh.userData={visualOnly:true,sourceAbsoluteElevationImported:false};mesh.receiveShadow=true;mesh.castShadow=true;terrain.add(mesh);return {mesh,stats:plan.stats};
}
