// A visual-only planar approach to the paved expedition forks. Geometry, lane
// contact and the existing snow/rain simulation are deliberately untouched.
const IDs=new Set(['coral-passage','fjord-frost']);
const clamp=x=>Math.max(0,Math.min(1,x));
export function expeditionApronRoadId(id){const base=typeof id==='string'?id.replace(/-access$/,''):null;return IDs.has(base)?base:null;}
export function apronBlendAt([x,z],[cx,cz],radius){const d=Math.hypot(x-cx,z-cz),t=clamp((d-radius-.75)/14);return 1-t*t*(3-2*t);}
// Planar scale matches the existing 7m transverse/10m repeat on ordinary roads.
// A fixed 30° rotation avoids a conspicuous grid at the multi-arm junction.
export function apronTextureUV([x,z],[cx,cz]){x-=cx;z-=cz;return [.5+(.8660254037844386*x+.5*z)/7,.5+(-.5*x+.8660254037844386*z)/10];}
export function installExpeditionApronBlend(material,{center,radius,map,tint,roughness}){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
 material.customProgramCacheKey=()=>key+'|exp-apron-planar-v1';
 material.onBeforeCompile=function(shader,renderer){
  previous?.call(this,shader,renderer);
  shader.uniforms.uExpApronMap={value:map};shader.uniforms.uExpApronCenter={value:center};shader.uniforms.uExpApronRadius={value:radius};shader.uniforms.uExpApronTint=tint;shader.uniforms.uExpApronRoughness=roughness;
  shader.vertexShader='varying vec2 vExpApronPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n vExpApronPosition=(modelMatrix*vec4(transformed,1.)).xz;`);
  shader.fragmentShader=`varying vec2 vExpApronPosition;
   uniform sampler2D uExpApronMap;uniform vec2 uExpApronCenter;uniform float uExpApronRadius;
   uniform float uExpApronTint;uniform float uExpApronRoughness;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     vec2 apronDelta=vExpApronPosition-uExpApronCenter;
     float apronWeight=1.-smoothstep(uExpApronRadius+.75,uExpApronRadius+14.75,length(apronDelta));
     if(apronWeight>0.){
       vec2 apronUV=vec2(.5)+vec2(.8660254*apronDelta.x+.5*apronDelta.y,-.5*apronDelta.x+.8660254*apronDelta.y)/vec2(7.,10.);
       vec3 apronSurface=texture2D(uExpApronMap,apronUV).rgb*uExpApronTint;
       diffuseColor.rgb=mix(diffuseColor.rgb,apronSurface,apronWeight);
     }
   `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>\n vec3 apronBaseNormal=normal;`)
   .replace('#include <metalnessmap_fragment>',`roughnessFactor=mix(roughnessFactor,uExpApronRoughness,apronWeight);\n #include <metalnessmap_fragment>`)
   // The old fan's radial lane UV cannot define sensible tyre ruts. Fade
   // only those visual tracks; the actual winter depth and powder remain.
   .replace('float level=uWinterDepth+noiseField;', 'rim*=1.-apronWeight;rut*=1.-apronWeight;ridge*=1.-apronWeight;float level=uWinterDepth+noiseField;')
   .replace('#include <emissivemap_fragment>',`normal=normalize(mix(normal,apronBaseNormal,apronWeight));\n #include <emissivemap_fragment>`);
 };
 material.needsUpdate=true;return material;
}
