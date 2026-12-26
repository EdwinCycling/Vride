// Static source-only decimation. Every selected vertex is an actual native
// AHN vertex. Coarse blocks preserve EVERY half-meter edge point and shared
// source normal, so neighboring blocks/tiles cannot form geometric T-junctions.
// No inpaint, no distance-driven LOD/pop, no coarse near-road or cut cell.
export function makeStaticCoastalReviewTerrainIndices(tile,road,cut,roots,{minRoadDistanceM=24,heightToleranceM=.045,colorTolerance=18,minNormalDot=.985,farRoadDistanceM=45,farHeightToleranceM=.075,farColorTolerance=24,farMinNormalDot=.98}={}){
 const {nx,nz,step,x0,z0,h,valid,colors,normals}=tile,width=nx+1;
 if(step!==.5||!Array.isArray(road)||!cut?.cells||![minRoadDistanceM,heightToleranceM,colorTolerance,minNormalDot,farRoadDistanceM,farHeightToleranceM,farColorTolerance,farMinNormalDot].every(Number.isFinite)||minRoadDistanceM<16||heightToleranceM>.08||colorTolerance>24||minNormalDot<.98||farRoadDistanceM<40||farHeightToleranceM>.08||farColorTolerance>24||farMinNormalDot<.98)throw Error('Unsafe review terrain decimation thresholds');
 const near=[];for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i];if(Math.max(a[0],b[0])>=x0-110&&Math.min(a[0],b[0])<=x0+nx*step+110&&Math.max(a[2],b[2])>=z0-110&&Math.min(a[2],b[2])<=z0+nz*step+110)near.push([a,b]);}
 const seeds=new Set(),rootKeys=[];for(const p of roots||[]){const x=(p.x-x0)/step,z=(p.z-z0)/step,i=Math.round(x),j=Math.round(z);if(x>=-.0001&&x<=nx+.0001&&z>=-.0001&&z<=nz+.0001){if(i<0||i>nx||j<0||j>nz||Math.abs(i-x)>=.0001||Math.abs(j-z)>=.0001)throw Error('Non-native vegetation root in static source terrain');seeds.add(j*width+i);rootKeys.push(p.x+','+p.z);}}
 const ids=[],idx=(x,z)=>z*width+x;let nativeTriangles=0,invalidTriangles=0,coarseBlocks4=0,coarseBlocks8=0,farCoarseBlocks=0,maxHeightErrorM=0,maxColorError=0,minInterpolatedNormalDot=1,minimumCoarseRoadClearanceM=Infinity,protectedRootRejects=0;
 function native(x,z,w,k){for(let j=z;j<z+k;j++)for(let i=x;i<x+w;i++){const a=idx(i,j),b=a+width,c=b+1,d=a+1;for(const t of [[a,b,d],[c,d,b]]){if(t.every(v=>valid[v])){ids.push(...t);nativeTriangles++;}else invalidTriangles++;}}}
 function tryCoarse(x,z,k){const half=k/2,center=idx(x+half,z+half),cx=x0+(x+half)*step,cz=z0+(z+half)*step;let nearest=Infinity;
  for(const [a,b] of near){const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((cx-a[0])*dx+(cz-a[2])*dz)/(dx*dx+dz*dz||1)));nearest=Math.min(nearest,Math.hypot(a[0]+t*dx-cx,a[2]+t*dz-cz));}const clearance=nearest-Math.SQRT2*half*step;if(clearance<minRoadDistanceM)return false;const far=clearance>=farRoadDistanceM,hTol=far?farHeightToleranceM:heightToleranceM,cTol=far?farColorTolerance:colorTolerance,nTol=far?farMinNormalDot:minNormalDot;
  for(let j=z;j<=z+k;j++)for(let i=x;i<=x+k;i++){const q=idx(i,j);if(!valid[q])return false;if(i<x+k&&j<z+k&&cut.cells.has(j*nx+i))return false;if(i>x&&i<x+k&&j>z&&j<z+k&&q!==center&&seeds.has(q)){protectedRootRejects++;return false;}}
  let maxH=0,maxC=0,minN=1;
  for(let j=1;j<k;j++)for(let i=1;i<k;i++){const dx=i-half,dz=j-half,d=Math.max(Math.abs(dx),Math.abs(dz));if(d===0)continue;const t=d/half,bx=half+dx/t,bz=half+dz/t;let a,b,w;
   if(Math.abs(dx)>=Math.abs(dz)){const ix=dx<0?x:x+k,j0=Math.min(k-1,Math.floor(bz+1e-10));a=idx(ix,z+j0);b=idx(ix,z+j0+1);w=bz-j0;}
   else{const jz=dz<0?z:z+k,i0=Math.min(k-1,Math.floor(bx+1e-10));a=idx(x+i0,jz);b=idx(x+i0+1,jz);w=bx-i0;}
   const q=idx(x+i,z+j),interp=(arr,s,c)=>arr[center*s+c]*(1-t)+t*(arr[a*s+c]*(1-w)+arr[b*s+c]*w),e=Math.abs(h[q]-interp(h,1,0));maxH=Math.max(maxH,e);if(e>hTol)return false;
   for(let c=0;c<3;c++){const e=Math.abs(colors[q*3+c]-interp(colors,3,c));maxC=Math.max(maxC,e);if(e>cTol)return false;}
   const n=[0,1,2].map(c=>interp(normals,3,c)),mag=Math.hypot(...n),dot=(n[0]*normals[q*3]+n[1]*normals[q*3+1]+n[2]*normals[q*3+2])/mag;minN=Math.min(minN,dot);if(dot<nTol)return false;
  }
  const edge=[];for(let j=0;j<k;j++)edge.push(idx(x,z+j));for(let i=0;i<k;i++)edge.push(idx(x+i,z+k));for(let j=k;j>0;j--)edge.push(idx(x+k,z+j));for(let i=k;i>0;i--)edge.push(idx(x+i,z));for(let i=0;i<edge.length;i++)ids.push(center,edge[i],edge[(i+1)%edge.length]);
  nativeTriangles+=2*k*k;if(far)farCoarseBlocks++;if(k===8)coarseBlocks8++;else coarseBlocks4++;maxHeightErrorM=Math.max(maxHeightErrorM,maxH);maxColorError=Math.max(maxColorError,maxC);minInterpolatedNormalDot=Math.min(minInterpolatedNormalDot,minN);minimumCoarseRoadClearanceM=Math.min(minimumCoarseRoadClearanceM,clearance);return true;
 }
 for(let z=0;z<nz;z+=8)for(let x=0;x<nx;x+=8){const w=Math.min(8,nx-x),k=Math.min(8,nz-z);if(w===8&&k===8&&tryCoarse(x,z,8))continue;for(let j=z;j<z+k;j+=4)for(let i=x;i<x+w;i+=4){const a=Math.min(4,x+w-i),b=Math.min(4,z+k-j);if(a===4&&b===4&&tryCoarse(i,j,4))continue;native(i,j,a,b);}}
 const used=new Set(ids);for(const q of seeds)if(!used.has(q))throw Error('Static decimation omitted observed vegetation root');
 return {indices:new Uint32Array(ids),rootKeys,stats:{nativeTriangles,adaptiveTriangles:ids.length/3,invalidTriangles,coarseBlocks4,coarseBlocks8,farCoarseBlocks,maxHeightErrorM,maxColorError,minInterpolatedNormalDot,minimumCoarseRoadClearanceM:Number.isFinite(minimumCoarseRoadClearanceM)?minimumCoarseRoadClearanceM:null,protectedRoots:seeds.size,protectedRootRejects,staticNoPop:true}};
}


