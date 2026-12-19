import { GABLE_PROFILES, leuvenHouseDesign } from './leuven-house-design.js?v=1';

// Regional composition follows shared road sections; each appearance therefore
// remains the same in solo, reverse, time trials and combination rides.
export const SETTLEMENT_ZONES=Object.freeze([
 ['pienza-route',.10,'italy','hamlet'],['pienza-route',.46,'italy','farm'],['pienza-route',.76,'italy','village'],
 ['pienza-close',.47,'italy','farm'],['tuesday-flanders-route',.30,'lowlands','farm'],
 ['tuesday-flanders-route',.66,'lowlands','village'],['tuesday-border-route',.38,'lowlands','farm'],
 ['leuven-to-tuesday-flanders',.60,'lowlands','industry'],
 ['coast-west',.53,'lowlands','village'],['coast-west',.37,'lowlands','industry'],['coast-east',.20,'lowlands','industry'],
 ['coast-to-track',.55,'paris','village'],['east-bay-to-pine-trailhead',.30,'paris','hamlet'],
 ['greenfell-climb',.36,'lowlands','farm'],['greenfell-descent',.64,'lowlands','farm'],
 ['pine-trailhead-to-hill',.24,'lowlands','farm']
]);
const palette={italy:[0xc8876e,0xd3a778,0xbfa482,0xc3a490],lowlands:[0xa66855,0xb58a65,0x93634d,0x8c5848],paris:[0xd6c4a6,0xc8b79c,0xbbb2a4,0xd9cbb4]};
const widthByKind={house:6.1,barn:9.2,works:12.9,tower:4.7,square:6};
const depthByKind={house:6,barn:7.3,works:8.8,tower:4.7,square:6};
function place(p,side,out,along=0){return{x:p.x-p.tz*side*out+p.tx*along,z:p.z+p.tx*side*out+p.tz*along};}
export function planSettlementKit({samples,ground,near,isWater,zones=SETTLEMENT_ZONES}){
 const byId=new Map(),placed=[],sets=[];
 for(const point of samples){
  if(!byId.has(point.segmentId))byId.set(point.segmentId,[]);
  byId.get(point.segmentId).push(point);
 }
 for(let z=0;z<zones.length;z++){
  const [id,fraction,style,type]=zones[z], line=byId.get(id);
  if(!line||line.length<6)continue;
  const start=line[0].segmentProgressMeters,last=line.at(-1).segmentProgressMeters,desired=start+(last-start)*fraction;
  const scan=line.filter(p=>Math.abs(p.segmentProgressMeters-desired)<(type==='industry'?580:430))
    .filter((_,j)=>j%3===0).sort((a,b)=>Math.abs(a.segmentProgressMeters-desired)-Math.abs(b.segmentProgressMeters-desired)).slice(0,55);
  const roles=type==='farm'?[['house',0,20],['barn',-13,28]]:type==='industry'?[['works',0,23],['barn',19,26],['house',-21,23]]
    :type==='hamlet'?[['house',-12,13],['house',0,14],['square',13,13],['house',24,18],['barn',23,30]]
    :[['house',-26,15],['house',-16,14],['house',-6,13],['square',7,13],['house',20,14],['house',32,15],['house',25,27],['house',-18,29],...(style==='italy'?[['tower',10,25]]:[])];
  let best;
  for(const p of scan){
   for(const side of z%2?[1,-1]:[-1,1]){
    for(const setback of [0,5,11,20]){
     const valid=[];
     for(let i=0;i<roles.length;i++){
      const [kind,along,across]=roles[i],variety=(z+i)%4;
      const w=widthByKind[kind],d=depthByKind[kind];
      const center=place(p,side,across+setback,along),radius=Math.hypot(w/2,d/2);
      if(placed.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<q.radius+radius+7))continue;
      if(valid.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<(q.radius+radius)*.80))continue;
      const footprint=[[0,0],[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]].map(([u,v])=>place(p,side,across+setback+v,along+u));
      if(footprint.some(q=>isWater(q.x,q.z)||((near(q.x,q.z,26)?.d)??26)<(kind==='square'?5.4:7.2)))continue;
      const heights=footprint.map(q=>ground(q.x,q.z)),floor=Math.max(...heights),base=Math.min(...heights);
      if(!Number.isFinite(floor)||floor-base>(kind==='works'?2.35:1.55)||Math.abs(heights[0]-p.y)>(type==='industry'?8:6.25))continue;
      valid.push({...center,y:floor,base,w,d,radius,kind,style,variety,along,across:across+setback,yaw:Math.atan2(p.tz*side,-p.tx*side)});
     }
     if(!(type==='industry'&&!valid.some(o=>o.kind==='works'))&&(!best||valid.length>best.objects.length))best={id,fraction,style,type,station:p.segmentProgressMeters,x:p.x,z:p.z,frame:{x:p.x,z:p.z,tx:p.tx,tz:p.tz},side,objects:valid};
     if(valid.length===roles.length)break;
    }
    if(best?.objects.length===roles.length)break;
   }
   if(best?.objects.length===roles.length)break;
  }
  if(best?.objects.length>=2&&(type!=='industry'||best.objects.some(o=>o.kind==='works'))&&(type!=='farm'||best.objects.some(o=>o.kind==='barn'))){
   best.yard=planSettlementYard(best,{ground,near,isWater});
   sets.push(best);placed.push(...best.objects);
  }
 }
 return sets;
}
// Visual only. Every strip is accepted end-to-end before it can enter the scene.
export function planSettlementYard(site,{ground,near,isWater}){
 const local=(u,v)=>place(site.frame,site.side,v,u);
 const paths=[], plants=[], fences=[];
 const blockers=site.objects.filter(o=>o.kind!=='square');
 const clear=(q,min=5.1)=>!isWater(q.x,q.z)&&((near(q.x,q.z,26)?.d)??26)>=min;
 const overlaps=(u,v,exempt)=>blockers.some(o=>o!==exempt&&Math.abs(u-o.along)<o.w/2+.24&&Math.abs(v-o.across)<o.d/2+.24);
 function path(a,b,width,kind,exempt){
  const du=b[0]-a[0],dv=b[1]-a[1],d=Math.hypot(du,dv);
  if(d<.38)return false;
  const n=Math.ceil(d/.48), nx=-dv/d*width/2, nz=du/d*width/2, sections=[];
  for(let i=0;i<=n;i++){
   const u=a[0]+du*i/n,v=a[1]+dv*i/n;
   const samples=[[-1,0],[0,0],[1,0]].map(([k])=>{
    const lx=u+nx*k,lz=v+nz*k,q=local(lx,lz);
    return {...q,y:ground(q.x,q.z)+.065,ok:clear(q)&&!overlaps(lx,lz,exempt)};
   });
   if(samples.some(p=>!p.ok||!Number.isFinite(p.y)))return false;
   if(i&&samples.some((p,j)=>Math.abs(p.y-sections.at(-1)[j].y)>1.05))return false;
   sections.push(samples);
  }
  paths.push({kind,width,sections});return true;
 }
 const homes=site.objects.filter(o=>o.kind==='house');
 const front=homes.filter(o=>o.across<=Math.min(...homes.map(x=>x.across))+7);
 const square=site.objects.find(o=>o.kind==='square');
 const works=site.objects.find(o=>o.kind==='works');
 if(works){
  const v=works.across-works.d/2-.16;
  path([works.along-works.w*.43,v-1.6],[works.along+works.w*.43,v-1.6],3.05,'loading',works);
  for(const barn of site.objects.filter(o=>o.kind==='barn')){
   const bv=barn.across-barn.d/2-.23;
   if(path([works.along+works.w*.40,v-1.6],[barn.along,bv],2.20,'service',null))break;
  }
 }
 let lane=null;
 if(front.length&&site.type!=='farm'&&site.type!=='industry'){
  const lo=Math.min(...front.map(o=>o.along))-4.1,hi=Math.max(...front.map(o=>o.along))+4.1;
  const edge=Math.min(...front.map(o=>o.across-o.d/2));
  for(const v of [edge-2.55,edge-3.85,edge-1.85]){
   if(path([lo,v],[hi,v],site.style==='paris'?2.50:2.05,'walk')){lane={lo,hi,v};break;}
  }
  if(lane){
   const {lo,hi,v}=lane;
   for(const u of [lo+.5,hi-.5,(lo+hi)/2]){
    if(path([u,v],[u+(u>hi-3?-.8:.8),5.95],2.30,'entry'))break;
   }
   if(square)path([square.along,lane.v],[square.along,square.across-square.d/2+.1],2,'court');
  }
 }
 for(const o of homes){
  const frontEdge=o.across-o.d/2, door=o.along-.32;
  const includeBorder=lane?Math.max(lane.v+1.32,frontEdge-2.9):frontEdge-2.15;
  if(lane&&o.across>Math.min(...front.map(x=>x.across))+7){
   for(const alley of [o.along-o.w*.56,o.along+o.w*.56]){
    const before=paths.length;
    if(path([door,frontEdge-.15],[alley,frontEdge-.89],.93,'door',o)&&path([alley,frontEdge-.89],[alley,lane.v],1.28,'alley'))break;
    paths.length=before;
   }
  }else if(!works){
   const end=lane?.v??Math.max(6.6,frontEdge-4.3);
   path([door,frontEdge-.19],[door,end],site.style==='paris'?1.26:1.04,'door',o);
  }
  for(const side of [-1,1]){
   const u1=door+side*.78,u2=o.along+side*o.w*.47,v=includeBorder;
   const count=3+o.variety;
   const mode=site.style==='italy'?'wall':site.style==='paris'?'rail':'hedge';
   for(let j=0;j<count;j++){
    const u=u1+(u2-u1)*j/(count-1),q=local(u,v),h=ground(q.x,q.z);
    if(clear(q,5.8)&&!overlaps(u,v,o)&&Number.isFinite(h))
     fences.push({...q,y:h,yaw:o.yaw,mode,tone:o.variety});
   }
   for(let j=0;j<2+(o.variety===2);j++){
    const u=o.along+side*(1.15+j*.62),v=frontEdge-.72-.35*((o.variety+j)%2),q=local(u,v),h=ground(q.x,q.z);
    if(clear(q,6.1)&&!overlaps(u,v,o)&&Number.isFinite(h))
     plants.push({...q,y:h,style:site.style,type:site.style==='paris'?'planter':o.variety%2?'flower':'shrub',tone:o.variety+j});
   }
  }
 }
 return {paths,plants,fences};
}
export function mountSettlementKit(T,scene,sets,report){
 const root=new T.Group();root.name='Sleutelstad buildings across shared vRide routes';scene.add(root);
 const stored=new Map(),modelCache=new Map(),mats=new Map(),errors=[];
 const loads=new Set();
 const box=new T.BoxGeometry(1,1,1), color=(c)=>{
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.92}));
  return mats.get(c);
 };
 const prism=new T.BufferGeometry();
 prism.setAttribute('position',new T.Float32BufferAttribute([-0.5,0,-0.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, .5,0,.5, 0,1,.5],3));
 prism.setIndex([2,1,0,3,4,5,2,0,3,3,5,2,1,2,5,5,4,1,0,1,4,4,3,0]);prism.computeVertexNormals();
 function shape(g,geo,material,x,y,z,w,h,d){
  const m=new T.Mesh(geo,color(material));m.scale.set(w,h,d);m.position.set(x,y,z);m.receiveShadow=true;g.add(m);return m;
 }
 const cube=(g,c,x,y,z,w,h,d)=>shape(g,box,c,x,y,z,w,h,d);
 const inspect=()=>report?.({planned:sets.map(({id,type,style,station,objects,yard})=>({id,type,style,station,count:objects.length,kinds:objects.map(o=>o.kind),paths:yard.paths.map(p=>p.kind),gardens:yard.plants.length})),models:[...loads],active:[...stored].filter(([,g])=>g.visible).map(([z])=>z.id+':'+z.type),problems:errors.slice()});
 let loader;
 function insert(parent,filename,{x=0,y=0,z=0,w,h,d}){
  if(!modelCache.has(filename)){
   loader||=import('three/addons/loaders/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader());
   const source=new URL('./settlement-kit/'+filename+'.glb',import.meta.url);
   modelCache.set(filename,loader.then(l=>l.loadAsync(source.href)).then(({scene:model})=>{
    const b=new T.Box3().setFromObject(model);return {model,size:b.getSize(new T.Vector3()),center:b.getCenter(new T.Vector3()),base:b.min.y};
   }).catch(error=>{errors.push(filename+': '+String(error));return null;}));
  }
  modelCache.get(filename).then(ref=>{
   if(!ref)return;
   const node=ref.model.clone(true), {size:s,center:c,base}=ref;
   node.scale.set(w?w/Math.max(.05,s.x):1,h?h/Math.max(.05,s.y):1,d?d/Math.max(.05,s.z):1);
   node.position.set(x-c.x*node.scale.x,y-base*node.scale.y,z-c.z*node.scale.z);
   node.traverse(m=>{if(m.isMesh){m.receiveShadow=true;m.castShadow=false;}});
   parent.add(node);loads.add(filename);inspect();
  });
 }
 function buildYards(site,g){
  const {paths,plants,fences}=site.yard;
  const stoneBy={lowlands:[0x86715d,0x897761],italy:[0xc4a981,0x9d8b72],paris:[0x948b82,0x7d7772]};
  const verts=[],colors=[],ix=[],paint=new T.Color(),widthFor=f=>f.mode==='rail'?.15:f.mode==='wall'?.47:.52;
  for(const p of paths){
   const base=verts.length/3, main=stoneBy[site.style][p.kind==='service'||p.kind==='loading'?1:0];
   for(let i=0;i<p.sections.length;i++)for(let j=0;j<3;j++){
    const q=p.sections[i][j];verts.push(q.x,q.y,q.z);
    const variation=.95+.08*Math.sin(q.x*1.63+q.z*3.47);
    paint.setHex(main).multiplyScalar((j===1?1.09:.93)*variation);colors.push(paint.r,paint.g,paint.b);
   }
   for(let i=1;i<p.sections.length;i++)for(let j=0;j<2;j++){
    const a=base+(i-1)*3+j,b=a+1,c=a+3,d=c+1;ix.push(a,c,b,b,c,d);
   }
  }
  if(ix.length){
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(ix);geo.computeVertexNormals();
   const surface=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.92,polygonOffset:true,polygonOffsetFactor:-1}));
   surface.name='Terrain-fit paths, alleys and loading aprons';surface.receiveShadow=true;g.add(surface);
  }
  for(const f of fences){
   const w=widthFor(f),h=f.mode==='rail'?.51:f.mode==='wall'?.34:.53+(f.tone%3)*.06;
   const m=cube(g,f.mode==='rail'?0x494540:f.mode==='wall'?0x93806b:0x4d612f,f.x,f.y+h/2,f.z,w,h,f.mode==='rail'?.09:.45);
   m.rotation.y=f.yaw;
   if(f.mode==='rail'){
    const bar=cube(g,0x494540,f.x,f.y+.48,f.z,.48,.042,.08);bar.rotation.y=f.yaw;
   }
  }
  const leafGeo=new T.IcosahedronGeometry(1,1), tones=[0x69783c,0x637143,0x7c8445,0x4f6339];
  for(const p of plants){
   if(p.type==='planter')cube(g,0x877363,p.x,p.y+.13,p.z,.47,.29,.45);
   const v=p.type==='planter'?.30:.20;
   shape(g,leafGeo,tones[p.tone%4],p.x,p.y+v,p.z,.29,.26,.26);
   if(p.type!=='shrub')for(const [dx,dz] of [[-.12,.06],[.09,.10],[.02,-.10]]){
    shape(g,leafGeo,p.style==='italy'?0xb36752:0xb98571,p.x+dx,p.y+v+.19,p.z+dz,.043,.039,.045);
   }
  }
 }
 function build(o){
  const g=new T.Group();g.name=o.style+' '+o.kind;g.position.set(o.x,o.y,o.z);g.rotation.y=o.yaw;
  const {w,d,style,kind,variety:v}=o;
  const body=palette[style][v],roof=style==='paris'?0x58626b:style==='italy'?0x925941:[0x623b36,0x62433a,0x4c4947,0x815345][v];
  const baseDepth=Math.max(.16,o.y-o.base+.12);
  cube(g,0x8f8475,0,-baseDepth/2,0,w,baseDepth,d);
  if(kind==='square'){
   cube(g,0x9a8b76,0,.04,0,w+.12,.09,d+.12);
   cube(g,0x756348,-1.7,.32,.6,1.9,.15,.46);
   for(const dx of [-2.4,-1])cube(g,0x554733,dx,.17,.6,.11,.34,.29);
   cube(g,0xa69680,1.1,.19,-1.10,1.2,.36,.95);return g;
  }
  if(kind==='tower'){insert(g,'como.campanile',{y:0,w:4.2,h:11.5,d:4.2});return g;}
  if(kind==='works'){
   cube(g,0x8c6658,0,2.4,0,w,4.8,d);
   for(const x of [-4.7,0,4.7])insert(g,'zaagtand-Lite',{x,y:4.8,z:0,w:4.8,h:1.5,d:10.15});
   insert(g,'schoorsteen-Lite',{x:w*.33,y:0,z:-d*.30,w:1.25,h:12,d:1.25});
   for(const x of [-4.2,4.2])cube(g,0x41494b,x,1.55,d/2+.055,2.7,2.65,.13);
   for(const x of [-5,-2.5,0,2.5,5])cube(g,0x788589,x,3.8,d/2+.07,1.48,.67,.15);
   return g;
  }
  const barn=kind==='barn';
  const h=barn?3.1:style==='paris'?7.2+v*.49:style==='italy'?5.6+v*.52:4.6+v*.37;
  const wallZ=d/2;
  cube(g,barn?0x816756:body,0,h/2,0,w,h,d);
  if(style==='paris'&&!barn){
   for(const x of [-w*.245,w*.245]){
    insert(g,v%2?'paris.etalage':'paris.luik',{x,y:.04,z:wallZ+.18,w:w*.50,h:2.55,d:.53});
    for(let n=1;n<3;n++)insert(g,'paris.luik',{x,y:2.45+(n-1)*(h-2.45)/2,z:wallZ+.18,w:w*.50,h:(h-2.45)/2,d:.55});
   }
   insert(g,'paris.mansarde',{y:h,z:0,w:w+.33,h:1.88,d:d+.24});
  }else if(style==='italy'&&!barn){
   insert(g,['como.rosa','como.sole','como.corte'][v%3],{y:0,z:wallZ+.35,w:w+.08,h:h+.12,d:1});
   shape(g,prism,roof,0,h,0,w+.36,1.53,d+.36);
  }else{
   shape(g,prism,roof,0,h,0,w+.36,barn?1.65:1.80,d+.38);
   if(!barn){
    const motif=leuvenHouseDesign(v,v,1),s=new T.Shape();
    GABLE_PROFILES[motif.profile].forEach(([x,y],i)=>{if(!i)s.moveTo(x*w,y*1.63);else s.lineTo(x*w,y*1.63);});s.closePath();
    const crown=new T.Mesh(new T.ShapeGeometry(s),color(body));crown.position.set(0,h,wallZ+.05);g.add(crown);
   }
   cube(g,barn?0x50443a:0x594637,barn?0:.34,1.06,wallZ+.055,barn?2.45:1.01,2.11,.12);
   if(!barn)for(const y of [1.50,h-.94])for(const x of [-w*.29,w*.29]){
    cube(g,0xd3c5aa,x,y,wallZ+.064,1.08,1.23,.12);
    cube(g,0x445661,x,y,wallZ+.135,.83,1.00,.04);
    cube(g,0xe1d6bc,x,y,wallZ+.16,.043,.99,.035);
   }
  }
  if(!barn)for(const side of [-1,1]){
   const timber=style==='italy'?0x566a62:style==='paris'?0xb3a99a:0xdfcfb7;
   for(const z of [-d*.20,d*.22])for(const y of [1.32,h-.98]){
    cube(g,timber,side*(w/2+.033),y,z,.085,1.12,.98);
    cube(g,0x434a4b,side*(w/2+.089),y,z,.031,.89,.73);
   }
  }
  return g;
 }
 let detail=0, next=-1;
 inspect();
 return {setDetail(value){detail=value;root.visible=value>=25;next=-1;},update(position,time){
  if(detail<25||time<next)return;next=time+.4;
  const drawDistance=detail>=60?430:235;
  for(const site of sets){
   const active=Math.hypot(position.x-site.x,position.z-site.z)<drawDistance;
   if(active&&!stored.has(site)){
    const g=new T.Group();g.name=site.style+' '+site.type+' '+site.id;
    buildYards(site,g);for(const o of site.objects)g.add(build(o));root.add(g);stored.set(site,g);
   }
   const g=stored.get(site);if(g)g.visible=active;
  }
  inspect();
 }};
}
