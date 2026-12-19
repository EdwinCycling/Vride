// First Leuven streetscape. The trainer route is read-only: side lanes are visual.
export function planLeuvenNeighborhood({samples,nearest,ground}) {
 const road=samples.filter(p=>p.segmentId==='leuven-city-route');
 const buildings=[],strips=[],signs=[],branches=[],animals=[];
 const clear=(x,z,gap=5)=>((nearest(x,z,24)?.d)??24)>=gap;
 if(road.length<60)return {buildings,strips,signs,branches,animals};
 const normal=(p,side)=>({x:-p.tz*side,z:p.tx*side});
 const offset=(p,n,d)=>({x:p.x+n.x*d,z:p.z+n.z*d});
 const closest=d=>road.reduce((best,p)=>Math.abs(p.segmentProgressMeters-d)<Math.abs(best.segmentProgressMeters-d)?p:best,road[0]);
 const spans=[[70,240],[465,650],[980,1190]];
 for(let k=0;k<spans.length;k++){
  const [a,b]=spans[k],side=k%2?-1:1;
  let branchStation=null;
  for(let d=(a+b)/2-18;d<=(a+b)/2+18;d+=8){
   const p=closest(d), n=normal(p,side);
   if(branches.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<32)) continue;
   const slices=[];
   for(let j=0;j<=12;j++){
    const dist=3.56+j*2.7;
    const edge=(sideSign)=>{const s=offset(p,n,dist);const w=Math.min(2.35,1.3+j*.34);s.x+=p.tx*w*sideSign;s.z+=p.tz*w*sideSign;
      s.y=j===0?p.y+.03:ground(s.x,s.z)+.065;
      return s;};
    slices.push([edge(-1),edge(1)]);
   }
   if(slices.some((slice,j)=>slice.some(v=>!clear(v.x,v.z,j===0?3.43:Math.min(5.3,3.8+j*.8))||!Number.isFinite(v.y))))continue;
   if(slices.some((s,j)=>j>0&&Math.abs((s[0].y+s[1].y-slices[j-1][0].y-slices[j-1][1].y)/2)>1.8))continue;
   strips.push({kind:'branch',slices});branches.push({station:p.segmentProgressMeters,x:p.x,z:p.z});
   const s=offset(p,n,7);signs.push({...s,y:ground(s.x,s.z),yaw:Math.atan2(-n.x,-n.z)});
   branchStation=p.segmentProgressMeters;break;
  }
  for(const verge of [side,-side]){
   // Walkway stays outside the playable edge and breaks at the side-street mouth.
   let walkway=[];
   const flush=()=>{if(walkway.length>=3)strips.push({kind:'walk',slices:walkway});walkway=[];};
   for(const p of road.filter(p=>p.segmentProgressMeters>=a&&p.segmentProgressMeters<=b)){
    if(verge===side && branchStation!==null && Math.abs(p.segmentProgressMeters-branchStation)<5.5){flush();continue;}
    const n=normal(p,verge), slice=[4.12,5.75].map(m=>{const s=offset(p,n,m);return {...s,y:Math.max(p.y-.05,ground(s.x,s.z))+.1};});
    if(slice.some(v=>!clear(v.x,v.z,3.95))||walkway.length&&Math.abs(slice[0].y-walkway.at(-1)[0].y)>1.3){flush();continue;}
    walkway.push(slice);
   }
   flush();
   for(let d=a+10;d<b-6;d+=k===2?14:10){
    const p=closest(d),n=normal(p,verge),width=k===2?5.8+(d%3)*.4:5.7+(d%4)*.35,depth=7.1+(d%3)*.4;
    if(verge===side&&branchStation!==null&&Math.abs(p.segmentProgressMeters-branchStation)<8)continue;
    const center=offset(p,n,11.3+(d%3)*.45),height=4.4+(d%4)*.46, corners=[];
    for(const f of [-1,1])for(const v of [-1,1])corners.push({x:center.x+f*p.tx*(width/2+.5)+v*n.x*(depth/2+.5),z:center.z+f*p.tz*(width/2+.5)+v*n.z*(depth/2+.5)});
    if(corners.some(c=>!clear(c.x,c.z,6.65)))continue;
    const ys=corners.map(v=>ground(v.x,v.z)),y=Math.min(...ys);
    if(!Number.isFinite(y)||Math.max(...ys)-y>2.25)continue;
    if(buildings.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<(q.width+width)/2+1.55))continue;
    buildings.push({...center,y,width,depth,height,yaw:Math.atan2(-n.x,-n.z),station:p.segmentProgressMeters,palette:buildings.length%6,featured:buildings.length%9===3});
   }
  }
 }
 // Small herds stay in open verge patches, not the dwellings or side-street mouths.
 for(const site of [{a:260,b:418,side:1,kind:'dwerggeit',size:.78},{a:705,b:900,side:-1,kind:'konijn-wildkleur',size:.33}]){
  for(let d=site.a+16;d<site.b && !animals.some(a=>a.kind===site.kind);d+=14){
   const p=closest(d),n=normal(p,site.side);
   for(const side of [site.side,-site.side]){
    const v=side===site.side?n:normal(p,side);
    const positions=(site.kind==='dwerggeit'?[-3,0,3]:[-1.2,1.3]).map((a,i)=>{
      const x=p.x+v.x*(8.2+i*.55)+a*p.tx,z=p.z+v.z*(8.2+i*.55)+a*p.tz;
      return {x,z,y:ground(x,z),yaw:Math.atan2(-v.x,-v.z)+.68*i,station:p.segmentProgressMeters,kind:site.kind,size:site.size};
    });
    if(positions.some(a=>!Number.isFinite(a.y)||Math.abs(a.y-p.y)>2.25||
       !clear(a.x,a.z,7)||buildings.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<9)||
       branches.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<16)))continue;
    animals.push(...positions);break;
   }
  }
 }
 return {buildings,strips,signs,branches,animals};
}
export function mountLeuvenNeighborhood(T,scene,plan,ground) {
 const base=new T.Group();base.name='Leuven — rijhuizen, voetpaden en zijstraten';scene.add(base);
 const facade=new T.Group(),details=new T.Group();base.add(facade,details);
 const material=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
 const brickMap=()=>{
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=320;
  const c=canvas.getContext('2d'); if(!c)return null;
  c.fillStyle='#a9a49a';c.fillRect(0,0,384,320);
  for(let row=0;row<32;row++)for(let col=-1;col<20;col++){
   const x=col*20+(row%2)*10,y=row*10;
   const shade=178+((row*43+col*61)%53+53)%53;
   c.fillStyle='rgb('+shade+','+(shade-6)+','+(shade-11)+')';c.fillRect(x+1.15,y+1.05,18.3,8.35);
   c.fillStyle='rgba(255,255,255,.13)';c.fillRect(x+1.3,y+1.2,17.4,.75);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
 };
 const bricks=brickMap();
 const walls=['#c98e74','#b4806f','#ddbf9e','#bc674c','#cd9b7e','#edddbc'].map(x=>{const m=material(x);m.map=bricks;return m;});
 const roof=[material('#624444'),material('#57484a'),material('#7c4c42')], glass=material('#333f43',.34), stone=material('#afa59c'), door=material('#55473d'), metal=material('#e2d0b8');
 const geo=new T.BoxGeometry(1,1,1);
 function box(group,mat,x,y,z,w,h,d){
  const q=new T.Mesh(geo,mat);q.position.set(x,y,z);q.scale.set(w,h,d);q.receiveShadow=true;group.add(q);return q;
 }
 const poles=[],nearBuildings=[];
 for(const a of plan.buildings){
  const g=new T.Group(), fine=new T.Group();g.position.set(a.x,a.y-.12,a.z);g.rotation.y=a.yaw;base.add(g);g.add(fine);poles.push(fine);nearBuildings.push(g);
  const {width:w,depth:d,height:h,palette:i}=a,front=d/2;
  box(g,walls[i],0,h/2,.01,w,h,d);
  box(g,stone,0,.24,.02,w+.15,.48,d+.13);
  const slope=.48,span=d/2+.21, rise=Math.tan(slope)*span/2;
  for(const s of [-1,1]){
   const q=box(g,roof[i%3],0,h+rise,s*span/2,w+.42,.16,span/Math.cos(slope));q.rotation.x=s*slope;
  }
  const ridge=h+2*rise;
  const shape=new T.Shape();shape.moveTo(-d/2,h);shape.lineTo(0,ridge);shape.lineTo(d/2,h);shape.lineTo(-d/2,h);
  for(const s of [-1,1]){const m=new T.Mesh(new T.ShapeGeometry(shape),walls[i]);m.position.x=s*w/2;m.rotation.y=s*Math.PI/2;g.add(m);}
  box(g,roof[i%3],w*.26,ridge+.08,-.3,.57,.97,.59);
  box(g,door,w*.24,1.13,front+.027,.83,2.1,.07);
  for(let floor=0;floor<2;floor++)for(const u of floor?[-.29,0,.29]:[-.29,-.04]){
   const y=floor?h*.77:1.55,x=w*u;
   box(g,stone,x,y,front+.015,.93,1.22,.08);box(g,glass,x,y,front+.061,.79,1.06,.035);
   box(fine,metal,x,y,front+.088,.04,1.06,.015);box(fine,metal,x,y+.09,front+.09,.79,.036,.015);
   box(fine,stone,x,y-.58,front+.09,1,.13,.21);
  }
  box(fine,stone,0,h*.54,front+.025,w+.06,.115,.14);
  box(fine,stone,0,h-.06,front+.045,w+.13,.14,.22);
  if(a.featured)facade.userData[a.station+':'+a.yaw]={g,a};
 }
 for(const s of plan.strips){
  const positions=[],indices=[];
  for(const row of s.slices)for(const p of row)positions.push(p.x,p.y,p.z);
  for(let i=0;i<s.slices.length-1;i++){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  // Both verge strips wind opposite ways on the two sides. Normalize normals upwards.
  const norm=geometry.getAttribute('normal');if(norm.getY(0)<0){for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];geometry.setIndex(indices);geometry.computeVertexNormals();}
  const m=new T.Mesh(geometry,s.kind==='branch'?material('#62636a'):material('#aea69a'));m.receiveShadow=true;base.add(m);
 }
 let added=false,wanted=0;
 const importModels=async()=>{
  if(added)return;added=true;
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  for(const [name,places] of [['klokgevel',Object.values(facade.userData)],['wegwijzer',plan.signs]]){
   try {
    if(!places.length)continue;
    const {scene:model}=await loader.loadAsync(new URL('./leuven-streets/'+name+'-Lite.glb',import.meta.url).href);
    if(name==='klokgevel'){
     const templates=[];
     for(const {g,a} of places){
      const clone=model.clone(true);clone.scale.set(a.width/7.2,1.07,0.82);clone.position.set(0,a.height-1.25,a.depth/2+.11);g.add(clone);templates.push(clone);
     }
     details.userData.facades=templates;for(const m of templates)m.visible=wanted>=65;
    }else for(const a of places){const q=model.clone(true);q.position.set(a.x,a.y,a.z);q.rotation.y=a.yaw;details.add(q);}
   }catch{/* The local scene keeps its procedural façades and sidewalks. */}
  }
 };
 const fauna=new T.Group();fauna.name='Leuven — originele SleutelStad-dieren';base.add(fauna);
 const animals=[];let requestedAnimals=false;
 async function importAnimals(){
  if(requestedAnimals||!plan.animals.length)return;requestedAnimals=true;
  const [{GLTFLoader},{clone}]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/utils/SkeletonUtils.js')]);
  const loader=new GLTFLoader();
  for(const kind of new Set(plan.animals.map(a=>a.kind))){
   try{
    const glb=await loader.loadAsync(new URL('./leuven-streets/'+kind+'.glb',import.meta.url).href);
    glb.scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(glb.scene),h=bounds.max.y-bounds.min.y;
    if(!Number.isFinite(h)||h<=0)continue;
    for(const a of plan.animals.filter(a=>a.kind===kind)){
     const actor=new T.Group(),model=clone(glb.scene),scale=a.size/h;
     actor.name=kind;actor.position.set(a.x,a.y,a.z);actor.rotation.y=a.yaw;actor.scale.setScalar(scale);model.position.y-=bounds.min.y;actor.add(model);fauna.add(actor);actor.visible=false;
     const clip=glb.animations.find(c=>kind==='dwerggeit'?/Stap$/.test(c.name):/Rust$/.test(c.name));
     const mixer=clip?new T.AnimationMixer(model):null;if(mixer)mixer.clipAction(clip).play();
     animals.push({...a,actor,mixer,index:animals.length});
    }
   }catch{/* Wildlife is additive; failed models never block opening a ride. */}
  }
 }
 return {update(x,z){
  const r=wanted>=65?200:135;
  for(const m of nearBuildings)m.visible=(m.position.x-x)**2+(m.position.z-z)**2<r*r;
  const t=performance.now()/1000;
  for(const a of animals){
   const d=(a.x-x)**2+(a.z-z)**2;
   a.actor.visible=wanted>=48&&d<105**2;
   if(a.actor.visible&&d<76**2){
    if(a.kind==='dwerggeit'){
     const angle=t*.6+a.index*2.08;
     const x=a.x+Math.cos(angle)*.64,z=a.z+Math.sin(angle)*.64;
     a.actor.position.set(x,ground?.(x,z)??a.y,z);a.actor.rotation.y=Math.atan2(-Math.sin(angle),Math.cos(angle));
    }
    a.mixer?.setTime(t*.65+a.index*.19);
   }
  }
 },setDetail(detail){
  wanted=detail;base.visible=detail>=19;details.visible=detail>=65;for(const p of poles)p.visible=detail>=48;
  for(const m of details.userData.facades||[])m.visible=detail>=65;
  if(detail>=65)importModels().catch(()=>{});
  fauna.visible=detail>=48;if(detail>=48)importAnimals().catch(()=>{});
 }};
}

