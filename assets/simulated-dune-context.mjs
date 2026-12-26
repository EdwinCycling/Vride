import {SIMULATED_DUNE_SOURCE as source} from './simulated-dune-source.mjs?v=1';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const rand=(a,b,c=0)=>{let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);return ((n^(n>>>15))>>>0)/4294967296;};
function nearestStation(road,stations,x,z){let best=null;for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);if(!best||d<best.d)best={d,s:stations.stationAtRow(i-1+t)};}return best;}
// Material adaptation only, supported by the held public scene specifically
// labelled Northern dune area. Elevations, pavement, wet mask and existing sand
// outside this local region remain bit-for-bit unchanged.
export function planSimulatedDuneCover({origin,road,stations,sea,heights,grid}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!road?.length||!stations||!sea?.sand||!sea?.wet||!heights||!grid||sea.sand.length!==heights.length||sea.wet.length!==heights.length)return null;
 const center=[source.originRD[0]-origin[0],origin[1]-source.originRD[1]],near=nearestStation(road,stations,...center);if(!near||near.d>15)return null;
 const {x0,z0,step,nx,nz}=grid,width=nx+1;if(![x0,z0,step,nx,nz].every(Number.isFinite)||step<=0||width*(nz+1)!==heights.length)return null;
 const sand=sea.sand.slice(),R=158,minX=Math.max(0,Math.floor((center[0]-R-x0)/step)),maxX=Math.min(nx,Math.ceil((center[0]+R-x0)/step)),minZ=Math.max(0,Math.floor((center[1]-R-z0)/step)),maxZ=Math.min(nz,Math.ceil((center[1]+R-z0)/step));let changedCells=0,maxCover=0;
 for(let iz=minZ;iz<=maxZ;iz++)for(let ix=minX;ix<=maxX;ix++){
  const k=iz*width+ix,x=x0+ix*step,z=z0+iz*step,h=heights[k],r=Math.hypot(x-center[0],z-center[1]);if(sea.wet[k]||h<1.3||h>29||r>=R)continue;
  // Irregular dune patches rather than a hard circular sand painted field.
  const local=(1-smooth(88,R,r))*(.74+.17*rand(ix,iz,41));sand[k]=Math.max(sand[k],local);if(sand[k]>sea.sand[k]+.0001)changedCells++;maxCover=Math.max(maxCover,sand[k]);
 }
 if(!changedCells)return null;
 return {center,anchorM:near.s,anchorDistanceM:near.d,sand,changedCells,maxCover,visualOnly:true,sourceKind:'representative-northern-dune-context-from-public-preview',sourceResidualM:source.alignmentResidualM,excludes:(x,z)=>Math.hypot(x-center[0],z-center[1])<120};
}
export function planSimulatedDuneGrass({cover,ground,nearest,clearance,detail=75}){
 if(!cover||typeof ground!=='function'||typeof nearest!=='function'||typeof clearance!=='function')return {plants:[],stats:{sourcePlants:0,authoredPlants:0}};
 const [cx,cz]=cover.center,plants=[],grid=new Map(),cell=1.5,seeds=source.anchors.map(a=>({...a,x:cx+a.x,z:cz+a.z}));let sourcePlants=0,authoredPlants=0;
 function place(x,z,width,height,seed,authored){
  if(![x,z,width,height].every(Number.isFinite)||Math.hypot(x-cx,z-cz)>135||!clearance(x,z,3+width*.5))return;
  const d=nearest(x,z,120)?.d??Infinity;if(d<8||d>115)return;
  const h=ground(x,z),r=width*.51,hs=[h,ground(x-r,z-r),ground(x+r,z-r),ground(x-r,z+r),ground(x+r,z+r)];if(!hs.every(Number.isFinite)||h<1.3||h>28||Math.max(...hs)-Math.min(...hs)>.20)return;
  // Keep the entire root footprint embedded instead of moving a detached
  // vegetation billboard to a height above the slope.
  const gx=Math.floor(x/cell),gz=Math.floor(z/cell);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if((grid.get(`${gx+a}:${gz+b}`)??[]).some(p=>Math.hypot(p.x-x,p.z-z)<.63))return;
  const row={x,y:Math.min(...hs)-.025,z,groundY:h,width,height,angle:rand(seed,31)*Math.PI*2,lod:detail>=55&&d<45?'mid':'low',authored,tint:.86+.24*rand(seed,33)};
  const k=`${gx}:${gz}`;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(row);plants.push(row);if(authored)authoredPlants++;else sourcePlants++;
 }
 for(let i=0;i<seeds.length;i++){const a=seeds[i];place(a.x,a.z,Math.max(.45,a.width),Math.max(.25,a.height),i+1000,false);}
 // Representative infill only inside the same source-preview landscape; not
 // surveyed plant positions. Grounded clumps follow the source placements in
 // irregular patches with open sand between them. More instances at detail75.
 const spacing=detail>=55?2.45:4.7,limit=detail>=55?1220:420;
 for(let iz=-Math.floor(135/spacing);iz<=Math.floor(135/spacing)&&plants.length<limit;iz++)for(let ix=-Math.floor(135/spacing);ix<=Math.floor(135/spacing)&&plants.length<limit;ix++){
  const x=cx+ix*spacing+(rand(ix,iz,7)-.5)*spacing*.8,z=cz+iz*spacing+(rand(ix,iz,8)-.5)*spacing*.8,r=Math.hypot(x-cx,z-cz);if(r>135)continue;
  const near=seeds.reduce((best,p)=>Math.min(best,Math.hypot(p.x-x,p.z-z)),Infinity);if(near>18)continue;
  const d=nearest(x,z,105)?.d??Infinity;if(d>100)continue;
  // Keep regular grass away from the actual cut and favor clustered, low
  // coastal vegetation in the first 45m visible from the saddle.
  const patch=.40+.23*Math.sin((x-cx)*.086+(z-cz)*.055)+.17*Math.cos((z-cz)*.13-(x-cx)*.043),density=patch+(d<22?.20:0);if(rand(ix,iz,9)>density)continue;
  const scale=.62+rand(ix,iz,11)*.72;place(x,z,.70*scale,.52*scale,ix*10007+iz,true);
 }
 return {center:cover.center,plants,stats:{sourcePlants,authoredPlants,visualOnly:true,sourceShape:'normalized user-project public representative grass models',sourceResidualM:source.alignmentResidualM}};
}
// Extra representative vegetation rooted on the *actual* cut-slope faces,
// never a guessed height from the base DEM inside a cut. Optional callback is
// evaluated during the existing wall mesh construction; no face is changed.
export function createSimulatedDuneFacePlants({cover,nearest,detail=75}){
 const plants=[],limit=detail>=55?520:160;
 function onFace(a,b,c,seed=0){
  if(!cover||plants.length>=limit)return;
  const cx=(a.x+b.x+c.x)/3,cz=(a.z+b.z+c.z)/3;if(Math.hypot(cx-cover.center[0],cz-cover.center[1])>120)return;
  const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z,nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,area2=Math.hypot(nx,ny,nz),up=Math.abs(ny)/area2;
  if(area2<.35||up<.56)return;
  const salt=Math.round(cx*10)^Math.round(cz*10)^seed,count=Math.min(5,Math.floor(area2*(detail>=55?.25:.12)+rand(salt,2)));
  for(let i=0;i<count&&plants.length<limit;i++){
   // Stay inside the face, rather than starting a plant at the sharp rim.
   const u=Math.sqrt(rand(salt,i,31)),v=rand(salt,i,32),w=[.10+.70*(1-u),.10+.70*u*(1-v),.10+.70*u*v];
   const x=a.x*w[0]+b.x*w[1]+c.x*w[2],z=a.z*w[0]+b.z*w[1]+c.z*w[2],y=a.y*w[0]+b.y*w[1]+c.y*w[2],d=nearest(x,z,24)?.d??Infinity;
   if(d<5.05||d>18.6||y<1.3||!Number.isFinite(y)||plants.some(p=>Math.hypot(p.x-x,p.z-z)<.48))continue;
   const width=.34+.28*rand(salt,i,33),height=.52+.36*rand(salt,i,34),slope=Math.sqrt(Math.max(0,1-up*up))/up;
   plants.push({x,y:y-.06-width*slope*.45,z,groundY:y,width,height,angle:rand(salt,i,35)*Math.PI*2,lod:detail>=55?'mid':'low',authored:true,surface:'cut',tint:.9+.2*rand(salt,i,36)});
  }
 }
 return {plants,onFace};
}
export function mountSimulatedDuneGrass(THREE,scene,plan){
 if(!plan?.plants?.length)return null;const group=new THREE.Group();group.name='Northern dune representative grass from public preview';group.userData={visualOnly:true,collision:false};scene.add(group);const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide}),dummy=new THREE.Object3D(),color=new THREE.Color();
 for(const lod of ['mid','low']){const list=plan.plants.filter(p=>p.lod===lod);if(!list.length)continue;const proto=source.prototypes[lod],g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(proto.positions,3));g.setAttribute('color',new THREE.Uint8BufferAttribute(proto.colors,3,true));g.setIndex(proto.indices);g.computeVertexNormals();const mesh=new THREE.InstancedMesh(g,material,list.length);mesh.name='Dune grass '+lod;list.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.angle,0);dummy.scale.set(p.width,p.height,p.width);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);color.setRGB(p.tint*1.10,p.tint,p.tint*.86);mesh.setColorAt(i,color);});mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);}
 return {group,stats:plan.stats,update(x,z){group.visible=Math.hypot(x-plan.center[0],z-plan.center[1])<1100;}};
}
