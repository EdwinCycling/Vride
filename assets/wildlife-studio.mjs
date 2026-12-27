// Shared meshes, independent pivots. Assets load only when the species is encountered.
const templates=new Map();
const flight=new Set(['eagle','gull']);
const sizes={ibex:[1.08,.75,.84],gull:[.68,.7,.7]};
function phaseFor(seed){
  let h=2166136261;
  for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);
  return (h>>>0)/4294967296;
}

async function prepare(T,species){
  const [{GLTFLoader},{mergeGeometries,deinterleaveGeometry}]=await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),import('three/addons/utils/BufferGeometryUtils.js')]);
  const loader=new GLTFLoader();
  const load=async file=>(await loader.loadAsync(new URL('./wildlife/'+file+'.glb?v=1',import.meta.url).href)).scene;
  const rig=await load(species==='ibex'?'deer':species);
  if(flight.has(species)){
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});
    rig.traverse(o=>{if(o.isMesh)o.material=material;});
    return rig;
  }
  // Fold rigid legs into the body. Map-compatible surfaces share one draw
  // per pivot, including the different colours of a coat.
  const out=new T.Group(),sections=new Map();
  for(const name of ['Body','Head','Tail']){
    const node=new T.Group();node.name=name;
    if(name!=='Body')node.position.copy(rig.getObjectByName(name).position);
    out.add(node);sections.set(name,new Map());
  }
  rig.updateMatrixWorld(true);
  rig.traverse(o=>{
    if(!o.isMesh||species==='ibex'&&o.material.name==='Antler')return;
    let parent=o;
    while(parent&&parent.name!=='Head'&&parent.name!=='Tail')parent=parent.parent;
    const name=parent?.name??'Body',groups=sections.get(name);
    const mat=o.material,key=mat.map?.uuid??'plain';
    if(!groups.has(key)){
      const material=mat.clone();material.vertexColors=true;material.color.setScalar(1);
      groups.set(key,{material,parts:[]});
    }
    const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
    deinterleaveGeometry(g);
    const pivot=out.getObjectByName(name).position;
    g.translate(-pivot.x,-pivot.y,-pivot.z);
    const rgb=new Float32Array(g.attributes.position.count*3),color=mat.color.clone();
    if(species==='ibex'&&mat.name.startsWith('Fur_'))color.lerp(new T.Color(0x786052),.51);
    for(let j=0;j<rgb.length;j+=3)color.toArray(rgb,j);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    groups.get(key).parts.push(g);
  });
  for(const [name,groups] of sections)for(const {material,parts} of groups.values()){
    const g=parts.length===1?parts[0]:mergeGeometries(parts);
    if(!g)throw new Error('Incompatible wildlife mesh '+species);
    out.getObjectByName(name).add(new T.Mesh(g,material));
  }
  if(species==='ibex'){
    const horns=await load('ibex-horns');
    horns.traverse(o=>{if(o.isMesh)o.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});});
    out.getObjectByName('Head').add(horns);
  }
  out.position.y=-new T.Box3().setFromObject(out,true).min.y;
  out.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
  return out;
}

export function createWildlifeStudio(T){
  function mount(species,seed,detail,fallback){
    const simple=fallback();
    if(detail<85||typeof document==='undefined')return simple;
    const phase=phaseFor(seed),body=new T.Group();
    body.name='Vride '+species;body.add(simple.body);
    let disposed=false,head,tail,left,right,model;
    if(!templates.has(species))templates.set(species,prepare(T,species).catch(error=>{
      console.warn('Using simple wildlife model',species,error.message);
      return null;
    }));
    templates.get(species).then(base=>{
      if(!base||disposed)return;
      model=base.clone();
      const scale=(species==='sheep'?.78:.89)+phase*.21;
      body.scale.set(...(sizes[species]??[1,1,1])).multiplyScalar(scale);
      body.remove(simple.body);body.add(model);
      head=model.getObjectByName('Head');tail=model.getObjectByName('Tail');
      left=model.getObjectByName('Port');right=model.getObjectByName('Starboard');
      body.userData.detailedSpecies=species;
    });
    function animate(time,near=0){
      if(!model){simple.animate(time,near);return;}
      const t=time+phase*23;
      if(left&&right){
        const beat=species==='gull'?10:5.2;
        const lift=.12+(.13+.27*Math.max(0,Math.sin(t*.81)))*Math.sin(t*beat);
        left.rotation.z=-lift;right.rotation.z=lift;
        model.rotation.z=.13*Math.sin(.53*t);
      }
      if(head){
        const browse=species==='wolf'?0:Math.max(0,Math.sin(.67*t));
        head.rotation.x=(.055+.045*Math.sin(1.59*t))+.34*browse;
        head.rotation.y=(.20+near*.12)*Math.sin(.87*t);
        tail.rotation.z=.18*Math.sin(t*2.7)+.09*Math.sin(t*4.5);
      }
    }
    return {body,detailModel:true,animate,dispose(){disposed=true;simple.dispose?.();}};
  }
  return {mount};
}
