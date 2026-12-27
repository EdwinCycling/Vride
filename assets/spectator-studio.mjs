// Eight Rocketbox characters posed in Blender. Geometry and maps are shared.
// The original animated clap and wave actors remain in the roadside mix.
const models=[],decorations=new Map(),finishes=new Map();
let loading,ready=false;
export function spectatorIndex(seed){
  let h=2166136261;
  for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);
  return ((h^(h>>>16))>>>0)%40;
}
export function spectatorProfile(index){
  const variant=index%8,child=variant===3||variant===7;
  const height=child?1.13+(index*7%35)/100:1.55+(index*17%39)/100;
  const build=child?.92+.035*(index%5):.88+.045*(index*3%8);
  return {index,variant,child,height,build};
}
export function loadSpectators(){
  if(!loading&&typeof document!=='undefined'){
    loading=import('three/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
      const loader=new GLTFLoader();
      await Promise.all(Array.from({length:8},async(_,i)=>{
        const url=new URL('./roadside-models/fan-'+i+'.glb?v=1',import.meta.url);
        const {scene}=await loader.loadAsync(url.href);
        const info=scene.children[0].userData;
        if(!info.gesture)throw new Error('Missing supporter pose');
        models[i]={scene,info};
      }));
      ready=true;
      return true;
    }).catch(()=>false);
  }
  return loading;
}
export function fansReady(){return ready;}

function placard(T,cloth,dutch,index){
  const text=dutch?(cloth?'HUP HOLLAND':'KOM OP!'):cloth?(index%3?'ALLEZ !':'VAMOS!'):(index%3?'GO!':'FORZA!');
  if(decorations.has(text))return decorations.get(text).clone();
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=cloth?220:350;
  const ctx=canvas.getContext('2d'),h=canvas.height;
  ctx.fillStyle=dutch?'#ef6614':cloth?'#0c5853':'#fff4cf';
  ctx.fillRect(0,0,768,h);
  ctx.strokeStyle=dutch?'#fff':cloth?'#ffcd54':'#d9422b';
  ctx.lineWidth=12;ctx.strokeRect(14,14,740,h-28);
  ctx.fillStyle=cloth||dutch?'#fff9e6':'#152b45';
  ctx.font='italic 900 '+(cloth?151:244)+'px Arial';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(text,384,h*.535,685);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const g=new T.PlaneGeometry(cloth?.81:.66,cloth?.225:.30,32,4);
  const a=g.attributes.position;
  if(cloth)for(let k=0;k<a.count;k++){
    const u=a.getX(k)/.81+.5;
    a.setY(k,a.getY(k)-.062*Math.sin(Math.PI*u));
    a.setZ(k,.016*Math.sin(6*Math.PI*u));
  }
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,roughness:.92}));
  decorations.set(text,mesh);
  return mesh.clone();
}

function outfit(T,material,p,dutch){
  // The head and hair are separate maps. Tint only the fabric, retaining folds.
  const tone=dutch&&p.index%4?5:Math.floor(p.index/8);
  const key=material.uuid+'/'+tone;
  if(!finishes.has(key)){
    const m=material.clone();
    const color=new T.Color([0xffffff,0x469ba8,0xb54451,0x425584,0xcfa445,0xf66b13][tone]);
    if(tone){
      m.customProgramCacheKey=()=> 'spectator-top-'+p.variant;
      m.onBeforeCompile=shader=>{
        shader.uniforms.fabricColor={value:color};
        shader.vertexShader='varying vec3 fanPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfanPoint=position;');
        const base=[.97,.81,.82,.68,.92,.89,.87,.665][p.variant];
        const upper=[1.43,1.42,1.4,1.14,1.47,1.46,1.45,1.13][p.variant];
        shader.fragmentShader='varying vec3 fanPoint; uniform vec3 fabricColor;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float zone=smoothstep(${base},${base+.07},fanPoint.y)*(1.-smoothstep(${upper},${upper+.07},fanPoint.y));
          float mask=zone*(1.-smoothstep(.19,.28,abs(fanPoint.x)));
          float shade=dot(diffuseColor.rgb,vec3(.299,.587,.114));
          diffuseColor.rgb=mix(diffuseColor.rgb,(shade+.028)*fabricColor*1.65,.83*mask);`);
      };
    }
    finishes.set(key,m);
  }
  return finishes.get(key);
}

export function makeSpectator(T,seed,dutch=false){
  const p=spectatorProfile(spectatorIndex(seed)),template=models[p.variant];
  if(!template)return null;
  const {scene,info}=template,body=scene.clone(),morphs=[];
  const height=p.height/[1.77,1.73,1.74,1.43,1.83,1.81,1.81,1.43][p.variant];
  body.scale.set(height*p.build,height,height*p.build);
  body.name='vRide roadside '+info.gesture;
  body.userData.spectator={...p,action:info.gesture};
  body.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    if(o.material.name.endsWith('_body'))o.material=outfit(T,o.material,p,dutch);
    if(o.morphTargetInfluences)morphs.push(o);
  });
  if(p.variant===3){
    const color=dutch?0xfb6514:[0xe6bb34,0x23667a,0xcd3541][p.index%3];
    if(!decorations.has(color)){
      const hat=new T.Group(),fabric=new T.MeshStandardMaterial({color,roughness:.87});
      const crown=new T.Mesh(new T.SphereGeometry(1,16,8,0,Math.PI*2,0,1.69),fabric);
      crown.scale.set(.089,.089,.111);
      const brim=new T.Mesh(new T.SphereGeometry(1,16,6),fabric);
      brim.scale.set(.084,.007,.063);brim.position.set(0,-.008,.111);brim.rotation.x=.1;
      const band=new T.Mesh(new T.CylinderGeometry(.088,.09,.014,24,1,true),new T.MeshStandardMaterial({color:0xfaf2d4}));
      band.scale.z=1.23;
      hat.add(crown,brim,band);decorations.set(color,hat);
    }
    const hat=decorations.get(color).clone();
    hat.position.set(0,1.377,-.04);hat.rotation.y=.24;
    body.add(hat);
  }
  if(info.grip){
    const board=placard(T,info.gesture==='banner',dutch,p.index);
    board.position.set(0,info.grip-.116,.408);
    body.add(board);
  }
  return {body,animate(time,near=0){
    const speed=info.gesture==='wave'?5.4:info.gesture==='cheer'?4.2:1.9;
    const phase=time*(speed+.08*(p.index%6))+p.index;
    const weight=.5+.49*Math.sin(phase)*(.58+.42*near);
    for(const o of morphs)o.morphTargetInfluences[0]=weight;
  }};
}
