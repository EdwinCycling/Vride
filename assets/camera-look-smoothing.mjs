export function cameraLookTargetFromRoadSamples(origin,samples,weights,distance=9,verticalOffset=.3){
  if(!Array.isArray(origin)||origin.length<3||origin.some(v=>!Number.isFinite(v))||!Array.isArray(samples)||!Array.isArray(weights)||samples.length!==weights.length||!(distance>0)||!Number.isFinite(verticalOffset))return null;
  let dx=0,dz=0,dy=0,total=0;
  for(let i=0;i<samples.length;i++){
    const p=samples[i],w=weights[i];
    if(!Array.isArray(p)||p.length<3||p.some(v=>!Number.isFinite(v))||!(w>0)||!Number.isFinite(w))continue;
    const vx=p[0]-origin[0],vz=p[2]-origin[2],h=Math.hypot(vx,vz);
    if(h<=.05)continue;
    dx+=vx/h*w;dz+=vz/h*w;dy+=(p[1]-origin[1])*w;total+=w;
  }
  const horizontal=Math.hypot(dx,dz);
  if(!total||horizontal<=.01)return null;
  return [origin[0]+dx/horizontal*distance,origin[1]+dy/total+verticalOffset,origin[2]+dz/horizontal*distance];
}
