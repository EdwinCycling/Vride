// Small, separated groves below the Alpine tree line. Existing trees are
// retained. Each new root is checked against the actual ground and all roads.
const ids=new Set(['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return']);
function randomFor(x,z,salt=0) {
 let n=Math.imul(Math.round(x*10),0x9e3779b1)^Math.imul(Math.round(z*10),0x85ebca77)^Math.imul(salt,0xc2b2ae3d);
 n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
}
export function planAlpineGroves({samples,ground,nearest,protectedLand=()=>false,existing=[]}) {
 const occupied=new Map(),cell=8,add=(x,z)=>{
  const key=`${Math.floor(x/cell)},${Math.floor(z/cell)}`;
  if(!occupied.has(key))occupied.set(key,[]);
  occupied.get(key).push([x,z]);
 };
 for(const p of existing)if(Number.isFinite(p[0]+p[2]))add(p[0],p[2]);
 const clear=(x,z)=>{
  const ix=Math.floor(x/cell),iz=Math.floor(z/cell);
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
   for(const p of occupied.get(`${ix+dx},${iz+dz}`)||[])if(Math.hypot(x-p[0],z-p[1])<6.2)return false;
  return true;
 };
 const result=[],last=new Map(),counts=new Map();
 for(const p of samples) {
  if(!ids.has(p.segmentId)||!Number.isFinite(p.x+p.z+p.tx+p.tz+p.segmentProgressMeters))continue;
  if(p.segmentProgressMeters<(last.get(p.segmentId)??0))continue;
  last.set(p.segmentId,p.segmentProgressMeters+92);
  if((counts.get(p.segmentId)||0)>=210)continue;
  for(const side of [-1,1]) {
   const seed=side>0?101:301;
   if(randomFor(p.x,p.z,seed)>.65)continue;
   const offset=28+randomFor(p.x,p.z,seed+1)*105;
   const cx=p.x-p.tz*side*offset,cz=p.z+p.tx*side*offset;
   for(let j=0;j<5;j++) {
    if((counts.get(p.segmentId)||0)>=210)break;
    const angle=randomFor(cx,cz,seed+2+j*3)*Math.PI*2;
    const radius=j===0?0:4+randomFor(cx,cz,seed+3+j*3)*9;
    const x=cx+Math.cos(angle)*radius,z=cz+Math.sin(angle)*radius;
    if(!clear(x,z)||protectedLand(x,z))continue;
    const road=nearest(x,z,18);
    if(road&&road.d<15)continue;
    const y=ground(x,z);
    // The local world uses virtual elevation. Thin the forest gradually near
    // its existing 1,100 m tree line and keep trees off exposed rock faces.
    const density=1-Math.max(0,Math.min(1,(y-680)/420));
    if(!Number.isFinite(y)||y<2||y>1100||randomFor(x,z,seed+40)>density)continue;
    const around=[ground(x-3,z),ground(x+3,z),ground(x,z-3),ground(x,z+3)];
    if(!around.every(Number.isFinite)||Math.hypot((around[1]-around[0])/6,(around[3]-around[2])/6)>.72)continue;
    const scale=.62+randomFor(x,z,seed+41)*.53,yaw=randomFor(x,z,seed+42)*Math.PI*2;
    result.push({x,y,z,scale,yaw,segmentId:p.segmentId});
    add(x,z);counts.set(p.segmentId,(counts.get(p.segmentId)||0)+1);
   }
  }
 }
 return result;
}
