// Visit all instances exactly once, spread along the route even for short prefixes.
// Keep original placement order for random generation and use slots only for GPU writes.
export function densitySlots(count){
  const slots=new Uint32Array(count);
  if(!count)return slots;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  let step=Math.max(1,Math.round(count*.618034));
  while(gcd(step,count)!==1)step--;
  for(let i=0;i<count;i++)slots[i]=(i*step)%count;
  return slots;
}

export function applySceneryDensity(targets,profile){
  for(const {mesh,maxCount,kind,groupSize=1} of targets){
    const density=kind==='prop'?profile.propDensity:profile.sceneryDensity;
    const groups=Math.floor(maxCount/groupSize);
    mesh.count=groupSize*Math.min(groups,Math.max(0,Math.round(groups*density)));
  }
}
