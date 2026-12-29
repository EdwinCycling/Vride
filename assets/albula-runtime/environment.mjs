import {createWaterSurfaces} from '../landscape-objects/water-surfaces.mjs';
import {createBuildingFoundation} from '../landscape-objects/building-kit.mjs';
export {createWaterSurfaces as createAlbulaWater};

// Fit a rectangular regional house to an approximately rectangular footprint.
function houseFootprint(feature){
  if(feature.holes?.length||!['yes','house','residential','detached','semidetached_house'].includes(feature.tags?.building))
    return null;
  const ring=feature.ring.slice(0,-1);
  if(ring.length<3||ring.length>16)return null;
  let area=0,best=null;
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[xx,zz]=ring[(i+1)%ring.length];area+=x*zz-xx*z;
    const d=Math.hypot(xx-x,zz-z);if(d<.1)continue;
    const ux=(xx-x)/d,uz=(zz-z)/d,vx=-uz,vz=ux;
    const us=ring.map(p=>p[0]*ux+p[1]*uz),vs=ring.map(p=>p[0]*vx+p[1]*vz);
    const u0=Math.min(...us),u1=Math.max(...us),v0=Math.min(...vs),v1=Math.max(...vs);
    const a=u1-u0,b=v1-v0;
    if(!best||a*b<best.area){
      const u=(u0+u1)/2,v=(v0+v1)/2;
      best={area:a*b,center:[u*ux+v*vx,u*uz+v*vz],length:Math.max(a,b),width:Math.min(a,b),
        angle:Math.atan2(uz,ux)+(b>a?Math.PI/2:0)};
    }
  }
  area=Math.abs(area)/2;
  if(!best||area<48||area>260||area/best.area<.78||best.length/best.width>2.5)return null;
  return {...best,kind:'engadine-house'};
}

// Blender objects are instanced per terrain tile so nearby streets retain
// their window, shutter and roof detail without one draw call per component.
export function createAlbulaLandmarks(T,models){
  const foundation=createBuildingFoundation(T)();
  const parts=new Map(),groups=new WeakMap(),dummy=new T.Object3D(),matrix=new T.Matrix4(),color=new T.Color();
  for(const [kind,model] of Object.entries(models)){
    if(!['engadine-house','church'].includes(kind))continue;
    model.updateMatrixWorld(true);
    const pieces=[];
    model.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material))
      pieces.push({geometry:o.geometry,material:o.material,transform:o.matrixWorld.clone()});});
    parts.set(kind,pieces);
  }
  parts.set('foundation',[{geometry:foundation.geometry,material:foundation.material,transform:new T.Matrix4()}]);
  function instance(group,kind,transform,tint=1){
    if(!groups.has(group))groups.set(group,new Map());
    const batches=groups.get(group);
    for(const [i,piece] of parts.get(kind).entries()){
      const key=kind+':'+i;
      let chunks=batches.get(key);
      if(!chunks){chunks=[];batches.set(key,chunks);}
      let mesh=chunks.at(-1);
      if(!mesh||mesh.count>=256){
        mesh=new T.InstancedMesh(piece.geometry,piece.material,256);
        mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
        mesh.userData.sharedGeometry=true;mesh.userData.albulaSharedBatch=true;
        chunks.push(mesh);group.add(mesh);
      }
      const n=mesh.count++;
      matrix.multiplyMatrices(transform,piece.transform);mesh.setMatrixAt(n,matrix);
      color.setRGB(tint,tint,tint);mesh.setColorAt(n,color);
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
  }
  function add(feature,group,ground,distance=Infinity){
    const m=feature.model??(distance<65?houseFootprint(feature):null);
    if(!m||!parts.has(m.kind)||(distance>250&&m.kind!=='church'))return false;
    const [cx,cz]=m.center,h=ground(cx,cz);
    if(!Number.isFinite(h))return false;
    const church=m.kind==='church',length=church?15:12,width=church?8:9.1;
    let seed=0;for(const c of String(feature.osmId))seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
    const angle=m.angle,variation=(seed%101)/100;
    dummy.position.set(cx,h-.12,cz);dummy.rotation.set(0,-angle,0);
    dummy.scale.set(m.length/length,church?1:.91+variation*.18,m.width/width);
    dummy.updateMatrix();instance(group,m.kind,dummy.matrix,.93+variation*.12);
    const bottom=Math.min(h-1.5,...feature.ring.map(([x,z])=>ground(x,z)-.7));
    dummy.position.set(cx,(h+bottom)/2-.14,cz);dummy.rotation.set(0,-angle,0);
    dummy.scale.set(m.length*.94,h-bottom,m.width*.94);dummy.updateMatrix();
    instance(group,'foundation',dummy.matrix);
    return true;
  }
  function finish(group){
    for(const chunks of groups.get(group)?.values()??[])for(const mesh of chunks){
      mesh.computeBoundingSphere();mesh.frustumCulled=true;
    }
  }
  return {add,finish};
}
