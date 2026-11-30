/** Sample the same triangulated height field used by the Worldmap mesh. */
export function terrainHeightAt(heights,gridSize,worldSize,x,z) {
 const width=gridSize+1,step=worldSize/gridSize,fx=(x+worldSize/2)/step,fz=(z+worldSize/2)/step;
 const ix=Math.min(gridSize-1,Math.max(0,Math.floor(fx))),iz=Math.min(gridSize-1,Math.max(0,Math.floor(fz)));
 const u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));
 const a=heights[iz*width+ix],b=heights[(iz+1)*width+ix],c=heights[(iz+1)*width+ix+1],d=heights[iz*width+ix+1];
 return u+v<=1 ? a+(d-a)*u+(b-a)*v : c+(b-c)*(1-u)+(d-c)*(1-v);
}
/** Include the road center, both road edges, and a one-metre shoulder in terrain fitting. */
export function buildRoadGroundFitSamples(samples, { shoulderMeters = 1 } = {}) {
 const shoulder=Math.max(0,Number(shoulderMeters)||0),result=[];
 for(const p of samples||[]) {
  if(![p?.x,p?.y,p?.z,p?.tx,p?.tz].every(Number.isFinite))continue;
  const tangentLength=Math.hypot(p.tx,p.tz);if(tangentLength<1e-6)continue;
  const reach=(p.kind==='trail'?1.15:3.5)+shoulder,nx=p.tz/tangentLength,nz=p.tx/tangentLength;
  result.push(p,{...p,x:p.x-nx*reach,z:p.z+nz*reach},{...p,x:p.x+nx*reach,z:p.z-nz*reach});
 }
 return result;
}
/** Fit the actual triangulated ground beneath every route surface and its shoulders. */
export function fitRouteGround({heights,gridSize,worldSize,samples,passes=100}) {
 const width=gridSize+1, step=worldSize/gridSize, half=worldSize/2;
 for(let pass=0;pass<passes;pass++) for(const p of samples) {
  const fx=(p.x+half)/step,fz=(p.z+half)/step;
  if(fx<0||fz<0||fx>=gridSize||fz>=gridSize)continue;
  const x=Math.floor(fx),z=Math.floor(fz),u=fx-x,v=fz-z;
  const a=z*width+x,b=(z+1)*width+x,c=b+1,d=a+1;
  const ids=u+v<=1?[a,b,d]:[c,b,d];
  const w=u+v<=1?[1-u-v,v,u]:[u+v-1,1-u,1-v];
   const actual=ids.reduce((sum,id,i)=>sum+heights[id]*w[i],0);
   const target=p.y-(p.kind==='sand'?.2:.6),delta=Math.max(-.8,Math.min(.8,(target-actual)*.55));
  const norm=w.reduce((sum,value)=>sum+value*value,0);
  for(let i=0;i<3;i++) heights[ids[i]]+=delta*w[i]/norm;
 }
}
/** Only cut places where the terrain actually protrudes through the road. */
export function clearMountainRoad({heights,gridSize,worldSize,samples}) {
 const width=gridSize+1,step=worldSize/gridSize,half=worldSize/2,radius=45;
 let repairs=0;
 for(let pass=0;pass<3;pass++) for(const p of samples) {
  const max=Math.max(...[-3.5,0,3.5].map(o=>terrainHeightAt(heights,gridSize,worldSize,p.x-p.tz*o,p.z+p.tx*o)));
  if(max<=p.y-.15) continue;
  repairs++;
  const x0=Math.max(0,Math.floor((p.x-radius+half)/step)),x1=Math.min(gridSize,Math.ceil((p.x+radius+half)/step));
  const z0=Math.max(0,Math.floor((p.z-radius+half)/step)),z1=Math.min(gridSize,Math.ceil((p.z+radius+half)/step));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const distance=Math.hypot(-half+x*step-p.x,-half+z*step-p.z);if(distance>radius)continue;
   const limit=p.y-1.7+Math.max(0,distance-18)*.5,index=z*width+x;
   if(heights[index]>limit)heights[index]=limit;
  }
 }
 return repairs;
}

