// A small modeled earth shoulder takes the two gaps beside the existing Pienza
// fan from the exact rendered pavement edge back to the existing terrain.
// This does not alter pavement, source/route profiles, or the dynamic terrain.
import {createJunctionDeckClipper} from './world-junctions.js?v=14';
import {triangleHeightAt} from './ride-surface.js?v=26';
import {isPienzaFanCircuitId} from './expedition-junction-trajectory.mjs?v=4';
const IDS=['bay-to-pienza-high','pienza-route','pienza-close'];
const LENGTHS=[20861.95185164447,10211.828522546517,12327.862776211767];
const HALF=13,STEP=.5,EPS=1e-8;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const planarArea=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+(a[0]-p[0][0])*(b[2]-p[0][2])-(a[2]-p[0][2])*(b[0]-p[0][0]);},0))*.5;
const xyz=p=>p.slice(0,3).map(Math.fround);
function nearEdge(x,z,a,b){const dx=b[0]-a[0],dz=b[2]-a[2],f=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1))),qx=a[0]+f*dx,qz=a[2]+f*dz;return {d:Math.hypot(x-qx,z-qz),y:a[1]+f*(b[1]-a[1])};}
export function pienzaFanPavement(hub,layouts,clippers){
 if(!hub||hub.id!=='pienza-start'||Math.hypot(hub.x-13408.45,hub.z-7239.21)>.05||Math.abs(hub.y-471.32)>.001||hub.radius!==6.3||!Array.isArray(hub.patch))return null;
 const c=xyz([hub.x,hub.y,hub.z]),fan=hub.patch.map(xyz),triangles=fan.map((p,i)=>[c,p,fan[(i+1)%fan.length]]),owners=new Set();
 for(let k=0;k<IDS.length;k++){const id=IDS[k],l=layouts.get(id),s=l?.segment;
  if(!s||Math.abs(s.lengthMeters-LENGTHS[k])>1e-6||!(s.from===hub.id||s.to===hub.id))return null;
  const clip=clippers.get(id),near=32/Math.max(1,l.mapLength);
  for(const run of l.chunks.flatMap(c=>c.runs)){const step=(run.to-run.from)/run.steps;const lo=s.from===hub.id?1:Math.max(1,Math.floor((1-near-run.from)/step));const hi=s.from===hub.id?Math.min(run.steps,Math.ceil((near-run.from)/step)):run.steps;
   for(let i=lo;i<=hi;i++){if(i<1||i>run.steps)continue;const r=run.from+step*i;if((s.from===hub.id?r:1-r)>near+step)continue;const p=l.row(run.from+step*(i-1)),q=l.row(r);for(const tri of [[p.a,p.b,q.a],[p.b,q.b,q.a]])for(const poly of clip?.clip(r,tri)??[tri]){const v=poly.map(xyz);for(let n=1;n<v.length-1;n++)if(planarArea([v[0],v[n],v[n+1]])>EPS)triangles.push([v[0],v[n],v[n+1]]);owners.add(id);}}
  }
 }
 if(owners.size!==3)return null;
 const cutter=createJunctionDeckClipper(hub);for(const p of triangles.slice(fan.length))cutter.own(p);
 return {triangles,cutter};
}
export function planPienzaFanSupport({hub,layouts,clippers,ground}){
 const road=pienzaFanPavement(hub,layouts,clippers);if(!road||typeof ground!=='function')return null;
 const {triangles,cutter}=road,edges=triangles.flatMap(t=>t.map((a,i)=>[a,t[(i+1)%3]]));
 const nearCache=new Map(),near=(x,z)=>{const key=x.toFixed(5)+':'+z.toFixed(5);if(nearCache.has(key))return nearCache.get(key);let hit={d:Infinity,y:0};for(const [a,b] of edges){const q=nearEdge(x,z,a,b);if(q.d<hit.d)hit=q;}nearCache.set(key,hit);return hit;};
 // The two observed inner sectors are the existing Bay-facing junction, not
 // the northern continuation where both gravel arms already meet naturally.
 const bayAngle=-116*Math.PI/180,scope=(x,z)=>{const dx=x-hub.x,dz=z-hub.z,r=Math.hypot(dx,dz),dot=r>1e-6?(dx*Math.cos(bayAngle)+dz*Math.sin(bayAngle))/r:1;return (1-smooth(8.8,12.5,r))*smooth(-.04,.10,dot);};
 const target=(x,z)=>{const g=ground(x,z),q=near(x,z),f=scope(x,z);if(!Number.isFinite(g)||!Number.isFinite(q.y)||!f)return {y:g-.045,g,delta:-.045};const top=q.y-.04-.30*q.d,y=g-.045+Math.max(0,top-g+.045)*f;return {y,g,delta:y-g};};
 const vertices=[],indices=[],byKey=new Map(),cells=[];let maxRaise=0,minArea=Infinity,raised=0;
 function put(p,cell){const x=Math.fround(p[0]),z=Math.fround(p[2]),raw=triangleHeightAt(...cell,p[0],p[2]),y=raw??target(x,z).y,delta=y-ground(x,z),key=x.toFixed(5)+':'+z.toFixed(5);if(byKey.has(key))return byKey.get(key);const i=vertices.length;byKey.set(key,i);vertices.push([x,Math.fround(y),z]);maxRaise=Math.max(maxRaise,delta);if(delta>.03)raised++;return i;}
 const n=2*HALF/STEP;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=hub.x-HALF+i*STEP,z=hub.z-HALF+j*STEP,mx=x+STEP/2,mz=z+STEP/2;
  if(scope(mx,mz)===0||near(mx,mz).d>4.5)continue;
  const a=[x,hub.y,z],b=[x+STEP,hub.y,z],c=[x,hub.y,z+STEP],d=[x+STEP,hub.y,z+STEP];
  for(const input of [[a,c,b],[b,c,d]])for(const poly of cutter.clip(input)){const cell=input.map(p=>[p[0],target(p[0],p[2]).y,p[2]]);
   if(planarArea(poly)<1e-6)continue;
   const middle=poly.reduce((s,p)=>[s[0]+p[0]/poly.length,0,s[2]+p[2]/poly.length],[0,0,0]);
   if(!poly.some(p=>target(p[0],p[2]).delta>.025)&&target(middle[0],middle[2]).delta<=.025)continue;
   for(let k=1;k<poly.length-1;k++){const p=[poly[0],poly[k],poly[k+1]],area=planarArea(p);if(area<.0001)continue;const ids=p.map(v=>{const d=near(v[0],v[2]).d;if(d>.002||!Number.isFinite(d))return put(v,cell);const dx=middle[0]-v[0],dz=middle[2]-v[2],len=Math.hypot(dx,dz),offset=Math.min(.0025,len*.25);return len>EPS?put([v[0]+dx/len*offset,v[1],v[2]+dz/len*offset],cell):put(v,cell);});if(new Set(ids).size<3)continue;const [u,v,w]=ids.map(i=>vertices[i]),up=(v[2]-u[2])*(w[0]-u[0])-(v[0]-u[0])*(w[2]-u[2]);if(Math.abs(up)<1e-6)continue;indices.push(ids[0],up>0?ids[1]:ids[2],up>0?ids[2]:ids[1]);minArea=Math.min(minArea,area);cells.push([u,v,w]);}
  }
 }
 if(!raised||maxRaise>1.3||!indices.length)return null;
 const heightAt=(x,z)=>{let y;for(const t of cells){const q=triangleHeightAt(...t,x,z);if(q!==undefined)y=y===undefined?q:Math.max(y,q);}return y;};
 return {vertices,indices,triangles,roadCutter:cutter,heightAt,target,scope,stats:{vertices:vertices.length,triangles:indices.length/3,raised,maxRaise,minimumArea:minArea,roadTriangles:triangles.length,roadChanged:false,profileChanged:false}};
}
// Borrow the same coarse terrain appearance at each exact world position.
export function mountPienzaFanSupport(THREE,scene,material,base,grid,plan){
 if(!plan)return null;
 const {x0,z0,step,nx,nz}=grid,W=nx+1,attrs=base.attributes,out={position:[],uv:[],color:[],aMix:[],aShade:[]};
 const read=(key,x,z)=>{const a=attrs[key],fx=(x-x0)/step,fz=(z-z0)/step,i=Math.max(0,Math.min(nx-1,Math.floor(fx))),j=Math.max(0,Math.min(nz-1,Math.floor(fz))),u=fx-i,v=fz-j,k=j*W+i,ids=u+v<=1?[k,k+1,k+W]:[k+W+1,k+W,k+1],w=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v];return Array.from({length:a.itemSize},(_,n)=>ids.reduce((sum,id,t)=>sum+a.array[id*a.itemSize+n]*w[t],0));};
 for(const [x,y,z] of plan.vertices){out.position.push(x,y,z);out.uv.push(x/4,z/4);for(const name of ['color','aMix','aShade'])out[name].push(...read(name,x,z));}
 const g=new THREE.BufferGeometry();for(const [name,v] of Object.entries(out))g.setAttribute(name,new THREE.Float32BufferAttribute(v,name==='position'?3:name==='uv'?2:attrs[name].itemSize));g.setIndex(plan.indices);g.computeVertexNormals();g.computeBoundingSphere();const m=new THREE.Mesh(g,material);m.name='Pienza fan derived earth shoulder';m.renderOrder=-1;m.receiveShadow=true;scene.add(m);return m;
}

