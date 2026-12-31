// A rendering-only finish for the two physical Borderlands road edges.
// The matched local CC0 scan pair is shared with maintained asphalt elsewhere.
const CORE=new Set(['tuesday-border-route','tuesday-border-close']);
export const isBorderlandsPavedRoad=s=>!!s&&CORE.has(s.id)&&(s.kind==='gpx-route'||s.kind==='gpx-connector')&&!s.roadFinish&&!s.nativeRouteSection;
const clamp=x=>Math.max(0,Math.min(1,x));
export function borderlandsAsphaltWeight(metres,length){
 const t=clamp(Math.min(metres,length-metres)/28);return t*t*(3-2*t);
}
export function borderlandsAsphaltAttribute(segment,uv,length,unpainted){
 const out=new Float32Array(uv.length/2*3);
 if(!isBorderlandsPavedRoad(segment)||!(length>0))return out;
 for(let i=0;i<uv.length;i+=2)out.set([borderlandsAsphaltWeight(uv[i+1]*10,length),uv[i],unpainted?0:1],i/2*3);
 return out;
}
export function installBorderlandsAsphalt(material,{diffuse,normal}={}){
 if(!diffuse||!normal)throw Error('Borderlands requires a matched diffuse and normal pair');
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  Object.assign(shader.uniforms,{borderAsphaltDiffuse:{value:diffuse},borderAsphaltNormal:{value:normal}});
  shader.vertexShader=`attribute vec3 aBorderAsphalt; varying vec3 vBorderAsphalt; varying vec2 vBorderRoadXZ;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n vBorderAsphalt=aBorderAsphalt; vBorderRoadXZ=position.xz;\n`);
  shader.fragmentShader=`uniform sampler2D borderAsphaltDiffuse; uniform sampler2D borderAsphaltNormal; varying vec3 vBorderAsphalt; varying vec2 vBorderRoadXZ;\n`+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 borderUV=vBorderRoadXZ/3.2;
    float lineU=vBorderAsphalt.y;
    // Keep actual worn edge paint from the old atlas, only where the run has it.
    float paintL=smoothstep(.033,.03515625,lineU)*(1.-smoothstep(.05078125,.053,lineU));
    float paintR=smoothstep(.947,.94921875,lineU)*(1.-smoothstep(.96484375,.967,lineU));
    float borderBlend=vBorderAsphalt.x*(1.-max(paintL,paintR)*vBorderAsphalt.z);
    float borderMacroVariation=sin(vBorderRoadXZ.x*.085+vBorderRoadXZ.y*.063)*sin(vBorderRoadXZ.y*.054-vBorderRoadXZ.x*.039);
    vec3 aggregate=texture2D(borderAsphaltDiffuse,borderUV).rgb;
    aggregate*=diffuse*vec3(.90,1.21,1.35)*(.96+.09*borderMacroVariation);
    diffuseColor.rgb=mix(diffuseColor.rgb,aggregate,borderBlend);
   `)
   .replace('#include <normal_fragment_maps>',`vec3 borderSurfaceNormal=normal;
    #include <normal_fragment_maps>
    #ifdef USE_NORMALMAP_TANGENTSPACE
      vec3 borderN=texture2D(borderAsphaltNormal,borderUV).xyz*2.-1.;
      borderN.xy*=.55;
      mat3 borderTbn=getTangentFrame(-vViewPosition,borderSurfaceNormal,borderUV);
      #if defined(DOUBLE_SIDED) && !defined(FLAT_SHADED)
        borderTbn[0]*=faceDirection; borderTbn[1]*=faceDirection;
      #endif
      normal=normalize(mix(normal,normalize(borderTbn*borderN),borderBlend));
    #endif
   `);
 };
 material.customProgramCacheKey=()=>key+'|borderlands-asphalt-scan-v1';
}
