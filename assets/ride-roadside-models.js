import {batchRigidBirdMeshes} from './ride-bird-batching.js';

const assets={
  feed:{file:'bidonaanreiker',assetVersion:6,dimension:'y',size:1.75,rot:0,animated:'feed'},
  spectator:{file:'toeschouwer',dimension:'y',size:1.72,rot:0,animated:'cheer'},
  clap:{file:'rocketbox-klapper',dimension:'y',size:1.69,rot:0,animated:'crowd'},
  wave:{file:'rocketbox-zwaaier',dimension:'y',size:1.79,rot:0,animated:'crowd'},
  hare:{file:'haas',dimension:'z',size:.59,rot:0},
  goat:{file:'dwerggeit',folder:'leuven-streets',dimension:'y',size:.72,rot:0,clip:/Stap$/},
  rabbit:{file:'konijn-wildkleur',folder:'leuven-streets',dimension:'y',size:.27,rot:0,clip:/Hup$/},
  buzzard:{file:'buizerd',dimension:'x',size:1.23,rot:0,air:true},
  kestrel:{file:'torenvalk',dimension:'x',size:.73,rot:0,air:true}
};
export const roadsideHighDetailKinds=Object.freeze(Object.keys(assets));
  // compileAsync does not upload vertex/index buffers, initialize a skeleton's
  // bone texture or bind its draw state. Rehearse exactly one reusable actor per
  // key/pipeline behind the loading screen or during pause, using a reserved
  // camera layer and a one-pixel scissor. The world is not drawn or mutated.
export function prepareRoadsideActorDraw(T,actor,renderer,camera,targetScene,target,canCompile){
    if(!canCompile()||!renderer?.render||!renderer.getViewport||!renderer.getScissor||!renderer.setViewport||!renderer.setScissor||!renderer.setScissorTest||!renderer.getScissorTest)return false;
    if(!actor)return false;
    const probe=new T.PerspectiveCamera(42,1,.05,12);probe.position.set(0,1.05,3.8);probe.lookAt(0,.92,0);probe.layers.set(30);
    let layerOccupied=false;targetScene.traverseVisible(o=>{if((o.isMesh||o.isLine||o.isPoints||o.isSprite)&&o.layers.test(probe.layers))layerOccupied=true;});if(layerOccupied)return false;
    const changedLights=[],changedActors=[],viewport=renderer.getViewport(new T.Vector4()),scissor=renderer.getScissor(new T.Vector4()),scissorTest=renderer.getScissorTest(),previousTarget=renderer.getRenderTarget?.()??null,autoClear=renderer.autoClear,shadowAuto=renderer.shadowMap?.autoUpdate,shadowDirty=renderer.shadowMap?.needsUpdate;
    try{
      targetScene.traverseVisible(o=>{if(o.isLight&&o.layers.test(camera.layers)){changedLights.push([o,o.layers.mask]);o.layers.enable(30);}});
      actor.body.traverse(o=>{changedActors.push([o,o.layers.mask]);o.layers.set(30);});
      actor.animate(.01,0);targetScene.add(actor.body);actor.body.updateMatrixWorld(true);
      renderer.autoClear=false;if(renderer.shadowMap){renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;}
      renderer.setRenderTarget(target);renderer.setViewport(0,0,1,1);renderer.setScissor(0,0,1,1);renderer.setScissorTest(true);
      renderer.render(targetScene,probe);
      if(!canCompile())return false;
      return true;
    }catch{return false;}
    finally{
      targetScene.remove(actor.body);for(const [o,mask] of changedLights)o.layers.mask=mask;for(const [o,mask] of changedActors)o.layers.mask=mask;
      if(renderer.shadowMap){renderer.shadowMap.autoUpdate=shadowAuto;renderer.shadowMap.needsUpdate=shadowDirty;}
      renderer.autoClear=autoClear;renderer.setRenderTarget(previousTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);
    }
  }
