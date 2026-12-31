import {makeAlpineTreeAsset} from './simulated-alpine-tree-assets.mjs';
import {makeAlpineSurfaceMaterial} from './simulated-alpine-tree-surface.mjs';
import {FRANCE_FOREST_COVER_SOURCE as source} from './simulated-france-forest-source.mjs?v=1';
import {GALIBIER_FOREST_COVER_SOURCE as galibier} from './simulated-galibier-forest-source.mjs?v=1';
import {makeRoadIndex} from './world-roadbed.js?v=11';
import {makeSimulatedSellaPine} from './simulated-sella-conifer.mjs?v=1';
import {makeSellaForestPine} from './simulated-sella-spruce-pilot.mjs?v=1';

// Representative trees placed only within mapped forest interiors with source
// hydro/structure buffers, not individual surveyed trees or source absolute Y.
const O=source.originEPSG2154,S=source.latticeStepM,tileSize=240,sourceRegions=[...source.regions,galibier];
const hash=(x,z,c=0)=>{let n=Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;};
const cache=new WeakMap(),localBounds=region=>region.bounds.map(b=>[b[0]-O[0],O[1]-b[3],b[2]-O[0],O[1]-b[1]]);
function roots(region){let d=cache.get(region);if(d)return d;const raw=Uint8Array.from(atob(region.anchors),c=>c.charCodeAt(0)),v=new DataView(raw.buffer);if(raw.length!==region.anchorCount*5)throw Error('Invalid France forest anchors');d=[];for(let i=0;i<raw.length;i+=5){const x=v.getInt16(i,true),z=v.getInt16(i+2,true),kind=v.getUint8(i+4);if(kind<1||kind>5)throw Error('Invalid forest class');d.push({x,z,kind});}cache.set(region,d);return d;}
export function franceForestBudget(detail){const n=Math.max(0,Math.min(100,Number(detail)||0));
 return n<45?{near:450,mid:650,far:700,nearM:85,midM:230,farM:550,strides:[2,3,4],high:false,visibleM:1250,nearVisibleM:0,maxHighTriangles:0}:n<90?{near:1200,mid:1400,far:1500,nearM:105,midM:260,farM:700,strides:[1,2,3],high:true,visibleM:1650,nearVisibleM:420,maxHighTriangles:300000}:{near:1650,mid:1850,far:2100,nearM:125,midM:290,farM:780,strides:[1,2,3],high:true,visibleM:1850,nearVisibleM:460,maxHighTriangles:450000};}
export function franceForestSourceFit(origin,points){return Array.isArray(origin)&&origin.length===2&&origin.every((v,i)=>Number.isFinite(v)&&Math.abs(v-O[i])<.001)&&Array.isArray(points)&&sourceRegions.some(r=>localBounds(r).some(b=>points.some(p=>p.x>=b[0]-780&&p.x<=b[2]+780&&p.z>=b[1]-780&&p.z<=b[3]+780)));}
const forestKind=(kind,x,z)=>kind===1?'pine':kind===2?'broad':hash(x,z,13)<(kind===3?.5:kind===5?.58:.43)?'pine':'broad';
// Ownership only complete public source cells; no vegetation clearing in unknown
// holes. This callback is tree-only; generic houses/low flora remain independent.
let galibierKnown=null;
export function galibierForestSourceOwnership(origin){if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001))return null;if(!galibierKnown)galibierKnown=Uint8Array.from(atob(galibier.ownership.bits),c=>c.charCodeAt(0));const {x0,z0,step,nx,nz}=galibier.ownership;return (x,z)=>{const i=Math.floor((x-x0)/step),j=Math.floor((z-z0)/step);if(!Number.isFinite(i+j)||i<0||j<0||i>=nx||j>=nz)return false;const k=j*nx+i;return !!(galibierKnown[k>>3]&(1<<(k&7)));};}
export function galibierForestStyle(p,y){const {x,z,kind}=p,r=hash(x,z,42),ageSeed=hash(x,z,43),age=ageSeed<.28?'young':ageSeed>.70?'mature':'medium';const altitude=Math.max(0,Math.min(1,(y-1650)/650)),type=kind==='pine'?(altitude>.55?(r<.48?'larch':r<.82?'spruce':'pine'):(r<.54?'spruce':r<.76?'larch':r<.91?'fir':'pine')):(altitude>.45?(r<.58?'birch':'alder'):(r<.30?'beech':r<.54?'birch':r<.77?'maple':'alder'));const base=age==='young'?.49+.27*hash(x,z,44):age==='mature'?1.26+.40*hash(x,z,44):.79+.41*hash(x,z,44);const scale=base*(1-.38*altitude);return {type,age,scale,radius:(kind==='pine'?3.40:4.00)*scale};}

