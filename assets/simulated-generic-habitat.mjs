// Representative, deterministic generic plants only; source-specific layers own
// their own placements. RD New cell IDs are independent of route traversal.
const rand=(a,b,c=0)=>{let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;};
export const COAST_HABITAT_BOUNDS=Object.freeze([78248.78,458299.035,79848.78,459099.035]);
export function coastPilotOwns(x,z,origin){if(!origin)return false;const e=origin[0]+x,n=origin[1]-z,[a,b,c,d]=COAST_HABITAT_BOUNDS;return e>=a&&e<=c&&n>=b&&n<=d;}
export function coastalTreeCandidates(origin,points=[],habitat=null){
 if(!origin)return [];const out=[],cell=habitat?12:24,[e0,n0,e1,n1]=COAST_HABITAT_BOUNDS,keys=new Set();
 // The reviewed source habitat permits extending across its actual corridor.
 // Enumerate only near route rows; stable candidate cells and noise independent
 // of route direction. No whole-map scan, nor arbitrary trees on unknown land.
 if(habitat){for(let i=0;i<points.length;i+=3){const p=points[i],ei=Math.floor((origin[0]+p.x)/cell),ni=Math.floor((origin[1]-p.z)/cell);const radius=Math.ceil(220/cell);for(let n=ni-radius;n<=ni+radius;n++)for(let e=ei-radius;e<=ei+radius;e++)if((e-ei)**2+(n-ni)**2<=radius**2)keys.add(`${e}:${n}`);}}
 else for(let ni=Math.floor(n0/cell);ni<=Math.floor(n1/cell);ni++)for(let ei=Math.floor(e0/cell);ei<=Math.floor(e1/cell);ei++)keys.add(`${ei}:${ni}`);
 for(const key of keys){const [ei,ni]=key.split(':').map(Number),e=(ei+.15+.7*rand(ei,ni,1))*cell,n=(ni+.15+.7*rand(ei,ni,2))*cell,x=e-origin[0],z=origin[1]-n,h=habitat?.at(x,z)??0;
  if(habitat?![4,5,6].includes(h):e<e0||e>e1||n<n0||n>n1)continue;
  const patch=rand(Math.floor(ei/(habitat?8:4)),Math.floor(ni/(habitat?8:4)),3),chance=habitat?(h===6?(patch>.58?.72:.42):h===4?.038:(patch>.58?.043:.0065)):(patch>.58?.30:.045);if(rand(ei,ni,4)>chance)continue;
  out.push({id:`RD:${ei}:${ni}`,x,z,seed:Math.floor(rand(ei,ni,7)*2147483647)});
 }
 return out.sort((a,b)=>a.id.localeCompare(b.id));
}// All age and species selections depend only on projected/root coordinates;
// a medium proxy uses the same dimensions as the exact near-tree library.
export function genericTreeStyle({x,z,origin,kind,region,y,habitat=0}){const ex=origin?origin[0]+x:x,nz=origin?origin[1]-z:z,a=Math.round(ex*8),b=Math.round(nz*8),r=rand(a,b,11),age=rand(a,b,12),s=rand(a,b,13);let type;
 if(kind==='pine')type=region==='sellaronda'?(r<.64?'spruce':r<.86?'larch':'fir'):y>1600?(r<.55?'spruce':r<.86?'larch':'pine'):(r<.45?'pine':r<.78?'spruce':'fir');
 else type=region==='coast'?(habitat===6?(r<.45?'oak':r<.73?'birch':r<.9?'alder':'beech'):(r<.46?'oak':r<.70?'birch':r<.87?'poplar':'plane')):(r<.44?'oak':r<.66?'birch':r<.86?'beech':'maple');
 const nearLine=y>1850&&region!=='coast',young=age<.23,mature=age>=.79,height=nearLine?(young?3.5+2.5*s:mature?10+4*s:6+4*s):(young?4+2.5*s:mature?13+5*s:7.5+5*s);
 const ratios={spruce:.48,pine:.69,larch:.47,fir:.48,oak:.90,birch:.58,poplar:.42,plane:.83,alder:.67,beech:.82,maple:.77};return {type,height,width:height*(ratios[type]??.72),age:young?'young':mature?'mature':'middle',angle:rand(a,b,14)*Math.PI*2,tint:.83+.25*rand(a,b,15)};
}