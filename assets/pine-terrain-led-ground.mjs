import {makeRoadIndex} from './world-roadbed.js?v=11';
import {makeSimulatedTerrainAppearance} from './simulated-terrain-cut.mjs?v=2';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const key=(i,j)=>i+j*1048576;
const tri=(a,b,c,d,u,v)=>u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
function sample(h,w,nx,nz,fx,fz){
 const i=Math.max(0,Math.min(nx-1,Math.floor(fx))),j=Math.max(0,Math.min(nz-1,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-i)),v=Math.max(0,Math.min(1,fz-j)),k=j*w+i;
 return tri(h[k],h[k+w],h[k+w+1],h[k+1],u,v);
}
// One Pine owner: broad parent-cell replacement, with nested high-resolution
// water cells owned by the same plan rather than a second surface overlay.
export function planPineTerrainLedGround({samples,grid,baseHeight,naturalHeight,waterHeight,pond,bridges=[],protectedCell=()=>false,corridor=210,broadSpacing=4.8}){
 const {x0,z0,step,nx,nz}=grid,pine=samples.filter(p=>p.segmentId==='pine-hollow-mtb');
 if(pine.length<2)return null;
 const cells=new Set(),water=new Map(),add=(i,j)=>{if(i>=0&&j>=0&&i<nx&&j<nz&&!protectedCell(i,j))cells.add(key(i,j));};
 for(let k=0;k<pine.length;k+=5){const p=pine[k];for(let j=Math.floor((p.z-corridor-z0)/step);j<=Math.floor((p.z+corridor-z0)/step);j++)for(let i=Math.floor((p.x-corridor-x0)/step);i<=Math.floor((p.x+corridor-x0)/step);i++){
   const dx=Math.max(x0+i*step-p.x,0,p.x-x0-(i+1)*step),dz=Math.max(z0+j*step-p.z,0,p.z-z0-(j+1)*step);
   if(dx*dx+dz*dz<=corridor*corridor)add(i,j);
 }}
 function waterCells(p,extent,factor){if(!p)return;for(let j=Math.floor((p.z-extent-z0)/step);j<=Math.floor((p.z+extent-z0)/step);j++)for(let i=Math.floor((p.x-extent-x0)/step);i<=Math.floor((p.x+extent-x0)/step);i++){
  if(i<0||j<0||i>=nx||j>=nz||protectedCell(i,j))throw Error('Pine water fine owner overlaps an existing parent owner');
  add(i,j);const k=key(i,j);water.set(k,Math.max(factor,water.get(k)??0));
 }}
 for(const b of bridges)waterCells(b,Math.max(33,b.streamWidthMeters*.5+17),10);
 if(pond)waterCells(pond,Math.max(pond.radiusAlongMeters,pond.radiusAcrossMeters)*1.2+10,5);
 if(!cells.size)return null;
 const indices=[...cells].map(k=>[k%1048576,Math.floor(k/1048576)]);
 const ix0=Math.min(...indices.map(p=>p[0])),ix1=Math.max(...indices.map(p=>p[0]))+1,iz0=Math.min(...indices.map(p=>p[1])),iz1=Math.max(...indices.map(p=>p[1]))+1;
 const sub=pineTerrainLedBroadSubdivisions(step,broadSpacing),spacing=step/sub,gx=(ix1-ix0)*sub,gz=(iz1-iz0)*sub,w=gx+1,ox=x0+ix0*step,oz=z0+iz0*step,n=w*(gz+1);
 if(n>400000||water.size>36)throw Error('Pine terrain-led fine owner budget exceeded');
 const h=new Float32Array(n),field=new Float32Array(n*4),mask=new Uint8Array((ix1-ix0)*(iz1-iz0)),has=(i,j)=>cells.has(key(i,j));
 const pineIndex=makeRoadIndex(pine,64);
 const otherIds=new Set(samples.filter(p=>p.segmentId!=='pine-hollow-mtb'&&p.x>=ox-100&&p.x<=ox+gx*spacing+100&&p.z>=oz-100&&p.z<=oz+gz*spacing+100).map(p=>p.segmentId));
 const otherIndex=makeRoadIndex(samples.filter(p=>otherIds.has(p.segmentId)),64);
 for(const [i,j] of indices)mask[(j-iz0)*(ix1-ix0)+i-ix0]=255;
 // Distance to the nearest unowned parent rectangle gives a continuous
 // boundary weight shared by neighboring owned cells, including corners.
 function boundaryDistance(x,z,i,j){let d=step;for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++)if(!has(a,b)){
   const dx=Math.max(x0+a*step-x,0,x-x0-(a+1)*step),dz=Math.max(z0+b*step-z,0,z-z0-(b+1)*step);d=Math.min(d,Math.hypot(dx,dz));
 }return d;}
 function waterGrass(x,z){if(pond){const dx=x-pond.x,dz=z-pond.z,r=Math.hypot((dx*pond.tx+dz*pond.tz)/pond.radiusAlongMeters,(dx*pond.nx+dz*pond.nz)/pond.radiusAcrossMeters);if(r<1.2)return 1;}for(const b of bridges){const dx=x-b.x,dz=z-b.z;if(Math.abs(dx*b.tx+dz*b.tz)<b.deckLengthMeters+3&&Math.abs(-dx*b.tz+dz*b.tx)<b.streamWidthMeters*.5+5)return 1;}return 0;}
 // The broad relief is sampled once per 2x2 vertex block (about 9.3m at
 // high graphics). Exact shoulder samples below are independent of this
 // compact continuous background raster; fine water never repeats it.
 const rx=gx/2,rz=gz/2,rw=rx+1,rh=new Float32Array(rw*(rz+1)),rs=spacing*2;
 for(let j=0;j<=rz;j++)for(let i=0;i<=rx;i++){
  const x=ox+i*rs,z=oz+j*rs,ci=Math.floor((x-x0)/step),cj=Math.floor((z-z0)/step),owned=has(ci,cj)||has(ci-1,cj)||has(ci,cj-1)||has(ci-1,cj-1);
  rh[j*rw+i]=owned?naturalHeight(x,z):baseHeight(x,z);
 }
 const reliefAt=(x,z)=>sample(rh,rw,rx,rz,(x-ox)/rs,(z-oz)/rs);
 function desired(x,z){
  const i=Math.floor((x-x0)/step),j=Math.floor((z-z0)/step),base=baseHeight(x,z),edge=boundaryDistance(x,z,i,j);
  const other=otherIndex.nearest(x,z,50),weight=smooth(0,Math.min(30,step*.6),edge)*(other?smooth(12,45,other.d):1);
    if(weight<=0)return base;
  let natural=reliefAt(x,z);const q=pineIndex.nearest(x,z,12);
  if(q)natural+=(q.y-.62-natural)*(1-smooth(6,12,q.d));
  return base+(natural-base)*weight;
 }
 for(let j=0;j<=gz;j++)for(let i=0;i<=gx;i++){
  const k=j*w+i,x=ox+i*spacing,z=oz+j*spacing,ci=Math.floor((x-x0)/step),cj=Math.floor((z-z0)/step);
  const owned=has(ci,cj)||has(ci-1,cj)||has(ci,cj-1)||has(ci-1,cj-1);
  const y=owned?desired(x,z):baseHeight(x,z),q=pineIndex.nearest(x,z,100);
  if(!Number.isFinite(y))throw Error('Pine terrain-led nonfinite broad height');
  h[k]=y;field.set([h[k],q?Math.max(0,q.d-spacing):100,waterGrass(x,z),.45],k*4);
 }
 const broadHeight=(x,z)=>sample(h,w,gx,gz,(x-ox)/spacing,(z-oz)/spacing);
 const fine=new Map();
 for(const [k,factor] of water){const i=k%1048576,j=Math.floor(k/1048576),N=sub*factor,s=step/N,arr=new Float32Array((N+1)*(N+1)),cx=x0+i*step,cz=z0+j*step;
  for(let b=0;b<=N;b++)for(let a=0;a<=N;a++){
   const x=cx+a*s,z=cz+b*s,base=broadHeight(x,z);
   let edge=step;if(water.get(key(i-1,j))!==factor)edge=Math.min(edge,a*s);if(water.get(key(i+1,j))!==factor)edge=Math.min(edge,(N-a)*s);if(water.get(key(i,j-1))!==factor)edge=Math.min(edge,b*s);if(water.get(key(i,j+1))!==factor)edge=Math.min(edge,(N-b)*s);
   // Exact broad triangulation at seam. Fine source is sampled only once.
   const q=pineIndex.nearest(x,z,8),shelf=q?base+(q.y-.62-base)*(1-smooth(2,7,q.d)):base;
   const desiredWater=waterHeight(x,z,shelf);
   const y=base+(desiredWater-base)*smooth(0,8,edge);
   if(!Number.isFinite(y))throw Error('Pine terrain-led nonfinite water height');arr[b*(N+1)+a]=y;
  }
  fine.set(k,{h:arr,N,w:N+1,spacing:s,ox:cx,oz:cz,i,j});
 }
 const fineTriangles=[...fine.values()].reduce((s,c)=>s+2*c.N*c.N,0),broadTriangles=2*sub*sub*(cells.size-fine.size);
 if(fineTriangles+broadTriangles>1250000)throw Error('Pine terrain-led total triangle budget exceeded');
 function heightAt(x,z){
  const i=Math.floor((x-x0)/step),j=Math.floor((z-z0)/step);if(!has(i,j))return null;
  const c=fine.get(key(i,j));return c?sample(c.h,c.w,c.N,c.N,(x-c.ox)/c.spacing,(z-c.oz)/c.spacing):broadHeight(x,z);
 }
 function near(x,z,half=0){for(let j=Math.floor((z-half-z0)/step);j<=Math.floor((z+half-z0)/step);j++)for(let i=Math.floor((x-half-x0)/step);i<=Math.floor((x+half-x0)/step);i++)if(has(i,j))return true;return false;}
 return {grid,ix0,ix1,iz0,iz1,ox,oz,sub,spacing,gx,gz,w,h,field,mask,indices,fine,
  hole:{contains:has,x0:ox,z0:oz,x1:ox+gx*spacing,z1:oz+gz*spacing},heightAt,near,
  stats:{parentCells:cells.size,broadTriangles,fineTriangles,triangles:broadTriangles+fineTriangles,broadSpacing:spacing,waterCells:fine.size,waterSpacing:[...new Set([...fine.values()].map(c=>c.spacing))]}};
}
export function mountPineTerrainLedGround(THREE,parent,material,source,plan){
 const appearance=makeSimulatedTerrainAppearance(source,plan.grid),a=new Float32Array(7),group=new THREE.Group();
 group.name='Pine terrain-led sole ground owner';
 function mesh(cells,h,w,nx,nz,spacing,ox,oz,label){
  const n=h.length,pos=new Float32Array(n*3),uv=new Float32Array(n*2),col=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),idx=[];
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const k=j*w+i,x=ox+i*spacing,z=oz+j*spacing;pos.set([x,h[k],z],k*3);uv.set([x/4,z/4],k*2);appearance(x,z,a);col.set(a.subarray(0,3),k*3);mix.set(a.subarray(3,5),k*2);shade[k]=a[5];}
  for(const [i0,j0,width,height] of cells)for(let j=j0;j<j0+height;j++)for(let i=i0;i<i0+width;i++){const k=j*w+i;idx.push(k,k+w,k+1,k+w,k+w+1,k+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('aMix',new THREE.BufferAttribute(mix,2));g.setAttribute('aShade',new THREE.BufferAttribute(shade,1));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);mesh.name=label;mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh);
 }
 const broad=plan.indices.filter(([i,j])=>!plan.fine.has(key(i,j))).map(([i,j])=>[(i-plan.ix0)*plan.sub,(j-plan.iz0)*plan.sub,plan.sub,plan.sub]);
 mesh(broad,plan.h,plan.w,plan.gx,plan.gz,plan.spacing,plan.ox,plan.oz,'Pine broad terrain');
 for(const c of plan.fine.values())mesh([[0,0,c.N,c.N]],c.h,c.w,c.N,c.N,c.spacing,c.ox,c.oz,'Pine fine water terrain');
 parent.add(group);return group;
}// Only the shared dry seam between the roundabout and Pine's adaptive owner
// uses this datum. Both owners sample precisely the same edge; outside the
// narrow first/last 500m trail corridor the parent remains untouched.
export function pineTerrainLedBroadSubdivisions(step,spacing=4.8){return Math.ceil(Math.ceil(step/spacing)/2)*2;}
export function pineTerrainLedTrailheadSubdivisions(step){const broad=pineTerrainLedBroadSubdivisions(step);return Math.ceil(Math.ceil(step/1.35)/broad)*broad;}
export function createPineTerrainLedSeamBase(baseHeight,samples,lengthMeters,grid=null){
 const ends=samples.filter(p=>p.segmentId==='pine-hollow-mtb'&&(p.segmentProgressMeters<=500||p.segmentProgressMeters>=lengthMeters-500)).map(p=>({...p,segmentId:p.segmentProgressMeters<=500?'pine-led-start-seam':'pine-led-end-seam'}));
 const index=makeRoadIndex(ends,24);
 const raw=(x,z)=>{const h=baseHeight(x,z),q=index.nearest(x,z,16);return q?h+(q.y-.62-h)*(1-smooth(5,16,q.d)):h;};
 if(!grid)return raw;
 const {x0,z0,step}=grid,sub=pineTerrainLedBroadSubdivisions(step),spacing=step/sub;
 // Both meshes have these identical edge knots. With linear interpolation
 // between them, their physical boundary triangles cannot leave micro-cracks.
 const edgeX=(x,z)=>{const f=(z-z0)/spacing,k=Math.floor(f),t=f-k,a=raw(x,z0+k*spacing),b=raw(x,z0+(k+1)*spacing);return a+(b-a)*t;};
 const edgeZ=(x,z)=>{const f=(x-x0)/spacing,k=Math.floor(f),t=f-k,a=raw(x0+k*spacing,z),b=raw(x0+(k+1)*spacing,z);return a+(b-a)*t;};
 return (x,z)=>{
  const ex=x0+Math.round((x-x0)/step)*step,ez=z0+Math.round((z-z0)/step)*step,dx=Math.abs(x-ex),dz=Math.abs(z-ez);
  let y=raw(x,z);
  if(dx<4)y+=(edgeX(ex,z)-raw(ex,z))*(1-smooth(0,4,dx));
  if(dz<4)y+=(edgeZ(x,ez)-raw(x,ez))*(1-smooth(0,4,dz));
  return y;
 };
}
