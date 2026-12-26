import {GLANDON_FULL_RELATIVE_TERRAIN_SOURCE as source} from './simulated-glandon-full-relative-terrain-source.mjs?v=1';
import {glandonSegmentRectDistance} from './simulated-glandon-relative-terrain.mjs?v=1';
import {makeRoadIndex} from './world-roadbed.js?v=4';

// Public LiDAR-derived relative relief only. Shared source nodes are exact across
// tile boundaries; no absolute source altitude, road representation or source HUD.
const O=source.originEPSG2154,S=source.sampleStepM,T=source.tileSideM,W=source.tileWidth,N=W-1,EPS=1e-7;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const key=(e,n)=>`${e},${n}`,tiles=new Map(source.tiles.map(t=>[key(t.bbox[0],t.bbox[1]),t]));
const cache=new WeakMap();
function decode(t){let d=cache.get(t);if(d)return d;const raw=Uint8Array.from(atob(t.relativeHeights),c=>c.charCodeAt(0)),m=Uint8Array.from(atob(t.protectedMask),c=>c.charCodeAt(0));if(raw.length!==W*W*2||m.length!==Math.ceil(N*N/8))throw Error('Invalid full relative Glandon source packet');const v=new DataView(raw.buffer),h=new Float32Array(W*W);for(let i=0;i<h.length;i++)h[i]=v.getInt16(i*2,true)*source.relativeScaleM;d={h,m};cache.set(t,d);return d;}
function locate(e,n){const x=Math.floor(e/T)*T,y=Math.floor(n/T)*T;for(const [a,b] of [[x,y],[x-T,y],[x,y-T],[x-T,y-T]]){const t=tiles.get(key(a,b));if(t&&e>=a-EPS&&e<=a+T+EPS&&n>=b-EPS&&n<=b+T+EPS)return t;}return null;}
export function glandonFullSourceAt(x,z){const e=O[0]+x,n=O[1]-z,t=locate(e,n);if(!t)return null;const fx=clamp((e-t.bbox[0])/S,0,N),fz=clamp((t.bbox[3]-n)/S,0,N),i=Math.min(N-1,Math.floor(fx)),j=Math.min(N-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,{h}=decode(t);return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+W]*(1-u)+h[k+W+1]*u)*v;}
export function glandonFullProtectedRect(x,z,step){
 // One extra sample at source edges; reject whole cells touching a missing
 // raster or any mapped protected feature tile. No extrapolation across gaps.
 const e0=O[0]+x-S,e1=O[0]+x+step+S,n0=O[1]-z-step-S,n1=O[1]-z+S;
 for(let e=Math.floor(e0/T)*T;e<=Math.floor((e1+EPS)/T)*T;e+=T)for(let n=Math.floor(n0/T)*T;n<=Math.floor((n1+EPS)/T)*T;n+=T){const t=tiles.get(key(e,n));if(!t)return true;const {m}=decode(t),i0=clamp(Math.floor((e0-e)/S),0,N-1),i1=clamp(Math.floor((e1-e)/S),0,N-1),j0=clamp(Math.floor((n+T-n1)/S),0,N-1),j1=clamp(Math.floor((n+T-n0)/S),0,N-1);for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*N+i;if(m[k>>3]&(1<<(k&7)))return true;}}
 return false;
}
const parentTriangle=(a,b,c,d,u,v)=>u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
export function glandonFullTerrainBudget(detail){const n=clamp(Number(detail)||0,0,100);return n<15?{fineTarget:32,maxCells:450,maxVertices:14000,margin:180,fadeStart:135,amplitude:6}:n<45?{fineTarget:24,maxCells:650,maxVertices:26000,margin:250,fadeStart:185,amplitude:8}:n<75?{fineTarget:17,maxCells:1450,maxVertices:72000,margin:420,fadeStart:310,amplitude:10}:n<90?{fineTarget:14,maxCells:2600,maxVertices:100000,maxTriangles:130000,margin:600,fadeStart:450,amplitude:12}:{fineTarget:10,maxCells:2800,maxVertices:155000,margin:650,fadeStart:500,amplitude:12};}
function componentSizes(cells,nx){const sizes=[],seen=new Set();for(const k of cells.keys()){if(seen.has(k))continue;const q=[k];seen.add(k);for(let p=0;p<q.length;p++){const id=q[p],i=id%nx;for(const n of [i>0?id-1:-1,i<nx-1?id+1:-1,id-nx,id+nx])if(cells.has(n)&&!seen.has(n)){seen.add(n);q.push(n);}}sizes.push(q);}return sizes.sort((a,b)=>b.length-a.length||a[0]-b[0]);}
// The active representative water uses base ground. Keep its actual rendered
// extent plus border untouched even if the public source polygon differs.
export function glandonFullWaterBounds(plan,padding=10){if(!plan)return null;if(!Number.isFinite(padding)||padding<0)throw Error('Invalid water margin');let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const t of plan.triangles??[])for(const p of t){if(!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Invalid protected runtime water');x0=Math.min(x0,p.x);z0=Math.min(z0,p.z);x1=Math.max(x1,p.x);z1=Math.max(z1,p.z);}if(!Number.isFinite(x0)||x1<x0||z1<z0)throw Error('Missing protected runtime water');return [x0-padding,z0-padding,x1+padding,z1+padding];}
export function planSimulatedGlandonFullRelativeTerrain({origin,points,ground,grid,cut,protectedRects=[],detail=75}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001)||!Array.isArray(points)||points.length<2||typeof ground!=='function'||!grid||!cut||cut.nx!==grid.nx||!(cut.cells instanceof Map))return null;
 const {x0,z0,step,nx,nz}=grid;if(x0!==-19800||z0!==-19800||!Number.isFinite(step)||step<=0||Math.abs(nx*step-39600)>.001||Math.abs(nz*step-39600)>.001)return null;
 if(points.some(p=>![p.x,p.z].every(Number.isFinite))||!Array.isArray(protectedRects)||protectedRects.some(r=>!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[2]<r[0]||r[3]<r[1]))return null;const index=makeRoadIndex(points.map(p=>({x:p.x,z:p.z,y:0,segmentId:'simulated',segmentProgressMeters:0}))),budget=glandonFullTerrainBudget(detail),margin=budget.margin,div=Math.max(2,Math.ceil(step/budget.fineTarget)),fine=step/div,width=div+1,maxCells=Math.min(budget.maxCells,Math.floor(budget.maxVertices/(width*width)),Math.floor((budget.maxTriangles??Infinity)/(2*div*div))),candidateKeys=new Set(),candidates=[];if(maxCells<4||div>100)return null;
 for(const t of source.tiles){const [e0,n0,e1,n1]=t.bbox,a=e0-O[0],b=O[1]-n1,c=e1-O[0],d=O[1]-n0;for(let j=Math.max(0,Math.floor((b-z0)/step));j<Math.min(nz,Math.ceil((d-z0)/step));j++)for(let i=Math.max(0,Math.floor((a-x0)/step));i<Math.min(nx,Math.ceil((c-x0)/step));i++)candidateKeys.add(j*nx+i);}
 let blockedCut=0,blockedSource=0,blockedRoad=0,blockedWater=0,tooFar=0;
 for(const k of candidateKeys){const i=k%nx,j=Math.floor(k/nx),x=x0+i*step,z=z0+j*step;if(cut.cells.has(k)){blockedCut++;continue;}if(protectedRects.some(r=>r[0]<=x+step&&r[2]>=x&&r[1]<=z+step&&r[3]>=z)){blockedWater++;continue;}const near=index.nearest(x+step/2,z+step/2,margin+step);if(!near){tooFar++;continue;}let d=Infinity;for(const l of index.queryRect(x-margin,z-margin,x+step+margin,z+step+margin)){d=Math.min(d,glandonSegmentRectDistance(points[l],points[l+1],x,z,step));if(d<40)break;}if(d<40){blockedRoad++;continue;}if(d>margin){tooFar++;continue;}if(glandonFullProtectedRect(x,z,step)){blockedSource++;continue;}
  const h=[glandonFullSourceAt(x,z),glandonFullSourceAt(x,z+step),glandonFullSourceAt(x+step,z+step),glandonFullSourceAt(x+step,z)];if(h.some(v=>!Number.isFinite(v)))continue;let peak=0;for(const [u,v] of [[.25,.25],[.5,.5],[.75,.75],[.5,0],[0,.5],[.5,1],[1,.5]]){const q=glandonFullSourceAt(x+u*step,z+v*step);if(!Number.isFinite(q)){peak=0;break;}peak=Math.max(peak,Math.abs(q-parentTriangle(...h,u,v)));}candidates.push({i,j,x,z,distanceM:d,peak,key:k,sourceCorners:h});
 }
 // Nearest source-fit continuous terrain band first. Small isolated islands
 // create square local bumps; keep only connected patches of at least four cells.
 candidates.sort((a,b)=>a.distanceM-b.distanceM||b.peak-a.peak||a.key-b.key);let selected=new Map(candidates.slice(0,maxCells).map(c=>[c.key,c]));const beforeComponents=componentSizes(selected,nx);for(const q of beforeComponents)if(q.length<4)for(const k of q)selected.delete(k);if(!selected.size)return null;
 const cells=new Map([...selected].sort((a,b)=>a[0]-b[0])),components=componentSizes(cells,nx),fineNx=nx*div+1,nodes=[],nodeIndex=new Map(),interiorEdges={count:0,modified:0,maxDelta:0};let bad=false;
 for(const c of cells.values()){
  c.nodeIds=new Uint32Array(width*width);
  for(let v=0;v<=div;v++)for(let u=0;u<=div;u++){
   const gx=c.i*div+u,gz=c.j*div+v,k=gz*fineNx+gx,xx=x0+gx*fine,zz=z0+gz*fine;let n=nodeIndex.get(k);const edge=u===0||u===div||v===0||v===div;
   const boundary=(u===0&&(c.i===0||!cells.has(c.key-1)))||(u===div&&(c.i===nx-1||!cells.has(c.key+1)))||(v===0&&!cells.has(c.key-nx))||(v===div&&!cells.has(c.key+nx));
   if(n===undefined){const sourceY=glandonFullSourceAt(xx,zz),baseY=ground(xx,zz);if(!Number.isFinite(sourceY)||!Number.isFinite(baseY)){bad=true;continue;}const residual=sourceY-parentTriangle(...c.sourceCorners,u/div,v/div);n=nodes.length;nodeIndex.set(k,n);nodes.push({k,gx,gz,x:xx,z:zz,baseY,owner:c,u:u/div,v:v/div,residual,distanceM:c.distanceM,boundary,edge,uses:1});}
   else{const node=nodes[n],residual=glandonFullSourceAt(xx,zz)-parentTriangle(...c.sourceCorners,u/div,v/div);if(!Number.isFinite(residual)||Math.abs(node.residual-residual)>1e-5)bad=true;node.boundary ||=boundary;node.distanceM=Math.min(node.distanceM,c.distanceM);node.edge ||=edge;node.uses++;}
   c.nodeIds[v*width+u]=n;
  }
 }
 if(bad||nodes.length>budget.maxVertices)return null;
 // Distance to exterior/protected boundaries in the actual merged fine-grid
 // connectivity. Missing-neighbour boundary is exactly zero; shared internal
 // parent edges are not faded and are true single mesh vertices.
 const distance=new Int16Array(nodes.length).fill(32767),queue=[];const neighbours=n=>[n.gx>0?nodeIndex.get(n.k-1):undefined,n.gx<fineNx-1?nodeIndex.get(n.k+1):undefined,nodeIndex.get(n.k-fineNx),nodeIndex.get(n.k+fineNx)].filter(v=>v!==undefined);
 for(let i=0;i<nodes.length;i++)if(nodes[i].boundary){distance[i]=0;queue.push(i);}for(let n=0;n<queue.length;n++){const i=queue[n],d=distance[i]+1;if(d>4)continue;for(const j of neighbours(nodes[i]))if(distance[j]>d){distance[j]=d;queue.push(j);}}
 const pos=new Float32Array(nodes.length),neg=new Float32Array(nodes.length);for(let i=0;i<nodes.length;i++){const n=nodes[i],w=smooth(0,Math.max(14,2*fine),distance[i]*fine)*smooth(40,65,n.distanceM)*(1-smooth(budget.fadeStart,margin,n.distanceM)),v=clamp(n.residual,-budget.amplitude,budget.amplitude)*w;pos[i]=Math.max(0,v);neg[i]=Math.max(0,-v);}
 // Monotone bounded min-plus relaxation, separately positive and negative.
 // Limits relative detail gradients only, never actual terrain or ride grade.
 const cap=.26*fine;for(let pass=0;pass<16;pass++){let changed=false;for(let i=0;i<nodes.length;i++)for(const j of neighbours(nodes[i])){const a=Math.min(pos[i],pos[j]+cap),b=Math.min(neg[i],neg[j]+cap);if(a<pos[i]-1e-7||b<neg[i]-1e-7)changed=true;pos[i]=a;neg[i]=b;}if(!changed)break;}
 let changed=0,low=0,high=0,maxDeltaGrade=0,boundaryVertices=0,minRoad=Infinity,residualBefore2=0,residualAfter2=0,residualCount=0;for(const c of cells.values())minRoad=Math.min(minRoad,c.distanceM);
 for(let i=0;i<nodes.length;i++){const n=nodes[i];n.delta=pos[i]-neg[i];n.edgeDistanceM=distance[i]*fine;if(n.boundary){boundaryVertices++;if(Math.abs(n.delta)>EPS)return null;}if(Math.abs(n.delta)>.001)changed++;if(!n.boundary){residualBefore2+=n.residual*n.residual;residualAfter2+=(n.residual-n.delta)**2;residualCount++;}low=Math.min(low,n.delta);high=Math.max(high,n.delta);for(const j of neighbours(n)){const v=Math.abs(n.delta-(pos[j]-neg[j]))/fine;maxDeltaGrade=Math.max(maxDeltaGrade,v);if(v>.52001)return null;}if(n.edge&&n.uses>1&&!n.boundary){interiorEdges.count++;if(Math.abs(n.delta)>.001)interiorEdges.modified++;interiorEdges.maxDelta=Math.max(interiorEdges.maxDelta,Math.abs(n.delta));}}
 const heightAt=(x,z)=>{const i=Math.min(nx-1,Math.floor((x-x0)/step)),j=Math.min(nz-1,Math.floor((z-z0)/step)),c=cells.get(j*nx+i);if(!c||i<0||j<0||x<c.x-EPS||x>c.x+step+EPS||z<c.z-EPS||z>c.z+step+EPS)return null;const fx=clamp((x-c.x)/fine,0,div),fz=clamp((z-c.z)/fine,0,div),u0=Math.min(div-1,Math.floor(fx)),v0=Math.min(div-1,Math.floor(fz)),u=fx-u0,v=fz-v0,k=v0*width+u0,delta=l=>nodes[c.nodeIds[l]].delta;return ground(x,z)+parentTriangle(delta(k),delta(k+width),delta(k+width+1),delta(k+1),u,v);};
 return {cells,nodes,grid,div,fine,width,ground,heightAt,contains:(i,j)=>cells.has(j*nx+i),stats:{safeCandidates:candidates.length,cells:cells.size,coveredAreaM2:cells.size*step*step,vertices:nodes.length,triangles:cells.size*div*div*2,changed,minRoadM:minRoad,minDeltaM:low,maxDeltaM:high,maxDeltaGrade,boundaryVertices,interiorEdges,sourceRelativeResidualRmsBeforeM:Math.sqrt(residualBefore2/Math.max(1,residualCount)),sourceRelativeResidualRmsAfterM:Math.sqrt(residualAfter2/Math.max(1,residualCount)),componentSizes:components.map(c=>c.length),blockedCut,blockedSource,blockedRoad,blockedWater,tooFar,sourceShapeOnly:true,visualOnly:true,sourceAbsoluteElevationImported:false,baseTerrainModified:false,budget}};
}
export function mountSimulatedGlandonFullRelativeTerrain(THREE,terrain,material,base,plan){
 if(!plan)return null;const {grid,div,width,nodes}=plan,W0=grid.nx+1,n=nodes.length,position=new Float32Array(n*3),normals0=new Float32Array(n*3),idx=new Uint32Array(plan.stats.triangles*3),attrs=base.attributes,values=Object.fromEntries(Object.entries(attrs).filter(([name])=>name!=='position'&&name!=='normal').map(([name,attr])=>[name,new Float32Array(n*attr.itemSize)]));let write=0;
 for(let k=0;k<n;k++){const node=nodes[k],{owner:c,u,v}=node,at=c.j*W0+c.i,ids=u+v<=1?[at,at+1,at+W0]:[at+W0+1,at+W0,at+1],weights=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v],blend=(attr,s)=>ids.reduce((sum,id,t)=>sum+attr.array[id*attr.itemSize+s]*weights[t],0);position.set([node.x,blend(attrs.position,1)+node.delta,node.z],k*3);for(const [name,out] of Object.entries(values)){const src=attrs[name];for(let s=0;s<src.itemSize;s++)out[k*src.itemSize+s]=blend(src,s);}for(let s=0;s<3;s++)normals0[k*3+s]=blend(attrs.normal,s);}
 for(const c of plan.cells.values())for(let j=0;j<div;j++)for(let i=0;i<div;i++){const k=j*width+i,a=c.nodeIds[k],b=c.nodeIds[k+width],d=c.nodeIds[k+1],e=c.nodeIds[k+width+1];idx.set([a,b,d,b,e,d],write);write+=6;}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(position,3));geo.setIndex(new THREE.BufferAttribute(idx,1));for(const [name,out] of Object.entries(values))geo.setAttribute(name,new THREE.BufferAttribute(out,attrs[name].itemSize,attrs[name].normalized));geo.computeVertexNormals();const normals=geo.attributes.normal.array;
 // True shared normals at all interior vertices; at exact exterior boundary
 // only use the original coarse interpolated normal to avoid visible tile seams.
 for(let k=0;k<n;k++){const a=k*3,w=smooth(0,Math.max(8,plan.fine),nodes[k].edgeDistanceM),len=Math.hypot(normals0[a],normals0[a+1],normals0[a+2])||1,x=normals0[a]/len*(1-w)+normals[a]*w,y=normals0[a+1]/len*(1-w)+normals[a+1]*w,z=normals0[a+2]/len*(1-w)+normals[a+2]*w,e=Math.hypot(x,y,z)||1;normals[a]=x/e;normals[a+1]=y/e;normals[a+2]=z/e;}
 // Split the shared global mesh into spatial 8x8-parent-cell chunks after
 // normals are computed globally. Frustum culling remains useful over 20km;
 // copied boundary attributes are exactly identical, triangles never overlap.
 const groups=new Map(),chunkSize=8;for(const c of plan.cells.values()){const id=`${Math.floor(c.i/chunkSize)},${Math.floor(c.j/chunkSize)}`;let list=groups.get(id);if(!list){list=[];groups.set(id,list);}list.push(c);}
 const group=new THREE.Group();group.name='Source-relative Glandon complete connected terrain detail';group.userData={visualOnly:true,sourceAbsoluteElevationImported:false};let renderedVertices=0,renderedTriangles=0;
 for(const [id,list] of groups){const local=new Map(),ids=[],indices=[];const copy=k=>{let i=local.get(k);if(i===undefined){i=ids.length;local.set(k,i);ids.push(k);}return i;};
  for(const c of list)for(let j=0;j<div;j++)for(let i=0;i<div;i++){const k=j*width+i,a=copy(c.nodeIds[k]),b=copy(c.nodeIds[k+width]),d=copy(c.nodeIds[k+1]),e=copy(c.nodeIds[k+width+1]);indices.push(a,b,d,b,e,d);}
  const chunk=new THREE.BufferGeometry();for(const [name,attr] of Object.entries(geo.attributes)){const a=new Float32Array(ids.length*attr.itemSize);for(let i=0;i<ids.length;i++)for(let s=0;s<attr.itemSize;s++)a[i*attr.itemSize+s]=attr.array[ids[i]*attr.itemSize+s];chunk.setAttribute(name,new THREE.BufferAttribute(a,attr.itemSize,attr.normalized));}
  chunk.setIndex(new THREE.BufferAttribute(new Uint32Array(indices),1));chunk.computeBoundingSphere();const mesh=new THREE.Mesh(chunk,material);mesh.name=`Relative Glandon terrain chunk ${id}`;mesh.userData={visualOnly:true,sourceAbsoluteElevationImported:false};mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh);renderedVertices+=ids.length;renderedTriangles+=indices.length/3;
 }
 geo.dispose();terrain.add(group);return {mesh:group,group,stats:{...plan.stats,chunks:groups.size,renderedVertices,renderedTriangles}};
}
