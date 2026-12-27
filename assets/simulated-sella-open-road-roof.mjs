// Provincia Autonoma di Bolzano TransportNetwork CC0, exact source link
// 731501 (SS243, LOCATION=-1 ordinary road; source has no tunnel designation).
// Geographic evidence only: do not infer actual road elevation or roadbed.
export const SELLA_OPEN_SOURCE={id:731501,authority:'Provincia Autonoma di Bolzano',source:'p_bz-TransportNetwork:LinksSequences-Rendering',licence:'CC0',date:'2026-12-25',origin:[716527.4756763623,5155429.7860590685],transportSHA256:'63c318d1e8991a5b92619630d982e331e1fbc47e9611e6074d64d88f3599a3a0',tunnelInventorySHA256:'a57a50c81a507eb18f8f5a636250948ba6bac426a5b44ae401dbca1bf11141df',line:[[714687.78,5157902.82],[714703.49,5157919.97],[714719.84,5157934.09],[714748.1,5157950.76],[714804.77,5157973.94],[714816.84,5157978.39],[714869.07,5157988.39],[714880.52,5157993.32],[714893.99,5158006.78],[714908.43,5158028.73],[714926.73,5158056.36],[714935.74,5158065.54],[714949.7,5158073.07],[714964.68,5158082.06],[714966.674,5158083.548]]};
const segments=[];let total=0;for(let i=1;i<SELLA_OPEN_SOURCE.line.length;i++){const a=SELLA_OPEN_SOURCE.line[i-1],b=SELLA_OPEN_SOURCE.line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);segments.push({a,dx,dz,length,start:total});total+=length;}
export function matchSellaOpenRoad(origin,x,z){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every((n,i)=>Number.isFinite(n)&&Math.abs(n-SELLA_OPEN_SOURCE.origin[i])<.001)||![x,z].every(Number.isFinite))return null;
 const xx=origin[0]+x,zz=origin[1]-z;if(xx<714685||xx>714969||zz<5157900||zz>5158086)return null;
 let best=null;for(const {a,dx,dz,length,start} of segments){const t=Math.max(0,Math.min(1,((xx-a[0])*dx+(zz-a[1])*dz)/(length*length))),d=Math.hypot(xx-a[0]-t*dx,zz-a[1]-t*dz);if(!best||d<best.distance)best={distance:d,station:start+t*length};}
 return best&&best.distance<=2&&best.station>=5&&best.station<=total-5?best:null;
}
export function planSellaOpenRoadRoofGuard(id,origin,points){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||!Array.isArray(points)||points.length<2||!Array.isArray(origin)||origin.length!==2||!origin.every((n,i)=>Number.isFinite(n)&&Math.abs(n-SELLA_OPEN_SOURCE.origin[i])<.001))return null;
 const rows=new Uint8Array(points.length-1);let sourceSpans=0,maxDistanceM=0;
 for(let i=0;i<rows.length;i++){
  const a=points[i],b=points[i+1];if(!a||!b)continue;
  // Sub-metre spacing also guards interior of each short rendered road chord.
  const length=Math.hypot(b.x-a.x,b.z-a.z);if(!(length>0&&length<=12))continue;
  if(!matchSellaOpenRoad(origin,a.x,a.z)||!matchSellaOpenRoad(origin,b.x,b.z))continue;
  const count=Math.max(2,2*Math.ceil(length/.5)),matches=[];let ok=true;
  for(let j=0;j<=count;j++){
   const t=j/count,m=matchSellaOpenRoad(origin,a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
   // 0.125 m covering radius of the sampled chord gives a strict <=2m bound.
   if(!m||m.distance>1.875||m.station<5.125||m.station>total-5.125){ok=false;break;}
   matches.push(m);
  }
  // At a source polyline corner the nearest projected chainage can jump
  // even when XY distance is continuous. Require longitudinal travel across
  // the whole span (not a perpendicular crossing), not a false pointwise
  // chainage-Lipschitz constraint. The sampled distance bound remains exact.
  const progress=ok?Math.abs(matches.at(-1).station-matches[0].station):0;
  if(ok&&progress>=length*.5&&progress<=length+4){rows[i]=1;sourceSpans++;maxDistanceM=Math.max(maxDistanceM,...matches.map(m=>m.distance+.125));}
 }
 return {isOpenSpan:i=>rows[i]===1,stats:{sourceSpans,maxDistanceM,sourceId:SELLA_OPEN_SOURCE.id,sourceRoadSupport:false,visualOnly:true}};
}
