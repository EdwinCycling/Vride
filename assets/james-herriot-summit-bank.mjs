import {herriotRelief} from './james-herriot-terrain.mjs';
import {makeRoadIndex} from './world-roadbed.js';

// A source-aligned, cell-aligned terrain refinement. The coarse mesh cannot
// resolve two curving mountain roadbeds well within a cell: it may depress
// both roadbanks to the lower lane. Evaluate the original authored relief and
// exact physical road height at finer vertices instead. No road or trainer
// geometry changes here. The paved shelf is narrow, with a continuous cut/fill
// taper back to the untouched relief; not a broad flat artificial platform.
const SOUTH='herriot-buttertubs-south',NORTH='herriot-buttertubs-north';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const SHOULDER_METERS=30,GROUND_CLEARANCE=.52,FADE_METERS=42,SPACING_METERS=1.8;

export function createHerriotSummitBankSource(samples){
 const south=samples.filter(p=>p.segmentId===SOUTH),north=samples.filter(p=>p.segmentId===NORTH);
 if(south.length<3||north.length<3||south.at(-1).segmentProgressMeters<2000)return null;
 const routes=[south,north].map(points=>({points,index:makeRoadIndex(points,24).memoizedRectQueries({maxEntries:128,maxIds:30000}),half:(points[0].roadWidthMeters??5.4)/2}));
 const area=[...south.filter(p=>p.segmentProgressMeters<=900),...north.filter(p=>p.segmentProgressMeters>=2400)];
 const bounds={x0:Math.min(...area.map(p=>p.x)),x1:Math.max(...area.map(p=>p.x)),z0:Math.min(...area.map(p=>p.z)),z1:Math.max(...area.map(p=>p.z))};
 const ground=(x,z)=>{
  const raw=herriotRelief(x,z),hits=[];
  // Consider nearby, physically distinct parts of a switchback, not just a
  // nearest-road Voronoi owner. Overlapping taper weights transition smoothly
  // between the two real grades instead of creating a vertical midpoint wall.
  for(const {index,half,points} of routes){
   const choices=[],core=half+1.4;
   for(const i of index.queryRect(x-SHOULDER_METERS,z-SHOULDER_METERS,x+SHOULDER_METERS,z+SHOULDER_METERS)){
    const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)),d=Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
    if(d>=SHOULDER_METERS)continue;
    choices.push({d,y:mix(a.y,b.y,t)-GROUND_CLEARANCE,m:mix(a.segmentProgressMeters,b.segmentProgressMeters,t),core});
   }
   choices.sort((a,b)=>a.d-b.d);const picked=[];
   for(const p of choices)if(!picked.some(q=>Math.abs(p.m-q.m)<35)){picked.push(p);const weight=1-smooth(core,SHOULDER_METERS,p.d);if(weight>0)hits.push({...p,w:weight});}
  }
  if(!hits.length)return raw;
  const paved=hits.filter(p=>p.d<=p.core).sort((a,b)=>a.d-b.d);if(paved.length)return paved[0].y;
  let strength=0,weighted=0,total=0;
  for(const p of hits){strength=Math.max(strength,p.w);weighted+=p.y*p.w;total+=p.w;}
  const closest=hits.reduce((a,b)=>a.d<b.d?a:b),blend=smooth(closest.core,closest.core+10,closest.d),target=mix(closest.y,weighted/total,blend);
  return mix(raw,target,strength);
 };
 // Do not resurface the remotely approved North course. Only the neighboring
 // roadbeds which can compete with the new South terrain are refined.
 const southIndex=makeRoadIndex(south,48);
 const weight=(x,z)=>{const n=southIndex.nearest(x,z,110);return n?1-smooth(72,110,n.d):0;};
 const pairedIndex=makeRoadIndex([...south,...north],32);
 const smoothWeight=(x,z)=>{const n=pairedIndex.nearest(x,z,SHOULDER_METERS+6);return n?smooth(6,11,n.d)*(1-smooth(SHOULDER_METERS-3,SHOULDER_METERS+5,n.d)):0;};
 return {bounds,ground,weight,smoothWeight};
}

