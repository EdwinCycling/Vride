import {planPassFurniture,layoutFrame,standalonePassGraph,vergeClearance} from './mountain-pass-plan.js';
import {createPassWorkshop} from './mountain-pass-art.js';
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
  let lod=passDetail(detail),lastX=1e10,lastZ=1e10,dirty=true,t=0,atlas=null,material=null,atlasOK=false;
  const geometryByVariant=new Map(),normal=new T.Vector3(),eye=new T.Vector3();
  function installPeople(assembly){
    if(assembly.people || !assembly.fans.length)return;
    if(!atlas){
      // Original photographed-style RGBA atlas, requested only at a visible summit on higher detail tiers.
      atlas=new T.TextureLoader().load(new URL('./mountain-pass-spectators.webp',import.meta.url).href,()=>{atlasOK=true;dirty=true;},undefined,()=>{atlasOK=false;});
      atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
      material=new T.MeshBasicMaterial({map:atlas,alphaTest:.60,side:T.DoubleSide,toneMapped:true,color:0xefefed});material.shadowSide=T.FrontSide;
    }
    assembly.people=assembly.fans.map(spec=>{
      let geometry=geometryByVariant.get(spec.variant);
      const h=[1.80,1.93,1.84,1.88][spec.variant];
      if(!geometry){geometry=new T.PlaneGeometry(h*384/1024,h);
        geometry.translate(0,h*(.5-(1024-984)/1024),0);
        const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+spec.variant)/4);
        geometryByVariant.set(spec.variant,geometry);}
      const pivot=new T.Group();pivot.position.set(...spec.position);spec.root.add(pivot);
      const model=new T.Mesh(geometry,material);model.scale.x=spec.mirror?-1:1;model.receiveShadow=false;model.castShadow=true;pivot.add(model);
      return {pivot,model,phase:spec.phase};
    });
  }
  const active=new Set();
  function setDetail(value){lod=passDetail(value);dirty=true;}
  function update(position,cam,time=0){
    t=time;
    const dist=Math.hypot(position.x-lastX,position.z-lastZ);
    if(dirty||dist>2.8){
      lastX=position.x;lastZ=position.z;dirty=false;active.clear();
      for(const entry of plan){
        const d=Math.hypot(entry.f.x-position.x,entry.f.z-position.z);
        let a=made.get(entry);
        if(d>lod.range){if(a)a.group.visible=false;continue;}
        if(!a){a=art.build(entry);scene.add(a.group);made.set(entry,a);}
        a.group.visible=true;a.trim.visible=lod.trim;
        if(lod.people&&d<lod.peopleRange&&a.fans.length){installPeople(a);if(atlasOK)active.add(a);}
        for(const p of a.people??[])p.pivot.visible=active.has(a);
      }
    }
    if(!cam||!active.size)return;
    for(const a of active)for(const p of a.people){
      // Cylindrical billboards keep their feet planted and face the moving viewer, not a tilted view-plane;
      // a very slight shift of the shoulders reads as a living crowd rather than synchronized flapping cards.
      p.pivot.getWorldPosition(eye);normal.set(cam.position.x-eye.x,0,cam.position.z-eye.z);
      p.pivot.rotation.y=Math.atan2(normal.x,normal.z)-a.group.rotation.y-p.pivot.parent.rotation.y;
      p.model.rotation.z=Math.sin(t*.92+p.phase)*.0085;
    }
  }
  return {plan,update,setDetail};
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
