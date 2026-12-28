/** Round the horizontal axis over a distance measured in metres. Elevation and
 * stationing remain owned by the source. Used for the virtual spiral only. */
export function roundHorizontalSamples(points, stepM, { radiusM=12, maxOffsetM=2.5, loop=true }={}) {
  if (!Array.isArray(points) || points.length<3 || !(stepM>0) || !(radiusM>0)) return points;
  const n=points.length, taps=Math.max(1,Math.ceil(radiusM/stepM)), sigma=radiusM/2;
  const index=i=>loop?((i%n)+n)%n:Math.max(0,Math.min(n-1,i));
  return points.map((p,i)=>{
    if(!loop&&(i===0||i===n-1))return {...p};
    let dx=0,dz=0,sum=0;
    for(let k=-taps;k<=taps;k++){
      const q=points[index(i+k)],w=Math.exp(-.5*(k*stepM/sigma)**2);
      dx+=(q.x-p.x)*w;dz+=(q.z-p.z)*w;sum+=w;
    }
    dx/=sum;dz/=sum;
    const d=Math.hypot(dx,dz),scale=d>maxOffsetM?maxOffsetM/d:1;
    return {...p,x:p.x+dx*scale,z:p.z+dz*scale};
  });
}
