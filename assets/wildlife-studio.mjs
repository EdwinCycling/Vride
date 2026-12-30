// Shared meshes, independent pivots. Assets load only when the species is encountered.
const templates=new Map();
const flight=new Set(['eagle','gull']);
const sizes={ibex:[1.08,.75,.84],gull:[.68,.7,.7]};
function phaseFor(seed){
  let h=2166136261;
  for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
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

// Four shared coat finishes. Keep the rig, eyes, horns and hooves untouched.
const coats=new WeakMap();
function coat(T,source,variant,species){
  let palette=coats.get(source);
  if(!palette){palette=[];coats.set(source,palette);}
  if(!palette[variant]){
    const m=source.clone();
    m.roughness=species==='horse'?.69:species==='sheep'?.99:.91;
    if(m.map)m.map.anisotropy=4;
    if(species!=='cow'){
      const wool=source.name==='Wool';
      m.color.setHex((wool?[0xfff9eb,0xe3d3bd,0xeee7d7,0xf5ebd7]:[0xfffbf4,0xf1dfd0,0xe2dacc,0xffeee0])[variant]);
      palette[variant]=m;
      return m;
    }
    m.customProgramCacheKey=()=> 'animal-coat-1';
    m.onBeforeCompile=shader=>{
      shader.uniforms.coatTint={value:new T.Color([0x181513,0x793d20,0x44291d,0x211c19][variant])};
      shader.fragmentShader='uniform vec3 coatTint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float value=dot(diffuseColor.rgb,vec3(.299,.587,.114));
        float coatMask=1.-smoothstep(.035,.22,value);
        diffuseColor.rgb+=coatTint*coatMask*(.22+min(value*4.,.75));
        diffuseColor.rgb*=vec3(1.,.98,.945);
      `);
    };
    palette[variant]=m;
  }
  return palette[variant];
}

export function animalRhythm(seed){
  return {phase:phaseFor(seed),rate:.78+phaseFor(seed+'-tempo')*.43,coat:Math.floor(phaseFor(seed+'-coat')*4)};
}

export function createWildlifeStudio(T){
  function mount(species,seed,detail,fallback){
    const simple=fallback();
    if(detail<85||typeof document==='undefined')return simple;
    const rhythm=animalRhythm(seed),phase=rhythm.phase,body=new T.Group();
    body.name='Vride '+species;body.add(simple.body);
    let disposed=false,head,tail,left,right,model;
    if(!templates.has(species))templates.set(species,prepare(T,species).catch(error=>{
      console.warn('Using simple wildlife model',species,error.message);
      return null;
    }));
    templates.get(species).then(base=>{
      if(!base||disposed)return;
      model=base.clone();
      if(!flight.has(species))model.traverse(o=>{
        if(o.isMesh&&o.material.map)o.material=coat(T,o.material,rhythm.coat,species);
      });
      const scale=(species==='sheep'?.78:.89)+phase*.21;
      body.scale.set(...(sizes[species]??[1,1,1])).multiplyScalar(scale);
      body.remove(simple.body);body.add(model);
      head=model.getObjectByName('Head');tail=model.getObjectByName('Tail');
      left=model.getObjectByName('Port');right=model.getObjectByName('Starboard');
      body.userData.detailedSpecies=species;
    });
    function animate(time,near=0){
      if(!model){simple.animate(time,near);return;}
      const t=time*rhythm.rate+phase*23;
      if(left&&right){
        const beat=species==='gull'?10:5.2;
        const lift=.09+.39*T.MathUtils.smoothstep(Math.sin(t*.81),-.35,.55)*Math.sin(t*beat);
        left.rotation.z=-lift;right.rotation.z=lift;
        model.rotation.z=.13*Math.sin(.53*t);
      }
      if(head){
        const alert=Math.min(1,Math.max(0,near));
        const browse=species==='wolf'?0:T.MathUtils.smoothstep(Math.sin(.56*t+.32*Math.sin(.31*t)),-.25,.78)*(1-.68*alert);
        head.rotation.x=(.055+.045*Math.sin(1.59*t))+.34*browse;
        head.rotation.y=(.16+alert*.12)*Math.sin(.71*t)*(1-.5*browse);
        head.rotation.z=.032*Math.sin(t*1.31);
        const flick=T.MathUtils.smoothstep(Math.sin(1.34*t),.4,.95);
        tail.rotation.z=.065*Math.sin(t*1.37)+.27*flick*Math.sin(t*6.2);
      }
    }
    return {body,detailModel:true,animate,dispose(){disposed=true;simple.dispose?.();}};
  }
  return {mount};
}
