import {reefExposure} from './expedition-surface.mjs?v=1';
const clamp=x=>Math.max(0,Math.min(1,x));
const textures=new WeakMap();
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// Surface-only: the same road/ground positions and underwater transition remain.
// A gravel edge grades visually into the muted olive of the existing coastal land.
export function coralBermStyle(lateral,station){return {weight:1-reefExposure(station),outer:smooth((Math.abs(lateral)-3.6)/2.4),innerColor:0x938569,outerColor:0xa3a06b};}
function gravelTexture(T){let t=textures.get(T);if(!t){t=new T.TextureLoader().load(new URL('./gravel_ground_01_diff_1k.jpg',import.meta.url).href);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;textures.set(T,t);}return t;}
export function installCoralBermTexture(T,material,texture=gravelTexture(T)){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
 material.customProgramCacheKey=()=>key+'|coral-berm-gravel-v1';
 material.onBeforeCompile=function(shader,renderer){
  previous?.call(this,shader,renderer);shader.uniforms.uCoralBermGravel={value:texture};
  shader.vertexShader='attribute float aCoralBermWeight;varying float vCoralBermWeight;varying vec2 vCoralBermWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n vCoralBermWorld=(modelMatrix*vec4(transformed,1.)).xz;vCoralBermWeight=aCoralBermWeight;`);
  shader.fragmentShader='uniform sampler2D uCoralBermGravel;varying float vCoralBermWeight;varying vec2 vCoralBermWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    if(vCoralBermWeight>0.){
      vec3 gravel=texture2D(uCoralBermGravel,vCoralBermWorld*.43).rgb;
      vec3 relief=clamp(gravel*2.7+.31,vec3(.55),vec3(1.38));
      diffuseColor.rgb*=mix(vec3(1.),relief,vCoralBermWeight*.82);
    }`);
 };
 material.needsUpdate=true;return material;
}
