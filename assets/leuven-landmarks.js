// Original Leuven-inspired landmarks, off the playable road.
export function planLeuvenLandmarks(samples,near,ground,plan){
 const road=samples.filter(p=>p.segmentId==='leuven-city-route'), out=[];
 if(!road.length)return out;
 const lots=[...plan.buildings,...plan.secondary,...plan.villageNodes.filter(p=>p.kind!=='plaza')];
 const closest=d=>road.reduce((best,p)=>Math.abs(p.segmentProgressMeters-d)<Math.abs(best.segmentProgressMeters-d)?p:best,road[0]);
 function reserve(kind,start,end,offsets,w,d,scale,options={}){
  for(let m=start;m<=end;m+=12){
   const p=closest(m);
   for(const a of offsets){
    const x=p.x-p.tz*a,z=p.z+p.tx*a;
    const yaw=Math.atan2(p.tx,p.tz); // local z follows road; rotate church to show west front on approach
    const points=[[-1,-1],[-1,1],[1,-1],[1,1],[0,0],[0,-1],[0,1],[-1,0],[1,0]].map(([u,v])=>({x:x+u*w/2*cos(yaw)+v*d/2*sin(yaw),z:z-u*w/2*sin(yaw)+v*d/2*cos(yaw)}));
    if(points.some(q=>!((near(q.x,q.z,26)?.d??26)>8)))continue;
    const radius=Math.hypot(w/2,d/2), dist=q=>Math.hypot(q.x-x,q.z-z);
    if(lots.some(q=>dist(q)<radius+Math.hypot(q.width/2,q.depth/2)+1.4)||
      plan.animals.some(q=>dist(q)<radius+4)||plan.branches.some(q=>dist(q)<radius+12)||
      out.some(q=>dist(q)<radius+q.radius+3))continue;
    const ys=points.map(q=>ground(q.x,q.z)), lo=Math.min(...ys),hi=Math.max(...ys);
    if(!Number.isFinite(hi)||hi-lo>(options.maxRise??1.6)||Math.abs(hi-p.y)>5)continue;
    out.push({kind,x,y:options.canal?hi+.12:hi+.02,z,low:lo,yaw,scale,w,d,radius,station:p.segmentProgressMeters});return;
   }
  }
 }
 const cos=Math.cos,sin=Math.sin;
 reserve('kerk',610,970,[-29,29,-35,35],13.5,23,.64);
 const plaza=plan.villageNodes.find(q=>q.kind==='plaza');
 if(plaza){
  const px=plaza.x-2.65*cos(plaza.yaw)-.9*sin(plaza.yaw),pz=plaza.z+2.65*sin(plaza.yaw)-.9*cos(plaza.yaw);
  const y=ground(px,pz);
  if(Number.isFinite(y)&&(near(px,pz,26)?.d??26)>8)
   out.push({kind:'linde',x:px,y:y+.13,z:pz,low:y,yaw:.34,scale:.78,radius:4,station:plaza.station});
 }
 if(!out.some(o=>o.kind==='linde'))reserve('linde',465,785,[12,-12,16,-16,21,-21],7,7,.80);
 reserve('brug',790,970,[17,-17,22,-22],15,18,.84,{canal:true,maxRise:1.55});
 return out;
}
export function mountLeuvenLandmarks(T,scene,sites,ground,onStatus){
 const root=new T.Group();root.name='Leuven – vaste herkenningspunten';scene.add(root);
 const mounted=new Map();
 const stone=new T.MeshStandardMaterial({color:0x9e8a6c,roughness:.89});
 const bank=new T.MeshStandardMaterial({color:0x5d6333,roughness:.96});
 const water=new T.MeshStandardMaterial({color:0x36554d,roughness:.27,metalness:.08});
 const geo=new T.BoxGeometry();
 function box(g,m,x,y,z,w,h,d){
  const q=new T.Mesh(geo,m);q.position.set(x,y,z);q.scale.set(w,h,d);q.receiveShadow=true;g.add(q);return q;
 }
 let detail=0, started=false, observer=null;
 const failures=[];
 function refresh(){
  for(const [a,g] of mounted){
   const d=observer?Math.hypot(a.x-observer[0],a.z-observer[1]):Infinity;
   g.visible=detail>=20&&d<({kerk:440,brug:182,linde:220}[a.kind]);
   const shadow=detail>=65&&d<110;if(g.userData.landmarkShadow!==shadow){g.userData.landmarkShadow=shadow;g.children[0]?.traverse(o=>{if(o.isMesh)o.castShadow=shadow;});}
  }
 }
 function updateAudit(){
  onStatus?.({planned:sites.map(({kind,station,x,y,z})=>({kind,station,x,y,z})),loaded:[...mounted.keys()].map(x=>x.kind),failures});
 }
 async function start(){
  if(started||!sites.length)return;started=true;
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  await Promise.all(sites.map(async a=>{
   try{
    const {scene:model}=await loader.loadAsync(new URL('./leuven-streets/leuven-'+a.kind+'.glb',import.meta.url).href);
    const g=new T.Group();g.position.set(a.x,a.y,a.z);g.rotation.y=a.yaw;g.visible=false;
    model.scale.setScalar(a.scale);
    model.traverse(o=>{if(!o.isMesh)return;o.receiveShadow=true;if(a.kind==='linde')o.material.side=T.DoubleSide;});
    g.add(model);
    if(a.kind==='kerk'){
     const dy=Math.max(.24,a.y-a.low+.21);
     box(g,stone,0,-dy/2+.033,-.36,12.76,dy,22.64);
    }
    if(a.kind==='brug'){
     // Channel sits below the bridge deck, with grass banks and stone abutments.
     // It is scenery on a side lot, never the main road or its physics.
     const bottom=-(a.y-a.low)-.25;
     box(g,water,0,.065,0,4.46,.06,14.4);
     for(const side of [-1,1]){
      const top=.54,h=top-bottom;
      box(g,stone,side*2.35,bottom+h/2,0,.30,h,14.7);
      box(g,bank,side*4.74,bottom+h/2,0,4.55,h,14.7);
      for(let i=0;i<5;i++){
       const f=i/5, hh=1.86-f*1.29;
       box(g,stone,side*(4.33+i*.49),(.55+hh)/2,0,.49,hh-.55,2.52);
      }
     }
     for(const side of [-1,1])box(g,stone,0,.38,side*7.24,4.55,.65,.34);
    }
    root.add(g);mounted.set(a,g);refresh();
   }catch(error){failures.push({kind:a.kind,message:String(error)});}
   finally{updateAudit();}
  }));
 }
 updateAudit();
 return {update(x,z){observer=[x,z];refresh();}, setDetail(value){detail=value;if(value>=20)start().catch(e=>{failures.push({message:String(e)});updateAudit();});refresh();}};
}
