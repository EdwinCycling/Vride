// Deterministic parcels and minor streets for the fictional Swift landscapes.
// Road coordinates and terrain samples use the same metre grid as the ride.
export const isSwiftRoute=id=>/^scenic(?:loop|pair)-/.test(id??'');
export const swiftRaceDefault=id=>isSwiftRoute(id);
export const isSwiftUrban=id=>id==='crown'||id==='neon';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function streetRandom(value){
 let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);
 h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
 return ((h^(h>>>16))>>>0)/4294967296;
}
// Pavement widths vary by block and side. The same section is used for
// rendering, placement and the feet of roadside spectators.
export function swiftStreetSection(edgeId,station,side){
 const block=Math.floor(Math.max(0,station)/240),key=`${edgeId}:${block}:${side}`;
 const widths=[1.05,1.65,2.25,2.9,1.35,3.35];
 const width=widths[Math.floor(streetRandom(key)*widths.length)];
 const inner=3.55,outer=inner+width;
 return {block,width,inner,outer,height:.16};
}
export function swiftStreetBranches(edgeId,block,side=1){
 const seed=`${edgeId}:${block}:${side}`;
 return [35+streetRandom(seed+':a')*23,151+streetRandom(seed+':b')*25].map(d=>block*240+d);
}
export function swiftWalkOpen(edgeId,station,side=1,length=Infinity){
 const block=Math.floor(Math.max(0,station)/240),start=block*240;
 if(start<=35||start+220>=length)return true;
 return swiftStreetBranches(edgeId,block,side).every(m=>Math.abs(m-station)>3.1);
}
export function swiftPedestrianHeight(road,side,offset){
 if(!road||!isSwiftUrban(road.scenicArea)||!Number.isFinite(road.segmentProgressMeters)||!swiftWalkOpen(road.id,road.segmentProgressMeters,side,road.segmentLengthMeters))return null;
 const s=swiftStreetSection(road.id,road.segmentProgressMeters,side);
 return offset>=s.inner+.18&&offset<=s.outer-.12?road.y+s.height:null;
}

// Sidewalks must stop at the edge of *every* arm of a fork. A fixed gap at
// the node is insufficient when a connector runs alongside the main road.
export function createSwiftJunctionWalkGuard(graph,surface){
 const edges=graph?.segments??[],byId=new Map(edges.map(e=>[e.id,e])),nodes=new Map();
 for(const e of edges)for(const id of [e.from,e.to]){
  if(!nodes.has(id))nodes.set(id,[]);nodes.get(id).push(e);
 }
 const blocked=new Map();
 const pos=(e,m)=>surface({id:e.id,ratio:clamp(m/e.lengthMeters,0,1),direction:1},0,{});
 const distance=(p,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
  return {d:Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz),y:a.y+(b.y-a.y)*t};
 };
 const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
 function stripDistance(a,b,c,d){
  if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0&&
     Math.max(Math.min(a.x,b.x),Math.min(c.x,d.x))<=Math.min(Math.max(a.x,b.x),Math.max(c.x,d.x))&&
     Math.max(Math.min(a.z,b.z),Math.min(c.z,d.z))<=Math.min(Math.max(a.z,b.z),Math.max(c.z,d.z)))return 0;
  return Math.min(distance(a,c,d).d,distance(b,c,d).d,distance(c,a,b).d,distance(d,a,b).d);
 }
 function build(e){
  const sides={[-1]:[],[1]:[]},reach=Math.min(160,e.lengthMeters/2);
  for(const node of [e.from,e.to]){
   const others=[];
   for(const arm of nodes.get(node)??[]){
    if(arm===e||arm.kind==='sand')continue;
    const n=Math.min(165,arm.lengthMeters);let prev=pos(arm,arm.from===node?0:arm.lengthMeters);
    for(let d=2;d<=n;d+=2){
     const next=pos(arm,arm.from===node?d:arm.lengthMeters-d);
     if(prev&&next)others.push([prev,next]);prev=next;
    }
   }
   if(!others.length)continue;
   for(let d=24;d<=reach;d+=2){
    const m=node===e.from?d:e.lengthMeters-d,p=pos(e,m);if(!p)continue;
    for(const side of [-1,1]){
     const s=swiftStreetSection(e.id,m,side),at=v=>({x:p.x-p.tz*side*v,z:p.z+p.tx*side*v});
     const a=at(s.inner),b=at(s.outer);
     if(others.some(([c,d])=>Math.abs(p.y-(c.y+d.y)/2)<.9&&stripDistance(a,b,c,d)<4))sides[side].push(m);
    }
   }
  }
  return sides;
 }
 return (id,m,side)=>{
  const e=byId.get(id);if(!e||!isSwiftUrban(e.scenicArea))return true;
  if(!Number.isFinite(m)||m<24||m>e.lengthMeters-24)return false;
  if(m>164&&m<e.lengthMeters-164)return true;
  if(!blocked.has(id))blocked.set(id,build(e));
  return !(blocked.get(id)[side]??[]).some(v=>Math.abs(v-m)<=3.1);
 };
}
const houses={
 crown:['crownterrace','crowncorner','crownshops','stonefront','village'],
 neon:['neonarcade','neonmarket','neonhall','cityfront','stonefront'],
 snowridge:['village','stonefront','crowncorner'],sakura:['village','stonefront','crownterrace'],
 azure:['village','stonefront','cityfront'],redstone:['village','stonefront'],
 mirage:['village','cityfront'],arches:['village','stonefront'],
};
// Conservative local half-extents for the existing GLB models, before scaling.
export const SWIFT_FOOTPRINTS=Object.freeze({crownterrace:[11,5],crowncorner:[11,5],crownshops:[11,5],
 neonarcade:[11,5],neonmarket:[11,5],neonhall:[11,5],cityfront:[11,5],stonefront:[11,5],
 village:[15,9],cityblock:[28,16],stoneblock:[26,8],factory:[13,8]});
