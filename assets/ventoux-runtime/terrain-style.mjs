// Deterministic, world-space material variation. Heights remain the IGN samples.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,z){
  let n=Math.imul(x,0x632be5ab)^Math.imul(z,0x85157af5);
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
export function landNoise(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
}
// Match the two triangles used by the terrain mesh when anchoring objects.
export function triangleHeight(y00,y10,y01,y11,fx,fy){
  return fx+fy<=1?y00+(y10-y00)*fx+(y01-y00)*fy:
    y11+(y01-y11)*(1-fx)+(y10-y11)*(1-fy);
}
// Cut and fill only the carriageway and its immediate verge. Keeping the
// measured ground beyond the verge preserves the steep natural slopes.
export function roadCutWeight(distance){
  return 1-smooth(3.6,10.5,distance);
}
// Habitat follows the mapped polygons. On unmapped ground the material is an
// interpretation using slope and elevation, not a land-cover observation.
export function terrainAppearance(x,z,height,gradient,habitat,region="ventoux"){
  const patch=.62*landNoise(x/115,z/115)+.38*landNoise(x/32+41,z/32-17);
  const small=landNoise(x/8-13,z/8+7);
  const exposed=habitat==='bare_rock'||habitat==='scree';
  const planted=['forest','wood','vineyard','orchard','meadow','farmland'].includes(habitat);
  const summit=region==="albula"?smooth(2300,3100,height+(patch-.5)*180):smooth(1370,1810,height+(patch-.5)*140);
  const cliff=smooth(.42,1.1,gradient)*(planted?.60:.88);
  const rock=exposed?Math.max(.82,cliff,summit):clamp(Math.max(summit,cliff)+(patch-.5)*.24*(planted?.35:1));
  return {rock,patch,small,brightness:.84+.22*patch+.08*small};
}

// Distant land cover is an interpretation of terrain and continuous patches.
// Blend it in outside the surveyed Ventoux corridor so tile edges stay quiet.
export function contextAppearance(x,z,height,gradient,near=terrainAppearance(x,z,height,gradient,null),region="ventoux"){
  const broad=landNoise(x/1650+13,z/1650-8),local=landNoise(x/430-7,z/430+19);
  const patches=.72*broad+.28*local;
  const distance=region==='albula'?Math.hypot(x,z):Math.hypot(x-8500,z+2500);
  const blend=smooth(1800,8500,distance);
  const woodland=smooth(.39,.66,patches)*(1-(region==='albula'?smooth(2000,2350,height):smooth(1750,2250,height)));
  const meadow=smooth(.28,.65,1-patches)*(1-(region==='albula'?smooth(2200,2700,height):smooth(1400,2100,height)));
  return {blend,woodland,meadow,rock:near.rock,light:.86+.20*local+.07*broad};
}

export function makeContextColour(T,region="ventoux"){
  const soil=new T.Color(0x899160),forest=new T.Color(0x526c40),grass=new T.Color(0xa6a06b),
    rock=new T.Color(0xbab8ae),colour=new T.Color(),local=new T.Color();
  return function(x,z,height,gradient,near=terrainAppearance(x,z,height,gradient,null,region)){
    const a=contextAppearance(x,z,height,gradient,near,region);
    local.copy(soil).lerp(rock,near.rock).multiplyScalar(near.brightness);
    colour.copy(soil).lerp(grass,a.meadow*.72).lerp(forest,a.woodland*.88)
      .lerp(rock,a.rock).multiplyScalar(a.light);
    return colour.lerp(local,1-a.blend);
  };
}
