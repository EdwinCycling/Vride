import {projectSiena} from './strade-bianche-2021.mjs';
import {stableHash} from './landscape-objects/placement-engine.mjs';

export function readStradePlantParcels(data){
  if(!Array.isArray(data)||data.length>5000)throw Error('Ongeldige perceellijst');
  const ids=new Set();
  return data.map(p=>{
    if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.landId!=='string'||!p.landId||
      p.reviewed!==true||!['olive','vine'].includes(p.kind)||!['dormant','summer','autumn'].includes(p.season)||
      ![p.center?.lat,p.center?.lon,p.yaw,p.spacing].every(Number.isFinite)||
      p.center.lat<35||p.center.lat>48||p.center.lon<6||p.center.lon>18||
      ![p.rows,p.bays].every(n=>Number.isInteger(n)&&n>0)||p.rows*p.bays>1000||
      p.spacing<(p.kind==='olive'?5:1.6)||
      !['url','license','attribution'].every(k=>typeof p.source?.[k]==='string'&&p.source[k].trim()))
      throw Error('Onvolledige perceelmeting');
    const across=(p.bays-1)*(p.kind==='olive'?5.1:4.5)/2+2.3,along=(p.rows-1)*p.spacing/2+2.3;
    if(Math.hypot(across,along)>100)throw Error('Splits het perceel in gemeten vakken van maximaal 100 m straal');
    const [x,,z]=projectSiena(p.center);ids.add(p.id);return {...p,center:{x,z}};
  });
}

// Batch the shared kit's near/far prototypes. The position and seed stay fixed
// while the instance changes detail. Materials and geometry belong to the kit.
export function createStradePlantStream(T,scene,loadKit){
  let kit=null,prototypes=new Map(),batches=new Map(),lastX=Infinity,lastZ=Infinity,lastKey='',disposed=false;
  function clear(){for(const list of batches.values())for(const mesh of list){mesh.removeFromParent();mesh.dispose();}batches.clear();}
  function prototype(p,lod){
    const variant=stableHash(p.id)%4,key=[p.kind,p.season,lod,variant].join(':');
    if(!prototypes.has(key)){
      const olive=p.kind==='olive',group=kit.make({id:'strade-plant:'+key,kind:p.kind,season:p.season,
        width:olive?4.6:4,depth:olive?4.6:.8,height:olive?4:1.9},lod);
      group.updateMatrixWorld(true);const parts=[];
      group.traverse(o=>{if(o.isMesh)parts.push({geometry:o.geometry,material:o.material,matrix:o.matrixWorld.clone()});});
      prototypes.set(key,parts);
    }
    return [key,prototypes.get(key)];
  }
  function update(items,position){
    if(disposed||!kit||!position||Math.hypot(position.x-lastX,position.z-lastZ)<4)return;
    lastX=position.x;lastZ=position.z;
    const groups=new Map();
    for(const p of items){
      const d=Math.hypot(p.x-position.x,p.z-position.z);if(d>300)continue;
      const lod=d<55?'near':'far',[proto,parts]=prototype(p,lod);
      const key=proto+':'+Math.floor(p.x/50)+':'+Math.floor(p.z/50);
      if(!groups.has(key))groups.set(key,{parts,items:[]});groups.get(key).items.push(p);
    }
    const signature=[...groups].map(([key,g])=>key+'='+g.items.map(p=>p.id).join(',')).join('|');
    if(signature===lastKey)return;lastKey=signature;clear();
    const m=new T.Matrix4(),rotation=new T.Quaternion(),axis=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1);
    for(const [key,g] of groups){
      const meshes=[];
      for(const part of g.parts){
        const mesh=new T.InstancedMesh(part.geometry,part.material,g.items.length);
        for(let i=0;i<g.items.length;i++){
          const p=g.items[i];rotation.setFromAxisAngle(axis,p.yaw);
          m.compose(new T.Vector3(p.x,p.y,p.z),rotation,one).multiply(part.matrix);mesh.setMatrixAt(i,m);
        }
        mesh.name='Strade planten '+key;mesh.receiveShadow=true;mesh.computeBoundingSphere();scene.add(mesh);meshes.push(mesh);
      }
      batches.set(key,meshes);
    }
  }
  let promise=null,error=null;
  function prepare(){
    if(!promise)promise=(async()=>{
      if(!loadKit)throw Error('Gedeelde Strade-bibliotheek ontbreekt');
      const mod=await loadKit();if(disposed)return false;
      kit=mod.createStradeKit();return true;
    })().catch(e=>{error=e.message;return false;});
    return promise;
  }
  return {prepare,update,invalidate(){lastX=Infinity;lastZ=Infinity;},stats:()=>({batches:batches.size,error}),dispose(){
    disposed=true;clear();kit?.dispose();prototypes.clear();
  }};
}
