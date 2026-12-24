import {batchRigidBirdMeshes} from './ride-bird-batching.js';

const assets={
  feed:{file:'bidonaanreiker',assetVersion:6,dimension:'y',size:1.75,rot:0,animated:'feed'},
  spectator:{file:'toeschouwer',dimension:'y',size:1.72,rot:0,animated:'cheer'},
  clap:{file:'rocketbox-klapper',dimension:'y',size:1.69,rot:0,animated:'crowd'},
  wave:{file:'rocketbox-zwaaier',dimension:'y',size:1.79,rot:0,animated:'crowd'},
  hare:{file:'haas',dimension:'z',size:.59,rot:0},
  buzzard:{file:'buizerd',dimension:'x',size:1.23,rot:0,air:true},
  kestrel:{file:'torenvalk',dimension:'x',size:.73,rot:0,air:true}
};
export const roadsideHighDetailKinds=Object.freeze(Object.keys(assets));
export function createDetailedRoadsideModels(T,loaded){
  const templates=new Map(),requested=new Set(),downloads=new Map();
  let loaders;
  function request(key){
    const spec=assets[key]; if(!spec||requested.has(key))return;
    requested.add(key);
    loaders ||= Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/utils/SkeletonUtils.js')])
      .then(([{GLTFLoader},{clone}])=>({loader:new GLTFLoader(),clone}));
    loaders.then(async({loader,clone})=>{
      if(!downloads.has(spec.file))downloads.set(spec.file,loader.loadAsync(new URL('./roadside-models/'+spec.file+'.glb?v='+(spec.assetVersion||2),import.meta.url).href));
      const glb=await downloads.get(spec.file);
      if(spec.air&&['buzzard','kestrel'].includes(key)){const {mergeGeometries}=await import('three/addons/utils/BufferGeometryUtils.js');glb.scene.userData.rideBirdBatchAudit=batchRigidBirdMeshes(T,glb.scene,glb.animations,mergeGeometries);}
      const shell=new T.Group(); shell.rotation.y=spec.rot; shell.add(glb.scene);shell.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(shell), size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3());
      if(!Number.isFinite(size[spec.dimension])||size[spec.dimension]<=0)return;
      glb.scene.removeFromParent();
      templates.set(key,{spec,glb,clone,scale:spec.size/size[spec.dimension],center,bottom:box.min.y});
      loaded();
    }).catch(()=>{}); // Existing graphical fallback still works without the pack.
  }
  function mount(key){
    const e=templates.get(key);
    if(!e){request(key);return null;}
    const {spec,glb,clone,scale,center,bottom}=e, body=new T.Group(), position=new T.Group(), orient=new T.Group(), model=clone(glb.scene);
    if(spec.animated==='cheer')model.traverse(object=>{if(/^Bottle (body|lid)/i.test(object.name))object.visible=false;});
    orient.rotation.y=spec.rot; orient.add(model);
    position.add(orient); position.position.set(-center.x,spec.air?-center.y:-bottom,-center.z);body.add(position);body.scale.setScalar(scale);
    body.name='vRide roadside '+key;
    const clips=glb.animations.filter(clip=>clip.duration>0&&(spec.animated!=='crowd'||/^(Clap|Wave|Crowd face)$/.test(clip.name))), mixer=clips.length ? new T.AnimationMixer(model) : null;
    const duration=Math.max(0,...clips.map(clip=>clip.duration));
    if(mixer)for(const clip of clips)mixer.clipAction(clip).play();
    const trails=spec.animated==='feed';
    return {body,detailModel:true,animate(t,near){
      if(!mixer)return;
      const frame=trails?Math.min(.55, Math.max(0, near)*.55)*duration:Math.max(0,t);
      mixer.setTime(frame);
    },dispose(){if(mixer){mixer.stopAllAction();mixer.uncacheRoot(model);}}};
  }
  return {mount,request};
}
