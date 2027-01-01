// Authored dry-biome roadside composition using the existing botanical atlas
// and shared licensed rock texture. No source geometry, water or route changes.
const IDs=Object.freeze(['sahara-dunes','windy-canyon']);
const sat=x=>Math.max(0,Math.min(1,x));
function rand(a,b,c=0){let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return((n^(n>>>15))>>>0)/4294967296;}
const angle=(k,n)=>6.283185*rand(k,n,59);
function roadPointAt(road,m){let l=0,r=road.length-1;while(r-l>1){const j=(l+r)>>>1;if(road[j].segmentProgressMeters<m)l=j;else r=j;}
 const a=road[l],b=road[r],v=sat((m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1));const tx=a.tx+(b.tx-a.tx)*v,tz=a.tz+(b.tz-a.tz)*v,n=Math.hypot(tx,tz)||1;
 return {x:a.x+(b.x-a.x)*v,y:a.y+(b.y-a.y)*v,z:a.z+(b.z-a.z)*v,tx:tx/n,tz:tz/n};}
export function planDryRegionalScenery({samples,nearest,ground,isWater=()=>false,occupied=[]}){
 const plants=[],rocks=[],spacing=new Map();
 const cell=8,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
 function place(p,k,kind,along,side,off,w,h,l,rank,seed){
  const x=p.x+p.tx*along-p.tz*off*side,z=p.z+p.tz*along+p.tx*off*side,
   radius=kind==='stone'?Math.hypot(w/2,l/2):w*.52;
  const n=nearest(x,z,38);if(!n||n.kind!==(k==='sahara-dunes'?'sand':'wind')||n.d<6.2+radius)return;
  if(occupied.some(o=>Math.hypot(o.x-x,o.z-z)<(o.radius??.5)+radius+1))return;
  const base=ground(x,z);if(!Number.isFinite(base)||Math.abs(base-p.y)>7)return;
  const spread=Math.max(.24,radius*.80),locations=[[0,0],[spread,0],[-spread,0],[0,spread],[0,-spread],[spread*.7,spread*.7],[-spread*.7,spread*.7],[spread*.7,-spread*.7],[-spread*.7,-spread*.7]];
  const heights=locations.map(([dx,dz])=>isWater(x+dx,z+dz)?NaN:ground(x+dx,z+dz));
  if(!heights.every(Number.isFinite))return;
  const lo=Math.min(...heights),hi=Math.max(...heights);if(hi-lo>Math.max(.18,spread*(kind==='stone'?1.02:.66)))return;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
   for(const a of spacing.get(key(x+dx*cell,z+dz*cell))||[])if(Math.hypot(a.x-x,a.z-z)<(a.radius+radius)*.86+.15)return;
  }
  const y=lo-(kind==='stone'?.025:.028),biome=k==='sahara-dunes'?'sand':'canyon';
  const spot={x,y,z,rotation:angle(seed,14),rank,edge:k,biome,radius,width:w,height:h};
  if(kind==='stone')rocks.push({...spot,length:l,variant:Math.floor(rand(seed,31)*3),tone:rand(seed,32)});
  else plants.push({...spot,type:kind,range:'short'});
  (spacing.get(key(x,z))||spacing.set(key(x,z),[]).get(key(x,z))).push(spot);
 }
 for(const k of IDs){
  const road=samples.filter(p=>p.segmentId===k);if(road.length<2)continue;
  const sand=k==='sahara-dunes',end=road.at(-1).segmentProgressMeters;
  // Irregular clusters interrupted by genuinely bare stretches. The same
  // scene is visible from both travel directions; a ride doesn't regenerate it.
  const clusters=[];let station=sand?155:125,j=0;
  while(station<end-105){clusters.push(station);station+=(sand?128:108)+(sand?122:102)*rand(j++,sand?77:49,18);}
  // One foreground accent at the previously sparse 250m dune entry and two
  // in the Wind canyon. They are still subject to all placement safeguards.
  const accents=sand?[290,1300,4130,7040]:[1220,3050,6550,8850];
  for(const a of accents)if(a<end-80&&!clusters.some(b=>Math.abs(a-b)<45))clusters.push(a);
  clusters.sort((a,b)=>a-b);
  for(const [i,m] of clusters.entries()){
   const p=roadPointAt(road,m),s=Math.round(m*17)+(sand?251:117),side=rand(s,19)<.5?-1:1,accent=accents.some(a=>Math.abs(a-m)<45);
   const vegetation=accent||rand(s,7)>(sand?.45:.22);
   if(vegetation){
    const count=accent?(sand?8:9):sand?3+Math.floor(rand(s,8)*4):5+Math.floor(rand(s,8)*6);
    for(let n=0;n<count;n++){
     const seed=s+n*29,w=(sand?.6:.85)+rand(seed,41)*(sand?.70:.9),h=w*(.45+rand(seed,42)*.37),along=(rand(seed,43)-.5)*(accent?19:16);
     const off=(accent?9.8:12.0)+rand(seed,44)*(sand?12:19);
     const sign=n%5===4?-side:side;
     place(p,k,sand?'marram':rand(seed,45)<.27?'marram':'grass',along,sign,off,w,h,w,.08+rand(seed,46)*.84,seed);
    }
   }
   if(rand(s,10)>(sand?.16:.26)||accent){
    const n0=accent?4:1+Math.floor(rand(s,11)*3), s0=accent?-side:rand(s,12)<.5?-side:side;
    for(let n=0;n<n0;n++){
     const seed=s+n*53+313,w=n===0?(sand?1.35:1.75)+rand(seed,19)*.95:.38+rand(seed,20)*1.02,h=w*(sand?.27+rand(seed,21)*.35:.38+rand(seed,21)*.30),l=w*(.79+rand(seed,22)*.42);
     const along=(rand(seed,23)-.5)*(accent?16:21),off=(accent?11.8:15)+rand(seed,24)*(sand?9:15);
     place(p,k,'stone',along,s0,off,w,h,l,.05+rand(seed,25)*.90,seed);
    }
   }
  }
 }
 const limit=(rows,count)=>rows.length<=count?rows:rows.sort((a,b)=>a.rank-b.rank).slice(0,count);
 return {plants:limit(plants,850),rocks:limit(rocks,300)};
}
export function dryRockBudget(detail){const n=sat((Number(detail)||0)/100);return {rank:.18+.82*n,range:100+270*n};}
function rockGeometry(THREE,variant){
 const geo=new THREE.IcosahedronGeometry(1,2),pos=geo.attributes.position,norm=geo.attributes.normal,cs=[],c=new THREE.Color();
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),p=Math.sin(x*5.7+z*2.7+variant*3.4),q=Math.sin(z*6.3-y*4.4+variant*.8),r=Math.cos(y*7.3+x*4.1-z*2.4);
  const radial=.91+.105*p+.075*q+.037*r;
  const hx=x*radial,hz=z*radial,hy=Math.max(-.84,y*radial+.055*Math.sin(x*6.7+z*5.3));
  pos.setXYZ(i,hx,hy,hz);
  // Approximate smooth weathered normals, unlike the old 20-face boulders.
  const nx=x+.08*p,ny=y+.05*q,nz=z+.08*r,len=Math.hypot(nx,ny,nz)||1;norm.setXYZ(i,nx/len,ny/len,nz/len);
  const band=.90+.11*Math.sin(hy*8.6+.7*x+1.6*variant)+.04*Math.sin(z*12+x*9);
  c.setRGB(band,band*.97,band*.94);cs.push(c.r,c.g,c.b);
 }
 geo.computeBoundingBox();const b=geo.boundingBox,sz=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());
 geo.translate(-center.x,-b.min.y,-center.z);geo.scale(1/sz.x,1/sz.y,1/sz.z);
 geo.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));geo.computeBoundingSphere();return geo;
}
export function mountDryRegionalRocks(THREE,scene,texture,rocks){
 const root=new THREE.Group();root.name=rocks.every(p=>p.biome==='alpine')?'Alpine grounded stone clusters':'Dry-biome grounded sandstone clusters';scene.add(root);
 const cell=210,buckets=new Map();
 for(const p of rocks){const gx=Math.floor(p.x/cell),gz=Math.floor(p.z/cell),key=`${gx},${gz}`;if(!buckets.has(key))buckets.set(key,{gx,gz,variant:Math.floor(rand(gx,gz,71)*3),items:[]});buckets.get(key).items.push(p);}
 const mat=new THREE.MeshStandardMaterial({map:texture,color:0xffffff,roughness:.96,vertexColors:true}),geos=[0,1,2].map(n=>rockGeometry(THREE,n));
 const b=[],m=new THREE.Matrix4(),v=new THREE.Vector3(),sc=new THREE.Vector3(),q=new THREE.Quaternion(),axis=new THREE.Vector3(0,1,0),col=new THREE.Color();
 for(const g of buckets.values()){
  const n=g.items.length,mesh=new THREE.InstancedMesh(geos[g.variant],mat,n);g.items.sort((a,b)=>a.rank-b.rank);
  for(let i=0;i<n;i++){
   const p=g.items[i];q.setFromAxisAngle(axis,p.rotation);mesh.setMatrixAt(i,m.compose(v.set(p.x,p.y,p.z),q,sc.set(p.width,p.height,p.length)));
   const tone=p.tone;col.setRGB(...(p.biome==='sand'?[.93+.18*tone,.72+.15*tone,.48+.14*tone]:p.biome==='alpine'?[.62+.17*tone,.63+.15*tone,.61+.14*tone]:[.67+.17*tone,.61+.12*tone,.52+.11*tone]));mesh.setColorAt(i,col);
  }
  mesh.name=g.items[0]?.biome==='alpine'?'Grounded Alpine stone':'Grounded dry stone';mesh.visible=false;mesh.castShadow=false;mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);b.push({...g,mesh});
 }
 let detail=100,lastX=Infinity,lastZ=Infinity;
 function setDetail(d){detail=d;lastX=Infinity;const {rank}=dryRockBudget(d);for(const g of b)g.mesh.count=g.items.filter(p=>p.rank<=rank).length;}
 function update(x,z){if(Math.abs(x-lastX)+Math.abs(z-lastZ)<8)return;lastX=x;lastZ=z;const {range}=dryRockBudget(detail);for(const g of b){const dx=Math.max(0,Math.abs((g.gx+.5)*cell-x)-cell*.5),dz=Math.max(0,Math.abs((g.gz+.5)*cell-z)-cell*.5);g.mesh.visible=g.mesh.count>0&&dx*dx+dz*dz<range*range;}}
 return {setDetail,update,stats:()=>({rocks:rocks.length,visible:b.filter(g=>g.mesh.visible).reduce((n,g)=>n+g.mesh.count,0),visibleBatches:b.filter(g=>g.mesh.visible).length,batches:b.length})};
}