// Only the two measured Bay-facing transitions, on an explicitly compiled
// closed, named, non-race itinerary. Free WORLD and timed trials stay unchanged.
export function isPienzaFanNamedCircuit(circuit,race=false){
 const legs=circuit?.legs;if(race||!isPienzaFanCircuitId(circuit?.id)||!Array.isArray(legs)||!legs.length)return false;
 return legs.some((a,i)=>{const b=legs[(i+1)%legs.length];if(a?.toNodeId!=='pienza-start'||b?.fromNodeId!=='pienza-start')return false;
  const pair=[a.edgeId,b.edgeId];return pair.includes('bay-to-pienza-high')&&pair.some(id=>id==='pienza-route'||id==='pienza-close');});
}
// All alpine-only render factors are exactly zero below the first 720m
// smoothstep threshold. Interpolated triangle heights stay below that bound.
export function pienzaFanLowAltitude(plan){return !!plan?.vertices?.length&&plan.vertices.every(v=>Number.isFinite(v[1])&&v[1]<720);}

// The retained limestone shader references the removed alpine varyings. Omit
// that one patch only when the complete bank AABB is strictly outside the
// source mask shader's +12m offset bounds; otherwise keep full terrain shading.
export function pienzaFanOutsideLimestone(plan,mask){
 if(!plan?.vertices?.length)return false;if(!mask)return true;
 const {minX,minZ,step,width,height}=mask;
 if(![minX,minZ,step,width,height].every(Number.isFinite)||step<=0||width<=0||height<=0)return false;
 const x0=minX-12,x1=x0+step*width,z0=minZ-12,z1=z0+step*height;
 if(!plan.vertices.every(v=>Number.isFinite(v[0])&&Number.isFinite(v[2])))return false;
 return plan.vertices.every(v=>v[0]<x0)||plan.vertices.every(v=>v[0]>x1)||plan.vertices.every(v=>v[2]<z0)||plan.vertices.every(v=>v[2]>z1);
}
