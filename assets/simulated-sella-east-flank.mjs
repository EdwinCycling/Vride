import {SELLA_FLANK_SOURCE as source} from './simulated-sella-east-flank-source.mjs?v=1';
import {mountConnectedRelativeTerrain} from './simulated-connected-relative-terrain.mjs?v=3';
import {makeRoadIndex} from './world-roadbed.js?v=11';
import {SELLA_ROADSIDE_SOURCE as axisSource} from './simulated-sella-roadside-source.mjs?v=1';
import {sellaRoadsideExistingSourceRects} from './simulated-sella-roadside-relief.mjs?v=3';
import {SELLA_VILLAGE_EXPANSION_SOURCE as villageSource} from './simulated-sella-village-expansion-source.mjs?v=1';
import {glandonSegmentRectDistance} from './simulated-glandon-relative-terrain.mjs?v=1';
const bytes=Uint8Array.from(atob(source.relative),s=>s.charCodeAt(0)),data=new DataView(bytes.buffer),at=(x,z)=>{const v=data.getInt16((z*source.nx+x)*2,true);return v===source.missing?NaN:v*source.scale;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const tri=(a,b,c,d,u,v)=>u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
export function sellaFlankSourceDelta(x,z){const u=(x-source.x0)/source.step,v=(z-source.z0)/source.step;if(u<0||v<0||u>source.nx-1||v>source.nz-1||!Number.isFinite(u+v))return null;const i=Math.min(source.nx-2,Math.floor(u)),j=Math.min(source.nz-2,Math.floor(v)),a=u-i,b=v-j;return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;}
// Keep known source-mapped station and existing settlement geometry out of the patch.
export function sellaFlankProtectedRects(origin){return [...sellaRoadsideExistingSourceRects(),...villageSource.buildings.map(b=>{const X=b.sourceFootprint.map(p=>p[0]),Z=b.sourceFootprint.map(p=>p[1]);return[Math.min(...X)-12,Math.min(...Z)-12,Math.max(...X)+12,Math.max(...Z)+12];})];}
export function planSellaEastFlank({id,origin,points,ground,grid,cut,blockedRidge=null,blockedSide=null,detail=75,protectedRects=null}){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||detail<75||!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-source.originEPSG25832[i])>.001)||!Array.isArray(points)||points.length<2||points.some(p=>![p.x,p.z].every(Number.isFinite))||!grid||typeof ground!=='function'||cut?.nx!==grid.nx||!(cut.cells instanceof Map))return null;
 protectedRects=protectedRects??sellaFlankProtectedRects(origin);if(!Array.isArray(protectedRects)||protectedRects.some(r=>!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[2]<r[0]||r[3]<r[1]))return null;
 const {nx,nz,step,x0,z0}=grid;if(x0!==-6660||z0!==-6660||nx!==nz||Math.abs(nx*step-13320)>.001||!Number.isFinite(step)||step<59||step>91)return null;
 const index=makeRoadIndex(points.map(p=>({x:p.x,z:p.z,y:0,segmentId:'simulated',segmentProgressMeters:0}))),div=2,fine=step/div,width=div+1,budget=2500,maxX=source.x0+(source.nx-1)*source.step,maxZ=source.z0+(source.nz-1)*source.step;
 const canonical=axisSource.canonicalAxes.map((encoded,k)=>{const a=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),v=new DataView(a.buffer),rows=[];for(let i=0;i<a.length;i+=4)rows.push({x:v.getInt16(i,true)*axisSource.axisUnitM,z:v.getInt16(i+2,true)*axisSource.axisUnitM,y:0,segmentId:`axis${k}`,segmentProgressMeters:0});return rows;});const canonicalIndices=canonical.map(rows=>makeRoadIndex(rows)),coarseRoute=canonical[0].filter((_,i)=>i%20===0);
 const sourceAt=(x,z)=>{const d=sellaFlankSourceDelta(x,z);return d===null?null:ground(x,z)+d;},candidates=[];let blockedRoad=0,blockedCut=0,blockedProtected=0;
 // Covered official BZ north/east hillside, not invented mountain features. Whole cells stay
 // in source coverage, clear of mapped route, cuts and known protected features.
 for(let j=Math.max(0,Math.ceil((source.z0-z0)/step));j<Math.min(nz,Math.floor((maxZ-z0)/step));j++)for(let i=Math.max(0,Math.ceil((source.x0-x0)/step));i<Math.min(nx,Math.floor((maxX-x0)/step));i++){
  const key=j*nx+i,x=x0+i*step,z=z0+j*step;
  if(cut.cells.has(key)||blockedRidge?.has(key)||blockedSide?.has(key)){blockedCut++;continue;}
  if(protectedRects.some(r=>r[0]<=x+step&&r[2]>=x&&r[1]<=z+step&&r[3]>=z)){blockedProtected++;continue;}
  let nearest=500;for(const k of index.queryRect(x-500,z-500,x+step+500,z+step+500)){nearest=Math.min(nearest,glandonSegmentRectDistance(points[k],points[k+1],x,z,step));if(nearest<450)break;}
  for(let n=0;n<canonical.length;n++){const axis=canonical[n];for(const k of canonicalIndices[n].queryRect(x-500,z-500,x+step+500,z+step+500)){nearest=Math.min(nearest,glandonSegmentRectDistance(axis[k],axis[k+1],x,z,step));if(nearest<451)break;}}
  if(nearest<451||!coarseRoute.some(p=>Math.hypot(p.x-(x+step*.5),p.z-(z+step*.5))<=2450)){blockedRoad++;continue;}
  let altitude=Infinity,peak=0,valid=true;for(let v=0;v<=2;v++)for(let u=0;u<=2;u++){const xx=x+u*step/2,zz=z+v*step/2,y=sourceAt(xx,zz),b=ground(xx,zz);if(y===null||!Number.isFinite(y)||!Number.isFinite(b)){valid=false;continue;}altitude=Math.min(altitude,y,b);peak=Math.max(peak,Math.abs(y-b));}
  if(!valid||altitude<1500)continue;
  candidates.push({key,i,j,x,z,distanceM:nearest,peak});
 }
 // Budget by contiguous highest ridge cells; at expected d75 all source cells fit.
 // Reject small disconnected islands rather than introduce arbitrary bumps.
 const selected=new Map(candidates.sort((a,b)=>a.key-b.key).map(c=>[c.key,c])),seen=new Set(),components=[];
 for(const c of selected.values()){if(seen.has(c.key))continue;const q=[c.key];seen.add(c.key);for(let n=0;n<q.length;n++)for(const k of [q[n]-1,q[n]+1,q[n]-nx,q[n]+nx])if(!seen.has(k)&&selected.has(k)){seen.add(k);q.push(k);}if(q.length>=16)components.push(q);}
 components.sort((a,b)=>b.length-a.length||a[0]-b[0]);const cells=new Map();let total=0;for(const component of components){if(total+component.length>budget)break;for(const key of component)cells.set(key,selected.get(key));total+=component.length;}
 if(cells.size<16)return null;
 const nodes=[],nodeIndex=new Map(),stride=nx*div+1;
 for(const c of cells.values()){
  c.nodeIds=new Uint32Array(width*width);
  for(let v=0;v<=div;v++)for(let u=0;u<=div;u++){
   const gx=c.i*div+u,gz=c.j*div+v,k=gz*stride+gx,x=x0+gx*fine,z=z0+gz*fine;let n=nodeIndex.get(k);
   const boundary=(u===0&&!cells.has(c.key-1))||(u===div&&!cells.has(c.key+1))||(v===0&&!cells.has(c.key-nx))||(v===div&&!cells.has(c.key+nx));
   if(n===undefined){const y=sourceAt(x,z),baseY=ground(x,z);if(y===null||!Number.isFinite(y)||!Number.isFinite(baseY))return null;n=nodes.length;nodeIndex.set(k,n);nodes.push({k,gx,gz,x,z,baseY,owner:c,u:u/div,v:v/div,boundary,residual:y-baseY});}else nodes[n].boundary ||=boundary;
   c.nodeIds[v*width+u]=n;
  }
 }
 const d=new Uint16Array(nodes.length).fill(65535),queue=[],neighbors=n=>[nodeIndex.get(n.k-1),nodeIndex.get(n.k+1),nodeIndex.get(n.k-stride),nodeIndex.get(n.k+stride)].filter(i=>i!==undefined);
 for(let i=0;i<nodes.length;i++)if(nodes[i].boundary){d[i]=0;queue.push(i);}for(let n=0;n<queue.length;n++){const i=queue[n],v=d[i]+1;if(v>6)continue;for(const k of neighbors(nodes[i]))if(d[k]>v){d[k]=v;queue.push(k);}}
 let before=0,after=0,count=0,minimum=0,maximum=0,changed=0,maxDeltaGrade=0,boundaryVertices=0;
 const pos=new Float32Array(nodes.length),neg=new Float32Array(nodes.length);for(let i=0;i<nodes.length;i++){const n=nodes[i];n.edgeDistanceM=d[i]*fine;const v=clamp(n.residual,-24,24)*smooth(0,Math.max(120,4*fine),n.edgeDistanceM);pos[i]=Math.max(0,v);neg[i]=Math.max(0,-v);}
 // Bound only correction gradient, not true slope; monotonic min-plus never invents relief.
 const cap=.5*fine;for(let pass=0;pass<10;pass++){let changed=false;for(let i=0;i<nodes.length;i++)for(const j of neighbors(nodes[i])){const a=Math.min(pos[i],pos[j]+cap),b=Math.min(neg[i],neg[j]+cap);if(a<pos[i]-1e-6||b<neg[i]-1e-6)changed=true;pos[i]=a;neg[i]=b;}if(!changed)break;}
 for(let i=0;i<nodes.length;i++){const n=nodes[i];n.delta=pos[i]-neg[i];if(n.boundary){if(n.delta!==0)return null;boundaryVertices++;}else{before+=n.residual*n.residual;after+=(n.residual-n.delta)**2;count++;}if(Math.abs(n.delta)>.001)changed++;minimum=Math.min(minimum,n.delta);maximum=Math.max(maximum,n.delta);}
 for(const n of nodes)for(const k of neighbors(n))maxDeltaGrade=Math.max(maxDeltaGrade,Math.abs(n.delta-nodes[k].delta)/fine);
 if(maxDeltaGrade>1.00001)return null;
 const heightAt=(x,z)=>{const i=Math.floor((x-x0)/step),j=Math.floor((z-z0)/step),c=cells.get(j*nx+i);if(!c||i<0||j<0||x<c.x-1e-6||x>c.x+step+1e-6||z<c.z-1e-6||z>c.z+step+1e-6)return null;const fx=clamp((x-c.x)/fine,0,div),fz=clamp((z-c.z)/fine,0,div),u0=Math.min(div-1,Math.floor(fx)),v0=Math.min(div-1,Math.floor(fz)),u=fx-u0,v=fz-v0,k=v0*width+u0,delta=l=>nodes[c.nodeIds[l]].delta;return ground(x,z)+tri(delta(k),delta(k+width),delta(k+width+1),delta(k+1),u,v);};
 return {cells,nodes,grid,div,fine,width,ground,heightAt,contains:(i,j)=>cells.has(j*nx+i),stats:{safeCandidates:candidates.length,cells:cells.size,coveredAreaM2:cells.size*step*step,vertices:nodes.length,triangles:cells.size*div*div*2,changed,minRoadM:Math.min(...[...cells.values()].map(c=>c.distanceM)),minDeltaM:minimum,maxDeltaM:maximum,maxDeltaGrade,boundaryVertices,residualBeforeM:Math.sqrt(before/count),residualAfterM:Math.sqrt(after/count),componentSizes:components.map(c=>c.length),blockedRoad,blockedCut,blockedProtected,sourceShapeOnly:true,visualOnly:true,sourceAbsoluteElevationImported:false,baseTerrainModified:false,budget}};
}
export function mountSellaEastFlank(THREE,terrain,material,base,plan){return mountConnectedRelativeTerrain(THREE,terrain,material,base,plan,'Sella BZ source east flank');}