const point=(p,side,offset,along=0)=>({x:p.x-p.tz*side*offset+p.tx*along,z:p.z+p.tx*side*offset+p.tz*along});
const distanceToLine=(x,z,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);};
export function planSwiftDistrict({edge,surface,ground,near,water=()=>false,avoid=[],from=0,to=edge.lengthMeters}){
 const buildings=[],streets=[],animals=[],streams=[],fields=[],plants=[],occupied=[...avoid];
 if(!edge.scenicArea||edge.scenicBridge||edge.scenicOverpass)return {buildings,streets,animals,streams,fields,plants};
 const urban=!edge.scenicConnector&&isSwiftUrban(edge.scenicArea),length=edge.lengthMeters;
 const sample=m=>surface({id:edge.id,ratio:clamp(m/length,0,1),direction:1},0,{});
 function addStreet(points,width){
  if(points.length<2)return;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   if(water(b.x,b.z)||near(b.x,b.z,width+5)||!Number.isFinite(b.y)||Math.abs(b.y-a.y)>Math.hypot(b.x-a.x,b.z-a.z)*.18)return;
  }
  streets.push({points,width});
 }
 function place(kind,p,yaw,scale,key){
  const [hw,hd]=SWIFT_FOOTPRINTS[kind],w=hw*scale,d=hd*scale,co=Math.cos(yaw),si=Math.sin(yaw);
  const radius=Math.hypot(w,d);
  if(water(p.x,p.z)||near(p.x,p.z,5.5))return;
  if(occupied.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<radius+q.radius+1))return;
  if(streets.some(s=>s.points.slice(1).some((b,i)=>distanceToLine(p.x,p.z,s.points[i],b)<radius+s.width/2+1)))return;
  const heights=[];
  for(const u of [-w,0,w])for(const v of [-d,0,d]){
   const x=p.x+co*u+si*v,z=p.z-si*u+co*v;
   if(water(x,z)||near(x,z,3.5))return;
   heights.push(ground(x,z));
  }
  if(!heights.every(Number.isFinite)||Math.max(...heights)-Math.min(...heights)>2.7)return;
  const b={kind,x:p.x,z:p.z,y:Math.min(...heights)-.12,yaw,scale,radius,area:edge.scenicArea,key};
  buildings.push(b);occupied.push(b);
 }
 for(let block=Math.floor(from/240);block<=Math.floor(Math.min(to-1e-6,length-1)/240);block++)for(const side of [-1,1]){
  const start=block*240,seed=`${edge.id}:${block}:${side}`,r=n=>streetRandom(seed+':'+n);
  const [am,bm]=swiftStreetBranches(edge.id,block,side),a=sample(am),b=sample(bm);
  // Side streets branch off at different intervals and join a quieter back lane.
  if(urban&&a&&b&&start>35&&start+220<length){
   const depth=48+r(3)*36;
    const branch=p=>{const points=[];for(const d of [3.55,7, ...Array.from({length:Math.floor((depth-11)/4)+1},(_,i)=>11+i*4)]){const q=point(p,side,d);points.push({...q,y:d<8?p.y+.025:ground(q.x,q.z)+.06});}return points;};
   const aa=branch(a),bb=branch(b);
   // The first points touch the main pavement, so clearance begins beyond it.
   const valid=pts=>pts.slice(3).every(q=>!water(q.x,q.z)&&!near(q.x,q.z,5));
   if(valid(aa)&&valid(bb)){
    const make=pts=>({points:pts,width:4.2});
    streets.push(make(aa),make(bb));
    const rear=[];for(let i=0;i<=12;i++){const t=i/12,x=aa.at(-1).x*(1-t)+bb.at(-1).x*t,z=aa.at(-1).z*(1-t)+bb.at(-1).z*t;rear.push({x,z,y:ground(x,z)+.06});}
    addStreet(rear,4.2);
    // Independent parcels face the side streets, with gaps for gardens and alleys.
    for(const [armIndex,arm] of [aa,bb].entries())for(const flank of [-1,1])for(let j=0;j<3;j++){
     const k=3+j*4;if(k>=arm.length-1)continue;
     const p=arm[k],q=arm[k+1],len=Math.hypot(q.x-p.x,q.z-p.z)||1;
     const nx=-(q.z-p.z)/len,nz=(q.x-p.x)/len;
     const kind=houses[edge.scenicArea][Math.floor(r(200+armIndex*30+(flank+1)*8+j)*5)];
     const scale=.74+r(250+armIndex*30+(flank+1)*8+j)*.30;
     const [hw,hd]=SWIFT_FOOTPRINTS[kind];
     const offset=Math.hypot(hw,hd)*scale+3.5+r(300+j)*5;
     place(kind,{x:p.x+nx*flank*offset,z:p.z+nz*flank*offset},Math.atan2(-nx*flank,-nz*flank),scale,seed+`:side${armIndex}:${flank}:${j}`);
    }
   }
  }
  const count=urban?5:2;
  for(let i=0;i<count;i++){
   const m=start+20+i*(urban?43:104)+r(10+i)*12;
   if(m<32||m>length-32)continue;
   const p=sample(m);if(!p)continue;
   if(!urban&&r(170+i)>(['mirage','arches'].includes(edge.scenicArea)?.22:edge.scenicArea==='redstone'?.43:.72))continue;
   const pool=houses[edge.scenicArea]??houses.snowridge;
   let kind=pool[Math.floor(r(20+i)*pool.length)];
   if(urban&&r(30+i)<.13)kind=r(31+i)<.5?'factory':edge.scenicArea==='crown'?'stoneblock':'cityblock';
   const scale=.75+r(40+i)*.37,section=swiftStreetSection(edge.id,m,side);
   const d=(urban?section.outer:5)+SWIFT_FOOTPRINTS[kind][1]*scale+2+r(50+i)*(urban?13:24);
   const q=point(p,side,d),yaw=Math.atan2(p.tz*side,-p.tx*side);
   place(kind,q,yaw,scale,seed+':'+i);
   if(urban&&r(60+i)<.75){const back=point(p,side,d+32+r(70+i)*35);place(pool[Math.floor(r(80+i)*pool.length)],back,yaw+Math.PI*(r(90+i)>.5?1:0),.78+r(100+i)*.32,seed+':back'+i);}
  }
  if(urban)for(let j=0;j<20;j++){
   const m=start+12+r(400+j)*215;if(m>length-20)continue;
   const p=sample(m);if(!p)continue;
   const q=point(p,side,10+r(430+j)*85),y=ground(q.x,q.z),scale=.54+r(460+j)*.58;
   if(!Number.isFinite(y)||water(q.x,q.z)||near(q.x,q.z,5.5)||
     occupied.some(o=>Math.hypot(q.x-o.x,q.z-o.z)<o.radius+4*scale)||
     streets.some(s=>s.points.slice(1).some((b,i)=>distanceToLine(q.x,q.z,s.points[i],b)<s.width/2+3)))continue;
   const tree={...q,y:y-.12,kind:edge.scenicArea==='neon'&&r(490+j)<.35?'cherry':'leaf',area:edge.scenicArea,
    scale,yaw:r(520+j)*Math.PI*2,radius:4.2*scale};plants.push(tree);occupied.push(tree);
  }
  // Open land continues beyond the back streets of the urban landscapes.
  const outerPark=urban&&r(110)<(edge.scenicArea==='crown'?.38:.23);
  const ruralPasture=!urban&&['snowridge','redstone','sakura','azure'].includes(edge.scenicArea);
  // A small pasture group, away from pavement and buildings.
  if((ruralPasture||(outerPark&&edge.scenicArea==='crown'))&&r(111)<.48){
   const p=sample(start+100);if(p)for(let i=0;i<4;i++){
    const q=point(p,side,(urban?135:23)+r(120+i)*(urban?24:35),(i-1.5)*5),y=ground(q.x,q.z);
    if(Number.isFinite(y)&&!water(q.x,q.z)&&!near(q.x,q.z,9)&&!occupied.some(o=>Math.hypot(q.x-o.x,q.z-o.z)<o.radius+2))
     animals.push({...q,y:y-.04,kind:edge.scenicArea==='crown'||edge.scenicArea==='snowridge'?(r(112)<.6?'sheep':'cow'):edge.scenicArea==='redstone'?'deer':edge.scenicArea==='sakura'?'deer':'horse',yaw:r(130+i)*Math.PI*2,scale:.82+r(140+i)*.3});
   }
  }
  if((ruralPasture||outerPark)&&r(150)<.32){
   const points=[];
   for(let j=0;j<=16;j++){
    const p=sample(start+30+j*10);if(!p)break;
    const q=point(p,side,(urban?120:37)+Math.sin(j*.35+r(151)*5)*7+r(152)*14),y=ground(q.x,q.z);
    if(!Number.isFinite(y)||water(q.x,q.z)||near(q.x,q.z,9)||occupied.some(o=>Math.hypot(q.x-o.x,q.z-o.z)<o.radius+4)||
      (points.length&&Math.abs(y-points.at(-1).y)>1.5))break;
    points.push({...q,y:y+.045});
   }
   if(points.length>=7)streams.push({points,width:1.6+r(153)*1.8});
  }
  if((ruralPasture||outerPark)&&r(160)<.58){
   const p=sample(start+100);if(p){
    const c=point(p,side,(urban?145:55)+r(161)*38),u={x:p.tx,z:p.tz},v={x:-p.tz,z:p.tx};
    const w=18+r(162)*18,d=10+r(163)*12,corners=[];let valid=true;
    for(let i=0;i<=4;i++)for(let j=0;j<=3;j++){
     const a=(i/4-.5)*w*2,b=(j/3-.5)*d*2,x=c.x+u.x*a+v.x*b,z=c.z+u.z*a+v.z*b,y=ground(x,z);
     if(!Number.isFinite(y)||water(x,z)||near(x,z,8)||occupied.some(o=>Math.hypot(x-o.x,z-o.z)<o.radius+2)||
       streams.some(s=>s.points.slice(1).some((b,k)=>distanceToLine(x,z,s.points[k],b)<s.width/2+2)))valid=false;
     corners.push({x,z,y:y+.025});
    }
    if(valid)fields.push({points:corners,rows:5,columns:4,tone:Math.floor(r(164)*3)});
   }
  }
  if(outerPark){
   const p=sample(start+110);if(p)for(let j=0;j<12;j++){
    const q=point(p,side,112+r(600+j)*70,(r(620+j)-.5)*100),y=ground(q.x,q.z);
    if(!Number.isFinite(y)||water(q.x,q.z)||near(q.x,q.z,9)||
       occupied.some(o=>Math.hypot(q.x-o.x,q.z-o.z)<o.radius+4)||
       streams.some(s=>s.points.slice(1).some((b,k)=>distanceToLine(q.x,q.z,s.points[k],b)<4)))continue;
    const tree={...q,y:y-.12,kind:edge.scenicArea==='neon'&&r(650+j)<.4?'cherry':'leaf',area:edge.scenicArea,
     scale:.7+r(670+j)*.5,yaw:r(690+j)*Math.PI*2,radius:4};
    plants.push(tree);occupied.push(tree);
   }
  }
 }
 return {buildings,streets,animals,streams,fields,plants};
}
