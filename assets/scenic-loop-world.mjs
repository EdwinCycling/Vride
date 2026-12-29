import {taperSnowridgeEastProfile} from './snowridge-east-profile-taper.mjs?v=2';
import {CROWN_TERRAIN_WITNESS} from './snowridge-east-crown-terrain-witness.mjs?v=1';
import {azureBridgeProfile,crownBridgeProfile} from './azure-bridge-approach.mjs?v=3';
// Original landscapes on the shared world road graph.
// Coordinates are metres in the ride world. Atlas coordinates are a separate display projection.
const TAU=2*Math.PI;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const specs=[
 ['snowridge','Snowridge Village','mountain','Alpendorp, bergkammen en sparren',3950,2950,240,0.3],
 ['mirage','Mirage Springs','desert','Woestijnvlakte, oase en retroarchitectuur',3850,2850,18,1.2],
 ['redstone','Redstone Narrows','hills','Rode rotswanden, bogen en rivierbos',4000,2950,46,2.1],
 ['neon','Neon District','city','Lichtstad met torens en brede stadswegen',3900,2800,32,2.9],
 ['crown','Crown River','city','Rivieroever, historische stad en bruggen',3950,2950,16,3.8],
 ['sakura','Sakura Castle Gardens','hills','Kasteel, tuinen en bloeiende bomen',3850,2900,58,4.7],
 ['azure','Azure Volcano Coast','flat','Vulkanisch eiland, lagune en verhoogde causeway',4000,3050,14,5.4],
 ['arches','Sandstone Arches','desert','Zandsteenbogen en open woestijnwegen',3950,2950,35,6.1]
];
export const SCENIC_LOOPS=Object.freeze(specs.map(([id,name,category,description,rx,rz,base,phase],i)=>Object.freeze({
 id,name,category,description,rx:rx*.98,rz:rz*.98,base,phase,asset:id,
 x:-9000+(i%4)*9000,z:i<4?-13300:-20900,
 atlasX:165+(i%4)*350,atlasZ:i<4?-65:-215
})));
export const scenicLoopId=(id,quarter)=>'scenicloop-'+id+'-'+quarter;
export function scenicLoopPoint(s,angle){
 const c=Math.cos(angle),v=Math.sin(angle),p=s.phase;
 const r=1+.047*Math.sin(3*angle+p)+.028*Math.cos(2*angle-p*.7);
 const nx=c/s.rx,nz=v/s.rz,n=Math.hypot(nx,nz);
 const bend=17*Math.sin(27*angle+p)+8*Math.sin(43*angle-p*.8);
 return [s.x+s.rx*(c*r+.025*Math.sin(2*angle+p))+nx/n*bend,
  s.z+s.rz*(v*r+.035*Math.sin(3*angle-p))+nz/n*bend];
}
const tangent=(s,a,sign=1)=>{
 const p=scenicLoopPoint(s,a-.0001),q=scenicLoopPoint(s,a+.0001);
 const d=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
 return [sign*(q[0]-p[0])/d,sign*(q[1]-p[1])/d];
};
const add=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k];
function cubic(a,b,c,d,steps=48){
 return Array.from({length:steps+1},(_,i)=>{const t=i/steps,u=1-t;return [0,1].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]);});
}
const length=p=>p.slice(1).reduce((sum,q,i)=>sum+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
const atlas=(s,p)=>[s.atlasX+(p[0]-s.x)*.022,s.atlasZ+(p[1]-s.z)*.022];
const nodeId=(s,q)=>'scenicloop-'+s.id+'-n'+q;
const nodeAngle=q=>q*Math.PI/2;
function coords(s,q){return scenicLoopPoint(s,nodeAngle(q));}
function unit(p,q){const d=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return [(q[0]-p[0])/d,(q[1]-p[1])/d];}
// Each target is a smooth height field shared by the road profile and terrain.
function localHeight(s,u,v){
 const wave=Math.sin(u*11+s.phase)*Math.cos(v*9-s.phase);
 const bell=(a,b,rx,rz)=>Math.exp(-((u-a)**2/rx+(v-b)**2/rz));
 // Broad ridgelines shape the full riding profile and fade at the centre.
 const angle=Math.atan2(v,u),ridge=(1+Math.sin(2*angle+s.phase))*smooth(.15,.55,Math.hypot(u,v));
 let h=s.base;
 switch(s.id){
  case 'snowridge': h+=135*ridge+75*bell(-.12,-.08,.17,.22)+58*bell(.47,-.32,.08,.13)+65*bell(.04,1.27,.23,.22)+72*bell(-1.34,-.08,.26,.25)-30*(.30*u+.92*v)+8*wave;break;
  case 'mirage': h+=4*wave+5*Math.sin(6*u+3*v+s.phase)+55*bell(-.20,.02,.08,.15);break;
  case 'redstone': h+=65*ridge+8*wave+36*(.38*u+.85*v)+145*bell(-.25,-.12,.10,.26)+105*bell(.33,.10,.09,.16);break;
  case 'neon': h+=1.3*wave+2*Math.sin(u*5+v*4);break;
  case 'crown': h+=2*wave;break;
  case 'sakura': h+=40*ridge+6*wave+74*bell(.06,-.18,.18,.20);break;
  case 'azure': {
   let a=Math.atan2(v,u);const x=s.x+u*s.rx,z=s.z+v*s.rz;
   // Project onto the curved centreline to keep the coastal road on its causeway.
   if(Math.hypot(u,v)>.82&&Math.hypot(u,v)<1.18)for(let i=0;i<4;i++){
    const p=scenicLoopPoint(s,a),q=scenicLoopPoint(s,a+.0001),dx=(q[0]-p[0])*10000,dz=(q[1]-p[1])*10000;
    a+=Math.max(-.08,Math.min(.08,((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz)));
   }
   const p=scenicLoopPoint(s,a),d=Math.hypot(x-p[0],z-p[1]);
   h=mix(7+1.5*wave,-7,smooth(14,70,d));h=mix(h,20,smooth(1.12,1.30,Math.hypot(u,v)));break;
  }
  case 'arches': h+=5*wave+65*bell(.20,-.13,.14,.12)+42*bell(-.43,.16,.08,.15);break;
 }
 if(s.id==='crown'){
  const water=Math.hypot(u/.89,(v-.03)/.85);
  h-= (s.base+5)*(1-smooth(.68,1.06,water))*(s.id==='azure'?1-smooth(45,180,h-s.base):1);
 }
 return h;
}
export function scenicTerrainHeight(x,z,original){
 for(const s of SCENIC_LOOPS){
  const u=(x-s.x)/s.rx,v=(z-s.z)/s.rz,r=Math.hypot(u,v);
  if(r>=1.38)continue;
  const weight=1-smooth(1.06,1.38,r);
  return mix(original,localHeight(s,u,v),weight);
 }
 return original;
}
function height(s,p){return localHeight(s,(p[0]-s.x)/s.rx,(p[1]-s.z)/s.rz);}
function makeEdge(id,name,from,to,points,mapPoints,heightAt,extra={}){
 const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 const total=distances.at(-1),origin=points[0],profile=[];
 const sampleCount=Math.max(2,Math.ceil(total/100));
 let cursor=1;
 for(let i=0;i<=sampleCount;i++){
  const m=total*i/sampleCount;while(cursor<distances.length-1&&distances[cursor]<m)cursor++;
  const a=points[cursor-1],b=points[cursor],t=(m-distances[cursor-1])/(distances[cursor]-distances[cursor-1]||1);
  const p=[mix(a[0],b[0],t),mix(a[1],b[1],t)];
  profile.push([m,heightAt(p,i/sampleCount)]);
 }
 return {id,name,kind:'connector',from,to,lengthMeters:total,profileBaseMeters:profile[0][1],
  geometryPoints:points.map(p=>[p[0]-origin[0],p[1]-origin[1]]),mapPoints,
  elevationProfile:profile,landscape:'Original scenic landscape',scenicLoop:true,
  junctionFlowStart:false,junctionFlowEnd:false,...extra};
}
function connector(id,from,to,pa,pb,ta,tb,ma,mb,ha,hb,extra={}){
 const span=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);
 const {outward,...attributes}=extra;
 const handle=Math.min(span*.43,id.startsWith('sceniclink-azure-arches')?2450:2800);
 const base=cubic(pa,add(pa,ta,handle),add(pb,tb,-handle),pb,Math.max(48,Math.ceil(span/65)));
 // The approach bows gently outside each loop, with zero displacement and
 // derivative at the junction. This keeps the two road surfaces separate.
 const shoulder=d=>(id.startsWith('sceniclink-azure-arches')?65:160)*(1-Math.exp(-((d/230)**2)))*Math.exp(-((d/1300)**2));
 const offsets=base.map((_,i)=>{const t=i/(base.length-1);return outward?shoulder(t*span)+shoulder((1-t)*span):0;});
 const points=base.map((p,i)=>outward?add(p,outward,offsets[i]):p);
 const mapPoints=points.map((_,i)=>{if(i===0)return [...ma];if(i===points.length-1)return [...mb];const t=i/(points.length-1),off=offsets[i];return [mix(ma[0],mb[0],t)+(outward?.[0]??0)*off*.022,mix(ma[1],mb[1],t)+(outward?.[1]??0)*off*.022];});
 return makeEdge(id,'Landschapsverbinding',from,to,points,mapPoints,(_,t)=>mix(ha,hb,t*t*(3-2*t)),attributes);
}
export function createScenicLoopGraph(){
 const nodes=[],segments=[],circuits=[];
 for(const s of SCENIC_LOOPS){
  for(let q=0;q<4;q++){
   const p=coords(s,q),m=atlas(s,p);
   nodes.push({id:nodeId(s,q),name:s.name+' '+['oost','zuid','west','noord'][q],kind:'junction',
    x:m[0],y:m[1],worldPosition:p,elevationMeters:height(s,p)});
  }
  for(let q=0;q<4;q++){
   // Periodic analytic curve, sampled at about 130 m. The road builder interpolates it.
   const points=Array.from({length:161},(_,i)=>scenicLoopPoint(s,(q+i/160)*Math.PI/2));
   segments.push(makeEdge(scenicLoopId(s.id,q),s.name,nodeId(s,q),nodeId(s,(q+1)%4),points,
    points.map(p=>atlas(s,p)),p=>height(s,p),{scenicArea:s.id,landscape:s.description}));
  }
  circuits.push({id:'scenicloop-'+s.id,name:s.name,category:s.category,start:nodeId(s,3),
   description:s.description+'. Een gesloten landschapsronde op het gedeelde wegennet.',
   edges:[3,0,1,2].map(q=>scenicLoopId(s.id,q))});
 }
 const horizontal=[];
 for(let row=0;row<2;row++)for(let col=0;col<3;col++){
  const a=SCENIC_LOOPS[row*4+col],b=SCENIC_LOOPS[row*4+col+1],links={};
  for(const [label,q] of [['north',3],['south',1]]){
   const pa=coords(a,q),pb=coords(b,q),sign=q===3?1:-1,id='sceniclink-'+a.id+'-'+b.id+'-'+label;
   segments.push(connector(id,nodeId(a,q),nodeId(b,q),pa,pb,tangent(a,nodeAngle(q),sign),tangent(b,nodeAngle(q),sign),
    atlas(a,pa),atlas(b,pb),height(a,pa),height(b,pb),{outward:[0,q===3?-1:1]}));
   links[label]=id;
  }
  horizontal.push({a,b,...links});
 }
 const vertical=[];
 for(const col of [0,3]){
  const a=SCENIC_LOOPS[col],b=SCENIC_LOOPS[col+4],links={};
  for(const [label,q,first,second,sign] of [['east',0,a,b,-1],['west',2,b,a,-1]]){
   const pa=coords(first,q),pb=coords(second,q),id='sceniclink-'+a.id+'-'+b.id+'-'+label;
   const overpass=id==='sceniclink-snowridge-crown-east'?{from:2450,to:3700}:null;
   const link=connector(id,nodeId(first,q),nodeId(second,q),pa,pb,tangent(first,nodeAngle(q),sign),tangent(second,nodeAngle(q),sign),
    atlas(first,pa),atlas(second,pb),height(first,pa),height(second,pb),{outward:[label==='east'?1:-1,0],...(overpass?{scenicOverpass:overpass}:{})});
   if(overpass)for(const point of link.elevationProfile){
    const m=point[0];point[1]+=18*smooth(overpass.from,overpass.from+250,m)*(1-smooth(overpass.to-250,overpass.to,m));
   }
   segments.push(taperSnowridgeEastProfile(link,scenicTerrainHeight,CROWN_TERRAIN_WITNESS));
   links[label]=id;
  }
  vertical.push({a,b,...links});
 }
 // Connect the new network to the existing Leckhampton start.
 const s=SCENIC_LOOPS[0],pa=[-11044.925737108379,-8997.438329608049],pb=coords(s,1);
 segments.push(connector('sceniclink-leckhampton-snowridge','leckhampton-a',nodeId(s,1),pa,pb,[.9761683366437617,-.21701469658562628],
  tangent(s,nodeAngle(1),-1),[143.9828567202152,50.23262352577687],atlas(s,pb),98.97810855504129,height(s,pb)));
 // A second approach closes the Leckhampton/Snowridge rides without a turnback.
 // Its elevated section crosses the existing valley approach and the first access.
 const lb=[-10071.987298688857,-7764.117480149352],sn2=coords(s,2);
 const returnLink=connector('sceniclink-snowridge-leckhampton-return','leckhampton-b',nodeId(s,2),
  lb,sn2,[.2705,-.9627],tangent(s,nodeAngle(2)),[162.00023520946561,73.07189851575275],
  atlas(s,sn2),84.14211297169707,height(s,sn2),
  {scenicOverpass:{from:1000,to:3100,avoid:[1628,1737]}});
 for(const point of returnLink.elevationProfile){
  const m=point[0];point[1]+=24*smooth(1000,1450,m)*(1-smooth(2650,3100,m));
 }
 segments.push(returnLink);
 const access='sceniclink-leckhampton-snowridge',back='sceniclink-snowridge-leckhampton-return';
 circuits.push({id:'scenicpair-leckhampton-snowridge',name:'Leckhampton & Snowridge Village',category:'combined',catalogueKind:'combination',
  start:'leckhampton-a',description:'Via Leckhampton en de verhoogde westelijke aansluiting naar het Alpendorp.',
  edges:['leckhampton-native-a-b',back,...[2,3,0].map(q=>scenicLoopId(s.id,q)),'-'+access]});
 circuits.push({id:'scenicpair-leckhampton-snowridge-mirage',name:'Leckhampton, Snowridge & Mirage Springs · lange combinatie',extended:true,category:'combined',catalogueKind:'combination',
  start:'leckhampton-a',description:'Van Leckhampton over Snowridge en door Mirage Springs via de noord- en zuidverbinding.',
  edges:['leckhampton-native-a-b',back,scenicLoopId(s.id,2),'sceniclink-snowridge-mirage-north',
   'scenicloop-mirage-3','scenicloop-mirage-0','-sceniclink-snowridge-mirage-south','-'+access]});
 // Two elevated road crossings offer an additional way through the water districts.
 for(const s of SCENIC_LOOPS.filter(s=>s.id==='crown'||s.id==='azure')){
  const a=coords(s,0),b=coords(s,2),handle=s.id==='crown'?3050:2500;
  const points=cubic(a,add(a,tangent(s,0),handle),add(b,tangent(s,Math.PI),-handle),b,120);
  const id='scenicloop-'+s.id+'-water-bridge';
  segments.push(crownBridgeProfile(azureBridgeProfile(makeEdge(id,s.name+' bridge',nodeId(s,0),nodeId(s,2),points,points.map(p=>atlas(s,p)),
   (_,t)=>mix(height(s,a),height(s,b),t)+18*smooth(0,220,Math.min(t,1-t)*length(points)),{scenicArea:s.id,scenicBridge:true,landscape:s.description}))));
  circuits.push({id:'scenicpair-'+s.id+'-bridge',name:s.name+' Â· brugronde',category:'combined',catalogueKind:'combination',
   start:nodeId(s,0),description:'Over de verhoogde brug en terug langs de oever.',
   edges:[id,scenicLoopId(s.id,2),scenicLoopId(s.id,3)]});
 }
 for(const {a,b,north,south} of horizontal){
  circuits.push({id:'scenicpair-'+a.id+'-'+b.id,name:a.name+' & '+b.name,category:'combined',catalogueKind:'combination',
   start:nodeId(a,3),description:'Gecombineerde buitenlus met beide landschappen via twee verbindingswegen.',
   edges:[north,scenicLoopId(b.id,3),scenicLoopId(b.id,0),'-'+south,scenicLoopId(a.id,1),scenicLoopId(a.id,2)]});
 }
 for(const {a,b,east,west} of vertical){
  circuits.push({id:'scenicpair-'+a.id+'-'+b.id,name:a.name+' & '+b.name,category:'combined',catalogueKind:'combination',
   start:nodeId(a,0),description:'Gecombineerde buitenlus met beide landschappen via twee verbindingswegen.',
   edges:[east,'-'+scenicLoopId(b.id,3),'-'+scenicLoopId(b.id,2),west,'-'+scenicLoopId(a.id,1),'-'+scenicLoopId(a.id,0)]});
 }
 return {nodes,segments,circuits,junctions:[...nodes.map(n=>({id:n.id,name:n.name,scenicDynamicJunction:true})),
  {id:'leckhampton-a',scenicDynamicJunction:true},{id:'leckhampton-b',scenicDynamicJunction:true}]};
}
export function scenicWaterAreas(){
 return SCENIC_LOOPS.filter(s=>s.id==='crown'||s.id==='azure').map(s=>({id:s.id,x:s.x,z:s.z+s.rz*.03,rx:s.rx*(s.id==='azure'?1.31:.89),rz:s.rz*(s.id==='azure'?1.31:.85),level:0}));
}
export function scenicLandmarkSites(){
 return SCENIC_LOOPS.map(s=>{
  const p=scenicLoopPoint(s,Math.PI*.31),toward=unit(p,[s.x,s.z]);
  const distance=({snowridge:62,mirage:45,redstone:54,neon:65,crown:65,sakura:43,azure:45,arches:58})[s.id];
  const x=p[0]+toward[0]*distance,z=p[1]+toward[1]*distance;
  return {id:s.id,x,z,yaw:Math.atan2(p[0]-x,p[1]-z),spec:s};
 });
}

// Elevated roads have their own structures and must never pull the ground up to deck level.
export function scenicElevatedRoadIds(graph){
 return new Set((graph?.segments??[]).filter(e=>e.scenicBridge||e.scenicOverpass).map(e=>e.id));
}
export const SCENIC_LOOP_GRAPH=createScenicLoopGraph();
