import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';
import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// A source-aligned local terrain patch: fine cells subdivide actual coarse triangles,
// with identical height on the boundary. All riding controls/timing stay untouched.
export function buildTuesdaySpiralTerrain({THREE,points,rights,coarseGrid,coarseHeightAt,fbm,center={x:0,z:0},connectors=[]}){
 const {x0,z0,step,nx,nz}=coarseGrid;
 const extent=Math.max(...points.map(p=>Math.max(Math.abs(p.x-center.x),Math.abs(p.z-center.z))))+100;
 const minX=Math.floor((center.x-extent-x0)/step),minZ=Math.floor((center.z-extent-z0)/step),count=Math.max(Math.ceil((center.x+extent-x0)/step)-minX,Math.ceil((center.z+extent-z0)/step)-minZ),maxX=minX+count,maxZ=minZ+count;
 if(minX<0||minZ<0||maxX>nx||maxZ>nz||maxX-minX!==maxZ-minZ)throw Error('Spiral patch must fit square coarse grid');
 const size=(maxX-minX)*step,sub=Math.ceil(step/1.6),grid=(maxX-minX)*sub,spacing=size/grid,w=grid+1,n=w*w,ox=x0+minX*step,oz=z0+minZ*step;
 const hole={contains:(i,j)=>i>=minX&&i<maxX&&j>=minZ&&j<maxZ};
 const heights=new Float32Array(n),distance=new Float32Array(n),rows=points.map((p,i)=>({x:p.x,y:p.y,z:p.z,segmentId:'spiral',kind:'road',segmentProgressMeters:i}));rows.push({...rows[0],segmentProgressMeters:points.length});for(const link of connectors)rows.push(...link.points.map((p,i)=>({...p,segmentId:link.id,kind:'road',segmentProgressMeters:i})));const index=makeRoadIndex(rows,18).memoizedRectQueries();
 // The immutable road-index memo keeps the original bucket scan order. Span
 // constants are reused across fine cells, with the original projection and
 // norm for any candidate that can win (including exact ties).
 const spans=rows.slice(0,-1).map((a,i)=>{const b=rows[i+1],vx=b.x-a.x,vz=b.z-a.z;return {x:a.x,z:a.z,y:a.y,vx,vz,vy:b.y-a.y,len2:vx*vx+vz*vz||1,id:a.segmentId};});
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){
  const x=ox+i*spacing,z=oz+j*spacing,k=j*w+i,base=coarseHeightAt(x,z),edge=Math.min(i,j,grid-i,grid-j)*spacing;
  const a=index.nearest(x,z,80);if(!a){heights[k]=base;distance[k]=100;continue;}
  const nearest={d:a.d,y:a.y,i:a.i},d=nearest.d;distance[k]=Math.min(100,d);let y=nearest.y-.10;
  if(d>4.5){let second=null,secondLimit2=Infinity;const nearestId=rows[nearest.i].segmentId;for(const m of index.queryRect(x-55,z-55,x+55,z+55)){
    const span=spans[m],rawGap=Math.abs(m-nearest.i),same=span.id===nearestId,gap=same&&span.id==='spiral'?Math.min(rawGap,points.length-rawGap):rawGap;if(same&&gap<24)continue;
    const px=x-span.x,pz=z-span.z,t=Math.max(0,Math.min(1,(px*span.vx+pz*span.vz)/span.len2)),ex=px-span.vx*t,ez=pz-span.vz*t;
    // Squared rejection is conservative by one micrometre, so near-boundary
    // candidates still use the original Math.hypot and strict comparison.
    if(ex*ex+ez*ez>secondLimit2)continue;
    const dist=Math.hypot(ex,ez);
    if(!second||dist<second.d){second={d:dist,y:span.y+span.vy*t};const limit=dist+1e-6;secondLimit2=limit*limit;}
   }
   if(second&&second.d<55){const a=Math.max(.1,d-4.5),b=Math.max(.1,second.d-4.5);y+=(second.y-nearest.y)*(a*a/(a*a+b*b));}
   y+=(base-y)*smooth(40,78,d);y+=(fbm(x/29+7,z/29+5,3)-.5)*.8*smooth(5,14,d);
  }
  heights[k]=base+(y-base)*smooth(0,42,edge);
 }
 const cx=ox+size/2,cz=oz+size/2,local=points.map(p=>({x:p.x-cx,y:p.y,z:p.z-cz}));
 const fit=fitStandaloneRoadbed(heights,grid,size,local,rights,{loop:true,clearance:.065});
 for(const c of connectors)fitStandaloneRoadbed(heights,grid,size,c.points.map(p=>({x:p.x-cx,y:p.y,z:p.z-cz})),c.rights,{loop:false,clearance:.065});
 for(let k=0;k<=grid;k++){heights[k]=coarseHeightAt(ox+k*spacing,oz);heights[grid*w+k]=coarseHeightAt(ox+k*spacing,oz+size);heights[k*w]=coarseHeightAt(ox,oz+k*spacing);heights[k*w+grid]=coarseHeightAt(ox+size,oz+k*spacing);}
 const heightAt=(x,z)=>{if(x<ox||x>ox+size||z<oz||z>oz+size)return null;const fx=(x-ox)/spacing,fz=(z-oz)/spacing,i=Math.min(grid-1,Math.floor(fx)),j=Math.min(grid-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*w+i,a=heights[k],b=heights[k+w],c=heights[k+w+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const pos=new Float32Array(n*3),uv=new Float32Array(n*2),col=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),field=new Float32Array(n*4),indices=new Uint32Array(grid*grid*6);
 shade.fill(1);for(let j=0,q=0;j<w;j++)for(let i=0;i<w;i++){const k=j*w+i,x=ox+i*spacing,z=oz+j*spacing;pos.set([x,heights[k],z],k*3);uv.set([x/4,z/4],k*2);if(i<grid&&j<grid){indices.set([k,k+w,k+1,k+w,k+w+1,k+1],q);q+=6;}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(new THREE.BufferAttribute(indices,1));geo.computeVertexNormals();
 const ga=new THREE.Color(.8,.95,.7),gb=new THREE.Color(1.3,1.15,.75),white=new THREE.Color(1,1,1),c=new THREE.Color();const normal=geo.attributes.normal.array;
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){const k=j*w+i,x=ox+i*spacing,z=oz+j*spacing,rock=smooth(.86,.66,normal[k*3+1]),dry=smooth(.3,.7,fbm(x/45,z/45,3));c.copy(ga).lerp(gb,dry).lerp(white,rock);col.set([c.r,c.g,c.b],k*3);const drift=.68*fbm(x/13+19,z/13+5,3)+.32*fbm(x/4+3,z/4+17,2);const snow=smooth(382,417,heights[k]+(drift-.5)*18)*smooth(.35,.68,normal[k*3+1])*smooth(.29,.64,drift);mix.set([rock,snow],k*2);field.set([heights[k],Math.max(0,distance[k]-spacing),Math.max(rock,snow),dry],k*4);}
 geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.setAttribute('aMix',new THREE.BufferAttribute(mix,2));geo.setAttribute('aShade',new THREE.BufferAttribute(shade,1));
 const mesh=(material)=>{const group=new THREE.Group();group.name='Tuesday spiral source-aligned fine ground';for(let j=0;j<grid;j+=48)for(let i=0;i<grid;i+=48){const x1=Math.min(grid,i+48),z1=Math.min(grid,j+48),idx=[];let min=Infinity,max=-Infinity;for(let z=j;z<=z1;z++)for(let x=i;x<=x1;x++){const k=z*w+x;min=Math.min(min,heights[k]);max=Math.max(max,heights[k]);if(x<x1&&z<z1)idx.push(k,k+w,k+1,k+w,k+w+1,k+1);}const g=new THREE.BufferGeometry();for(const key of ['position','uv','normal','color','aMix','aShade'])g.setAttribute(key,geo.getAttribute(key));g.setIndex(idx);g.boundingSphere=new THREE.Sphere(new THREE.Vector3(ox+(i+x1)*spacing/2,(min+max)/2,oz+(j+z1)*spacing/2),Math.hypot((x1-i)*spacing/2,(z1-j)*spacing/2,(max-min)/2)+2);const m=new THREE.Mesh(g,material);m.castShadow=true;m.receiveShadow=true;group.add(m);}return group;};
 return {hole,heightAt,heights,field,grid,spacing,ox,oz,size,mesh,audit:{vertices:n,grid,spacing,coarseCells:maxX-minX,fit,sourceUnchanged:true}};
}
