// Three static places, using author-provided Sleutelstad GLBs. No playable geometry.
export function planRouteSetPieces({samples,ground,near,shore,isWater}){
 const all=[];
 const clear=(q,m)=>((near(q.x,q.z,26)?.d)??26)>=m;
 const around=(p,offset,side)=>({x:p.x-p.tz*offset*side,z:p.z+p.tx*offset*side});
 const lay=(kind,id,a,b,offsets,radius,asset,target)=>{
  for(const p of samples.filter(p=>p.segmentId===id&&p.segmentProgressMeters>=a&&p.segmentProgressMeters<=b)){
   for(const off of offsets)for(const side of [1,-1]){
    const q=around(p,off,side), pts=[[0,0],[radius,0],[0,radius],[-radius,0],[0,-radius]].map(([dx,dz])=>({x:q.x+dx,z:q.z+dz}));
    if(pts.some(v=>!clear(v,8)||isWater(v.x,v.z)))continue;
    const h=pts.map(v=>ground(v.x,v.z)),hi=Math.max(...h),lo=Math.min(...h);
    if(!Number.isFinite(hi)||hi-lo>1.3||Math.abs(h[0]-p.y)>6)continue;
    all.push({...q,kind,id,asset,target,y:lo+.03,span:radius,station:p.segmentProgressMeters,yaw:Math.atan2(p.x-q.x,p.z-q.z)});
    return;
   }
  }
 };
 lay('wind-shelter','windy-canyon',1220,1450,[18,22,28,34],4.3,'schuilhuis',5.2);
 lay('mtb-hut','pine-hollow-mtb',4220,4520,[17,21,26,34],4.3,'schuilhuis',5.9);
 lay('flanders-shed','tuesday-flanders-access',52,480,[25,29,39,46],6.3,'schuilstal',9.4);
 const alpine=samples.filter(p=>p.segmentId==='stelvio-ridge-continuation');
 const start=alpine[0]?.segmentProgressMeters||0;
 lay('alpine-hut','stelvio-ridge-continuation',start+125,start+325,[17,24,31,42],4.3,'schuilhuis',5.2);
 const coast=samples.filter(p=>p.segmentId==='coast-east'||p.segmentId==='coast-west');
 const bays=coast.filter((p,i)=>i%20===0&&p.segmentProgressMeters>35).map(p=>({p,waterZ:shore(p.x)+39}))
  .filter(q=>Number.isFinite(q.waterZ)&&q.waterZ>q.p.z+14&&q.waterZ-q.p.z<390)
  .sort((a,b)=>(a.waterZ-a.p.z)-(b.waterZ-b.p.z));
 for(const {p,waterZ} of bays){
  const q={x:p.x,z:waterZ};
  if([[-10,0],[0,0],[10,0],[0,6],[0,-5]].some(([x,z])=>!clear({x:q.x+x,z:q.z+z},18)||!isWater(q.x+x,q.z+z)))continue;
  all.push({...q,kind:'coast-ferry',id:p.segmentId,asset:'como.battello',target:15,y:0,yaw:1.55,station:p.segmentProgressMeters,span:11});
  break;
 }
 return all;
}
export function regionalModelScale(size,length,kind){
 const footprint=Math.max(size.x,size.z),h=size.y;
 if(!(footprint>0)||!(h>0)||!(length>0))return 0;
 const scale=length/footprint;
 return kind==='coast-ferry'?scale:Math.min(scale,(kind==='flanders-shed'?3.35:2.85)/h);
}
// A wind shelter should look like weathered outdoor timber, not fresh painted
// playground furniture. Clone only the mounted variant materials; retain GLB.
export function weatherWindShelterMaterials(T,model){
 const cache=new Map();
 const material=m=>{
  if(!m?.color)return m;if(cache.has(m))return cache.get(m);
  const n=m.clone(),name=m.name||'';
  if(/^Lariks/i.test(name)){const c=m.color,L=.26*c.r+.54*c.g+.20*c.b;n.color.lerp(new T.Color(L*.88,L*.76,L*.61),.65).multiplyScalar(.82);n.roughness=.96;}
  else if(/Grachtgroen/i.test(name)){n.color.setRGB(.055,.058,.050);n.roughness=.92;}
  else if(/Beslag/i.test(name)){n.color.setRGB(.045,.044,.039);n.roughness=.73;}
  cache.set(m,n);return n;
 };
 model.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(material):material(o.material);});
}
export function mountRouteSetPieces(T,scene,sites,report){
 const root=new T.Group();scene.add(root);root.name='Regional route landmarks';
 const visible=new Map(),progress=new Map(),problems=[];
 const stone=new T.MeshStandardMaterial({ color:0x69665d,roughness:.88 });
 const foot=new T.BoxGeometry();
 let loadHelper, detail=0, next=0;
 function audit(){report?.({planned:sites.map(({kind,station,x,y,z})=>({kind,station,x,y,z})),loaded:[...visible.keys()].map(x=>x.kind),problems});}
 function request(site){
  if(progress.has(site))return;
  loadHelper ||= import('three/addons/loaders/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader());
  const task=loadHelper.then(async loader=>{
   const g=new T.Group(),{scene:model}=await loader.loadAsync(new URL('./regional-streets/'+site.asset+'.glb',import.meta.url).href);
   model.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(model),sz=bounds.getSize(new T.Vector3()),c=bounds.getCenter(new T.Vector3());
   const scale=regionalModelScale(sz,site.target,site.kind);
   if(!Number.isFinite(scale)||scale<=0)throw new Error('Empty model');
   if(site.kind==='wind-shelter')weatherWindShelterMaterials(T,model);
   model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
   g.name=site.kind;g.add(model);
   if(site.kind==='coast-ferry'&&sz.x>sz.z)g.rotation.y=site.yaw-Math.PI/2;
   else g.rotation.y=site.yaw;
   model.scale.setScalar(scale);
   const water=site.kind==='coast-ferry';
   model.position.set(-c.x*scale,-bounds.min.y*scale-(water?.38:0),-c.z*scale);
   if(!water){
    const plinth=new T.Mesh(foot,stone);plinth.position.y=-.19;plinth.scale.set(Math.max(.75,sz.x*scale*.94),.40,Math.max(.75,sz.z*scale*.94));plinth.receiveShadow=true;g.add(plinth);
   }
   g.position.set(site.x,site.y,site.z);g.visible=false;root.add(g);visible.set(site,g);
  }).catch(reason=>problems.push(site.kind+': '+String(reason))).finally(audit);
  progress.set(site,task);
 }
 audit();
 return {setDetail(v){detail=v;root.visible=v>=20;next=0;},update(position,time){
  if(detail<20)return;
  if(time>next){
   next=time+.35;
   for(const s of sites){
    const d=Math.hypot(s.x-position.x,s.z-position.z);
    const max=s.kind==='coast-ferry'?640:260;
    if(d<max)request(s);
    const g=visible.get(s);if(g)g.visible=d<max;
   }
  }
  for(const [a,g] of visible)if(g.visible&&a.kind==='coast-ferry'){
   g.position.y=a.y+.10*Math.sin(time*.49);g.rotation.z=.017*Math.sin(time*.73);
  }
 }};
}
