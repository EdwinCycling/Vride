import {makeRoadIndex} from './world-roadbed.js?v=11';
import {makeSimulatedTerrainAppearance} from './simulated-terrain-cut.mjs?v=2';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// One local owner replacing complete parent cells, with an exact parent edge.
// Local ground follows actual physical road samples, not the old junction node.
export function planPhysicalRoundaboutGround(graph,samples,grid,baseHeight,protectedCell,{plan,sourceIds,roleKey,extent=145,coreLimit=32,coreBlend=[29,40],ownerName="Roundabout",subdivisions=null}){
 if(!plan)return null;
 const [cx,cz]=plan.center,{x0,z0,step,nx,nz}=grid;
 const ix0=Math.floor((cx-extent-x0)/step),iz0=Math.floor((cz-extent-z0)/step),ix1=Math.ceil((cx+extent-x0)/step),iz1=Math.ceil((cz+extent-z0)/step);
 if(ix0<0||iz0<0||ix1>nx||iz1>nz)throw Error(ownerName+' ground outside parent');
 for(let j=iz0;j<iz1;j++)for(let i=ix0;i<ix1;i++)if(protectedCell(i,j))throw Error(ownerName+' ground owner overlap');
 const sub=subdivisions??Math.ceil(step/1.35),spacing=step/sub,gx=(ix1-ix0)*sub,gz=(iz1-iz0)*sub,w=gx+1,n=w*(gz+1),ox=x0+ix0*step,oz=z0+iz0*step;
 if(2*gx*gz>220000)throw Error(ownerName+' ground triangle budget');
 const local=samples.filter(p=>Math.hypot(p.x-cx,p.z-cz)<230),ids=new Set([...sourceIds,...graph.segments.filter(s=>s[roleKey]).map(s=>s.id)]);
 if(local.some(p=>Math.hypot(p.x-cx,p.z-cz)<140&&!ids.has(p.segmentId)))throw Error(ownerName+' ground foreign route inside owner');
 const index=makeRoadIndex(local,14),h=new Float32Array(n),distance=new Float32Array(n),field=new Float32Array(n*4);
 const hole={contains:(i,j)=>i>=ix0&&i<ix1&&j>=iz0&&j<iz1,x0:ox,z0:oz,x1:ox+gx*spacing,z1:oz+gz*spacing};
 for(let j=0;j<=gz;j++)for(let i=0;i<=gx;i++){
  const x=ox+i*spacing,z=oz+j*spacing,k=j*w+i,base=baseHeight(x,z),edge=Math.min(i,j,gx-i,gz-j)*spacing,r=Math.hypot(x-cx,z-cz),q=index.nearest(x,z,65);let y=base;
  if(q){const d=q.d,road=q.y+.045;let bank=road+(base-road)*smooth(5.5,35,d);if(r<coreLimit){const core=plan.level+.045;bank=core+(bank-core)*smooth(...coreBlend,r); }y=base+(bank-base)*smooth(0,28,edge)*(1-smooth(112,145,r));distance[k]=Math.min(100,d);}
  else distance[k]=100;
  if(!Number.isFinite(y))throw Error(ownerName+' non-finite terrain');h[k]=y;field.set([h[k],Math.max(0,distance[k]-spacing),0,.45],k*4);
 }
 const heightAt=(x,z)=>{if(x<hole.x0||z<hole.z0||x>hole.x1||z>hole.z1)return null;const fx=(x-ox)/spacing,fz=(z-oz)/spacing,i=Math.min(gx-1,Math.floor(fx)),j=Math.min(gz-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*w+i,a=h[k],b=h[k+w],c=h[k+w+1],d=h[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 return {hole,heightAt,h,field,spacing,gx,gz,w,ox,oz,grid,stats:{vertices:n,triangles:2*gx*gz,spacing,parentCells:(ix1-ix0)*(iz1-iz0),localSamples:local.length}};
}
export function planHillGateGround(graph,samples,grid,baseHeight,protectedCell=()=>false){return planPhysicalRoundaboutGround(graph,samples,grid,baseHeight,protectedCell,{plan:graph.hillGateRoundabout,sourceIds:Object.keys(graph.hillGateRoundabout?.arms??{}),roleKey:'hillRoundaboutPhysical',ownerName:'Hill Gate'});}
export function planPineTrailheadGround(graph,samples,grid,baseHeight,protectedCell=()=>false,{subdivisions=null}={}){const plan=graph.pineTrailheadRoundabout;return planPhysicalRoundaboutGround(graph,samples,grid,baseHeight,protectedCell,{plan,sourceIds:[...new Set(Object.values(plan?.arms??{}).map(a=>a.edgeId))],roleKey:'pineRoundaboutPhysical',coreLimit:24,coreBlend:[22,24],subdivisions,ownerName:'Pine Hollow'});}
export function mountHillGateGround(THREE,parent,material,source,plan,ownerName="Hill Gate sole terrain owner"){
 const {h,gx,gz,w,spacing,ox,oz}=plan,n=h.length,pos=new Float32Array(n*3),uv=new Float32Array(n*2),col=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),idx=[],appearance=makeSimulatedTerrainAppearance(source,plan.grid),a=new Float32Array(7);
 for(let j=0;j<=gz;j++)for(let i=0;i<=gx;i++){const k=j*w+i,x=ox+i*spacing,z=oz+j*spacing;pos.set([x,h[k],z],k*3);uv.set([x/4,z/4],k*2);appearance(x,z,a);col.set(a.subarray(0,3),k*3);mix.set(a.subarray(3,5),k*2);shade[k]=a[5];if(i<gx&&j<gz)idx.push(k,k+w,k+1,k+w,k+w+1,k+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('aMix',new THREE.BufferAttribute(mix,2));g.setAttribute('aShade',new THREE.BufferAttribute(shade,1));g.setIndex(idx);g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.name=ownerName;mesh.receiveShadow=true;mesh.castShadow=true;parent.add(mesh);return mesh;
}