export function buildHerriotSummitBankTerrain({THREE,samples,coarseGrid,coarseHeightAt,coarseGeometry,protectedHole}){
 const source=createHerriotSummitBankSource(samples);if(!source)return null;
 const {x0,z0,step,nx,nz}=coarseGrid,b=source.bounds,margin=FADE_METERS+18;
 const i0=Math.max(0,Math.floor((b.x0-margin-x0)/step)),i1=Math.min(nx,Math.ceil((b.x1+margin-x0)/step)),j0=Math.max(0,Math.floor((b.z0-margin-z0)/step)),j1=Math.min(nz,Math.ceil((b.z1+margin-z0)/step));
 if(i0>=i1||j0>=j1)return null;
 // Never overlap an existing historical lot, bridge, or private-mouth mesh.
 for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++)if(protectedHole?.contains(i,j))return null;
 const sub=Math.max(2,Math.ceil(step/SPACING_METERS)),delta=step/sub,cols=(i1-i0)*sub,rows=(j1-j0)*sub,w=cols+1,count=w*(rows+1);
 if(count>200000)return null;
 const ox=x0+i0*step,oz=z0+j0*step;
 function coarseAttr(name,x,z,ch){const attr=coarseGeometry.getAttribute(name),fx=clamp((x-x0)/step,0,nx),fz=clamp((z-z0)/step,0,nz),i=Math.min(nx-1,Math.floor(fx)),j=Math.min(nz-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*(nx+1)+i,s=attr.itemSize,a=attr.array[k*s+ch],b=attr.array[(k+nx+1)*s+ch],c=attr.array[(k+nx+2)*s+ch],d=attr.array[(k+1)*s+ch];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);}
 const heights=new Float32Array(count),pos=new Float32Array(count*3),uv=new Float32Array(count*2),color=new Float32Array(count*3),mixAttr=new Float32Array(count*2),shade=new Float32Array(count),indices=new Uint32Array(cols*rows*6);
 let maxReliefChange=0,maxInteriorReliefChange=0,maxSourceChange=0,maxCoarseChange=0,maxPerimeterDelta=0,maxInteriorSlope=0;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=j*w+i,x=ox+i*delta,z=oz+j*delta,edge=Math.min(i,j,cols-i,rows-j)*delta,base=coarseHeightAt(x,z),fin=source.ground(x,z),blend=smooth(0,FADE_METERS,edge)*source.weight(x,z),h=mix(base,fin,blend);
  if(edge===0)maxPerimeterDelta=Math.max(maxPerimeterDelta,Math.abs(h-base));
  const raw=herriotRelief(x,z);maxReliefChange=Math.max(maxReliefChange,Math.abs(h-raw));maxSourceChange=Math.max(maxSourceChange,Math.abs(fin-raw));if(edge>=FADE_METERS&&source.weight(x,z)>.99)maxInteriorReliefChange=Math.max(maxInteriorReliefChange,Math.abs(h-raw));maxCoarseChange=Math.max(maxCoarseChange,Math.abs(h-base));
  heights[k]=h;pos.set([x,h,z],3*k);uv.set([x/4,z/4],2*k);
  for(let c=0;c<3;c++)color[3*k+c]=coarseAttr('color',x,z,c);
  mixAttr[2*k]=coarseAttr('aMix',x,z,0);mixAttr[2*k+1]=coarseAttr('aMix',x,z,1);shade[k]=coarseAttr('aShade',x,z,0);
  if(i<cols&&j<rows)indices.set([k,k+w,k+1,k+w,k+w+1,k+1],6*(j*cols+i));
 }
 // A short, symmetric earthwork smoothing pass removes little interpolation
 // ridges between nearby source shelves, but never changes the road core,
 // natural relief, or original coarse perimeter. Smooth only the cut/fill
 // displacement, not the terrain itself, so existing hill detail is retained.
 const rawField=new Float32Array(count),smoothField=new Float32Array(count);
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const k=j*w+i,x=ox+i*delta,z=oz+j*delta,edge=Math.min(i,j,cols-i,rows-j)*delta;rawField[k]=herriotRelief(x,z);smoothField[k]=source.smoothWeight(x,z)*source.weight(x,z)*smooth(FADE_METERS-8,FADE_METERS,edge);}
 for(let pass=0;pass<3;pass++){
  const old=heights.slice();for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
   const k=j*w+i,t=.45*smoothField[k];if(t<.001)continue;
   const offset=old[k]-rawField[k],avg=((old[k-1]-rawField[k-1])+(old[k+1]-rawField[k+1])+(old[k-w]-rawField[k-w])+(old[k+w]-rawField[k+w]))/4;
   heights[k]=rawField[k]+mix(offset,avg,t);pos[k*3+1]=heights[k];
  }
 }
 maxReliefChange=0;maxInteriorReliefChange=0;maxCoarseChange=0;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const k=j*w+i,x=ox+i*delta,z=oz+j*delta,edge=Math.min(i,j,cols-i,rows-j)*delta,d=Math.abs(heights[k]-rawField[k]);maxReliefChange=Math.max(maxReliefChange,d);maxCoarseChange=Math.max(maxCoarseChange,Math.abs(heights[k]-coarseHeightAt(x,z)));if(edge>=FADE_METERS&&source.weight(x,z)>.99)maxInteriorReliefChange=Math.max(maxInteriorReliefChange,d);}
 const geo=new THREE.BufferGeometry();for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',color,3],['aMix',mixAttr,2],['aShade',shade,1]])geo.setAttribute(name,new THREE.BufferAttribute(data,size));geo.setIndex(new THREE.BufferAttribute(indices,1));geo.computeVertexNormals();
 // The shared terrain shader expects precomputed slope mixing. Actual newly
 // cut banks use its existing rock material, not upscaled flat grass. Fade
 // this normal-derived amount to the exact original attributes at the edge.
 const normals=geo.getAttribute('normal').array;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=j*w+i,edge=Math.min(i,j,cols-i,rows-j)*delta,blend=smooth(0,FADE_METERS,edge)*source.weight(ox+i*delta,oz+j*delta),ny=clamp(normals[3*k+1],.001,1),rock=smooth(.86,.66,ny),previous=mixAttr[2*k];
  if(edge>=FADE_METERS&&blend>.99)maxInteriorSlope=Math.max(maxInteriorSlope,Math.sqrt(Math.max(0,1-ny*ny))/ny);
  mixAttr[2*k]=mix(previous,rock,blend);
  const exposed=Math.max(0,rock-previous)*blend;
  for(let c=0;c<3;c++)color[3*k+c]=mix(color[3*k+c],1,exposed);
 }
 geo.computeBoundingSphere();
 const heightAt=(x,z)=>{let fx=(x-ox)/delta,fz=(z-oz)/delta;if(fx< -1e-8||fz< -1e-8||fx>cols+1e-8||fz>rows+1e-8)return null;fx=clamp(fx,0,cols);fz=clamp(fz,0,rows);const i=Math.min(cols-1,Math.floor(fx)),j=Math.min(rows-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*w+i,a=heights[k],b=heights[k+w],c=heights[k+w+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const overlapsDetail=(x,z,cfg)=>{const radius=cfg.halfSize+cfg.snap/2+cfg.updateDistance;return x+radius>=ox&&x-radius<=ox+cols*delta&&z+radius>=oz&&z-radius<=oz+rows*delta;};
 return {hole:{contains:(x,z)=>x>=i0&&x<i1&&z>=j0&&z<j1},overlapsDetail,heightAt,geo,mount(scene,material){const mesh=new THREE.Mesh(geo,material);mesh.name='Herriot Buttertubs summit source terrain';mesh.userData.placementGround=true;mesh.receiveShadow=true;scene.add(mesh);},audit:{cells:[i0,i1,j0,j1],spacing:delta,vertices:count,triangles:indices.length/3,maxReliefChange,maxInteriorReliefChange,maxSourceChange,maxCoarseChange,maxPerimeterDelta,maxInteriorSlope}};
}

export function withHerriotSummitBankTerrain(existing,bank){
 if(!bank)return existing;
 return {hole:{contains:(x,z)=>existing.hole.contains(x,z)||bank.hole.contains(x,z)},summitOverlapsDetail:bank.overlapsDetail,sourceOverlapsDetail:existing.sourceOverlapsDetail,heightAt(x,z){const h=existing.heightAt(x,z);return h===null?bank.heightAt(x,z):h;},mount(scene,material){existing.mount(scene,material);bank.mount(scene,material);},audit:{...existing.audit,summitBank:bank.audit}};
}
