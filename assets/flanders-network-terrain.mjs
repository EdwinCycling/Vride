import {makeRoadIndex} from './world-roadbed.js?v=11';
import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
import {makeFlandersMesh} from './flanders-corridor-terrain.mjs';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const crests=[[6070,2750,13,310],[6930,2780,15,330],[7370,3460,31,340],
 [7390,4520,29,400],[6640,4790,21,330],[5650,4780,18,350],
 [5220,3910,24,370],[5260,2880,24,330],[6910,4080,23,410]];
function naturalHeight(x,z){
 let h=72+4*Math.sin((x-5000)/280)*Math.cos((z-2600)/350);
 for(const [cx,cz,a,r] of crests){const d=((x-cx)**2+(z-cz)**2)/(r*r);h+=a*Math.exp(-d);}
 return h;
}
// Subtle crop and pasture parcels, aligned loosely with the local field pattern.
// The smooth edge keeps the colour continuous across the surrounding world mesh.
function fieldTint(x,z,edge){
 const u=(x*.932+z*.362+18*Math.sin(z/210))/115;
 const v=(-x*.362+z*.932+23*Math.sin(x/260))/185;
 const ix=Math.floor(u),iz=Math.floor(v),fu=u-ix,fv=v-iz;
 let hash=Math.imul(ix^0x51f15e,0x45d9f3b)^Math.imul(iz^0x317a,0x27d4eb2d);
 hash=Math.imul(hash^(hash>>>16),0x45d9f3b)>>>0;
 const palette=[[.76,.97,.59],[.98,.91,.62],[.83,1.00,.67],[1.04,.96,.68],[.79,.94,.61]];
 const c=palette[hash%palette.length],border=Math.min(fu*115,(1-fu)*115,fv*185,(1-fv)*185);
 const amount=smooth(0,12,border)*smooth(0,160,edge)*.78;
 return [.91,.98,.74].map((base,i)=>base+(c[i]-base)*amount);
}
// Local designed terrain. Its boundary follows the coarse world lattice and
// retains the original height there. Foreign roads and existing terrain win.
export function buildFlandersNetworkTerrain({THREE,noise,coarseHeightAt,coarseGrid,worldSamples,protectedAt=()=>false,excludeHoles=[]}){
 const source=worldSamples.filter(p=>p.segmentId?.startsWith('flanders-net-'));
 if(!source.length)return null;
 const {x0,z0,step,nx,nz}=coarseGrid;
 let span=6400,n=Math.ceil(span/step),minX,minZ;
 const bounds=()=>{minX=Math.floor((6340-span/2-x0)/step);minZ=Math.floor((3750-span/2-z0)/step);};
 bounds();
 const protectedBounds=()=>{
  if(minX<0||minZ<0||minX+n>nx||minZ+n>nz)return true;
  for(let j=0;j<=12;j++)for(let i=0;i<=12;i++)
   if(protectedAt(x0+(minX+n*i/12)*step,z0+(minZ+n*j/12)*step,30))return true;
  return false;
 };
 // Carry the rolling landscape well beyond the network. A short transition to
 // the surrounding world relief produces an artificial ridge on the horizon.
 while(protectedBounds()&&span>3000){
  span=([5600,5000,4200,3000].find(s=>s<span)??3000);n=Math.ceil(span/step);bounds();
 }
 if(protectedBounds())return null;
 if(minX<0||minZ<0||minX+n>nx||minZ+n>nz)return null;
 // Preserve previously owned terrain cells, including disconnected corridor
 // patches. Adjacent runs are merged so the transition stays inexpensive.
 const exclusions=[];
 for(let j=minZ;j<minZ+n;j++){
  let start=-1;
  const flush=end=>{if(start<0)return;const a=x0+start*step,b=x0+end*step,z=z0+j*step;
   const prev=exclusions.find(r=>r.x0===a&&r.x1===b&&Math.abs(r.z1-z)<.001);
   if(prev)prev.z1=z+step;else exclusions.push({x0:a,x1:b,z0:z,z1:z+step});start=-1;};
  for(let i=minX;i<=minX+n;i++){
   const owned=i<minX+n&&excludeHoles.some(h=>h?.contains(i,j));
   if(owned&&start<0)start=i;else if(!owned)flush(i);
  }
 }
 const excluded=(x,z)=>exclusions.some(r=>x>=r.x0&&x<r.x1&&z>=r.z0&&z<r.z1);
 const exclusionDistance=(x,z)=>{let d=Infinity;for(const r of exclusions)d=Math.min(d,Math.hypot(Math.max(r.x0-x,0,x-r.x1),Math.max(r.z0-z,0,z-r.z1)));return d;};
 const hole={minX,minZ,maxX:minX+n,maxZ:minZ+n,x0:x0+minX*step,z0:z0+minZ*step,
  x1:x0+(minX+n)*step,z1:z0+(minZ+n)*step,contains:(i,j)=>i>=minX&&i<minX+n&&j>=minZ&&j<minZ+n&&!excluded(x0+(i+.5)*step,z0+(j+.5)*step)};
 const groups=new Map();
 for(const p of source){if(!groups.has(p.segmentId))groups.set(p.segmentId,[]);groups.get(p.segmentId).push(p);}
 const roads=[...groups.values()].map(points=>({
  points,index:makeRoadIndex(points),x0:Math.min(...points.map(p=>p.x))-150,x1:Math.max(...points.map(p=>p.x))+150,
  z0:Math.min(...points.map(p=>p.z))-150,z1:Math.max(...points.map(p=>p.z))+150
 }));
 const foreign=makeRoadIndex(worldSamples.filter(p=>!p.segmentId?.startsWith('flanders-net-')));
 const size=n*step,div=Math.ceil(step/15),grid=n*div,fine=step/div,W=grid+1,heights=new Float32Array(W*W);
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const x=hole.x0+i*fine,z=hole.z0+j*fine,k=j*W+i,base=coarseHeightAt(x,z);
  const edge=Math.min(x-hole.x0,hole.x1-x,z-hole.z0,hole.z1-z);
  let nearest=150,weighted=0,weights=0;
  for(const r of roads){
   if(x<r.x0||x>r.x1||z<r.z0||z>r.z1)continue;
   const hit=r.index.nearest(x,z,150);if(!hit)continue;
   const d=hit.d,w=1/((d+12)**4);nearest=Math.min(nearest,d);weighted+=hit.y*w;weights+=w;
  }
  let y=naturalHeight(x,z);
  if(weights)y+=(weighted/weights-.06-y)*(1-smooth(6,150,nearest));
  const other=foreign.nearest(x,z,75),blend=smooth(0,Math.min(2600,span*.40),edge)*(other?smooth(12,75,other.d):1)*smooth(0,300,exclusionDistance(x,z));
  heights[k]=base+(y-base)*blend;
 }
 // Fit each independent road strip on the same triangles that are rendered.
 let changed=0,deepest=0;
 for(const {points} of roads){
  const inside=points.filter(p=>p.x>hole.x0+35&&p.x<hole.x1-35&&p.z>hole.z0+35&&p.z<hole.z1-35);
  if(inside.length<2)continue;
  const local=inside.map(p=>({x:p.x-hole.x0-size/2,z:p.z-hole.z0-size/2,y:p.y}));
  const rights=inside.map(p=>({x:-p.tz,z:p.tx}));
  const fit=fitStandaloneRoadbed(heights,grid,size,local,rights,{loop:false,halfWidth:3.1,clearance:.04});
  changed+=fit.changed;deepest=Math.max(deepest,fit.deepest);
 }
 const heightAt=(x,z)=>{
  if(x<hole.x0||x>hole.x1||z<hole.z0||z>hole.z1||excluded(x,z))return null;
  const fx=(x-hole.x0)/fine,fz=(z-hole.z0)/fine,i=Math.min(grid-1,Math.floor(fx)),j=Math.min(grid-1,Math.floor(fz));
  const u=fx-i,v=fz-j,k=j*W+i,a=heights[k],b=heights[k+W],c=heights[k+W+1],d=heights[k+1];
  return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
 };
 const mount=makeFlandersMesh({hole,grid,W,step:fine,heights},THREE,noise);
 return {hole,heightAt,near:(x,z,m=0)=>x>=hole.x0-m&&x<=hole.x1+m&&z>=hole.z0-m&&z<=hole.z1+m,
  mount:(scene,material)=>{const mesh=mount(scene,material);mesh.name='Flanders designed network terrain';
   if(exclusions.length){const indices=[];for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
    if(excluded(hole.x0+(i+.5)*fine,hole.z0+(j+.5)*fine))continue;
    const k=j*W+i;indices.push(k,k+W,k+1,k+W,k+W+1,k+1);
   }mesh.geometry.setIndex(indices);}
   const colors=mesh.geometry.getAttribute('color');
   for(let j=0;j<W;j++)for(let i=0;i<W;i++){
    const x=hole.x0+i*fine,z=hole.z0+j*fine,edge=Math.min(x-hole.x0,hole.x1-x,z-hole.z0,hole.z1-z);
    colors.setXYZ(j*W+i,...fieldTint(x,z,edge));
   }
   colors.needsUpdate=true;return mesh;},
  audit:{sourceKind:'designed',roads:roads.length,span,vertices:heights.length,changed,deepest}};
}