export function createDetailedRoadsideModels(T,loaded){
  const templates=new Map(),requests=new Map(),downloads=new Map(),prepared=new Set(),preparing=new Map(),warmActors=new Map();
  let loaders;
  function request(key){
    const spec=assets[key]; if(!spec)return Promise.resolve(null);
    if(requests.has(key))return requests.get(key);
    loaders ||= Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/utils/SkeletonUtils.js')])
      .then(([{GLTFLoader},{clone}])=>({loader:new GLTFLoader(),clone}));
    const promise=loaders.then(async({loader,clone})=>{
      if(!downloads.has(spec.file))downloads.set(spec.file,loader.loadAsync(new URL('./'+(spec.folder||'roadside-models')+'/'+spec.file+'.glb'+(spec.folder?'':'?v='+(spec.assetVersion||2)),import.meta.url).href));
      const glb=await downloads.get(spec.file);
      if(spec.air&&['buzzard','kestrel'].includes(key)){const {mergeGeometries}=await import('three/addons/utils/BufferGeometryUtils.js');glb.scene.userData.rideBirdBatchAudit=batchRigidBirdMeshes(T,glb.scene,glb.animations,mergeGeometries);}
      const shell=new T.Group(); shell.rotation.y=spec.rot; shell.add(glb.scene);shell.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(shell), size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3());
      glb.scene.removeFromParent();if(!Number.isFinite(size[spec.dimension])||size[spec.dimension]<=0)return null;
      const template={spec,glb,clone,scale:spec.size/size[spec.dimension],center,bottom:box.min.y};templates.set(key,template);loaded?.(key);return template;
    }).catch(()=>null); // Existing graphical fallback still works without the pack.
    requests.set(key,promise);return promise;
  }
  // Prepare only the requested real model, while still loading/waiting to start.
  // Never confuse downloaded assets with a ready shader program for this pipeline.
  function preparationKey(key,mode){return `${key}:${mode}`;}
  function isPrepared(key,mode='screen'){return prepared.has(preparationKey(key,mode));}
  function stageActor(key,renderer,camera,targetScene,target,canCompile){
    const actor=createActor(key);if(!actor)return false;
    if(!prepareRoadsideActorDraw(T,actor,renderer,camera,targetScene,target,canCompile)){actor.dispose?.();return false;}
    const previous=warmActors.get(key);previous?.dispose?.();warmActors.set(key,actor);return true;
  }
  function prepare(key,renderer,camera,targetScene,target=null,canCompile=()=>true){
    const mode=target?'composer':'screen',id=preparationKey(key,mode);
    if(prepared.has(id))return Promise.resolve(true);if(preparing.has(id))return preparing.get(id);
    if(!renderer?.compileAsync||!canCompile()||target&&!renderer.setRenderTarget)return Promise.resolve(false);
    const promise=request(key).then(async template=>{
      if(!template||!canCompile())return false;
      const textures=new Set();template.glb.scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])for(const field of ['map','normalMap','roughnessMap','metalnessMap','alphaMap','aoMap','emissiveMap'])if(m?.[field])textures.add(m[field]);});
      for(const tex of textures)renderer.initTexture?.(tex);
      if(!canCompile())return false;
      let compile,previousTarget=null;try{if(target){previousTarget=renderer.getRenderTarget?.()??null;renderer.setRenderTarget(target);}compile=renderer.compileAsync(template.glb.scene,camera,targetScene);}finally{if(target)renderer.setRenderTarget(previousTarget);}
      await compile;if(!canCompile()||!stageActor(key,renderer,camera,targetScene,target,canCompile))return false;prepared.add(id);return true;
    }).catch(()=>false).finally(()=>preparing.delete(id));preparing.set(id,promise);return promise;
  }
  // Keep the original shared GLB materials for lower settings and for eyes and beaks.
  const surfaces=new Map(),patterns=new Map();
  function pattern(fur){
    if(patterns.has(fur))return patterns.get(fur);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#b8afa4';ctx.fillRect(0,0,512,512);
    let seed=315;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<(fur?19500:1400);i++){
      const x=rand()*512,y=rand()*512,v=Math.floor(60+194*rand());
      ctx.strokeStyle='rgba('+v+','+v+','+v+',.74)';
      ctx.lineWidth=fur?1.4:2;
      ctx.beginPath();ctx.moveTo(x,y);
      if(fur)ctx.lineTo(x+rand()*7-3.5,y+5+rand()*12);
      else ctx.quadraticCurveTo(x+8,y+13,x+16,y);
      ctx.stroke();
    }
    const map=new T.CanvasTexture(canvas);
    map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;
    patterns.set(fur,map);
    return map;
  }
  function finishWildlife(body,key){
    const fur=key==='hare';
    body.traverse(o=>{
      if(!o.isMesh||!o.geometry.attributes.uv||!['Agouti','Pale belly and tail','Crown and mantle','Warm pale breast','Flight feathers'].includes(o.material?.name))return;
      const source=o.material;
      if(!surfaces.has(source)){
        const finish=source.clone();
        finish.map=pattern(fur);
        finish.color.multiplyScalar(1.46);
        finish.roughness=.97;
        surfaces.set(source,finish);
      }
      o.material=surfaces.get(source);
    });
  }
  function mount(key,detail=0){const actor=warmActors.get(key);if(actor){warmActors.delete(key);return actor;}const fresh=createActor(key);
    if(fresh&&detail>=90&&typeof document!=='undefined'&&['hare','buzzard','kestrel'].includes(key))finishWildlife(fresh.body,key);
    return fresh;
  }
  function createActor(key){
    const e=templates.get(key);
    if(!e){request(key);return null;}
    const {spec,glb,clone,scale,center,bottom}=e, body=new T.Group(), position=new T.Group(), orient=new T.Group(), model=clone(glb.scene);
    if(spec.animated==='cheer')model.traverse(object=>{if(/^Bottle (body|lid)/i.test(object.name))object.visible=false;});
    orient.rotation.y=spec.rot; orient.add(model);
    position.add(orient); position.position.set(-center.x,spec.air?-center.y:-bottom,-center.z);body.add(position);body.scale.setScalar(scale);
    body.name='vRide roadside '+key;
    const clips=glb.animations.filter(clip=>clip.duration>0&&(!spec.clip||spec.clip.test(clip.name))&&(spec.animated!=='crowd'||/^(Clap|Wave|Crowd face)$/.test(clip.name))), mixer=clips.length ? new T.AnimationMixer(model) : null;
    const duration=Math.max(0,...clips.map(clip=>clip.duration));
    if(mixer)for(const clip of clips)mixer.clipAction(clip).play();
    const trails=spec.animated==='feed';
    return {body,detailModel:true,animate(t,near){
      if(!mixer)return;
      const frame=trails?Math.min(.55, Math.max(0, near)*.55)*duration:Math.max(0,t);
      mixer.setTime(frame);
    },dispose(){if(mixer){mixer.stopAllAction();mixer.uncacheRoot(model);}const skeletons=new Set();model.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)skeletons.add(o.skeleton);});for(const skeleton of skeletons)skeleton.dispose?.();}};
  }
  return {mount,request,prepare,isPrepared};
}
