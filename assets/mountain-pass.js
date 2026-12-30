import {loadSpectators,fansReady,makeSpectator} from './spectator-studio.mjs?v=2';
import {planPassFurniture,layoutFrame,standalonePassGraph,vergeClearance} from './mountain-pass-plan.js?v=2';
import {createPassWorkshop} from './mountain-pass-art.js?v=2';
import {humanLodPolicy,selectNearbyHumans} from './roadside-human-lod.mjs?v=3';
export function passDetail(n){
  const level=Math.min(100,Math.max(0,Number(n)||0));
  return {range:128+1.12*level,trim:level>=25,people:level>=62,peopleRange:53+.65*level};
}
// Retained Stelvio shoulders are real separate triangle meshes over the coarse base DEM.
// Test actual terrain triangles beneath the anchor, not an assumed height relative to the asphalt.
export function passGroundSampler(T,scene,base){
  const supports=scene.children.filter(m=>m.isMesh&&m.name.startsWith('Earth and stone road support · '));
  if(!supports.length)return base;
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3(),hits=[];
  const meshes=supports.map(mesh=>{if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();mesh.updateMatrixWorld(true);
    return {mesh,box:mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)};});
  return (x,z,roadY)=>{
    let y=base?.(x,z);const ceiling=roadY+.65;
    for(const {mesh,box} of meshes){if(x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z||box.min.y>ceiling||(Number.isFinite(y)&&box.max.y<y))continue;
      ray.set(origin.set(x,ceiling,z),down);hits.length=0;ray.intersectObject(mesh,false,hits);
      if(hits.length)y=Number.isFinite(y)?Math.max(y,hits[0].point.y):hits[0].point.y;
    }
    return y;
  };
}
export function createPassSeries(T,{scene,graph,frameAt,ground,clear,language,detail=65}){
  const plan=planPassFurniture(graph,frameAt,{ground:passGroundSampler(T,scene,ground),clear}),art=createPassWorkshop(T,language),made=new Map();
  let lod=passDetail(detail),level=detail,lastX=1e10,lastZ=1e10,dirty=true,t=0,atlas=null,material=null,atlasOK=false,humans=null,humanCount=0,lastMount=-Infinity;
  const geometryByVariant=new Map(),normal=new T.Vector3(),eye=new T.Vector3(),active=new Set();
  function ensurePeople(assembly){
    if(assembly.people || !assembly.fans.length)return;
    assembly.people=assembly.fans.map(spec=>{
      const pivot=new T.Group();pivot.position.set(...spec.position);pivot.name='Summit spectator anchor';spec.root.add(pivot);
      pivot.getWorldPosition(eye);
      return {pivot,spec,spot:{x:eye.x,z:eye.z},human:{key:spec.variant%2?'wave':'clap',enabled:false},model:null,rich:null,phase:spec.phase};
    });
  }
  function installAtlas(assembly){
    ensurePeople(assembly);if(!assembly.people?.length)return;
    if(!atlas){
      // Original photographed-style RGBA atlas only at visible summits/high detail.
      atlas=new T.TextureLoader().load(new URL('./mountain-pass-spectators.webp',import.meta.url).href,()=>{atlasOK=true;dirty=true;},undefined,()=>{atlasOK=false;});
      atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
      material=new T.MeshBasicMaterial({map:atlas,alphaTest:.60,side:T.DoubleSide,toneMapped:true,color:0xefefed});material.shadowSide=T.FrontSide;
    }
    for(const p of assembly.people){if(p.model)continue;const spec=p.spec;
      let geometry=geometryByVariant.get(spec.variant);
      const h=[1.80,1.93,1.84,1.88][spec.variant];
      if(!geometry){geometry=new T.PlaneGeometry(h*384/1024,h);
        geometry.translate(0,h*(.5-(1024-984)/1024),0);
        const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+spec.variant)/4);
        geometryByVariant.set(spec.variant,geometry);}
      const model=new T.Mesh(geometry,material);model.scale.x=spec.mirror?-1:1;model.receiveShadow=false;model.castShadow=true;p.pivot.add(model);p.model=model;
    }
  }
  function dropRich(p){if(!p.rich)return;p.pivot.remove(p.rich.body);p.rich.dispose?.();p.rich=null;p.human.enabled=false;}
  function setHumanModels(value){humans=value;dirty=true;}
  function setDetail(value){
    if((value>=85)!==(level>=85))for(const a of made.values())for(const p of a.people??[])dropRich(p);
    level=value;lod=passDetail(value);dirty=true;}
  function update(position,cam,time=0,pipeline='screen'){
    if(level>=85)loadSpectators();
    t=time;
    const policy=humanLodPolicy(level),dist=Math.hypot(position.x-lastX,position.z-lastZ);
    if(dirty||dist>2.8){
      lastX=position.x;lastZ=position.z;dirty=false;active.clear();
      for(const entry of plan){
        const d=Math.hypot(entry.f.x-position.x,entry.f.z-position.z);
        let a=made.get(entry);
        if(d>lod.range){if(a){a.group.visible=false;for(const p of a.people??[])dropRich(p);}continue;}
        if(!a){a=art.build(entry);scene.add(a.group);made.set(entry,a);}
        a.group.visible=true;a.trim.visible=lod.trim;
        if(a.fans.length&&((lod.people&&d<lod.peopleRange)||(policy.cap>0&&d<policy.release+20))){ensurePeople(a);active.add(a);if(d<lod.peopleRange)installAtlas(a);}
        for(const p of a.people??[]){if(!active.has(a)){dropRich(p);p.pivot.visible=false;}}
      }
    }
    humanCount=0;if(!cam||!active.size)return humanCount;
    const candidates=[...active].flatMap(a=>a.people??[]),want=new Set(selectNearbyHumans(candidates,position,level,key=>level>=85&&fansReady()||humans?.isHumanPrepared(key,pipeline)===true));
    for(const p of candidates)if(p.human.enabled&&!want.has(p)){p.human.enabled=false;if(p.rich)p.rich.body.visible=false;}
    let mountedNew=false;
    for(const p of want){
      if(level>=85&&fansReady()&&p.rich&&!p.rich.body.userData.spectator&&!mountedNew&&time-lastMount>=.12)dropRich(p);
      if(p.human.enabled)continue;if(!p.rich){if(mountedNew||time>=lastMount&&time-lastMount<.12)continue;const model=level>=85&&fansReady()?makeSpectator(T,[p.spot.x,p.spot.z,p.phase]):humans?.mountPreparedHuman(p.human.key,pipeline);if(!model)continue;p.rich=model;p.pivot.add(model.body);mountedNew=true;lastMount=time;}
      p.human.enabled=true;p.rich.body.visible=true;
    }
    for(const a of active)for(const p of a.people??[]){
      if(p.human.enabled){humanCount++;p.pivot.visible=true;if(p.model)p.model.visible=false;
        // Exact road-facing yaw on the existing guarded deck, never a camera-facing body.
        p.pivot.rotation.y=p.spec.position[0]>0?-Math.PI/2:Math.PI/2;p.rich.animate(t+p.phase,Math.max(0,1-Math.hypot(p.spot.x-position.x,p.spot.z-position.z)/23));continue;}
      if(p.rich&&Math.hypot(p.spot.x-position.x,p.spot.z-position.z)>policy.release+12)dropRich(p);
      // Leave the photographed crowd in place while the new shader pipeline prepares.
      const distance = Math.hypot(p.spot.x-position.x,p.spot.z-position.z);
      const showAtlas = atlasOK && p.model && distance < (lod.people ? lod.peopleRange + 12 : policy.radius);
      p.pivot.visible=!!showAtlas;if(!showAtlas)continue;p.model.visible=true;
      // Existing distant cylindrical billboard with exact rooted foot and original movement.
      p.pivot.getWorldPosition(eye);normal.set(cam.position.x-eye.x,0,cam.position.z-eye.z);
      p.pivot.rotation.y=Math.atan2(normal.x,normal.z)-a.group.rotation.y-p.pivot.parent.rotation.y;
      p.model.rotation.z=Math.sin(t*.92+p.phase)*.0085;
    }
    return humanCount;
  }
  return {plan,update,setDetail,setHumanModels,humanCount:()=>humanCount};
}
export function mountainWorldOptions(graph,layouts,roadIndex,ground){
  return {graph,ground,clear:(x,z,r)=>vergeClearance(roadIndex,x,z,r),frameAt:(id,s)=>layoutFrame(layouts.get(id),s)};
}
export function mountainTuesdayOptions(data,length,P,T,ground,index){
  const at=s=>{const f=Math.max(0,Math.min(P.length-1,s/length*P.length)),i=Math.min(P.length-1,Math.floor(f)),j=(i+1)%P.length,k=f-i;
    const a=P[i],b=P[j],u=T[i],v=T[j],tx=u.x+(v.x-u.x)*k,tz=u.z+(v.z-u.z)*k,n=Math.hypot(tx,tz)||1;
    return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k+.03,z:a.z+(b.z-a.z)*k,tx:tx/n,tz:tz/n,half:3.5};};
  const graph=standalonePassGraph(data,length,s=>at(s).y),end=data.climbs[0].summitMeters;
  return {graph,ground,clear:(x,z,r)=>vergeClearance(index,x,z,r),frameAt:(id,s)=>at(s+(id==='t-descent'?end:0))};
}
