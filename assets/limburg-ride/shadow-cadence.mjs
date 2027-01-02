// Limit shadow-map refreshes while the Limburg sun follows the rider.
// The first frame always owns a fresh shadow map.
export function createShadowCadence({intervalMs=250,distanceM=4}={}){
  let x=Infinity,z=Infinity,time=-Infinity;
  return (nextX,nextZ,now)=>{
    if(!Number.isFinite(x)||Math.hypot(nextX-x,nextZ-z)>=distanceM||now<time||now-time>=intervalMs){
      x=nextX;z=nextZ;time=now;return true;
    }
    return false;
  };
}