function spread(candidates,max,accept){
 // Spatially stratified round-robin, not closest-first concentration in one
 // valley. Each class and region retains safe anchors nearest/beyond route.
 const tiles=new Map();for(const p of candidates){const k=Math.floor(p.x/tileSize)+':'+Math.floor(p.z/tileSize);if(!tiles.has(k))tiles.set(k,[]);tiles.get(k).push(p);}
 const queues=[...tiles.values()];for(const q of queues)q.sort((a,b)=>a.priority-b.priority||a.x-b.x||a.z-b.z);
 queues.sort((a,b)=>a[0].priority-b[0].priority);const accepted=[];let offset=0,more=true;
 while(accepted.length<max&&more){more=false;for(const q of queues){if(offset>=q.length)continue;more=true;const p=q[offset];if(accept(p))accepted.push(p);if(accepted.length>=max)break;}offset++;}return accepted;
}
// Exact swept circle against every projected terrain-cut triangle in the
// overlapping source cells, not nearest-row or sparse angular approximations.
export function franceForestOutsideCut(x,z,radius,grid,cut){
 const {x0,z0,step,nx,nz}=grid,r2=radius*radius,cross=(a,b)=>(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x),dist2=(a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));return (x-a.x-dx*t)**2+(z-a.z-dz*t)**2;};
 for(let j=Math.max(0,Math.floor((z-radius-z0)/step));j<Math.min(nz,Math.floor((z+radius-z0)/step)+1);j++)for(let i=Math.max(0,Math.floor((x-radius-x0)/step));i<Math.min(nx,Math.floor((x+radius-x0)/step)+1);i++)for(const t of cut.cells.get(j*nx+i)??[]){const c=[cross(t[0],t[1]),cross(t[1],t[2]),cross(t[2],t[0])];if(c.every(v=>v>=-1e-8)||c.every(v=>v<=1e-8)||dist2(t[0],t[1])<=r2||dist2(t[1],t[2])<=r2||dist2(t[2],t[0])<=r2)return false;}return true;
}
export function planSimulatedFranceForest({origin,points,ground,clearance,grid,cut,protectedRects=[],detail=75,sourceHeightAt=ground}){
 if(!franceForestSourceFit(origin,points)||typeof ground!=='function'||typeof clearance!=='function'||!grid||!Number.isFinite(grid.step)||grid.step<=0||!cut||cut.nx!==grid.nx||!(cut.cells instanceof Map)||points.some(p=>![p.x,p.z].every(Number.isFinite))||!Array.isArray(protectedRects)||protectedRects.some(r=>!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[2]<r[0]||r[3]<r[1]))return null;
 const budget=franceForestBudget(detail),index=makeRoadIndex(points.map(p=>({x:p.x,z:p.z,y:0,segmentId:'forest',segmentProgressMeters:0})),128),accepted=[],regionStats=[];
 const nearRoots=new Map(),key=(x,z)=>Math.floor(x/16)+':'+Math.floor(z/16);
 function existing(x,z,radius=8){const gx=Math.floor(x/16),gz=Math.floor(z/16);for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)for(const p of nearRoots.get((gx+i)+':'+(gz+j))??[])if(Math.hypot(x-p.x,z-p.z)<radius+p.radius)return true;return false;}
 for(const region of sourceRegions){const isGalibier=region.region==='galibier',regionBudget=isGalibier?franceForestBudget(100):budget,bounds=localBounds(region);if(!bounds.some(b=>points.some(p=>p.x>=b[0]-regionBudget.farM&&p.x<=b[2]+regionBudget.farM&&p.z>=b[1]-regionBudget.farM&&p.z<=b[3]+regionBudget.farM)))continue;
  const candidates=[[],[],[]],stats={region:region.region,sourceAnchors:region.anchorCount,near:0,mid:0,far:0,blockedRoad:0,blockedCut:0,blockedGround:0,blockedWater:0,blockedSpacing:0,classes:{},pine:0,broad:0};
  for(const p of roots(region)){
   const gx=Math.round(p.x/S),gz=Math.round(p.z/S);
   const hit=index.nearest(p.x,p.z,regionBudget.farM);if(!hit)continue;const d=hit.d; // nearest result is mutable: retain only the scalar
   const band=d<=regionBudget.nearM?0:d<=regionBudget.midM?1:2,stride=regionBudget.strides[band];
   if(gx%stride!==0||gz%stride!==0||(p.kind===5&&hash(p.x,p.z,9)>.52))continue;
   const kind=forestKind(p.kind,p.x,p.z),style=isGalibier?galibierForestStyle({...p,kind},sourceHeightAt(p.x,p.z)):null,scale=style?.scale??(.69+.65*hash(p.x,p.z,7)),radius=(kind==='pine'?3.40:4.00)*scale;
   if(!Number.isFinite(scale+radius))continue;
   if(d<radius+7){stats.blockedRoad++;continue;}
   candidates[band].push({...p,kind,sourceClass:p.kind,scale,radius,...(style?{type:style.type,age:style.age}:{}),band,d,angle:hash(p.x,p.z,11)*Math.PI*2,tint:.86+.24*hash(p.x,p.z,19),variant:hash(p.x,p.z,23)<.5?0:1,priority:hash(p.x,p.z,29)});
  }
  const cap=[regionBudget.near,regionBudget.mid,regionBudget.far],names=['near','mid','far'];
  for(let band=0;band<3;band++){const chosen=spread(candidates[band],cap[band],p=>{
   const {x,z,radius}=p;if(protectedRects.some(b=>x+radius>=b[0]&&x-radius<=b[2]&&z+radius>=b[1]&&z-radius<=b[3])){stats.blockedWater++;return false;}
   if(existing(x,z,radius)){stats.blockedSpacing++;return false;}
   const y=ground(x,z);if(!Number.isFinite(y)||y<0||y>2350||!Number.isFinite(ground(x+4,z))||!Number.isFinite(ground(x-4,z))||!Number.isFinite(ground(x,z+4))||!Number.isFinite(ground(x,z-4))||Math.hypot(ground(x+4,z)-ground(x-4,z),ground(x,z+4)-ground(x,z-4))/8>.86){stats.blockedGround++;return false;}
   // Whole crown sampled against actual terrain cut/support and authored
   // landmarks; radial root buffer also clears every road axis by construction.
   if(!franceForestOutsideCut(x,z,radius+2,grid,cut)||!clearance(x,z,2)||Array.from({length:8},(_,j)=>j*Math.PI/4).some(a=>!clearance(x+radius*Math.cos(a),z+radius*Math.sin(a),2))){stats.blockedCut++;return false;}
   p.y=y;p.region=region.region;const k=key(x,z);if(!nearRoots.has(k))nearRoots.set(k,[]);nearRoots.get(k).push(p);return true;
  });for(const p of chosen){stats[names[band]]++;stats[p.kind]++;stats.classes[p.sourceClass]=(stats.classes[p.sourceClass]??0)+1;accepted.push(p);}}
  regionStats.push(stats);
 }
 if(!accepted.length)return null;
 // Only actual active source roots own a neighbourhood. Old generic trees
 // and houses can be suppressed around these roots, not across unrendered
 // forest or incomplete source areas. No duplicate mounting.
 return {roots:accepted,budget,regions:regionStats,excludes:(x,z,radius=5)=>existing(x,z,radius),stats:{total:accepted.length,near:accepted.filter(p=>p.band===0).length,mid:accepted.filter(p=>p.band===1).length,far:accepted.filter(p=>p.band===2).length,representative:true,individualTreesSurveyed:false,sourceAbsoluteElevationImported:false,visualOnly:true}};
}

