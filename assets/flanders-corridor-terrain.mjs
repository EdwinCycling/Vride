import {makeRoadIndex} from './world-roadbed.js?v=11';
import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
import {planFlandersNorthRimTransition,createFlandersNorthRimMesh} from './flanders-north-rim-transition.mjs?v=1';
import {createFlandersNorthCoarseOwner} from './flanders-north-coarse-owner.mjs?v=1';
// Bounded synthetic landscape repair around the directly ridden source corridor.
// This is not a surveyed terrain model: road alignment and GPX profile stay untouched.
const CENTER={x:9277.056248351386,z:6629.848119535531},RADIUS=480,REACH=340;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function buildFlandersCorridorField({coarseHeightAt,coarseGrid,worldSamples,center=CENTER}){
 const {x0,z0,step,nx,nz}=coarseGrid,n=Math.ceil(RADIUS*2/step),minX=Math.floor((center.x-x0)/step-n/2),minZ=Math.floor((center.z-z0)/step-n/2),maxX=minX+n,maxZ=minZ+n;
 if(minX<0||minZ<0||maxX>nx||maxZ>nz)return null;
 const hole={minX,maxX,minZ,maxZ,x0:x0+minX*step,x1:x0+maxX*step,z0:z0+minZ*step,z1:z0+maxZ*step,contains:(i,j)=>i>=minX&&i<maxX&&j>=minZ&&j<maxZ};
 const size=n*step,div=Math.ceil(step/3.5),grid=n*div,fine=step/div,W=grid+1,heights=new Float32Array(W*W),source=worldSamples.filter(p=>p.segmentId==='tuesday-flanders-route'),foreign=worldSamples.filter(p=>p.segmentId!=='tuesday-flanders-route'),src=makeRoadIndex(source).memoizedNearestQueries(),other=makeRoadIndex(foreign);
 const inTile=p=>p.x>hole.x0-25&&p.x<hole.x1+25&&p.z>hole.z0-25&&p.z<hole.z1+25;
 if(!source.some(inTile))return null;
 let changed=0,maxRaise=0;
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const x=hole.x0+i*fine,z=hole.z0+j*fine,k=j*W+i,base=coarseHeightAt(x,z),road=src.nearest(x,z,REACH);let y=base;
  if(road){const edge=Math.min(x-hole.x0,hole.x1-x,z-hole.z0,hole.z1-z),weight=(1-smooth(9,REACH,road.d))*smooth(0,140,edge);const target=road.y-.035;y=base+(target-base)*weight;
   const f=other.nearest(x,z,35);if(f&&f.y<y+.5){const protectedY=Math.min(y,f.y-.35);y+=(protectedY-y)*(1-smooth(7,28,f.d));}
   if(i===0||j===0||i===grid||j===grid)y=base;
  }
  heights[k]=y;if(Math.abs(y-base)>.001)changed++;maxRaise=Math.max(maxRaise,y-base);
 }
 // Native triangle fitting prevents local terrain intrusions; work in the same
 // aligned square grid and cap only the source strip, not foreign terrain.
 const pass=[];const flush=()=>{if(pass.length>1){const points=pass.map(p=>({x:p.x-hole.x0-size/2,y:p.y,z:p.z-hole.z0-size/2})),rights=pass.map(p=>({x:-p.tz,z:p.tx}));fitStandaloneRoadbed(heights,grid,size,points,rights,{loop:false,halfWidth:3.5,clearance:.025});}pass.length=0;};
 for(const p of source){if(inTile(p)&&p.x>hole.x0+18&&p.x<hole.x1-18&&p.z>hole.z0+18&&p.z<hole.z1-18)pass.push(p);else flush();}flush();
 const heightAt=(x,z)=>{if(x<hole.x0||x>hole.x1||z<hole.z0||z>hole.z1)return null;const fx=(x-hole.x0)/fine,fz=(z-hole.z0)/fine,i=Math.min(grid-1,Math.floor(fx)),j=Math.min(grid-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,a=heights[k],b=heights[k+W],c=heights[k+W+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 return {hole,grid,W,step:fine,heights,heightAt,audit:{synthetic:true,sourceId:'tuesday-flanders-route',changed,maxRaise,vertices:heights.length}};
}
export function makeFlandersMesh(field,THREE,noise){
 const {grid,W,step,heights,hole}=field,n=heights.length,positions=new Float32Array(n*3),uv=new Float32Array(n*2),colors=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),idx=[];
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){const k=j*W+i,x=hole.x0+i*step,z=hole.z0+j*step,y=heights[k],dx=(heights[j*W+Math.min(i+1,grid)]-heights[j*W+Math.max(i-1,0)])/step/2,dz=(heights[Math.min(j+1,grid)*W+i]-heights[Math.max(j-1,0)*W+i])/step/2,rock=smooth(.6,1.4,Math.hypot(dx,dz)),f=noise.fbm(x/85,z/85,3);positions.set([x,y,z],k*3);uv.set([x/4,z/4],k*2);colors.set([.87+.09*f,.97+.03*f,.70+.05*f],k*3);mix.set([rock,0],k*2);shade[k]=1;if(i<grid&&j<grid)idx.push(k,k+W,k+1,k+W,k+W+1,k+1);}
 const g=new THREE.BufferGeometry();for(const [name,data,size] of [['position',positions,3],['uv',uv,2],['color',colors,3],['aMix',mix,2],['aShade',shade,1]])g.setAttribute(name,new THREE.BufferAttribute(data,size));g.setIndex(idx);g.computeVertexNormals();
 return (scene,material)=>{const mesh=new THREE.Mesh(g,material);mesh.name='Flanders source-traced synthetic corridor terrain';mesh.receiveShadow=true;scene.add(mesh);return mesh;};
}

