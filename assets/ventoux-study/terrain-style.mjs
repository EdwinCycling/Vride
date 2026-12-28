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
// Habitat follows the mapped polygons. On unmapped ground the material is an
// interpretation using slope and elevation, not a land-cover observation.
export function terrainAppearance(x,z,height,gradient,habitat){
  const patch=.62*landNoise(x/115,z/115)+.38*landNoise(x/32+41,z/32-17);
  const small=landNoise(x/8-13,z/8+7);
  const exposed=habitat==='bare_rock'||habitat==='scree';
  const planted=['forest','wood','vineyard','orchard','meadow','farmland'].includes(habitat);
  const summit=smooth(1370,1810,height+(patch-.5)*140);
  const cliff=smooth(.42,1.1,gradient)*(planted?.60:.88);
  const rock=exposed?Math.max(.82,cliff,summit):clamp(Math.max(summit,cliff)+(patch-.5)*.24*(planted?.35:1));
  return {rock,patch,small,brightness:.84+.22*patch+.08*small};
}
