import {COAST_HABITAT_META as meta,COAST_HABITAT_RLE as tiles} from './simulated-coast-habitat-source.mjs';
const step=meta.stepM,side=meta.tileSizeM/step,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const rand=(x,z,s=0)=>{let n=Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca77)^Math.imul(s|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);return((n^(n>>>15))>>>0)/4294967296;};
export const COAST_HABITAT_CLASSES=Object.freeze({unknown:0,sand:1,openDune:2,closedDune:3,shrub:4,grass:5,woodland:6,agriculture:7,water:8,paving:9,building:10});
export function createCoastHabitat(origin){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;
 const decoded=new Map();
 function decode(key){if(decoded.has(key))return decoded.get(key);const data=tiles[key];if(!data)return null;const packed=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),out=new Uint8Array(side*side);let n=0;for(let i=0;i<packed.length;i+=2){if(!packed[i]||packed[i+1]>10||n+packed[i]>out.length)throw Error('Invalid BGT habitat tile '+key);out.fill(packed[i+1],n,n+packed[i]);n+=packed[i];}if(n!==out.length)throw Error('Incomplete BGT habitat tile '+key);decoded.set(key,out);return out;}
 function atRD(e,n){const E=Math.floor(e/1000)*1000,N=Math.floor(n/1000)*1000,tile=decode(E+'_'+N);if(!tile)return 0;const x=clamp(Math.floor((e-E)/step),0,side-1),z=clamp(Math.floor((N+1000-n)/step),0,side-1);return tile[z*side+x];}
 const at=(x,z)=>atRD(x+origin[0],origin[1]-z);
 return {origin,atRD,at,meta};
}
export function coastHabitatSand({habitat,grid,heights,wet,baseline}){
 if(!habitat||!baseline||heights.length!==baseline.length)return baseline;const out=baseline.slice(),{x0,z0,step:nxStep,nx,nz}=grid;let changed=0;
 const sandClass=c=>c===1?.92:c===2?.37:c===3?.13:0;
 // Public source cells describe habitat, not an exact resurveyed surface.
 // Blend neighboring classes into the existing broad terrain texture only.
 for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){const i=z*(nx+1)+x,h=heights[i];if(wet[i]||h<.5||h>29)continue;const px=x0+x*nxStep,pz=z0+z*nxStep,c=habitat.at(px,pz);if(c===8||c===9||c===10||c===0)continue;let mean=sandClass(c)*4;for(const dx of [-16,0,16])for(const dz of [-16,0,16])if(dx||dz)mean+=sandClass(habitat.at(px+dx,pz+dz));mean/=12;const broad=.87+.13*Math.sin(px*.009+pz*.011)*Math.cos(px*.007-pz*.008),v=Math.max(out[i],mean*broad);if(v>out[i]+1e-4){out[i]=v;changed++;}}
 return {sand:out,changedCells:changed};
}
export function planCoastHabitatPlants({habitat,points,ground,nearest,clearance,excluded=()=>false,maxRoadDistance=108}){
 if(!habitat||!points?.length)return {plants:[],stats:{count:0}};const [E,N]=habitat.origin,cells=new Set(),r=Math.ceil(maxRoadDistance/step)+1;
 // Geographic cell keys, not route row indexes, so reversing or combining a
 // route does not reshuffle existing plants. Sample at most every 20m of path.
 let last=null;for(const p of points){if(last&&Math.hypot(p.x-last.x,p.z-last.z)<20)continue;last=p;const gx=Math.floor((p.x+E)/step),gz=Math.floor((N-p.z)/step);for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)if(dx*dx+dz*dz<=r*r)cells.add((gx+dx)+':'+(gz+dz));}
 const plants=[],counts={},rejections={clearance:0,ground:0,source:0},stationBins=new Set(),byChunk=new Map();
 function place(cx,cz,kind,species,width,height,seed,cls){const x=cx-E,z=N-cz,near=nearest(x,z,maxRoadDistance);if(!near||near.d<7.5||near.d>maxRoadDistance||excluded(x,z)||!clearance(x,z,.8+width*.55)){rejections.clearance++;return;}
  // Stay inside the source habitat after random jitter; do not infer plants
  // inside BGT roads/buildings/water or uncovered cells.
  const actual=habitat.at(x,z);if(actual!==cls||[0,1,7,8,9,10].includes(actual)){rejections.source++;return;}
  if(actual===5&&near.d>35||actual===6&&near.d>28)return;
  // Distant dunes remain vegetated, but keep the dense foreground budget near
  // the rider. Stable public cell seed means no per-frame pop or reshuffle.
  if(near.d>40&&rand(seed,324)>Math.max(.16,.72-(near.d-40)/120))return;
  const a=width*.38,ys=[ground(x,z),ground(x-a,z-a),ground(x+a,z-a),ground(x-a,z+a),ground(x+a,z+a)],y=ys[0],spread=Math.max(...ys)-Math.min(...ys);if(!ys.every(Number.isFinite)||y<.7||y>32||spread>(kind==='shrub'?.36:.28)){rejections.ground++;return;}
  const row={x,y:Math.min(...ys)-.022,z,groundY:y,width,height,kind,species,cls,angle:rand(seed,117)*Math.PI*2,tint:.83+.27*rand(seed,213),d:near.d,station:near.segmentProgressMeters};plants.push(row);counts[species]=(counts[species]??0)+1;stationBins.add(Math.floor(row.station/1000));const k=Math.floor(x/160)+':'+Math.floor(z/160);if(!byChunk.has(k))byChunk.set(k,[]);byChunk.get(k).push(row);}
 for(const cell of cells){const [gx,gz]=cell.split(':').map(Number),cx=(gx+.5)*step,cz=(gz+.5)*step,cls=habitat.atRD(cx,cz);if(![2,3,4,5,6].includes(cls))continue;const patch=.5+.24*Math.sin(cx*.071+cz*.051)+.17*Math.cos(cx*.126-cz*.071),salt=gx*100003+gz;
  const count=cls===2?(rand(gx,gz,3)<patch?3+Math.floor(rand(gx,gz,4)*3):1):cls===3?3:cls===4?2:cls===5?1:1;
  for(let i=0;i<count;i++){const e=cx+(rand(gx,gz,i+37)-.5)*step*.86,n=cz+(rand(gx,gz,i+71)-.5)*step*.86,seed=salt+i*7919;let kind='grass',species='marram';
   if(cls===4||cls===3&&rand(gx,gz,i+119)<.48){kind='shrub';species=rand(gx,gz,i+31)<.44?'broom':rand(gx,gz,i+32)<.62?'juniper':'hawthorn';}
   else if(cls===3)species=rand(gx,gz,i+8)<.58?'marram':'fescue';else if(cls===5||cls===6)species=rand(gx,gz,i+9)<.48?'fescue':rand(gx,gz,i+10)<.66?'ryegrass':'tufted-hairgrass';else if(rand(gx,gz,i+12)<.19)species='fescue';
   const u=rand(gx,gz,i+18),width=kind==='shrub'?.75+u*1.35:species==='marram'?.54+u*.88:.38+u*.58,height=kind==='shrub'?.48+u*1.1:species==='marram'?.48+u*.62:.24+u*.44;place(e,n,kind,species,width,height,seed,cls);
  }
 }
 return {plants,byChunk,stats:{count:plants.length,counts,rejections,candidateCells:cells.size,stationBins:stationBins.size,sourceTileCount:meta.tileCount,representativeSpecies:true}};
}
// Cards are curved and interleaved, with transparent detailed leaf silhouettes.
// Real Blender species images from .05 replace fallback alpha at detail>=90.
function grassCardGeometry(T){const pos=[],uv=[],indices=[];for(let k=0;k<5;k++){const a=k*2.39996,dx=Math.cos(a),dz=Math.sin(a),w=.75+.21*Math.sin(k*2),offset=k===0?0:.14;const base=pos.length/3;for(let row=0;row<3;row++){const y=row*.5,lean=y*y*.14;for(const u of [0,1]){pos.push((u-.5)*w*dx-offset*dz+lean*dz,y,(u-.5)*w*dz+offset*dx-lean*dx);uv.push(u,y);}}for(let j=0;j<2;j++){const i=base+j*2;indices.push(i,i+1,i+2,i+1,i+3,i+2);}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;}
// Real thin curved blades for near-route marram, not upright pale crossed cards.
// Representative species geometry; stable seed and actual terrain roots retained.
export function coastMarramBladeGeometry(T){const pos=[],col=[],idx=[];for(let i=0;i<32;i++){const a=i*2.399963,dx=Math.cos(a),dz=Math.sin(a),rx=-dz,rz=dx,h=.45+.53*rand(i,711,1),lean=.14+.36*rand(i,711,2),root=.04+.14*rand(i,711,3),width=.015+.014*rand(i,711,4),shade=.75+.27*rand(i,711,5),base=pos.length/3,green=new T.Color(i%5===0?0x8e9263:0x70834e),tip=new T.Color(i%7===0?0xb5aa6b:0x8e9b64);for(let j=0;j<=4;j++){const t=j/4,y=h*t,x=dx*(root+lean*t*t),z=dz*(root+lean*t*t),w=width*(1-.98*t)*(.75+.25*Math.sin(t*Math.PI)),c=green.clone().lerp(tip,t*t).multiplyScalar(shade);for(const sign of [-1,1]){pos.push(x+rx*w*sign,y,z+rz*w*sign);col.push(c.r,c.g,c.b);}if(j){const k=base+(j-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g;}
function fallbackTexture(T,canvas2d,species){const [c,g]=canvas2d(256,256);const seed=species==='marram'?91:37;for(let i=0;i<65;i++){const x=128+(rand(i,seed,1)-.5)*95,h=60+rand(i,seed,2)*165,bend=(rand(i,seed,3)-.5)*110,w=1+rand(i,seed,4)*3;g.strokeStyle=species==='marram'?`rgb(${133+Math.floor(rand(i,5)*48)},${132+Math.floor(rand(i,8)*31)},${63+Math.floor(rand(i,9)*35)})`:`rgb(${75+Math.floor(rand(i,5)*47)},${105+Math.floor(rand(i,8)*42)},${49+Math.floor(rand(i,9)*38)})`;g.lineWidth=w;g.beginPath();g.moveTo(x,250);g.quadraticCurveTo(x+bend*.24,250-h*.63,x+bend,250-h);g.stroke();}const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture;}
const grassCells={fescue:[0,1],ryegrass:[1,1],marram:[2,1],'tufted-hairgrass':[0,0]};
export function mountCoastHabitatPlants(T,scene,plan,{canvas2d,roadsideDetail,registerDensity,detail=100,naturalFinish=true,normalizeShrubEnvelope=false}={}){
 const group=new T.Group();group.name='BGT habitat-derived coast understory';group.userData={visualOnly:true,collision:false};scene.add(group);const geom=grassCardGeometry(T),marramGeom=naturalFinish&&detail>=85?coastMarramBladeGeometry(T):null,marramMat=marramGeom?new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide}):null,dummy=new T.Object3D(),color=new T.Color(),materials=new Map(),chunks=[];const shrubGeo=new T.IcosahedronGeometry(.55,1),shrubMat=new T.MeshStandardMaterial({color:0x738346,roughness:.92});
 function grassMaterial(species){if(materials.has(species))return materials.get(species);const map=fallbackTexture(T,canvas2d,species),m=new T.MeshStandardMaterial({map,alphaTest:.27,side:T.DoubleSide,roughness:.95,color:0xffffff}),grid={value:0},tile=grassCells[species]??grassCells.fescue;m.userData.floraGrid=grid;m.customProgramCacheKey=()=>`coast-grass-${species}`;m.onBeforeCompile=s=>{s.uniforms.uPlantAtlas=grid;s.vertexShader='uniform float uPlantAtlas;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>\n#ifdef USE_MAP\n if(uPlantAtlas>.5)vMapUv=(vec2(${tile[0]}.,${tile[1]}.)+.008+.984*uv)/vec2(3.,2.);\n#endif`);};roadsideDetail?.bind(m,'grass');materials.set(species,m);return m;}
 for(const [key,items] of plan.byChunk??[]){const [ix,iz]=key.split(':').map(Number),cx=(ix+.5)*160,cz=(iz+.5)*160,chunk=new T.Group();chunk.position.set(cx,0,cz);const types=new Map();for(const p of items){const k=p.kind==='shrub'?'shrub':marramGeom&&p.species==='marram'&&p.d<=28?'marram-blades':p.species;if(!types.has(k))types.set(k,[]);types.get(k).push(p);}
  for(const [type,rows] of types){rows.sort((a,b)=>rand(a.x*10,a.z*10)-rand(b.x*10,b.z*10));const shrub=type==='shrub',blades=type==='marram-blades',mesh=new T.InstancedMesh(shrub?shrubGeo:blades?marramGeom:geom,shrub?shrubMat:blades?marramMat:grassMaterial(type),rows.length);mesh.name='BGT coast '+type;for(let i=0;i<rows.length;i++){const p=rows[i];dummy.position.set(p.x-cx,p.y,p.z-cz);dummy.rotation.set(0,p.angle,0);dummy.scale.set(p.width,p.height,p.width);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(naturalFinish&&type==='marram')color.setRGB(p.tint*.63,p.tint*.86,p.tint*.66);else color.setScalar(p.tint);mesh.setColorAt(i,color);}mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=false;mesh.computeBoundingSphere();if(shrub)roadsideDetail?.add(mesh,'shrub',{normalizeSourceEnvelope:normalizeShrubEnvelope});registerDensity?.(mesh,'scenery');chunk.add(mesh);}
  group.add(chunk);chunks.push({chunk,cx,cz});
 }
 let oldX=Infinity,oldZ=Infinity;const update=(x,z)=>{if(Math.hypot(x-oldX,z-oldZ)<40)return;oldX=x;oldZ=z;for(const {chunk,cx,cz} of chunks)chunk.visible=Math.hypot(x-cx,z-cz)<490;};return {group,update,stats:{...plan.stats,chunks:chunks.length,naturalFinish,nearMarramBlades:marramGeom?plan.plants.filter(p=>p.species==='marram'&&p.d<=28).length:0,bladeTriangles:marramGeom?marramGeom.index.count/3:0}};
}
