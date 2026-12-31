import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// soften only the authored landscape behind the fictional final Stelvio valley return.
// A local Gaussian hillside blends the coarse escarpment without moving any roadway
// or changing the grid vertices that can contribute to road support triangles.
export function softenStelvioReturnCliffs({heights,gridSize,worldSize,samples,nearest,protectedLand=()=>false}){
 const step=worldSize/gridSize,half=worldSize/2,w=gridSize+1,from=8750,to=12450,reach=1650;
 const target=samples.filter(p=>p.segmentId==='stelvio-valley-return'&&p.segmentProgressMeters>=from-80&&p.segmentProgressMeters<=to+80);
 if(target.length<2)return {changed:0,raised:0,lowered:0,maxDelta:0};
 const index=makeRoadIndex(target,144),guard=Math.max(125,Math.SQRT2*step+15),sigma=300,rad=Math.ceil(sigma*2.7/step),kernel=[];
 for(let j=-rad;j<=rad;j++)kernel.push(Math.exp(-.5*(j*step/sigma)**2));
 const norm=kernel.reduce((a,b)=>a+b,0);for(let j=0;j<kernel.length;j++)kernel[j]/=norm;
 const lim=i=>Math.max(0,Math.min(gridSize,i)),ix=x=>lim(Math.floor((x+half)/step));
 const x0=ix(Math.min(...target.map(p=>p.x))-reach),x1=ix(Math.max(...target.map(p=>p.x))+reach),z0=ix(Math.min(...target.map(p=>p.z))-reach),z1=ix(Math.max(...target.map(p=>p.z))+reach);
 const lo=Math.max(0,z0-rad),hi=Math.min(gridSize,z1+rad),tw=x1-x0+1,blur=new Float32Array(tw*(hi-lo+1));
 for(let z=lo;z<=hi;z++)for(let x=x0;x<=x1;x++){
  let value=0;for(let j=-rad;j<=rad;j++)value+=heights[z*w+lim(x+j)]*kernel[j+rad];blur[(z-lo)*tw+x-x0]=value;
 }
 let changed=0,raised=0,lowered=0,maxDelta=0,minRoadDistance=Infinity;
 for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
  const k=z*w+x,old=heights[k],wx=x*step-half,wz=z*step-half;if(!Number.isFinite(old)||old<17||protectedLand(wx,wz))continue;
  const n=index.nearest(wx,wz,reach);if(!n||n.d<guard)continue;
  const road=nearest(wx,wz,500);if(road?.d<=guard)continue;
  const longitudinal=smooth(from,from+500,n.segmentProgressMeters)*(1-smooth(to-500,to,n.segmentProgressMeters));
  const weight=longitudinal*smooth(guard,guard+220,n.d)*(1-smooth(1120,reach,n.d))*smooth(guard,guard+200,road?.d??500);
  if(weight<.003)continue;
  let mean=0;for(let j=-rad;j<=rad;j++)mean+=blur[(lim(z+j)-lo)*tw+x-x0]*kernel[j+rad];
  const difference=mean-old;if(Math.abs(difference)<4)continue;
  // Keep some original folds; broad terrain rather than a perfectly smooth artificial hill.
  const delta=Math.max(-225,Math.min(225,difference))*.92*weight;
  if(Math.abs(delta)<.15)continue;
  heights[k]+=delta;changed++;if(delta>0)raised++;else lowered++;maxDelta=Math.max(maxDelta,Math.abs(delta));minRoadDistance=Math.min(minRoadDistance,road?.d??500);
 }
 return {changed,raised,lowered,maxDelta,minRoadDistance:Number.isFinite(minRoadDistance)?minRoadDistance:null,guard,routeGeometryChanged:false};
}
