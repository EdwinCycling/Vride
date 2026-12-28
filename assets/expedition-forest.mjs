import {installCanopyLight} from './expedition-surface.mjs?v=1';
import {floraLibrary} from './flora-library.mjs?v=1';

// Render the distant cutouts from the very same Blender trees used in the foreground.
export function expeditionForest(T,root,renderer,winter){
 let models,loading=false;
 const c=new T.Color(),dummy=new T.Object3D();
 const pairs=[],cards=[];
 async function load(){
   const [data,map,barkMap]=await Promise.all([
     fetch(new URL('./flora-trees.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error('flora '+r.status);return r.arrayBuffer();}),
     new T.TextureLoader().loadAsync(new URL(winter?'./near-tree-pine-spray.png':'./near-tree-broadleaf-spray.png',import.meta.url).href),
     new T.TextureLoader().loadAsync(new URL('./verge-bark.jpg',import.meta.url).href)
   ]);
   const library=floraLibrary(T,data);
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
   const leaves=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.94,alphaTest:.39});
   if(winter)leaves.onBeforeCompile=s=>{
     s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       float cap=smoothstep(.15,.83,vMapUv.y+.17*sin(vMapUv.x*23.));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.85,.96),cap*.92);`);
   };
   const bark=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
   if(!winter){
    barkMap.wrapS=barkMap.wrapT=T.RepeatWrapping;barkMap.colorSpace=T.SRGBColorSpace;barkMap.anisotropy=4;
    bark.onBeforeCompile=shader=>{
     shader.uniforms.uBark={value:barkMap};
     shader.fragmentShader='uniform sampler2D uBark;'+String.fromCharCode(10)+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 bark=texture2D(uBark,vec2(vExpWorld.x+vExpWorld.z,vExpWorld.y*.38)*.85).rgb;
      diffuseColor.rgb*=clamp(bark*2.9+vec3(.35),vec3(.48),vec3(1.55));
     `);
    };
    installCanopyLight(leaves);installCanopyLight(bark);
   }
   const trees=(winter?[0,3,2]:[6,10,14]).map(library);
   const preview=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,80);
   const sun=new T.DirectionalLight(0xfff6e5,2);sun.position.set(6,14,7);
   preview.add(sun,new T.HemisphereLight(0xe4efff,0x928770,1.8));
   const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),bg=renderer.getClearColor(c).clone();
   function batch(geometry,material,cap){
     const m=new T.InstancedMesh(geometry,material,cap);m.count=0;m.frustumCulled=false;
     m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.receiveShadow=true;root.add(m);return m;
   }
   try{
    renderer.setClearColor(0,0);
    for(const tree of trees){
     const wood=new T.Mesh(tree.trunk,bark),fol=new T.Mesh(tree.crown,leaves);
     const span=Math.max(tree.height,tree.width)*1.04;
     const rt=new T.WebGLRenderTarget(384,384,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
     camera.position.set(0,span/2,36);camera.zoom=2/span;camera.updateProjectionMatrix();
     preview.add(wood,fol);renderer.setRenderTarget(rt);renderer.clear();renderer.render(preview,camera);preview.remove(wood,fol);
     const card=new T.PlaneGeometry(span,span).translate(0,span/2,0);
     const cardMat=new T.MeshBasicMaterial({map:rt.texture,side:T.DoubleSide,alphaTest:.32});
     if(!winter)installCanopyLight(cardMat);
     cards.push(batch(card,cardMat,4200));
     pairs.push([batch(tree.trunk,bark,64),batch(tree.crown,leaves,64)]);
    }
    models=trees;
   }finally{renderer.setRenderTarget(previous);renderer.setClearColor(bg,alpha);}
 }
 let slots=0;
 return {
   begin(detail){
     if(renderer&&detail>=35&&!loading){loading=true;load().catch(e=>console.warn('Tree detail unavailable',e.message));}
     for(const m of [...cards,...pairs.flat()])m.count=0;
     slots=detail<80?6:detail<95?20:32;
     return !!models&&detail>=35;
   },
   place(i,x,y,z,yaw,height,near){
     if(!models)return;
     dummy.position.set(x,y,z);dummy.scale.setScalar(height/models[i].height);
     if(near&&slots>0){
       slots--;dummy.rotation.y=yaw;dummy.updateMatrix();
       for(const m of pairs[i])m.setMatrixAt(m.count++,dummy.matrix);
     }else{
       const m=cards[i];
       for(let j=0;j<2;j++){dummy.rotation.y=yaw+j*Math.PI/2;dummy.updateMatrix();m.setMatrixAt(m.count++,dummy.matrix);}
     }
   },
   ready:()=>!!models,
   end(){for(const m of [...cards,...pairs.flat()])m.instanceMatrix.needsUpdate=true;}
 };
}