// The existing canyon returns over the coast connector. Its thin pavement must
// have dry earth underneath, but never fill a water/bridge crossing to achieve it.
export const WIND_RETURN_CONNECTOR='bay-to-coast-start';
// The independent authored Valley connector is also eligible only on proven dry ground.
const DRY_CONTACT_CONNECTORS=new Set([WIND_RETURN_CONNECTOR,'valley-north-leck-link']);
export function dryConnectorSupportAllowed(a,b,{groundHeight,isForbidden=()=>false}){
 if(!DRY_CONTACT_CONNECTORS.has(a.segmentId)||a.segmentId!==b.segmentId)return true;
 const mid={x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5,tx:(a.tx+b.tx)*.5,tz:(a.tz+b.tz)*.5};
 const norm=Math.hypot(mid.tx,mid.tz)||1;mid.tx/=norm;mid.tz/=norm;
 for(const p of [a,mid,b]){
  if(![p.x,p.y,p.z,p.tx,p.tz].every(Number.isFinite)||isForbidden(p.x,p.z))return false;
  for(const side of [-1,1]){
   const at=d=>({x:p.x-p.tz*d*side,z:p.z+p.tx*d*side}),edge=at(3.65);
   const y=groundHeight(edge.x,edge.z);if(!Number.isFinite(y))return false;
   const gap=p.y+.015-y,reach=Math.max(0,Math.min(29,gap*1.35)),limit=3.65+reach;
   // Check every metre, including the actual support toe, to avoid filling a water cut.
   for(let d=0;d<limit;d+=1){const q=at(d);if(isForbidden(q.x,q.z))return false;}
   const q=at(limit);if(isForbidden(q.x,q.z))return false;
  }
 }
 return true;
}
