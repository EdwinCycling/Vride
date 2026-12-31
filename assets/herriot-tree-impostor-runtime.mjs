// Presentation only: the original habitat instance remains the physical owner.
// This new mesh never participates in scenery occupancy/terrain measurements.
export const HERRIOT_TREE_TINT=[.93,.98,.89];
// Match the card's flat facing-normal illumination to the actual 3D crown's
// distributed normals and self-shadow. Local visible D85 comparisons only;
// preserve near-tree tint and all original regional atlas materials.
const CARD_LIGHT={willow:[.24,.36,.41],spruce:[.28,.40,.44],oak:[.24,.36,.41]};
export function herriotCardTint(kind){return HERRIOT_TREE_TINT.map((c,i)=>c*CARD_LIGHT[kind][i]);}
const TYPES={willow:'willow',pollard:'willow',spruce:'spruce',oak:'oak'};
export function herriotImpostorSpecies(p){return p?.range==='tall'&&typeof p.edge==='string'&&p.edge.startsWith('herriot-')?TYPES[p.type]:undefined;}
export function impostorWorldWidth(p,model){return Math.min(p.width,p.height*model.modelWidth/model.modelHeight);}
export async function loadHerriotTreeImpostors(T){
 try{
  const [metaResult,textureResult]=await Promise.allSettled([fetch(new URL('./herriot-tree-impostors.json',import.meta.url)),new T.TextureLoader().loadAsync(new URL('./herriot-tree-impostors.webp',import.meta.url).href)]);
  const texture=textureResult.status==='fulfilled'?textureResult.value:null;if(metaResult.status!=='fulfilled'||!texture){texture?.dispose();return null;}const response=metaResult.value;
  if(!response.ok){texture.dispose();return null;}
  const meta=await response.json();if(meta.schema!==1||!['willow','spruce','oak'].every(id=>meta.species?.[id]?.views?.length===4&&meta.species[id].modelHeight>0)){texture.dispose();return null;}
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return {meta,texture};
 }catch{return null;}
}
// Preserve source triangles and transform for world placement probes. Only the
// original source card's fragment render is suppressed while the matched card
// is enabled; never zero its matrix, never add a second physical owner.
function suppressSourceVisual(T,source,owned){
 const material=source.material.clone(),base=source.material.onBeforeCompile;
 material.onBeforeCompile=shader=>{base.call(source.material,shader);
  shader.vertexShader='attribute float aHerriotCardOwned; varying float vHerriotCardOwned;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vHerriotCardOwned=aHerriotCardOwned;');
  shader.fragmentShader='varying float vHerriotCardOwned;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n if(vHerriotCardOwned>.5)discard;');
 };
 material.customProgramCacheKey=()=> 'herriot-original-habitat-visual-v1:'+base.toString();
 source.geometry.setAttribute('aHerriotCardOwned',new T.InstancedBufferAttribute(owned,1));source.material=material;
}
function matchedMaterial(T,texture){
 const mat=new T.MeshStandardMaterial({map:texture,alphaTest:.40,side:T.DoubleSide,roughness:.93});
 mat.onBeforeCompile=s=>{
  s.vertexShader=`attribute vec4 aHerriotCrop; attribute float aHerriotYaw; attribute float aHerriotNearFade;
   varying float vHerriotNearFade; varying vec3 vHerriotDither;
   float localBearing(){vec3 c=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;return atan(cameraPosition.x-c.x,cameraPosition.z-c.z)-aHerriotYaw;}
   `+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>\n#ifdef USE_MAP
   float view=mod(floor((localBearing()+.7853981634+6.28318530718)/1.57079632679),4.);
   vMapUv=aHerriotCrop.xy+vec2(view*.25,0.)+vMapUv*aHerriotCrop.zw;
   #endif`).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   float hYawN=localBearing(),hSinN=sin(hYawN),hCosN=cos(hYawN);
   objectNormal=vec3(hCosN*objectNormal.x+hSinN*objectNormal.z,objectNormal.y,-hSinN*objectNormal.x+hCosN*objectNormal.z);`).replace('#include <begin_vertex>',`#include <begin_vertex>
   float hYaw=localBearing(),hSin=sin(hYaw),hCos=cos(hYaw);
   transformed=vec3(hCos*position.x+hSin*position.z,position.y,-hSin*position.x+hCos*position.z);
   vHerriotNearFade=aHerriotNearFade;vHerriotDither=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
  s.fragmentShader='varying float vHerriotNearFade; varying vec3 vHerriotDither;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
   if(vHerriotNearFade>=.999 || (vHerriotNearFade>.001 && fract(sin(dot(floor(vHerriotDither*27.),vec3(12.9898,78.233,39.425)))*43758.5453)<=vHerriotNearFade))discard;`);
 };
 mat.customProgramCacheKey=()=> 'herriot-matched-tree-impostor-v1';return mat;
}
export function createHerriotImpostorBatch(T,scene,source,items,bundle){
 if(!bundle?.texture||!bundle.meta)return null;
 const defs=[];for(let i=0;i<items.length;i++){const p=items[i],kind=herriotImpostorSpecies(p),m=kind&&bundle.meta.species[kind];if(m&&m.views?.length===4)defs.push({i,p,kind,m});}
 if(!defs.length)return null;
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));geometry.setAttribute('normal',new T.Float32BufferAttribute([0,.6,.8,0,.6,.8,0,.6,.8,0,.6,.8],3));geometry.setIndex([0,1,2,0,2,3]);
 const crop=new Float32Array(defs.length*4),yaw=new Float32Array(defs.length),fade=new Float32Array(defs.length),owned=new Float32Array(items.length),map=new Map();
 const mesh=new T.InstancedMesh(geometry,matchedMaterial(T,bundle.texture),defs.length),m4=new T.Matrix4(),v=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3(),up=new T.Vector3(0,1,0),tint=new T.Color().setRGB(...HERRIOT_TREE_TINT);
 for(let k=0;k<defs.length;k++){const {i,p,kind,m}=defs[k];owned[i]=1;map.set(i,k);crop.set(m.views[0].crop,k*4);yaw[k]=p.rotation;q.setFromAxisAngle(up,p.rotation);const w=impostorWorldWidth(p,m);mesh.setMatrixAt(k,m4.compose(v.set(p.x,p.y,p.z),q,sc.set(w,p.height,w)));mesh.setColorAt(k,tint.setRGB(...herriotCardTint(kind)));}
 const fa=new T.InstancedBufferAttribute(fade,1);fa.setUsage(T.DynamicDrawUsage);geometry.setAttribute('aHerriotCrop',new T.InstancedBufferAttribute(crop,4));geometry.setAttribute('aHerriotYaw',new T.InstancedBufferAttribute(yaw,1));geometry.setAttribute('aHerriotNearFade',fa);
 suppressSourceVisual(T,source,owned);mesh.name='Herriot shared-tree impostor presentation';mesh.userData.placementDynamic=true;mesh.receiveShadow=true;mesh.castShadow=false;mesh.visible=false;mesh.computeBoundingSphere();scene.add(mesh);
 function setCount(originalCount){let lo=0,hi=defs.length;while(lo<hi){const mid=(lo+hi)>>1;if(defs[mid].i<originalCount)lo=mid+1;else hi=mid;}mesh.count=lo;}
 function presentation(index){const k=map.get(index);if(k===undefined)return null;return {setNearFade(f){const val=Math.max(0,Math.min(1,f));if(Math.abs(fade[k]-val)<.0001)return;fade[k]=val;fa.needsUpdate=true;}};}
 return {mesh,presentation,setCount,updateVisible(visible){mesh.visible=visible&&mesh.count>0;},sourceCount:defs.length};
}