export function buildFlandersCorridorFields(args){
 const primary=buildFlandersCorridorField(args);if(!primary)return [];
 const fields=[primary];
 // The second measured section has a separate steep coarse-grid ridge.
 // Keep the original patch and its boundary intact.
 const anchor=args.worldSamples.find(p=>p.segmentId==='tuesday-flanders-route'&&Math.abs(p.segmentProgressMeters-8000)<1.5);
 if(anchor){
  const {x0,z0,step}=args.coarseGrid,n=Math.ceil(RADIUS*2/step);
  const minX=Math.floor((anchor.x-x0)/step-n/2),minZ=Math.floor((anchor.z-z0)/step-n/2),h=primary.hole;
  if(minX+n<=h.minX||minX>=h.maxX||minZ+n<=h.minZ||minZ>=h.maxZ){
   const extra=buildFlandersCorridorField({...args,center:anchor});if(extra)fields.push(extra);
  }
 }
 return fields;
}

export function buildFlandersCorridorTerrain({THREE,noise,...args}){
 const fields=buildFlandersCorridorFields(args);if(!fields.length)return null;
 const primary=fields[0],mounts=fields.map(f=>makeFlandersMesh(f,THREE,noise));
 let collar=null,collarMesh=null,collarField=-1;
 if(args.northRimTransition){for(let i=0;i<fields.length;i++){const plan=planFlandersNorthRimTransition({...args,field:fields[i]});if(!plan)continue;const mesh=createFlandersNorthRimMesh(THREE,plan);if(mesh){collar=plan;collarMesh=mesh;collarField=i;break;}}}
 const coarseOwner=args.northRimTransition?fields.map(field=>createFlandersNorthCoarseOwner({...args,field})).find(Boolean):null;
 const hole={x0:Math.min(...fields.map(f=>f.hole.x0)),x1:Math.max(...fields.map(f=>f.hole.x1)),
  z0:Math.min(...fields.map(f=>f.hole.z0),collar?.z0??Infinity),z1:Math.max(...fields.map(f=>f.hole.z1)),
  contains:(i,j)=>fields.some(f=>f.hole.contains(i,j))||!!collar?.contains(i,j)};
 const near=(x,z,margin=0)=>fields.some(f=>x>=f.hole.x0-margin&&x<=f.hole.x1+margin&&z>=f.hole.z0-margin&&z<=f.hole.z1+margin)||!!(collar&&x>=collar.x0-margin&&x<=collar.x1+margin&&z>=collar.z0-margin&&z<=collar.z1+margin);
 const heightAt=(x,z)=>{for(const f of fields){const y=f.heightAt(x,z);if(y!==null)return y;}return collar?.heightAt(x,z)??null;};
 return {hole,near,heightAt,coarseOwnerHeightAt:(x,z)=>coarseOwner?.heightAt(x,z)??null,audit:{...primary.audit,patches:fields.length,vertices:fields.reduce((n,f)=>n+f.heights.length,0),...(collar?{northRimTransition:collar.audit}:{})},
  mount(scene,material,source){const meshes=mounts.map(mount=>mount(scene,material));if(collarMesh)meshes.push(collarMesh.mount(scene,material,source,args.coarseGrid,meshes[collarField],fields[collarField]));return meshes;}};
}
