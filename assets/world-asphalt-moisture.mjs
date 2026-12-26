// Rendered world asphalt only: static wet-map puddles must not shine in dry
// golden weather. Physical road contact and user weather choices are unchanged.
const clamp=x=>Math.max(0,Math.min(1,x));
const finite=(x,f)=>Number.isFinite(x)?clamp(x):f;
const installed=new WeakSet();
export function worldAsphaltWeather({rain=0,snow=0,rough=1,tint=1}={}){
 const roughness=finite(rough,1),precip=finite(rain,0),snowAmount=finite(snow,0);
 const damp=.35*clamp((.88-roughness)/.25);
 return {moisture:Math.max(precip,snowAmount,damp),roughness,tint:finite(tint,1)};
}
export function worldAsphaltSurfaceRoughness(raw,moisture,rain){
 const rainSurface=Math.max(raw,Math.min(.68,.24+.85*raw));
 const r=clamp(rain),m=clamp(moisture),weatherSurface=raw*(1-r)+rainSurface*r,dry=Math.max(raw,.87);
 return dry*(1-m)+weatherSurface*m;
}
export function applyWorldAsphaltWeather(materials,moisture,visualWx,rainUniform){
 const state=worldAsphaltWeather(visualWx);moisture.value=state.moisture;if(rainUniform)rainUniform.value=finite(visualWx?.rain,0);
 for(const material of materials){material.roughness=state.roughness;material.color.setScalar(state.tint);}
 return state;
}
export function installWorldAsphaltMoisture(material,uniform,rainUniform={value:0}){
 if(!material?.roughnessMap||installed.has(material))return false;
 const previous=material.onBeforeCompile,priorKey=material.customProgramCacheKey?.()??'';
 material.onBeforeCompile=function(shader,renderer){
  previous?.call(this,shader,renderer);
  shader.uniforms.uWorldAsphaltMoisture=uniform;shader.uniforms.uWorldAsphaltRain=rainUniform;
  // Retain the spatial wet map in rain but avoid multiplying wetness into an
  // almost perfectly smooth entire lane. On dry roads a wide,
  // diffuse specular lobe replaces the previously mirror-like oval puddles.
  shader.fragmentShader='uniform float uWorldAsphaltMoisture; uniform float uWorldAsphaltRain;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float rainSurface=max(roughnessFactor,min(.68,.24+.85*roughnessFactor));
   float weatherSurface=mix(roughnessFactor,rainSurface,uWorldAsphaltRain);
   roughnessFactor=mix(max(roughnessFactor,.87),weatherSurface,uWorldAsphaltMoisture);`);
 };
 material.customProgramCacheKey=()=>priorKey+'|world-asphalt-moisture-v2';
 material.needsUpdate=true;installed.add(material);return true;
}
