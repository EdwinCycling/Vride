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
 const bank=new T.MeshStandardMaterial({color:0x65543a,roughness:.98,side:T.DoubleSide});
 const water=new T.MeshStandardMaterial({color:0x3d5d52,roughness:.29,metalness:.08,side:T.DoubleSide,vertexColors:true});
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
     // Narrow brook with soft, irregular ends; no flat raised garden platform.
     const rows=[[-8.9,-1.7,.03],[-7.8,-1.32,.42],[-6.3,-1.14,1.05],[-4.8,-.81,1.36],[-3.4,-.49,1.57],[-2.2,-.12,1.94],[-1.20,.04,2.13],[0,0,2.08],[1.3,-.08,1.99],[2.5,-.05,1.77],[4,.20,1.58],[5.3,.46,1.32],[6.8,.89,.93],[8.2,1.51,.45],[9.2,1.88,.03]];
     const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
     const cross=([z,cx,w],side)=>cx+side*w;
     const h=(x,z)=>{const v=ground?.(a.x+x*c+z*s,a.z-x*s+z*c);return Number.isFinite(v)?v-a.y:0;};
     function ribbon(rowPoints,mat,color){
      const ps=[],is=[],cs=[];
      for(let i=0;i<rows.length;i++)for(let j=0;j<rowPoints(i).length;j++){
       const q=rowPoints(i)[j];ps.push(...q);
       if(color)cs.push(...color(i,j));
      }
      const n=rowPoints(0).length;
      for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){
       const p=i*n+j;is.push(p,p+n,p+1,p+1,p+n,p+n+1);
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(ps,3));geo.setIndex(is);
      if(color)geo.setAttribute('color',new T.Float32BufferAttribute(cs,3));
      geo.computeVertexNormals();const obj=new T.Mesh(geo,mat);obj.receiveShadow=true;g.add(obj);
     }
     ribbon(i=>{const [z,cx,w]=rows[i];return [[cx-w,.052,z],[cx,.053,z],[cx+w,.052,z]];},water,(i,j)=>{
      const f=(j===1?.86:.68)+.085*Math.sin(1.47*i+j*4);return [f*.83,f,f*.90];
     });
     for(const side of [-1,1]){
      ribbon(i=>{
       const [z,,w]=rows[i], inner=cross(rows[i],side), crest=inner+side*Math.min(.47,.11+w*.24), edge=inner+side*Math.min(1.32,.18+w*.47);
       return [[inner,.047,z],[crest,Math.max(h(crest,z)+.06,.08+w*.055),z],[edge,h(edge,z)-.06,z]];
      },bank);
      for(let i=1;i<rows.length-1;i++){
       const [z,,w]=rows[i], x=cross(rows[i],side)+side*(.08+.2*Math.abs(Math.sin(i*3.1+side)));
       const height=.15+.17*Math.abs(Math.cos(i*1.7+side));
       if(i%3!==0||Math.abs(z)<2){
        const q=box(g,stone,x,Math.max(h(x,z),.07)+height*.42,z,.42+w*.095,height,.59+.26*Math.sin(i*2.7));
        q.rotation.y=Math.sin(i*1.6+side)*.49;
       }
      }
      for(let i=0;i<6;i++){
       const x=side*(4.33+i*.46), height=1.98-i*.286, floor=h(x,0)-.07;
       if(height<=floor)continue;
       box(g,i%2?stone:bank,x,(height+floor)/2,0,.49,height-floor,2.48-i*.06);
      }
     }
    }
    root.add(g);mounted.set(a,g);refresh();
   }catch(error){failures.push({kind:a.kind,message:String(error)});}
   finally{updateAudit();}
  }));
 }
 updateAudit();
 return {update(x,z){observer=[x,z];refresh();}, setDetail(value){detail=value;if(value>=20)start().catch(e=>{failures.push({message:String(e)});updateAudit();});refresh();}};
}
