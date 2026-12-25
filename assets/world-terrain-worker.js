import { terrainPatchHeight } from './world-scenery.js?v=6';
import {sampleSmoothTerrain,blendSmoothTerrain} from './world-terrain-smoothing.mjs?v=1';
function sample(grid, values, stride, x, z, component=0) {
  const fx=(x-grid.originX)/grid.step, fz=(z-grid.originZ)/grid.step;
  const ix=Math.max(0,Math.min(grid.width-2,Math.floor(fx))), iz=Math.max(0,Math.min(grid.height-2,Math.floor(fz)));
  const u=Math.max(0,Math.min(1,fx-ix)), v=Math.max(0,Math.min(1,fz-iz));
  const a=(iz*grid.width+ix)*stride+component,b=((iz+1)*grid.width+ix)*stride+component,c=b+stride,d=a+stride;
  return u+v<=1?values[a]+(values[d]-values[a])*u+(values[b]-values[a])*v:values[c]+(values[b]-values[c])*(1-u)+(values[d]-values[c])*(1-v);
}
export function buildTerrainPatch({base, center, config, roads}) {
  // `size` is accepted for compact fixtures; production sends rectangular dimensions.
  base.width ||= base.size+1; base.height ||= base.size+1;
  const n=config.subdivisions, side=n+1, count=side*side;
  const positions=new Float32Array(count*3),uv=new Float32Array(count*2),colors=new Float32Array(count*3),normals=new Float32Array(count*3),mix=new Float32Array(count*2),shade=new Float32Array(count),indices=new Uint16Array(n*n*6);
  const bucketSize=16,buckets=new Map();
  for(const road of roads) { const key=`${Math.floor(road[0]/bucketSize)},${Math.floor(road[1]/bucketSize)}`;if(!buckets.has(key)) buckets.set(key,[]);buckets.get(key).push(road); }
  for(let row=0;row<side;row++) for(let col=0;col<side;col++) {
    const i=row*side+col,x=center.x-config.halfSize+col*config.spacing,z=center.z-config.halfSize+row*config.spacing;
    const ground=sample(base,base.heights,1,x,z),edge=Math.min(col,row,n-col,n-row)*config.spacing;
    const bx=Math.floor(x/bucketSize),bz=Math.floor(z/bucketSize);let nearestRoad=null,nearestRoadDistanceSq=1600,nearestBed=null,bedDistanceSq=64;
    for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)for(const p of buckets.get(`${bx+dx},${bz+dz}`)||[]) {
      const distanceSq=(p[0]-x)**2+(p[1]-z)**2;
      if(distanceSq<nearestRoadDistanceSq){nearestRoad=p;nearestRoadDistanceSq=distanceSq;}
      if(!p[4]&&distanceSq<bedDistanceSq){nearestBed=p;bedDistanceSq=distanceSq;}
    }
    const roadDistance=nearestRoad?Math.sqrt(nearestRoadDistanceSq):Infinity,near=!!nearestBed;
    const textureNoise=(Math.sin(x*.17+z*.11)+Math.sin(x*.07-z*.19))*0.12;
    let terrainY=terrainPatchHeight(ground,ground+textureNoise,edge,near);
    if(edge>16&&roadDistance>12){
      const t=Math.max(0,Math.min(1,(edge-16)/54)),fade=t*t*(3-2*t);
      terrainY+=(blendSmoothTerrain(ground,sampleSmoothTerrain(base,x,z),roadDistance)-ground)*fade;
    }
    if(nearestBed && Number.isFinite(Number(nearestBed[2]))) {
      const distance=Math.sqrt(bedDistanceSq),roadHalfWidth=Math.max(.5,Number(nearestBed[3])||3.5);
      const blendStart=roadHalfWidth+.25,blendEnd=blendStart+4.5,t=Math.max(0,Math.min(1,(distance-blendStart)/(blendEnd-blendStart)));
      const edgeFade=Math.max(0,Math.min(1,edge/16));
      const influence=(1-t*t*(3-2*t))*edgeFade,roadBed=Number(nearestBed[2])-.6;
      terrainY+=(Math.min(terrainY,roadBed)-terrainY)*influence;
    }
    positions.set([x,terrainY,z],i*3);uv.set([x/4,z/4],i*2);
    for(let k=0;k<3;k++){colors[i*3+k]=sample(base,base.colors,3,x,z,k);normals[i*3+k]=sample(base,base.normals,3,x,z,k);}
    for(let k=0;k<2;k++)mix[i*2+k]=sample(base,base.mix,2,x,z,k);shade[i]=sample(base,base.shade,1,x,z);
    if(row<n && col<n){const a=i,b=i+side,c=b+1,d=i+1;indices.set([a,b,d,b,c,d],(row*n+col)*6);}
  }
  // Lighting follows the refined surface, fading to the coarse normals at the
  // seam so that the old tile boundary stays invisible.
  for(let row=1;row<n;row++)for(let col=1;col<n;col++){
    const i=row*side+col,edge=Math.min(col,row,n-col,n-row)*config.spacing;
    const t=Math.max(0,Math.min(1,(edge-16)/54)),w=t*t*(3-2*t);
    if(!w)continue;
    const dx=(positions[(i+1)*3+1]-positions[(i-1)*3+1])/(2*config.spacing);
    const dz=(positions[(i+side)*3+1]-positions[(i-side)*3+1])/(2*config.spacing);
    const length=Math.hypot(dx,1,dz);
    const nx=normals[i*3]*(1-w)-dx/length*w,ny=normals[i*3+1]*(1-w)+w/length,nz=normals[i*3+2]*(1-w)-dz/length*w;
    const norm=Math.hypot(nx,ny,nz)||1;
    normals.set([nx/norm,ny/norm,nz/norm],i*3);
  }
  return {positions,uv,colors,normals,mix,shade,indices};
}
export function computeTerrainShade({heights,gridSize,worldSize,sun}) {
  const n=gridSize,w=n+1,step=worldSize/n,shade=new Float32Array(w*w),cavity=new Float32Array(w*w);
  const heightAt=(x,z)=>{const ix=Math.max(0,Math.min(n,Math.round(x))),iz=Math.max(0,Math.min(n,Math.round(z)));return heights[iz*w+ix];};
  for(let z=0;z<w;z++)for(let x=0;x<w;x++){
    const i=z*w+x,h=heights[i],around=heightAt(x-1,z)+heightAt(x+1,z)+heightAt(x,z-1)+heightAt(x,z+1);
    cavity[i]=Math.min(1.2,Math.max(.6,1-(around-4*h)*.06));let lit=1;
    for(let d=100;d<=900;d+=100){const px=x+sun.x*d/step,pz=z+sun.z*d/step;if(px<0||pz<0||px>n||pz>n)break;lit=Math.min(lit,(h+3+sun.y*d-heightAt(px,pz))/d*10);if(lit<=0){lit=0;break;}}
    const r=Math.hypot(x*step-worldSize/2,z*step-worldSize/2),t=Math.max(0,Math.min(1,(r-450)/200)),far=t*t*(3-2*t);shade[i]=1-far*.58*(1-Math.max(0,Math.min(1,lit)));
  }
  return {shade,cavity};
}
if(typeof self!=='undefined' && typeof self.postMessage==='function' && typeof document==='undefined') self.onmessage=event=>{
  const {id,type,payload}=event.data;
  try {const result=type==='shade'?computeTerrainShade(payload):buildTerrainPatch(payload);self.postMessage({id,type,result},Object.values(result).map(value=>value.buffer));}
  catch(error){self.postMessage({id,type,error:String(error?.message||error)});}
};
