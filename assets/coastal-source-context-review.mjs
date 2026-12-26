// Review-only direct source terrain for the held coastal windows. The local
// input packet is never bundled into the site. No inpainting, water guesses,
// private route data, or production activation from this entry point.
import {cutSimulatedTerrainTile} from './simulated-terrain-cut.mjs';
import {validateCoastalReviewShoulder} from './coastal-source-shoulder-partition-review.mjs';
import {makeStaticCoastalReviewTerrainIndices} from './coastal-source-static-terrain-review.mjs';
import {mountCoastalReviewShrubs} from './coastal-source-shrub-review.mjs';
const linear=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
function bytes(encoded){if(typeof encoded!=='string')throw Error('Missing local source raster');return Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));}
function decode(tile){
 const {nx,nz,x0,z0,step}=tile;
 if(!Number.isInteger(nx)||!Number.isInteger(nz)||nx<1||nz<1||nx>256||nz>256||step!==.5||!Number.isFinite(x0+z0))throw Error('Invalid source terrain tile');
 const n=(nx+1)*(nz+1),heightRaw=bytes(tile.heightLeF32),valid=bytes(tile.validU8),colors=bytes(tile.colorU8),normalRaw=bytes(tile.normalLeF32);
 if(heightRaw.length!==n*4||valid.length!==n||colors.length!==n*3||normalRaw.length!==n*12)throw Error('Incorrect local raster dimensions');
 const v=new DataView(heightRaw.buffer),h=Float32Array.from({length:n},(_,i)=>v.getFloat32(i*4,true));
 for(let i=0;i<n;i++)if(valid[i]>1||!Number.isFinite(h[i]))throw Error('Invalid source terrain sample');
 const nv=new DataView(normalRaw.buffer),normals=Float32Array.from({length:n*3},(_,i)=>nv.getFloat32(i*4,true));for(let i=0;i<n;i++)if(![normals[i*3],normals[i*3+1],normals[i*3+2]].every(Number.isFinite)||valid[i]&&(!(normals[i*3+1]>0)||Math.abs(Math.hypot(...normals.slice(i*3,i*3+3))-1)>.0001))throw Error('Incorrect direct source normal field');return {...tile,n,h,valid,colors,normals};
}
function colorAt(tiles,x,z){let best=.81,selected=null;
 for(const t of tiles){
  const u=(x-t.x0)/t.step,v=(z-t.z0)/t.step;
  if(u<-1.62||v<-1.62||u>t.nx+1.62||v>t.nz+1.62)continue;
  const i=Math.max(0,Math.min(t.nx,Math.round(u))),j=Math.max(0,Math.min(t.nz,Math.round(v))),k=j*(t.nx+1)+i;
  if(t.valid[k])return Array.from(t.colors.slice(k*3,k*3+3),x=>linear(x/255));for(let z0=Math.max(0,j-1);z0<=Math.min(t.nz,j+1);z0++)for(let x0=Math.max(0,i-1);x0<=Math.min(t.nx,i+1);x0++){const q=z0*(t.nx+1)+x0,d=Math.hypot((u-x0)*t.step,(v-z0)*t.step);if(t.valid[q]&&d<best){best=d;selected=Array.from(t.colors.slice(q*3,q*3+3),x=>linear(x/255));}}
 }
 return selected;
}
function sourceHeightAt(tiles,x,z){
 for(const t of tiles){const u=(x-t.x0)/t.step,v=(z-t.z0)/t.step;
  if(u<-.00001||v<-.00001||u>t.nx+.00001||v>t.nz+.00001)continue;
  const i=Math.min(t.nx-1,Math.max(0,Math.floor(u))),j=Math.min(t.nz-1,Math.max(0,Math.floor(v))),f=Math.max(0,Math.min(1,u-i)),g=Math.max(0,Math.min(1,v-j)),k=j*(t.nx+1)+i,a=k,b=k+t.nx+1,c=b+1,d=a+1;
  if(f+g<=1&&[a,d,b].every(q=>t.valid[q]))return t.h[a]+(t.h[d]-t.h[a])*f+(t.h[b]-t.h[a])*g;
  if(f+g>=1&&[c,b,d].every(q=>t.valid[q]))return t.h[c]+(t.h[b]-t.h[c])*(1-f)+(t.h[d]-t.h[c])*(1-g);
 }
 return undefined;
}
function sourceColorAt(tiles,x,z){
 for(const t of tiles){const u=(x-t.x0)/t.step,v=(z-t.z0)/t.step;
  if(u<-.00001||v<-.00001||u>t.nx+.00001||v>t.nz+.00001)continue;
  const i=Math.min(t.nx-1,Math.max(0,Math.floor(u))),j=Math.min(t.nz-1,Math.max(0,Math.floor(v))),f=Math.max(0,Math.min(1,u-i)),g=Math.max(0,Math.min(1,v-j)),k=j*(t.nx+1)+i,a=k,b=k+t.nx+1,c=b+1,d=a+1,ids=f+g<=1?[a,d,b]:[c,b,d],weights=f+g<=1?[1-f-g,f,g]:[f+g-1,1-f,1-g];
  if(!ids.every(q=>t.valid[q]))continue;const rgb=[0,0,0];for(let q=0;q<3;q++)for(let d=0;d<3;d++)rgb[d]+=linear(t.colors[ids[q]*3+d]/255)*weights[q];return rgb;
 }return null;
}
function sourceNormalAt(tiles,x,z){
 for(const t of tiles){const u=(x-t.x0)/t.step,v=(z-t.z0)/t.step;
  if(u<-.00001||v<-.00001||u>t.nx+.00001||v>t.nz+.00001)continue;
  const i=Math.min(t.nx-1,Math.max(0,Math.floor(u))),j=Math.min(t.nz-1,Math.max(0,Math.floor(v))),f=Math.max(0,Math.min(1,u-i)),g=Math.max(0,Math.min(1,v-j)),k=j*(t.nx+1)+i,a=k,b=k+t.nx+1,c=b+1,d=a+1;
  const ids=f+g<=1?[a,d,b]:[c,b,d],weights=f+g<=1?[1-f-g,f,g]:[f+g-1,1-f,1-g];
  if(!ids.every(q=>t.valid[q]))continue;const n=[0,0,0];for(let q=0;q<3;q++)for(let d=0;d<3;d++)n[d]+=t.normals[ids[q]*3+d]*weights[q];const mag=Math.hypot(...n);if(mag>0)return n.map(v=>v/mag);
 }return null;
}
function ribbonGeo(THREE,triangles,colors=null,normals=null){
 const pos=[],uv=[],col=[],nor=[],indices=[],by=new Map();
 for(const tri of triangles)for(const p of tri){const key=p.join(',');let i=by.get(key);if(i===undefined){i=pos.length/3;by.set(key,i);pos.push(...p);uv.push(p[0]*.85,p[2]*.85);if(colors){const c=colors(p);if(!c)throw Error('Shoulder source color unavailable');col.push(...c);}if(normals){const n=normals(p);if(!n)throw Error('Missing shared source normal');nor.push(...n);}}indices.push(i);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(indices);if(normals)g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));else g.computeVertexNormals();g.computeBoundingSphere();return g;
}
function representativePavement(THREE,base=null){
 const n=256,a=new Uint8Array(n*n*4);
 // Original neutral unmarked cycleway material, not measured surface color or
 // copied orthophoto. Mipmapped/anisotropic so small aggregate does not sparkle.
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const i=z*n+x,k=i*4;let h=(Math.imul(x+19,1103515245)^Math.imul(z+37,2654435761))>>>0;h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);h=(h^(h>>>16))>>>0;
  const v=105+h%7-3;
  if(base){const grain=h%11-5;const cell=(Math.imul(Math.floor(x/3)+73,1597334677)^Math.imul(Math.floor(z/3)+47,3812015801))>>>0;const aggregate=(cell%5)-2;a.set([...base.map(v=>Math.max(0,Math.min(255,v+grain+aggregate))),255],k);}else a.set([v,v+1,v,255],k);
 }
 const t=new THREE.DataTexture(a,n,n,THREE.RGBAFormat,THREE.UnsignedByteType);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;
}
// Low source-observed vegetation envelope: representative irregular tufts,
// not a botanical inventory. Scale is capped by actual local DSM-DTM height.
function sourceScrub(THREE,group,plan,tiles,pack,staticSource=false){
 if(!pack)return {count:0,maxContactErrorM:0,minClearanceM:null,dispose(){}};
 if(pack.schema!=='vride.coastal-source-scrub-review.v1'||!pack.reviewOnly||pack.section!==plan.key||!Array.isArray(pack.seeds)||pack.seeds.length>6000)throw Error('Unapproved source scrub packet');
 function scrubGeo(leaves,segments){
  const p=[],col=[];
  function leaf(angle,height,spread,base,width,color){
   const u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]],prev=[];
   for(let i=0;i<=segments;i++){const t=i/segments,r=base+spread*t*t,y=height*t,w=width*(1-.96*t);
    const a=[u[0]*r-v[0]*w,y,u[1]*r-v[1]*w],b=[u[0]*r+v[0]*w,y,u[1]*r+v[1]*w];
    if(prev.length){p.push(...prev[0],...prev[1],...a,...prev[1],...b,...a);for(let n=0;n<6;n++)col.push(...color.map(linear));}prev.splice(0,2,a,b);
   }
  }
  for(let i=0;i<leaves;i++){
   const h=((Math.imul(i+31,2654435761)>>>0)%1000)/1000,angle=i*2.39996323;
   leaf(angle,i===0?1:.42+.55*h,.31+.45*(1-h),.06+.10*h,.025+.018*h,[.25+.15*h,.31+.15*h,.17+.08*h]);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.computeBoundingSphere();
  if(Math.max(...Array.from({length:p.length/3},(_,i)=>Math.hypot(p[i*3],p[i*3+2])))>1.001)throw Error('Scrub radius overflow');return g;
 }
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.96});
 const nearCount=pack.seeds.filter(s=>!staticSource||s.shoulderClearanceM-s.representativeRadiusM<=30).length,farCount=pack.seeds.length-nearCount;
 const isFar=s=>staticSource&&s.shoulderClearanceM-s.representativeRadiusM>30;
 const chunkKey=s=>(isFar(s)?'far':'near')+(staticSource?':'+Math.floor(s.x/48)+':'+Math.floor(s.z/48):'');
 const counts=new Map();for(const s of pack.seeds){const k=chunkKey(s);counts.set(k,(counts.get(k)||0)+1);}
 const chunks=new Map(),nearGeo=scrubGeo(24,4),farGeo=farCount?scrubGeo(10,3):null;for(const [k,count] of counts){const mesh=new THREE.InstancedMesh(k.startsWith('far')?farGeo:nearGeo,mat,count);mesh.name='Source scrub '+k;mesh.receiveShadow=true;chunks.set(k,{mesh,count,next:0});}
 let nearIndex=0,farIndex=0;
 const object=new THREE.Object3D();let maxErr=0,minClear=Infinity;
 const dist=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz);};
 const inside=(x,z,a,b,c)=>{const vals=[[a,b],[b,c],[c,a]].map(([u,v])=>(v[0]-u[0])*(z-u[2])-(v[2]-u[2])*(x-u[0]));return vals.every(x=>x>=0)||vals.every(x=>x<=0);};
 for(let i=0;i<pack.seeds.length;i++){
  const s=pack.seeds[i],{x,z,y,observedHeightM:h,representativeRadiusM:r,shoulderClearanceM:cert}=s;
  if(s.sourceClass!=='duin'||![x,z,y,h,r,cert].every(Number.isFinite)||h<.179||h>.651||r<.2||r>.701||cert<r+.30)throw Error('Unverified measured scrub seed');
  const gy=sourceHeightAt(tiles,x,z);if(!Number.isFinite(gy)||Math.abs(gy-y)>.012)throw Error('Measured scrub root lacks source ground');
  let nearest=Infinity;
  for(let j=1;j<plan.rows.length;j++){
   const a=plan.rows[j-1],b=plan.rows[j];if(Math.abs(a.c[0]-x)>45||Math.abs(a.c[2]-z)>45)continue;
   if(inside(x,z,a.ls,a.rs,b.ls)||inside(x,z,a.rs,b.rs,b.ls))throw Error('Measured scrub intersects physical shoulder');
   nearest=Math.min(nearest,dist(x,z,a.ls,b.ls),dist(x,z,a.rs,b.rs));
  }
  if(nearest<r+.299)throw Error('Measured scrub swept radius intersects shoulder');
  maxErr=Math.max(maxErr,Math.abs(gy-y));minClear=Math.min(minClear,nearest-r);
  object.position.set(x,gy,z);object.rotation.set(0,i*2.39996323,0);object.scale.set(r,h,r);object.updateMatrix();const chunk=chunks.get(chunkKey(s));chunk.mesh.setMatrixAt(chunk.next++,object.matrix);if(isFar(s))farIndex++;else nearIndex++;
 }
 for(const chunk of chunks.values()){if(chunk.next!==chunk.count)throw Error("Static scrub chunk count mismatch");chunk.mesh.instanceMatrix.needsUpdate=true;chunk.mesh.computeBoundingSphere();group.add(chunk.mesh);}if(nearIndex!==nearCount||farIndex!==farCount)throw Error("Static scrub count mismatch");
 return {count:pack.seeds.length,nearCount,farCount,chunkCount:chunks.size,maxChunkInstances:Math.max(...counts.values()),maxContactErrorM:maxErr,minClearanceM:minClear,dispose(){mat.dispose();}};
}
export function mountCoastalSourceReviewContext(THREE,scene,plan,document){
 if(!plan?.held||plan.trainerAllowed||document?.schema!=='vride.coastal-source-context-review.v1'||document.status!=='HOLD_NO_RUNTIME')throw Error('Held context only');
 const section=document.sections?.find(s=>s.key===plan.key);
 if(!section?.noInpaint||section.waterSurfaceApproved||section.buildingSurfaceApproved||section.representativeMaterialOnly!==true||section.sourceProfileDatum!=='EGM2008')throw Error('Unsupported source context');
 const tiles=section.terrainTiles.map(decode);let sourceContactMaxM=0,sourceContactChecks=0;for(const row of plan.rows)for(const p of [row.ls,row.a,row.c,row.b,row.rs]){const h=sourceHeightAt(tiles,p[0],p[2]);if(!Number.isFinite(h))throw Error('Missing ground under measured cross-section: '+row.s);sourceContactMaxM=Math.max(sourceContactMaxM,Math.abs(h-p[1]));sourceContactChecks++;}if(sourceContactMaxM>.012)throw Error('Source terrain alignment mismatch '+sourceContactMaxM);const group=new THREE.Group();group.name='HOLD direct coastal source corridor';scene.add(group);
 const groundMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:0,side:THREE.DoubleSide});
 let originalTriangles=0,retainedTriangles=0,clippedTriangles=0,invalidCells=0,cutCells=0,clippedAreaM2=0;const staticReports=[],preservedRootKeys=new Set();
 for(const t of tiles){
  const width=t.nx+1,positions=new Float32Array(t.n*3),colors=new Float32Array(t.n*3),indices=[];
  for(let z=0;z<=t.nz;z++)for(let x=0;x<=t.nx;x++){
   const k=z*width+x;positions.set([t.x0+x*t.step,t.h[k],t.z0+z*t.step],3*k);
   colors.set([linear(t.colors[k*3]/255),linear(t.colors[k*3+1]/255),linear(t.colors[k*3+2]/255)],3*k);
   if(x===t.nx||z===t.nz)continue;
   const a=k,b=k+width,c=b+1,d=a+1;
   for(const tri of [[a,b,d],[c,d,b]])if(tri.every(i=>t.valid[i]))indices.push(...tri);else invalidCells++;
  }
  const grid={x0:t.x0,z0:t.z0,step:t.step,nx:t.nx,nz:t.nz},cut=plan.cutIndex(grid,{includeShoulders:true});
  let inputIndices=new Uint32Array(indices);if(section.staticTerrainReview){if(section.staticTerrainReview.schema!=="vride.coastal-static-terrain-review.v1"||section.staticTerrainReview.reviewOnly!==true||!section.shoulderOwnership)throw Error("Unapproved static terrain source review");const adaptive=makeStaticCoastalReviewTerrainIndices(t,plan.road,cut,[...(section.lowScrub?.seeds||[]),...(section.tallShrub?.seeds||[])],section.staticTerrainReview.options);if(adaptive.stats.nativeTriangles!==indices.length/3)throw Error("Static terrain native source coverage mismatch");inputIndices=adaptive.indices;staticReports.push(adaptive.stats);for(const rootKey of adaptive.rootKeys)preservedRootKeys.add(rootKey);}
  originalTriangles+=inputIndices.length/3;
  const original=new THREE.BufferGeometry();
  original.setAttribute('position',new THREE.BufferAttribute(positions,3));
  original.setAttribute('color',new THREE.BufferAttribute(colors,3));original.setAttribute('normal',new THREE.BufferAttribute(t.normals,3));
  cutCells+=cut.cells.size;
  const result=cutSimulatedTerrainTile(THREE,original,inputIndices,cut);
  retainedTriangles+=result.indices.length/3;
  original.setIndex(new THREE.BufferAttribute(result.indices,1));
  original.computeBoundingSphere();
  const terrain=new THREE.Mesh(original,groundMat);terrain.name='Actual finite AHN6 terrain';terrain.receiveShadow=true;group.add(terrain);
  if(result.fragments){const n=result.fragments.attributes.normal.array;for(let i=0;i<n.length;i+=3){const q=Math.hypot(n[i],n[i+1],n[i+2]);if(!(q>1e-8))throw Error('Invalid source cut normal');n[i]/=q;n[i+1]/=q;n[i+2]/=q;}clippedTriangles+=result.fragments.attributes.position.count/3;const a=result.fragments.attributes.position.array;for(let i=0;i<a.length;i+=9)clippedAreaM2+=Math.abs((a[i+3]-a[i])*(a[i+8]-a[i+2])-(a[i+5]-a[i+2])*(a[i+6]-a[i]))*.5;const mesh=new THREE.Mesh(result.fragments,groundMat);mesh.name='Exact coastal ribbon terrain cut fragment';mesh.receiveShadow=true;group.add(mesh);}
 }
 if(staticReports.length){const expectedRoots=new Set([...(section.lowScrub?.seeds||[]),...(section.tallShrub?.seeds||[])].map(s=>s.x+","+s.z));if(expectedRoots.size!==preservedRootKeys.size||[...expectedRoots].some(x=>!preservedRootKeys.has(x)))throw Error("Static terrain omitted direct source scrub root");}
 const cutAreaM2=(originalTriangles-retainedTriangles)*.125-clippedAreaM2,expectedFullRibbonAreaM2=plan.audit.pavementAreaM2+plan.audit.shoulderAreaM2;if(Math.abs(cutAreaM2-expectedFullRibbonAreaM2)>.05){scene.remove(group);group.traverse(m=>m.geometry?.dispose());groundMat.dispose();throw Error('Missing source terrain under pavement/shoulder '+(cutAreaM2-expectedFullRibbonAreaM2));}const semantic=section.semanticCoverReview||null;if(semantic&&(semantic.schema!=="vride.coastal-semantic-cover-review.v1"||semantic.reviewOnly!==true||semantic.noPhototexture!==true||semantic.sourceYear!==2026||semantic.classificationBlockM!==2||![semantic.cyclewayBaseSRGB,semantic.semiPavedBaseSRGB].every(x=>Array.isArray(x)&&x.length===3&&x.every(v=>Number.isInteger(v)&&v>=0&&v<=255))||semantic.interpolatedSourceColors!==true||!section.shoulderOwnership))throw Error("Unapproved semantic source material");const ownership=section.shoulderOwnership?validateCoastalReviewShoulder(plan,section.shoulderOwnership):null,sharedNormal=ownership?(p=>sourceNormalAt(tiles,p[0],p[2])):null;const texture=representativePavement(THREE,semantic?.cyclewayBaseSRGB||null),pavementMat=new THREE.MeshStandardMaterial({map:texture,roughness:.9,metalness:0,side:THREE.DoubleSide});
 const asphalt=new THREE.Mesh(ribbonGeo(THREE,plan.pavement,null,sharedNormal),pavementMat);asphalt.name='Exact bounded source cycleway';asphalt.receiveShadow=true;group.add(asphalt);
 if(ownership){
  const footprintColor=(semantic?.semiPavedBaseSRGB||[150,143,125]).map(v=>linear(v/255));
  for(const [kind,tris]of Object.entries(ownership.groups)){const mat=kind==='cyclewayInset'?pavementMat:groundMat,colors=kind==='cyclewayInset'?null:kind==='semiPavedFootpath'?(()=>footprintColor):(p=>semantic?sourceColorAt(tiles,p[0],p[2]):colorAt(tiles,p[0],p[2]));const mesh=new THREE.Mesh(ribbonGeo(THREE,tris,colors,sharedNormal),mat);mesh.name='Source-owned shoulder: '+kind;mesh.receiveShadow=true;group.add(mesh);}
 }else{const shoulder=new THREE.Mesh(ribbonGeo(THREE,plan.shoulders,p=>colorAt(tiles,p[0],p[2])),groundMat);shoulder.name='Same source shoulder sampler';shoulder.receiveShadow=true;group.add(shoulder);}
 const scrub=sourceScrub(THREE,group,plan,tiles,section.lowScrub,!!section.staticTerrainReview);if(section.tallShrub&&!semantic)throw Error("Measured tall shrub review requires semantic source context");const shrubs=mountCoastalReviewShrubs(THREE,group,plan,section.tallShrub,(x,z)=>sourceHeightAt(tiles,x,z),{staticSource:!!section.staticTerrainReview});return {group,stats:{held:true,tileCount:tiles.length,sharedSourceNormals:true,observedLowScrubInstances:scrub.count,observedTallShrubInstances:shrubs.count,tallShrubChunks:shrubs.chunkCount??0,tallShrubRootContactMaxM:shrubs.maxContactErrorM,tallShrubShoulderClearanceMinM:shrubs.minClearanceM,nearObservedScrub:scrub.nearCount??scrub.count,farStaticObservedScrub:scrub.farCount??0,scrubChunkCount:scrub.chunkCount??0,maxScrubChunkInstances:scrub.maxChunkInstances??0,scrubRootContactMaxM:scrub.maxContactErrorM,scrubShoulderClearanceMinM:scrub.minClearanceM,sourceContactChecks,sourceContactMaxM,originalTriangles,retainedTriangles,clippedTriangles,invalidTrianglesOmitted:invalidCells,cutCells,clippedAreaM2,cutAreaM2,expectedFullRibbonAreaM2,
  sourcePavementTriangles:plan.pavement.length,sourceShoulderTriangles:plan.shoulders.length,sourceShoulderOwnership:ownership?.stats||null,semanticCoverReview:semantic?{sourceYear:semantic.sourceYear,classificationBlockM:semantic.classificationBlockM,noPhototexture:true,cyclewayBaseSRGB:semantic.cyclewayBaseSRGB,semiPavedBaseSRGB:semantic.semiPavedBaseSRGB,interpolatedSourceColors:true}:null,staticTerrainReview:staticReports.length?{nativeTriangles:staticReports.reduce((n,x)=>n+x.nativeTriangles,0),adaptiveTriangles:staticReports.reduce((n,x)=>n+x.adaptiveTriangles,0),coarseBlocks4:staticReports.reduce((n,x)=>n+x.coarseBlocks4,0),coarseBlocks8:staticReports.reduce((n,x)=>n+x.coarseBlocks8,0),farCoarseBlocks:staticReports.reduce((n,x)=>n+x.farCoarseBlocks,0),protectedRoots:staticReports.reduce((n,x)=>n+x.protectedRoots,0),uniqueProtectedRoots:preservedRootKeys.size,protectedRootRejects:staticReports.reduce((n,x)=>n+x.protectedRootRejects,0),maxHeightErrorM:Math.max(...staticReports.map(x=>x.maxHeightErrorM)),maxColorError:Math.max(...staticReports.map(x=>x.maxColorError)),minInterpolatedNormalDot:Math.min(...staticReports.map(x=>x.minInterpolatedNormalDot)),minimumCoarseRoadClearanceM:Math.min(...staticReports.map(x=>x.minimumCoarseRoadClearanceM??Infinity)),staticNoPop:true}:null,sourcePavementAreaM2:plan.audit.pavementAreaM2,waterSurfaces:0,buildingSurfaces:0,syntheticRails:0},dispose(){scene.remove(group);group.traverse(m=>m.geometry?.dispose());groundMat.dispose();pavementMat.dispose();texture.dispose();scrub.dispose();shrubs.dispose();}};
}








