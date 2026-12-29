import {landNoise} from './terrain-style.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export function ecologyNoise(x,z){
  return landNoise(x/37+18,z/37-6)*.52+landNoise(x/11-3,z/11+7)*.30+
    landNoise(x/3+9,z/3-14)*.18;
}
// Habitats are inferred from mapped land cover and relief. They do not assert
// that individual plants or animals were surveyed at a particular position.
export function provenceGroundcover(x,z,height,slope,kind){
  if(height>1870||slope>1.05||['building','vineyard','orchard','farmland'].includes(kind))return null;
  const patch=ecologyNoise(x,z);
  if(['forest','wood'].includes(kind)&&height<1600){
    return {type:'fern',density:smooth(.30,.73,patch)*(.95-.32*clamp(slope))};
  }
  if(height>1450||['scree','bare_rock'].includes(kind)){
    const ledge=1-smooth(.40,1.05,slope),alt=1-smooth(1750,1870,height);
    return {type:'cushion',density:smooth(.53,.79,patch)*ledge*alt*.65};
  }
  if(!kind||['scrub','meadow'].includes(kind)){
    return {type:'herbs',density:smooth(.35,.76,patch)*(1-smooth(.65,1.05,slope))};
  }
  return null;
}
export function wildlifeFlight(species,t,anchor){
  const [x,y,z]=anchor,buzzard=species==='buzzard',a=t*(buzzard?.038:.065)+(buzzard?0:2.4);
  const r=buzzard?115:68,minor=buzzard?.70:.47;
  const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r*minor;
  const vx=-Math.sin(a)*r,vz=Math.cos(a)*r*minor;
  return {x:px,y:y+(buzzard?34:22)+Math.sin(a*1.7)*5,z:pz,
    yaw:Math.atan2(vx,vz),roll:Math.sin(a*1.7)*.17};
}

// A resting hare shifts slightly while grazing. Terrain height is sampled by
// the caller at the new position so the paws stay on the ground.
export function harePose(t,site){
  const [x,y,z]=site,a=t*.15+x*.013;
  return {x:x+Math.sin(a)*.48,y,z:z+Math.cos(a*.81)*.34,yaw:Math.sin(a*.7)*.14};
}
