import {DUNE_RELIEF_SOURCE as source} from './simulated-dune-relief-source.mjs?v=1';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// Only positive normalized visual dune forms, never a recovered datum/height.
function shape(x,z){const u=(x+source.radius)/source.step,v=(z+source.radius)/source.step,i=Math.floor(u),j=Math.floor(v),w=source.width;if(i<0||j<0||i>=w-1||j>=w-1)return 0;const k=j*w+i,values=[source.shape[k],source.shape[k+1],source.shape[k+w],source.shape[k+w+1]];if(values.some(n=>n<0))return 0;const a=u-i,b=v-j;return ((1-a)*(1-b)*values[0]+a*(1-b)*values[1]+(1-a)*b*values[2]+a*b*values[3])/100;}
export function planSimulatedDuneRelief({cover,grid,sea,ground,nearest,cut}){
 if(!cover||!grid||!sea?.wet||typeof ground!=='function'||typeof nearest!=='function'||!cut?.cells)return null;
 const {x0,z0,step,nx,nz}=grid,[cx,cz]=cover.center,div=Math.ceil(step/3),fine=step/div,width=div+1,cells=new Map(),W=nx+1;
 if(div<2||div>100)return null;let changed=0,peak=0,minRoad=Infinity,maxGrade=0;
 for(let j=Math.max(0,Math.floor((cz-100-z0)/step));j<Math.min(nz,Math.ceil((cz+100-z0)/step));j++)for(let i=Math.max(0,Math.floor((cx-100-x0)/step));i<Math.min(nx,Math.ceil((cx+100-x0)/step));i++){
  const key=j*nx+i,k=j*W+i;if(cut.cells.has(key)||[k,k+1,k+W,k+W+1].some(v=>sea.wet[v]))continue;
  const x=x0+i*step,z=z0+j*step,delta=new Float32Array(width*width);let high=0;
  for(let b=1;b<div;b++)for(let a=1;a<div;a++){
   const xx=x+a*fine,zz=z+b*fine,h=ground(xx,zz),d=nearest(xx,zz,100)?.d??Infinity;
   // Shared SIM embankments extend at most 3.65 + 29m. Keep another
   // 7m for the fine triangle footprint, even if cut cells were misclassified.
   if(!(h>1.3&&h<30)||d<40)continue;
   const edge=Math.min(a,b,div-a,div-b)*fine,r=Math.hypot(xx-cx,zz-cz);
   const v=2.8*shape(xx-cx,zz-cz)*smooth(0,14,edge)*smooth(40,54,d)*(1-smooth(68,90,r));delta[b*width+a]=v;
  }
  // Positive-only slope limiter preserves every protected zero at cell edges.
  const cap=.23*fine;for(let b=0;b<width;b++)for(let a=1;a<width;a++){const k=b*width+a;delta[k]=Math.min(delta[k],delta[k-1]+cap);}for(let b=0;b<width;b++)for(let a=width-2;a>=0;a--){const k=b*width+a;delta[k]=Math.min(delta[k],delta[k+1]+cap);}
  for(let a=0;a<width;a++)for(let b=1;b<width;b++){const k=b*width+a;delta[k]=Math.min(delta[k],delta[k-width]+cap);}for(let a=0;a<width;a++)for(let b=width-2;b>=0;b--){const k=b*width+a;delta[k]=Math.min(delta[k],delta[k+width]+cap);}
  for(let b=0;b<width;b++)for(let a=0;a<width;a++){const k=b*width+a,v=delta[k];high=Math.max(high,v);if(v>.001){changed++;minRoad=Math.min(minRoad,nearest(x+a*fine,z+b*fine,100)?.d??Infinity);}if(a)maxGrade=Math.max(maxGrade,Math.abs(v-delta[k-1])/fine);if(b)maxGrade=Math.max(maxGrade,Math.abs(v-delta[k-width])/fine);}
  if(high>.05){peak=Math.max(peak,high);cells.set(key,{i,j,x,z,delta});}
 }
 if(!cells.size)return null;
 const heightAt=(x,z)=>{const i=Math.min(nx-1,Math.floor((x-x0)/step)),j=Math.min(nz-1,Math.floor((z-z0)/step)),c=cells.get(j*nx+i);if(!c||i<0||j<0||x<c.x||z<c.z||x>c.x+step||z>c.z+step)return null;const fx=(x-c.x)/fine,fz=(z-c.z)/fine,a=Math.min(div-1,Math.floor(fx)),b=Math.min(div-1,Math.floor(fz)),u=fx-a,v=fz-b,k=b*width+a,h=c.delta;return ground(x,z)+(u+v<=1?h[k]+(h[k+1]-h[k])*u+(h[k+width]-h[k])*v:h[k+width+1]+(h[k+width]-h[k+width+1])*(1-u)+(h[k+1]-h[k+width+1])*(1-v));};
 return {cells,grid,div,fine,width,heightAt,contains:(i,j)=>cells.has(j*nx+i),stats:{cells:cells.size,changed,peak,minRoad,maxGrade,sourceShapeOnly:true,visualOnly:true}};
}
export function mountSimulatedDuneRelief(THREE,terrain,material,base,plan){
 if(!plan)return null;const {grid,div,fine,width}=plan,W=grid.nx+1,group=new THREE.Group();group.name='Northern dune rounded visual relief';terrain.add(group);
 for(const c of plan.cells.values()){
  const n=width*width,position=new Float32Array(n*3),uv=new Float32Array(n*2),idx=new Uint32Array(div*div*6),attrs=base.attributes;let write=0;
  const values=Object.fromEntries(['color','aMix','aShade','aSimSand','normal'].map(name=>[name,new Float32Array(n*attrs[name].itemSize)]));
  for(let b=0;b<width;b++)for(let a=0;a<width;a++){const k=b*width+a,u=a/div,v=b/div,x=c.x+a*fine,z=c.z+b*fine,at=c.j*W+c.i,ids=u+v<=1?[at,at+1,at+W]:[at+W+1,at+W,at+1],weights=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v];let h=0;for(let t=0;t<3;t++)h+=attrs.position.getY(ids[t])*weights[t];position.set([x,h+c.delta[k],z],k*3);uv.set([x/4,z/4],k*2);for(const [name,out] of Object.entries(values)){const src=attrs[name],size=src.itemSize;for(let s=0;s<size;s++)out[k*size+s]=ids.reduce((sum,id,t)=>sum+src.array[id*size+s]*weights[t],0);}if(a<div&&b<div){idx.set([k,k+width,k+1,k+width,k+width+1,k+1],write);write+=6;}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(position,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(new THREE.BufferAttribute(idx,1));geo.computeVertexNormals();const normals=geo.attributes.normal.array;
  for(let b=0;b<width;b++)for(let a=0;a<width;a++){const k=b*width+a,blend=smooth(0,6,Math.min(a,b,div-a,div-b)*fine)*smooth(.005,.15,c.delta[k]);const p=k*3,old=new THREE.Vector3(...values.normal.slice(p,p+3)),next=new THREE.Vector3(...normals.slice(p,p+3));old.lerp(next,blend).normalize();normals.set(old.toArray(),p);}
  for(const [name,out] of Object.entries(values))if(name!=='normal')geo.setAttribute(name,new THREE.BufferAttribute(out,attrs[name].itemSize));geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;group.add(mesh);
 }
 return group;
}
