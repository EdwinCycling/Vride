// Authored low meadow (fictional Hill Gate), one physical site, not route/lap.
// This planner only places existing shared plant geometry. No roadway edits.
export const hillGateGenericPlant=segment=>!!segment?.hillRoundaboutPhysical;
function random(seed){let n=seed|0;return ()=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296;};}
export function planHillGateMeadow(graph,{ground,near,cover,occupied=[]}={}){
 const p=graph?.hillGateRoundabout;if(!p||typeof ground!=='function'||typeof near!=='function'||typeof cover!=='function')return null;
 const [cx,cz]=p.center,items=[],taken=occupied.filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.z)).map(q=>({...q,radius:Number(q.radius)||.8}));
 // Irregular loose clumps, not a row of identical flowers. Keep the outside
 // 5m of the central island completely open; other patches beyond junction.
 const patches=[[-4,-3,3.6,16],[3,-2,3.4,16],[-1,4,3.7,18],[-44,32,5.5,8],[39,40,5.5,8],[-46,-32,5.5,8],[40,-43,5.5,8]];
 for(let j=0;j<patches.length;j++){const [dx,dz,span,count]=patches[j],r=random(91357+j*10301);let accepted=0;
  for(let n=0;n<65&&accepted<count;n++){
   const a=r()*Math.PI*2,d=Math.sqrt(r())*span,x=cx+dx+Math.cos(a)*d,z=cz+dz+Math.sin(a)*d,scale=.48+r()*.34,radius=.24+scale*.31,y=ground(x,z),kind=r()<.27?'flower':'grass',yaw=r()*Math.PI*2;
   if(j<3&&Math.hypot(x-cx,z-cz)+radius>9.0)continue;
   if(!Number.isFinite(y)||taken.some(q=>Math.hypot(q.x-x,q.z-z)<q.radius+radius+.3))continue;
   const probes=[[0,0],...Array.from({length:8},(_,k)=>[Math.cos(k*Math.PI/4)*radius,Math.sin(k*Math.PI/4)*radius])];
   if(!probes.every(([a,b])=>{const h=ground(x+a,z+b),q=near(x+a,z+b,22);return Number.isFinite(h)&&Math.abs(h-y)<=.1&&cover(x+a,z+b)===null&&(!q||q.d>=10.1);}))continue;
   const q={id:'hill-gate-meadow-'+j+'-'+n,x,y,z,scale,radius,kind,yaw,patch:j};items.push(q);taken.push(q);accepted++;
  }
 }
 return {items,stats:{total:items.length,central:items.filter(q=>q.patch<3).length,outer:items.filter(q=>q.patch>=3).length,grass:items.filter(q=>q.kind==='grass').length,flowers:items.filter(q=>q.kind==='flower').length}};
}

