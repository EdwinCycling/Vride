// Authored low meadow (fictional Hill Gate), one physical site, not route/lap.
// This planner only places existing shared plant geometry. No roadway edits.
export const hillGateGenericPlant=segment=>!!segment?.hillRoundaboutPhysical;
function random(seed){let n=seed|0;return ()=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296;};}
export function planHillGateMeadow(graph,{ground,near,cover,occupied=[],edgeDrifts=true}={}){
 const p=graph?.hillGateRoundabout;if(!p||typeof ground!=='function'||typeof near!=='function'||typeof cover!=='function')return null;
 const [cx,cz]=p.center,items=[],taken=occupied.filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.z)).map(q=>({...q,radius:Number(q.radius)||.8}));
 // Irregular loose clumps, not a row of identical flowers. Keep the outside
 // 5m of the central island completely open; other patches beyond junction.
 const patches=[[-4,-3,3.6,16],[3,-2,3.4,16],[-1,4,3.7,18],[-44,32,5.5,8],[39,40,5.5,8],[-46,-32,5.5,8],[40,-43,5.5,8],
  // Short grass/drifts close enough to read from the cockpit, separated by
  // broad mown areas. Follow the actual island/road envelope, not a circle of flowers.
  [-11,-3,2.4,12],[-4,-11,2.6,11],[7,-9,2.3,12],[11,4,2.5,12],[-3,11,2.4,12],
  [-32,18,3.2,10],[28,19,3.2,10],[25,-22,3.1,10],[-27,-23,3.1,10]];
 for(let j=0;j<(edgeDrifts?patches.length:7);j++){const [dx,dz,span,count]=patches[j],r=random(91357+j*10301),edgeDrift=j>=7,insideDrift=j>=7&&j<12;let accepted=0;
  for(let n=0;n<65&&accepted<count;n++){
   const a=r()*Math.PI*2,d=Math.sqrt(r())*span,x=cx+dx+Math.cos(a)*d,z=cz+dz+Math.sin(a)*d,scale=.48+r()*.34,radius=.24+scale*.31,y=ground(x,z),variant=r(),kind=edgeDrift?(variant<.20?'drygrass':'grass'):(variant<.27?'flower':'grass'),yaw=r()*Math.PI*2;
   if(j<3&&Math.hypot(x-cx,z-cz)+radius>9.0||insideDrift&&Math.hypot(x-cx,z-cz)+radius>13.0)continue;
   if(!Number.isFinite(y)||taken.some(q=>Math.hypot(q.x-x,q.z-z)<q.radius+radius+.3))continue;
   const probes=[[0,0],...Array.from({length:8},(_,k)=>[Math.cos(k*Math.PI/4)*radius,Math.sin(k*Math.PI/4)*radius])];
   if(!probes.every(([a,b])=>{const h=ground(x+a,z+b),q=near(x+a,z+b,22);return Number.isFinite(h)&&Math.abs(h-y)<=.1&&cover(x+a,z+b)===null&&(!q||q.d>=(edgeDrift?6.9:10.1));}))continue;
   if(edgeDrift){ // Explicit physical 2m setback outside the plant's full disc.
    const setback=radius+2;let clear=true;
    for(const f of [.5,1])for(let i=0;i<24;i++){const a=i*Math.PI/12,px=x+Math.cos(a)*setback*f,pz=z+Math.sin(a)*setback*f;if(cover(px,pz)!==null){clear=false;break;}}
    if(!clear)continue;
   }
   const q={id:'hill-gate-meadow-'+j+'-'+n,x,y,z,scale,radius,kind,yaw,patch:j,...(edgeDrift?{edgeDrift:true,maxHeight:.26,setback:2}: {})};items.push(q);taken.push(q);accepted++;
  }
 }
 return {items,stats:{total:items.length,central:items.filter(q=>q.patch<3||q.patch>=7&&q.patch<12).length,outer:items.filter(q=>q.patch>=3&&q.patch<7||q.patch>=12).length,edgeDrifts:items.filter(q=>q.edgeDrift).length,grass:items.filter(q=>q.kind==='grass'||q.kind==='drygrass').length,flowers:items.filter(q=>q.kind==='flower').length}};
}

