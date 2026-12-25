// Visual-only, deterministic foreground clusters for the two fictional paved coast roads.
// Existing public atlas: reeds/helm silhouettes; no geographical data or new asset source.
const COAST_IDS=new Set(['coast-west','coast-east']);
const sat=x=>Math.max(0,Math.min(1,x));
function rand(a,b,c=0){
 let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);
 n=Math.imul(n^(n>>>16),0x21f0aaad); n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
}
function roadAt(samples,m){
 let lo=0,hi=samples.length-1;
 while(hi-lo>1){const j=(lo+hi)>>>1;if(samples[j].segmentProgressMeters<m)lo=j;else hi=j;}
 const a=samples[lo],b=samples[hi],t=sat((m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1));
 const mix=(u,v)=>u+(v-u)*t,tx=mix(a.tx,b.tx),tz=mix(a.tz,b.tz),norm=Math.hypot(tx,tz)||1;
 return {x:mix(a.x,b.x),z:mix(a.z,b.z),y:mix(a.y,b.y),tx:tx/norm,tz:tz/norm};
}
export function planCoastalMarram({samples,nearest,ground,shore,water=()=>false,occupied=[],relief=()=>0,sandWeight=()=>0}){
 const result=[],cells=new Map(),cell=16;
 const addOccupied=(p,factor,padding)=>{
  if(!Number.isFinite(p.x+p.z))return;
  const radius=Number.isFinite(p.radius)?Math.max(0,p.radius):.5,r=radius*factor+padding;
  // Object footprints may span several cells. Index all touched cells instead of
  // assuming a building is no wider than a botanical clump.
  for(let gz=Math.floor((p.z-r)/cell);gz<=Math.floor((p.z+r)/cell);gz++)
   for(let gx=Math.floor((p.x-r)/cell);gx<=Math.floor((p.x+r)/cell);gx++){
    const k=gx+','+gz;(cells.get(k)||cells.set(k,[]).get(k)).push({x:p.x,z:p.z,r});
   }
 };
 for(const p of occupied)addOccupied(p,1,.65);
 function place(road,p,seed,side,offset,along,onRidge=false){
  const x=p.x+p.tx*along-p.tz*side*offset,z=p.z+p.tz*along+p.tx*side*offset;
  const inland=shore(x)-z;
  if(onRidge&&(relief(x,z)<.45||sandWeight(x,z)>.79))return;
  if(!Number.isFinite(inland)||inland<29||inland>570)return;
  // Taller, denser helm-like clumps are characteristic of the dry dune belt;
  // inland coastal meadow grades into shorter grasses and occasional flower heads.
  const dune=1-sat((inland-125)/190),pick=rand(seed,55);
  const type=pick<.28+.61*dune?'marram':pick>.91&&dune<.45?'umbels':'grass';
  const width=.65+rand(seed,25)*(1.02+.55*dune),height=(type==='marram'?.58+.26*dune:type==='umbels'?.57:.42)+rand(seed,78)*(type==='marram'?.70:type==='umbels'?.40:.50);
  // Crossed cards: the widest horizontal extent is half the width in any view.
  const radius=width*.51,n=nearest(x,z,onRidge?65:38);
  if(!n||n.kind!=='coast'||n.d<10+radius)return;
  if(!Number.isFinite(p.y)||Math.abs(ground(x,z)-p.y)>12)return;
  if(inland<29+radius)return;
  const heights=[];
  for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],[-radius*.707,radius*.707],[-radius*.707,-radius*.707],[radius*.707,-radius*.707]]){
   const px=x+dx,pz=z+dz,y=ground(px,pz);
   if(water(px,pz)||!Number.isFinite(y)||y<.7||shore(px)-pz<29)return;
   heights.push(y);
  }
  const lo=Math.min(...heights),hi=Math.max(...heights);
  if(hi-lo>Math.max(.16,radius*.70))return;
  for(let gz=Math.floor((z-radius)/cell);gz<=Math.floor((z+radius)/cell);gz++)
   for(let gx=Math.floor((x-radius)/cell);gx<=Math.floor((x+radius)/cell);gx++)
    for(const o of cells.get(gx+','+gz)||[])if(Math.hypot(x-o.x,z-o.z)<o.r+radius)return;
  const item={type,x,z,y:lo-.035,width,height,radius,rotation:rand(seed,14)*Math.PI*2,rank:.05+rand(seed,19)*.89,edge:road,biome:'coastal',range:'short'};
  result.push(item);addOccupied(item,.74,0);
 }
 for(const [j,id] of [...COAST_IDS].entries()){
  const road=samples.filter(p=>p.segmentId===id);if(road.length<2)continue;
  const end=road.at(-1).segmentProgressMeters;
  for(let m=75,i=0;m<end-75;){
   const p=roadAt(road,m),s=Math.round(m*37)+j*733,dune=1-sat((shore(p.x)-p.z-135)/145);
   m+=36-13*dune+(25-7*dune)*rand(i++,j+9,4);
   const seaSide=shore(p.x-p.tz*20)-(p.z+p.tx*20)<shore(p.x+p.tz*20)-(p.z-p.tx*20)?1:-1;
   const side=rand(s,9)<.81?seaSide:-seaSide;
   const nearOffset=12+8*rand(s,8),count=5+Math.floor(rand(s,5)*4+4*dune);
   for(let k=0;k<count;k++){
    const seed=s+k*97,along=(rand(seed,21)-.5)*22,offset=nearOffset+rand(seed,13)*10;
    place(id,p,seed,side,offset,along);
   }
   // The fine dune field introduces genuinely visible crests. Place a few
   // sparse clumps on their sandy-meadow margins, not on exposed sand peaks.
   if(dune>.62&&rand(s,77)>.28){
    const count2=3+Math.floor(rand(s,62)*4),ridgeOff=32+8*rand(s,63);
    for(let k=0;k<count2;k++){const seed=s+903+k*59,along=(rand(seed,47)-.5)*25,offset=ridgeOff+rand(seed,39)*14;place(id,p,seed,seaSide,offset,along,true);}
   }
  }
 }
 // A shared ranked pool makes all low-detail subsets stable, regardless of travel direction.
 return result.length<=520?result:result.sort((a,b)=>a.rank-b.rank).slice(0,520);
}