// Full 3D irregular broadleaf crowns/branch trunk; shared near/proxy variants.
// No crossed planes or billboards. Geometry reused by all instanced chunks.
export function makeFranceForestBroadleaf(THREE,high,variant=0){
 const parts=[],col=[0x476039,0x5e7943,0x647d45,0x738a4f,0x50663c];let seed=93931+variant*9311;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function add(g,color){const q=g.index?g.toNonIndexed():g,cp=q.attributes.position,n=q.attributes.normal,c=new THREE.Color(color),colors=[];for(let i=0;i<cp.count;i++){const f=.88+.16*Math.sin(cp.getX(i)*8+cp.getZ(i)*9+variant)+.07*Math.max(0,n.getY(i));colors.push(c.r*f,c.g*f,c.b*f);}parts.push({position:Array.from(cp.array),normal:Array.from(n.array),color:colors});if(q!==g)q.dispose();g.dispose();}
 add(new THREE.CylinderGeometry(.10,.24,7.6,6).translate(.08,3.55,0),0x756049);
 for(let i=0;i<(high?8:4);i++){const angle=i*2.39996+variant*.8,r=1.15+rand()*1.25,x=Math.cos(angle)*r,z=Math.sin(angle)*r,y=5.1+rand()*2.9,g=new THREE.IcosahedronGeometry(1,high?1:0),p=g.attributes.position;for(let k=0;k<p.count;k++){const a=p.getX(k),b=p.getY(k),c=p.getZ(k),f=.88+.15*Math.sin(a*7+b*9+c*11+i+variant);p.setXYZ(k,x+a*1.7*f,y+b*1.9*f,z+c*1.7*f);}g.computeVertexNormals();add(g,col[i%col.length]);}
 const geo=new THREE.BufferGeometry();for(const name of ['position','normal','color'])geo.setAttribute(name,new THREE.Float32BufferAttribute(parts.flatMap(p=>p[name]),3));geo.computeBoundingSphere();geo.computeBoundingBox();return geo;
}
export function makeFranceForestPineProxy(THREE,variant=0){
 const crown=makeSellaForestPine(THREE,variant),trunk=new THREE.CylinderGeometry(.065,.19,10.15,5).translate(0,4.87,0),c=new THREE.Color(0x6a5540),colors=new Float32Array(trunk.attributes.position.count*3);for(let i=0;i<colors.length;i+=3)colors.set([c.r,c.g,c.b],i);trunk.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const parts=[crown,trunk].map(g=>g.index?g.toNonIndexed():g),out=new THREE.BufferGeometry();for(const name of ['position','normal','color']){const a=parts.map(g=>g.attributes[name].array),v=new Float32Array(a.reduce((n,x)=>n+x.length,0));let k=0;for(const x of a){v.set(x,k);k+=x.length;}out.setAttribute(name,new THREE.BufferAttribute(v,3));}for(const g of new Set([crown,trunk,...parts]))g.dispose();out.computeBoundingSphere();out.computeBoundingBox();return out;
}
export function mountSimulatedFranceForest(THREE,scene,plan,{nearTreeLOD=null,registerDensity=null}={}){
 if(!plan)return null;const group=new THREE.Group();group.name='IGN representative French forest';group.userData={visualOnly:true,individualTreesSurveyed:false};scene.add(group);
 const materials=new Map([['pine',makeAlpineSurfaceMaterial(THREE,'pine')],['broad',makeAlpineSurfaceMaterial(THREE,'broad')]]),geometry=new Map(),chunks=new Map(),dummy=new THREE.Object3D(),tint=new THREE.Color();
 const template=(type,variant,high)=>{const k=type+':'+variant+':'+high;if(!geometry.has(k))geometry.set(k,makeAlpineTreeAsset(THREE,{kind:type,high,variant}));return geometry.get(k);};
 for(const p of plan.roots){const tx=Math.floor(p.x/tileSize),tz=Math.floor(p.z/tileSize),k=tx+':'+tz;let c=chunks.get(k);if(!c){c={group:new THREE.Group(),x:(tx+.5)*tileSize,z:(tz+.5)*tileSize,types:new Map(),pairs:[],high:false};c.group.position.set(c.x,0,c.z);chunks.set(k,c);}
  const canHigh=p.band===0&&plan.budget.high,k2=p.kind+':'+(canHigh?p.variant:0)+':'+canHigh+(p.region==='galibier'?':galibier':'');if(!c.types.has(k2))c.types.set(k2,[]);c.types.get(k2).push(p);}
 let storedMatrices=0,proxyTriangles=0,detailTriangles=0,lodRegistered=0;
 for(const c of chunks.values()){for(const items of c.types.values()){const q=items[0],canHigh=q.band===0&&plan.budget.high,make=high=>{const g=template(q.kind,canHigh?q.variant:0,high),m=new THREE.InstancedMesh(g,materials.get(q.kind).material,items.length);m.name=`IGN source forest ${q.kind} ${high?'detail':'proxy'}`;m.userData={forestKind:q.kind,forestDetail:high};for(let i=0;i<items.length;i++){const p=items[i];dummy.position.set(p.x-c.x,p.y-.10,p.z-c.z);dummy.rotation.set(0,p.angle,0);dummy.scale.setScalar(p.scale);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);tint.setRGB(p.tint,p.tint,p.tint);m.setColorAt(i,tint);}m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.receiveShadow=true;m.castShadow=high;storedMatrices+=items.length;c.group.add(m);registerDensity?.(m,'tree');return {m,triangles:(g.index?.count??g.attributes.position.count)/3*items.length};};
  const proxy=make(false),detail=canHigh?make(true):null;proxyTriangles+=proxy.triangles;if(detail){detailTriangles+=detail.triangles;detail.m.visible=false;}
  // One shared species entry per original root, irrespective of private chunk
  // visibility. The manager's paired mesh slot hides/restores BOTH complete
  // proxy and own high copies without a second tree registration.
  const envelope=proxy.m.geometry.boundingBox;
  for(let i=0;i<items.length;i++){const p=items[i],rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),p.angle);if(nearTreeLOD?.addEntry?.({mesh:proxy.m,trunk:detail?.m,index:i,worldPosition:[p.x,p.y-.10,p.z],width:p.radius*2,height:envelope.max.y*p.scale,rotation,biome:'alpine forest',region:String(p.region),sourceKind:p.kind==='pine'?'exact-pine':'exact-broadleaf',type:p.type??null,tint:[p.tint,p.tint,p.tint],owner:group,minDetail:80}))lodRegistered++;}
  c.pairs.push({proxy,detail});}c.highTriangles=c.pairs.reduce((n,p)=>n+(p.detail?.triangles??0),0);group.add(c.group);}
 let lastX=Infinity,lastZ=Infinity;
 function update(x,z){if(Math.hypot(x-lastX,z-lastZ)<20)return;lastX=x;lastZ=z;
 const candidates=[];for(const c of chunks.values()){const d=Math.hypot(c.x-x,c.z-z);c.group.visible=d<plan.budget.visibleM+tileSize;if(c.group.visible&&c.highTriangles>0&&plan.budget.high&&(c.high?d<plan.budget.nearVisibleM+75:d<plan.budget.nearVisibleM))candidates.push({c,d:d-(c.high?40:0)});}
 candidates.sort((a,b)=>a.d-b.d);let triangles=0;const detailed=new Set();for(const {c} of candidates)if(triangles+c.highTriangles<=plan.budget.maxHighTriangles){detailed.add(c);triangles+=c.highTriangles;}
 for(const c of chunks.values()){c.high=detailed.has(c);for(const {proxy,detail} of c.pairs)if(detail){proxy.m.visible=!c.high;detail.m.visible=c.high;}}
 }
 const dispose=()=>{nearTreeLOD?.removeOwner?.(group);scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});for(const g of geometry.values())g.dispose();for(const {material,texture} of materials.values()){material.dispose();texture.dispose();}};
 return {group,update,dispose,stats:{...plan.stats,chunks:chunks.size,templates:geometry.size,storedMatrices,proxyTriangles,detailTriangles,lodRegistered,instancedBytes:storedMatrices*19*4}};
}
