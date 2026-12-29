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

// Compact only explicitly removed local instances. Keep old source-prefix
// semantics, allowing every unaffected placement and detail tier to remain exact.
export function createSceneryRetention(items,omit){
  const prefix=new Uint32Array(items.length+1);
  for(let i=0;i<items.length;i++)prefix[i+1]=prefix[i]+(omit(items[i],i)?0:1);
  const count=prefix[items.length];
  return {count,prefix:count===items.length?null:prefix,visit(visitor){for(let i=0;i<items.length;i++)visitor(items[i],prefix[i]===prefix[i+1]?-1:prefix[i],i);}};
}
export function applySceneryDensity(targets,profile){
  for(const {mesh,maxCount,kind,groupSize=1,sourcePrefix=null} of targets){
    const density=kind==='prop'?profile.propDensity:profile.sceneryDensity;
    const sourceCount=sourcePrefix&&groupSize===1?sourcePrefix.length-1:maxCount;
    const groups=Math.floor(sourceCount/groupSize);
    const prefix=groupSize*Math.min(groups,Math.max(0,Math.round(groups*density)));
    mesh.count=sourcePrefix&&groupSize===1?sourcePrefix[prefix]:prefix;
  }
}
