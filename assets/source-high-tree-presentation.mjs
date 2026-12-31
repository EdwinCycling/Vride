// Reusable visual-only companion for source-owned far tree instances. The
// physical owner, original transforms, logical source IDs and all non-selected
// instance rows are preserved. No new tree geometry/model is created.
const ATTRIBUTE='aSourceHighTreeNearFade';
function complementMaterial(T,base){
 const mat=base.clone(),compile=base.onBeforeCompile,key=base.customProgramCacheKey?.call(base)??'';
 mat.onBeforeCompile=function(shader,renderer){
  compile?.call(base,shader,renderer);
  if(!shader.vertexShader.includes('#include <begin_vertex>')||!shader.fragmentShader.includes('#include <alphatest_fragment>'))throw Error('Source-tree complementary fade shader hook missing');
  shader.vertexShader=`attribute float ${ATTRIBUTE}; varying float vSourceHighTreeNearFade; varying vec3 vSourceHighTreeDither;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n vSourceHighTreeNearFade=${ATTRIBUTE}; vSourceHighTreeDither=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`);
  shader.fragmentShader='varying float vSourceHighTreeNearFade; varying vec3 vSourceHighTreeDither;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>\n if(vSourceHighTreeNearFade>=.999 || (vSourceHighTreeNearFade>.001 && fract(sin(dot(floor(vSourceHighTreeDither*27.),vec3(12.9898,78.233,39.425)))*43758.5453)<=vSourceHighTreeNearFade))discard;`);
 };
 mat.customProgramCacheKey=()=>key+':source-high-tree-complement-v1';return mat;
}
export function attachSourceHighTreeFade(T,mesh,indices){
 if(!mesh?.isInstancedMesh||!mesh.geometry||!mesh.material||Array.isArray(mesh.material))throw Error('Source-high fade requires one instanced proxy material');
 const capacity=mesh.instanceMatrix.count,owned=new Set(indices);if(!owned.size||[...owned].some(i=>!Number.isInteger(i)||i<0||i>=capacity))throw Error('Invalid source instance indices');
 if(mesh.geometry.hasAttribute(ATTRIBUTE))throw Error('Source tree fade already attached');
 const original={geometry:mesh.geometry,material:mesh.material,depth:mesh.customDepthMaterial};
 // The existing far geometry may be reused by other chunks. Only this chunk
 // needs the cheap geometry clone for its per-instance fade attribute.
 const geometry=original.geometry.clone(),attribute=new T.InstancedBufferAttribute(new Float32Array(capacity),1);attribute.setUsage(T.DynamicDrawUsage);geometry.setAttribute(ATTRIBUTE,attribute);
 const material=complementMaterial(T,original.material),depthBase=original.depth??new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:original.material.map??null,alphaTest:original.material.alphaTest??0,side:original.material.side});const depth=complementMaterial(T,depthBase);if(!original.depth)depthBase.dispose();
 mesh.geometry=geometry;mesh.material=material;mesh.customDepthMaterial=depth;let disposed=false;
 function presentation(index){if(!owned.has(index)||disposed)return null;return {mode:'source-high',setNearFade(f){if(disposed)return;const value=Math.max(0,Math.min(1,Number(f)||0));if(Math.abs(value-attribute.array[index])<1e-5)return;attribute.array[index]=value;attribute.needsUpdate=true;}};}
 function dispose(){if(disposed)return;disposed=true;if(mesh.geometry===geometry)mesh.geometry=original.geometry;if(mesh.material===material)mesh.material=original.material;if(mesh.customDepthMaterial===depth)mesh.customDepthMaterial=original.depth;geometry.dispose();material.dispose();depth.dispose();}
 return {presentation,dispose,fadeAt:i=>attribute.array[i]??0,sourceCount:owned.size};
}
